// Every strip image is drawn at the column's width, so measured in column widths its height
// is 1 / aspectRatio. The reading position slides from the top edge of the viewport (f = 0)
// to the bottom edge (f = 1):
//   y = f·(total − screen) + f·screen = f · total
// so the window size cancels out.

function heightOf(page) {
  return page.aspectRatio > 0 ? 1 / page.aspectRatio : 1;
}

function stripIndexAt(pages, frac) {
  const heights = pages.map(heightOf);
  let y = frac * heights.reduce((sum, h) => sum + h, 0);
  let i = 0;
  while (i < pages.length - 1 && y >= heights[i]) {
    y -= heights[i];
    i++;
  }
  return i;
}

// unitHint is used when the hash doesn't reveal the mode yet (before the first scroll).
function computeProgress(position, pages, unitHint) {
  const total = pages.length;
  if (total === 0) return null;

  let index = 0;
  let unit = unitHint;
  if (position && position.mode === 'paged') {
    index = Math.min(position.page, total - 1);
    unit = 'Page';
  } else if (position && position.mode === 'strip') {
    index = stripIndexAt(pages, position.frac);
    unit = 'Panel';
  }
  return { current: index + 1, total, unit };
}

function unitForSeriesType(type) {
  return /^manga$/i.test(type || '') ? 'Page' : 'Panel';
}

module.exports = { computeProgress, stripIndexAt, unitForSeriesType };
