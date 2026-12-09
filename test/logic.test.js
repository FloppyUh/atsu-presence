const test = require('node:test');
const assert = require('node:assert/strict');

const { parseAtsuUrl } = require('../src/route');
const { computeProgress, stripIndexAt, unitForSeriesType } = require('../src/progress');
const { buildActivity, chapterSubtitle, chapterLine, typeLabel } = require('../src/activity');

test('parses series and chapter URLs', () => {
  assert.deepEqual(parseAtsuUrl('https://atsu.moe/manga/6rUzU'), { kind: 'series', seriesId: '6rUzU' });
  assert.deepEqual(parseAtsuUrl('https://atsu.moe/read/6rUzU/oOUWw#rs=f:0.5'), {
    kind: 'chapter',
    seriesId: '6rUzU',
    chapterId: 'oOUWw',
    position: { mode: 'strip', frac: 0.5 },
  });
});

test('reader state: p is paged, f is strip, nothing is unknown', () => {
  const pos = (hash) => parseAtsuUrl('https://atsu.moe/read/a/b' + hash).position;
  assert.deepEqual(pos('#rs=p:3;o:120'), { mode: 'paged', page: 3 });
  assert.deepEqual(pos('#rs=f:0;c:1'), { mode: 'strip', frac: 0 });
  assert.deepEqual(pos('#rs=f:7'), { mode: 'strip', frac: 1 });
  assert.equal(pos('').mode, null);
  assert.equal(pos('#something-else').mode, null);
});

test('other routes', () => {
  assert.equal(parseAtsuUrl('https://atsu.moe/').kind, 'browsing');
  assert.equal(parseAtsuUrl('https://atsu.moe/read/off~abc/def').kind, 'offline');
  assert.equal(parseAtsuUrl('https://atsu.moe/novel/x/y#rs=p:4').kind, 'novel');
  assert.equal(parseAtsuUrl('https://anilist.co/manga/1').kind, 'external');
  assert.equal(parseAtsuUrl('not a url').kind, 'external');
});

test('paged progress is 1-based and clamped', () => {
  const pages = Array(10).fill({ aspectRatio: 0.7 });
  assert.deepEqual(computeProgress({ mode: 'paged', page: 0 }, pages, 'Panel'),
    { current: 1, total: 10, unit: 'Page' });
  assert.equal(computeProgress({ mode: 'paged', page: 99 }, pages, 'Panel').current, 10);
});

test('strip progress: position is f × total height', () => {
  // 10 images, each 2 column widths tall, total 20
  const pages = Array(10).fill({ aspectRatio: 0.5 });
  assert.equal(stripIndexAt(pages, 0), 0);
  assert.equal(stripIndexAt(pages, 1), 9);
  assert.equal(stripIndexAt(pages, 0.45), 4); // y = 9, inside image 4 (8..10)

  // one tall image (4) then three short slices (0.5 each), total 5.5
  const mixed = [{ aspectRatio: 0.25 }, { aspectRatio: 2 }, { aspectRatio: 2 }, { aspectRatio: 2 }];
  assert.equal(stripIndexAt(mixed, 0.5), 0); // y = 2.75
  assert.equal(stripIndexAt(mixed, 0.8), 1); // y = 4.4

  const p = computeProgress({ mode: 'strip', frac: 0.5 }, pages, 'Page');
  assert.equal(p.unit, 'Panel');
  assert.equal(p.total, 10);
});

test('unknown mode falls back to series type', () => {
  const pages = [{ aspectRatio: 1 }];
  assert.equal(computeProgress({ mode: null }, pages, unitForSeriesType('Manga')).unit, 'Page');
  assert.equal(computeProgress({ mode: null }, pages, unitForSeriesType('Manwha')).unit, 'Panel');
});

test('chapter subtitles drop the repeated "Chapter N"', () => {
  assert.equal(chapterSubtitle({ title: 'Episode 101' }), undefined);
  assert.equal(chapterSubtitle({ title: 'Chapter 0.1' }), undefined);
  assert.equal(chapterSubtitle({ title: 'Chapter 1 A True Master Never Blames Their Tools' }),
    'A True Master Never Blames Their Tools');
  assert.equal(chapterSubtitle({ title: 'Ch. 5: Into the Woods' }), 'Into the Woods');
  assert.equal(chapterSubtitle({ title: 'The Beginning' }), 'The Beginning');
});

test('chapter line', () => {
  const series = { latestChapter: 102 };
  assert.equal(chapterLine({ number: 101, title: 'Episode 101' }, series), 'Chapter 101 of 102');
  assert.equal(chapterLine({ number: 1, title: 'Chapter 1 A True Master' }, series), 'Chapter 1 of 102: A True Master');
  assert.equal(chapterLine({ number: 0.1, title: 'Chapter 0.1' }, {}), 'Chapter 0.1');
  assert.equal(typeLabel('Manwha'), 'Manhwa');
});

const SERIES = {
  id: '6rUzU', title: 'Some Series', type: 'Manwha', status: 'Ongoing', rating: 7.52,
  genres: ['Action', 'Adventure', 'Drama', 'Fantasy'], chapterCount: 102, latestChapter: 102,
  scanlators: { grp1: 'Alpha' }, poster: { image: 'posters/x.jpg' },
};

test('builds a chapter activity', () => {
  const a = buildActivity({
    route: { kind: 'chapter' },
    series: SERIES,
    chapter: { id: 'oOUWw', number: 101, title: 'Episode 101', scanlatorId: 'grp1' },
    progress: { current: 5, total: 22, unit: 'Panel' },
    startedAt: 1,
  });
  assert.equal(a.type, 3);
  assert.equal(a.name, 'Some Series');
  assert.equal(a.details, 'Chapter 101 of 102');
  assert.equal(a.state, 'Panel 5 of 22');
  assert.equal(a.largeImageKey, 'https://cdn.atsu.moe/static/posters/x.jpg');
  assert.equal(a.largeImageText, 'Manhwa · Ongoing · ★ 7.5 · Action, Adventure, Drama');
  assert.equal(a.smallImageKey, 'https://atsu.moe/favicon/apple-touch-icon-180x180.png');
  assert.equal(a.smallImageText, 'atsu.moe · scans by Alpha');
  assert.deepEqual(a.buttons, [
    { label: 'Read Chapter 101', url: 'https://atsu.moe/read/6rUzU/oOUWw' },
    { label: 'View Series', url: 'https://atsu.moe/manga/6rUzU' },
  ]);
});

test('series page and fallbacks', () => {
  const s = buildActivity({ route: { kind: 'series' }, series: SERIES });
  assert.equal(s.name, 'Some Series');
  assert.equal(s.state, '102 chapters · Ongoing');

  const failed = buildActivity({ route: { kind: 'chapter' }, series: null, chapter: null });
  assert.equal(failed.details, 'Reading a chapter');
  assert.equal(failed.name, undefined);
});

test('respects Discord length limits', () => {
  const a = buildActivity({ route: { kind: 'series' }, series: { id: 'x', title: 'A'.repeat(300) } });
  assert.equal(a.name.length, 128);
  const b = buildActivity({
    route: { kind: 'chapter' },
    series: { id: 'x', title: 'T' },
    chapter: { id: 'y', number: 123456789012345, title: 'x'.repeat(300) },
  });
  assert.ok(b.details.length <= 128);
  assert.ok(b.buttons[0].label.length <= 32);
});
