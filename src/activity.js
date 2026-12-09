// Builds the payload for client.user.setActivity().
//
// Discord limits: text fields 2–128 characters, button labels up to 32, at most 2 buttons.
// RPC only accepts activity types 0, 2, 3 and 5, so "Watching" is the closest to "Reading".
// `name` overrides the application name, so the member list shows the series title.

const WATCHING = 3;

const SITE = 'https://atsu.moe';
const CDN = 'https://cdn.atsu.moe/static/';
const SITE_ICON = `${SITE}/favicon/apple-touch-icon-180x180.png`;

function clamp(text, max = 128) {
  if (text == null || text === '') return undefined;
  const s = String(text).trim();
  if (s.length < 2) return s.padEnd(2, ' ');
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function joinParts(parts, sep = ' · ') {
  return parts.filter((p) => p != null && p !== '').join(sep);
}

// The JPG poster rather than the AVIF variants, for compatibility with Discord's image proxy.
function posterUrl(series) {
  const image = series && series.poster && series.poster.image;
  return image ? CDN + image : undefined;
}

// The API spells it "Manwha".
function typeLabel(type) {
  if (!type) return undefined;
  return /^manwha$/i.test(type) ? 'Manhwa' : type;
}

// "Chapter 1 A True Master" -> "A True Master"; "Episode 101" -> undefined
function chapterSubtitle(chapter) {
  if (!chapter.title) return undefined;
  const rest = chapter.title.trim().replace(/^(chapter|episode|ch\.?|ep\.?)\s*[\d.]+\s*[:\-–—.]?\s*/i, '');
  return rest || undefined;
}

function chapterLine(chapter, series) {
  if (chapter.number == null) return chapter.title || 'Reading a chapter';
  const of = series && series.latestChapter >= chapter.number ? ` of ${series.latestChapter}` : '';
  const sub = chapterSubtitle(chapter);
  return `Chapter ${chapter.number}${of}${sub ? `: ${sub}` : ''}`;
}

function seriesInfo(series) {
  return joinParts([
    typeLabel(series.type),
    series.status,
    Number.isFinite(series.rating) && series.rating > 0 ? `★ ${series.rating.toFixed(1)}` : null,
    (series.genres || []).slice(0, 3).join(', '),
  ]);
}

function seriesUrl(series) {
  return `${SITE}/manga/${series.id}`;
}

function logoBadge(text) {
  return { smallImageKey: SITE_ICON, smallImageText: clamp(text) };
}

function seriesArt(series) {
  return {
    largeImageKey: posterUrl(series) || SITE_ICON,
    largeImageText: clamp(seriesInfo(series) || series.title),
  };
}

function buildActivity({ route, series, chapter, progress, startedAt }) {
  const base = { type: WATCHING, startTimestamp: startedAt };

  const fallback = (details) => ({
    ...base,
    details,
    largeImageKey: SITE_ICON,
    largeImageText: 'atsu.moe',
  });

  if (route.kind === 'chapter') {
    if (!series || !chapter) return fallback('Reading a chapter');

    const chapterUrl = `${SITE}/read/${series.id}/${chapter.id}`;
    const scanlator = series.scanlators && series.scanlators[chapter.scanlatorId];
    const chapterLabel = chapter.number != null ? `Read Chapter ${chapter.number}` : 'Read Chapter';

    return {
      ...base,
      name: clamp(series.title),
      details: clamp(chapterLine(chapter, series)),
      detailsUrl: chapterUrl,
      state: progress ? `${progress.unit} ${progress.current} of ${progress.total}` : undefined,
      ...seriesArt(series),
      ...logoBadge(joinParts(['atsu.moe', scanlator && `scans by ${scanlator}`])),
      buttons: [
        { label: clamp(chapterLabel, 32), url: chapterUrl },
        { label: 'View Series', url: seriesUrl(series) },
      ],
    };
  }

  if (route.kind === 'novel') {
    if (!series) return fallback('Reading a novel');
    return {
      ...base,
      name: clamp(series.title),
      details: 'Reading the novel',
      ...seriesArt(series),
      ...logoBadge('atsu.moe'),
      buttons: [{ label: 'View Series', url: seriesUrl(series) }],
    };
  }

  if (route.kind === 'series' && series) {
    return {
      ...base,
      name: clamp(series.title),
      details: 'Checking out the series',
      detailsUrl: seriesUrl(series),
      state: clamp(joinParts([
        series.chapterCount ? `${series.chapterCount} chapters` : null,
        series.status,
      ])),
      ...seriesArt(series),
      ...logoBadge('atsu.moe'),
      buttons: [{ label: 'View Series', url: seriesUrl(series) }],
    };
  }

  if (route.kind === 'offline') return fallback('Reading a downloaded chapter');

  return fallback('Browsing for something to read');
}

module.exports = { buildActivity, chapterSubtitle, chapterLine, typeLabel };
