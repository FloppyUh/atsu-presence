// Client for the two JSON endpoints the atsu.moe web app uses:
//   GET /api/manga/page?id={seriesId}
//   GET /api/read/chapter?mangaId={seriesId}&chapterId={chapterId}
// Promises are cached so concurrent lookups share one request; failures are evicted so they retry.

const BASE = 'https://atsu.moe';
const MAX_CACHE = 50;

function createAtsuApi(fetchImpl) {
  const cache = new Map();

  async function getJson(path) {
    const res = await fetchImpl(BASE + path, {
      headers: { accept: 'application/json' },
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`atsu API ${res.status} for ${path}`);
    return res.json();
  }

  function cached(key, load) {
    if (cache.has(key)) return cache.get(key);
    const promise = load().catch((err) => {
      cache.delete(key);
      throw err;
    });
    cache.set(key, promise);
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
    return promise;
  }

  return {
    series(seriesId) {
      return cached(`series:${seriesId}`, async () => {
        const data = await getJson(`/api/manga/page?id=${encodeURIComponent(seriesId)}`);
        const m = data.mangaPage;
        if (!m) throw new Error(`no mangaPage in response for ${seriesId}`);
        const numbers = (m.chapters || []).map((c) => c.number).filter(Number.isFinite);
        return {
          id: m.id,
          title: m.englishTitle || m.title,
          type: m.type,
          status: m.status,
          rating: m.avgRating,
          genres: (m.genres || []).map((g) => g.name),
          chapterCount: m.totalChapterCount,
          latestChapter: numbers.length ? Math.max(...numbers) : null,
          scanlators: Object.fromEntries((m.scanlators || []).map((s) => [s.id, s.name])),
          poster: m.poster,
        };
      });
    },

    chapter(seriesId, chapterId) {
      return cached(`chapter:${seriesId}/${chapterId}`, async () => {
        const q = `mangaId=${encodeURIComponent(seriesId)}&chapterId=${encodeURIComponent(chapterId)}`;
        const data = await getJson(`/api/read/chapter?${q}`);
        const c = data.readChapter;
        if (!c) throw new Error(`no readChapter in response for ${chapterId}`);
        return {
          id: c.id,
          number: c.number,
          title: c.title,
          scanlatorId: c.scanlationMangaId,
          pages: (c.pages || []).map((p) => ({ aspectRatio: p.aspectRatio })),
        };
      });
    },
  };
}

module.exports = { createAtsuApi };
