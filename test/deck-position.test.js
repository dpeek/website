import test from "node:test";
import assert from "node:assert/strict";
import { cardOffsets, locateCard } from "../public/deck-position.js";

test("scene progress follows unequal vertical card lengths", () => {
  const offsets = [0, 700, 1800, 2600, 3400];
  assert.deepEqual(locateCard(1250, offsets), { index: 1, next: 2, mix: 0.5 });
  assert.deepEqual(locateCard(1800, offsets), { index: 2, next: 3, mix: 0 });
});

test("overscroll and footer reveal hold the first and last ribbon compositions", () => {
  assert.deepEqual(locateCard(-80, [0, 600, 1200]), {
    index: 0,
    next: 1,
    mix: 0,
  });
  assert.deepEqual(locateCard(1600, [0, 600, 1200]), {
    index: 1,
    next: 2,
    mix: 1,
  });
  assert.deepEqual(locateCard(100, [0]), { index: 0, next: 0, mix: 0 });
});

test("snap offsets account for the pinned header and remain stable as the document scrolls", () => {
  const cardsAt = (scroll) =>
    [148, 850, 1650].map((top) => ({
      getBoundingClientRect: () => ({ top: top - scroll }),
    }));
  assert.deepEqual(cardOffsets(cardsAt(0), 0, 132), [0, 718, 1518]);
  assert.deepEqual(cardOffsets(cardsAt(400), 400, 132), [0, 718, 1518]);
  assert.deepEqual(cardOffsets(cardsAt(400), 400, 160), [0, 690, 1490]);
});
