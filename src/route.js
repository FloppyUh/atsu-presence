// URL shapes on atsu.moe:
//   /manga/{seriesId}                        series page
//   /read/{seriesId}/{chapterId}#rs=...      image reader
//   /novel/{seriesId}/{chapterId}#rs=p:{n}   novel reader
//   /read/off~.../...                        downloaded chapter (not available from the API)
//
// The reader stores its position in the hash as "#rs=" + "key:value" pairs joined by ";":
//   f:{0..1}  long-strip mode, scroll fraction through the whole chapter
//   p:{n}     paged mode, 0-based page index (may be followed by o:{offset})
// The site never writes f and p together, so whichever is present gives the reading mode.

const ATSU_HOST = 'atsu.moe';

function isAtsuHost(hostname) {
  return hostname === ATSU_HOST || hostname.endsWith('.' + ATSU_HOST);
}

function parseReaderState(hash) {
  const match = /^#rs=(.+)/.exec(hash || '');
  if (!match) return { mode: null };

  const rs = Object.fromEntries(
    match[1].split(';').map((part) => {
      const i = part.indexOf(':');
      return i === -1 ? [part, ''] : [part.slice(0, i), part.slice(i + 1)];
    }),
  );

  if (rs.p !== undefined) {
    const page = Number.parseInt(rs.p, 10);
    if (Number.isFinite(page) && page >= 0) return { mode: 'paged', page };
  }
  if (rs.f !== undefined) {
    const frac = Number.parseFloat(rs.f);
    if (Number.isFinite(frac)) return { mode: 'strip', frac: Math.min(Math.max(frac, 0), 1) };
  }
  return { mode: null };
}

function parseAtsuUrl(href) {
  let url;
  try {
    url = new URL(href);
  } catch {
    return { kind: 'external' };
  }
  if (!isAtsuHost(url.hostname)) return { kind: 'external' };

  const [section, a, b] = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);

  if (section === 'manga' && a) {
    return { kind: 'series', seriesId: a };
  }
  if (section === 'read' && a && b) {
    if (a.startsWith('off~')) return { kind: 'offline' };
    return { kind: 'chapter', seriesId: a, chapterId: b, position: parseReaderState(url.hash) };
  }
  if (section === 'novel' && a && b) {
    return { kind: 'novel', seriesId: a, chapterId: b };
  }
  return { kind: 'browsing' };
}

module.exports = { parseAtsuUrl, isAtsuHost };
