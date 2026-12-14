// Actual snap positions keep the authored compositions aligned after resizing.
export function locateCard(scrollPosition, offsets) {
  if (offsets.length < 2) return { index: 0, next: 0, mix: 0 };
  const position = Math.max(
    offsets[0],
    Math.min(offsets.at(-1), scrollPosition),
  );
  let index = 0;
  while (index < offsets.length - 2 && position >= offsets[index + 1]) index++;
  const next = index + 1;
  const mix =
    (position - offsets[index]) / Math.max(1, offsets[next] - offsets[index]);
  return { index, next, mix };
}

export function cardOffsets(cards, scrollTop, inset) {
  return cards.map((card, i) =>
    i === 0
      ? 0
      : Math.max(0, card.getBoundingClientRect().top + scrollTop - inset),
  );
}
