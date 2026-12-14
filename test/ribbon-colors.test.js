import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parsePathColors, PATH_COLORS } from "../public/ribbon/colors.js";

test("the bulb carries its own glass, filament and socket palette in the SVG", () => {
  const source = readFileSync(
    new URL("../public/assets/ribbon-bulb-path.svg", import.meta.url),
    "utf8",
  );
  const colors = parsePathColors(
    source.match(/<metadata id="ribbon-colors">([\s\S]*?)<\/metadata>/)[1],
  );
  assert.equal(colors[0].color, "#9fd3ed");
  assert.ok(
    colors.some(
      (stop) => stop.at > 0.6 && stop.at < 0.7 && stop.color === "#fff1a3",
    ),
  );
  assert.ok(
    colors.some(
      (stop) => stop.at > 0.7 && stop.at < 0.78 && stop.color === "#f18427",
    ),
  );
  assert.equal(colors.at(-1).color, "#8e959d");
  assert.deepEqual(parsePathColors(), PATH_COLORS);
});

test("invalid colour anchors cannot introduce undefined gradient intervals", () => {
  for (const stops of [
    [
      { at: 0.2, color: "#ffffff" },
      { at: 1, color: "#000000" },
    ],
    [
      { at: 0, color: "#ffffff" },
      { at: 0, color: "#ff0000" },
      { at: 1, color: "#000000" },
    ],
    [
      { at: 0, color: "yellow" },
      { at: 1, color: "#000000" },
    ],
  ])
    assert.throws(
      () => parsePathColors(JSON.stringify(stops)),
      /ordered hex stops/,
    );
});
