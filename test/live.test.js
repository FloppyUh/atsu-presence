// Runs against the real atsu.moe API: npm run test:live
const test = require('node:test');
const assert = require('node:assert/strict');

const { createAtsuApi } = require('../src/atsu');
const { parseAtsuUrl } = require('../src/route');
const { computeProgress, unitForSeriesType } = require('../src/progress');
const { buildActivity } = require('../src/activity');

const URLS = [
  'https://atsu.moe/manga/6rUzU',
  'https://atsu.moe/read/6rUzU/oOUWw#rs=f:0',
  'https://atsu.moe/read/6rUzU/oOUWw#rs=f:0.5',
  'https://atsu.moe/read/6rUzU/oOUWw#rs=f:1',
  'https://atsu.moe/read/6rUzU/oOUWw#rs=p:6',
];

test('builds activities from the live API', async () => {
  // The API rejects Node's default User-Agent; the app itself uses Electron's session instead.
  const api = createAtsuApi((url, init) =>
    fetch(url, { ...init, headers: { ...init.headers, 'user-agent': 'atsu-presence-test' } }));

  for (const url of URLS) {
    const route = parseAtsuUrl(url);
    const series = await api.series(route.seriesId);
    const chapter = route.kind === 'chapter' ? await api.chapter(route.seriesId, route.chapterId) : null;
    const progress = chapter
      ? computeProgress(route.position, chapter.pages, unitForSeriesType(series.type))
      : null;
    const a = buildActivity({ route, series, chapter, progress, startedAt: Date.now() });

    console.log([
      url,
      `  name:    ${a.name}`,
      `  details: ${a.details}`,
      `  state:   ${a.state}`,
      `  poster:  ${a.largeImageText}`,
      `  logo:    ${a.smallImageText}`,
      `  buttons: ${(a.buttons || []).map((b) => b.label).join(' | ')}`,
    ].join('\n'));

    assert.ok(a.name);
    assert.ok(a.details);
  }
});
