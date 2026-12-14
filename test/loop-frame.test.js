import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildLoopFrame } from "../scripts/generate-loop.mjs";
import { parsePathDepth, samplePathDepth } from "../public/ribbon/depth.js";
import {
  measureTrack,
  sampleMonogram,
  createRibbon,
  PAPER_DEPTH,
} from "../public/ribbon/geometry.js";
import { compileSceneRoute } from "../public/ribbon/document-route.js";

const model = buildLoopFrame();
const definition = (generated) => {
  const points = generated.samples.map(([x, y, z]) => [
    (x - 500) / 1000,
    (500 - y) / 1000,
    z / 1000,
  ]);
  return {
    points,
    length: measureTrack(points).length,
    width: (generated.options.stroke * generated.options.scale) / 1000,
    fit: "artboard",
    closed: true,
  };
};
const logoPoints = sampleMonogram(960).points;
const logo = { points: logoPoints, length: measureTrack(logoPoints).length };
const layout = {
  frames: [
    { center: [0, 0], scale: 1 },
    { center: [0, -3], scale: 1 },
    { center: [0, -6], scale: 1 },
  ],
};

test("the generated frame closes and alternates depth through all four corner loops", () => {
  assert.deepEqual(model.samples[0], model.samples.at(-1));
  const loops = model.regions.filter((region) => region.kind === "loop");
  assert.deepEqual(
    loops.map(({ z0, z1 }) => [z0, z1]),
    [
      [90, -25],
      [-25, 90],
      [90, -25],
      [-25, 90],
    ],
  );
  const stops = parsePathDepth(JSON.stringify(model.depths), 1000);
  for (const loop of loops) {
    const t = (loop.start + loop.end) / (2 * model.length);
    assert.ok(
      Math.abs(samplePathDepth(stops, t) - (loop.z0 + loop.z1) / 2000) < 1e-9,
    );
  }
  for (const [x, y] of [
    [260, 260],
    [740, 260],
    [740, 740],
    [260, 740],
  ]) {
    const crossing = model.samples.filter(
      (point) => Math.hypot(point[0] - x, point[1] - y) < 8,
    );
    assert.ok(crossing.some((point) => point[2] === 90));
    assert.ok(crossing.some((point) => point[2] === -25));
  }
  assert.ok(
    Math.min(...model.samples.map((point) => point[2] / 1000)) - 0.056 * 0.11 >
      PAPER_DEPTH,
  );
});

test("rotation and scale transform the frame without changing its proportions", () => {
  const rotated = buildLoopFrame({ scale: 0.75, rotation: 90 });
  for (let i = 0; i < model.samples.length; i++) {
    const [x, y, z] = model.samples[i];
    const expected = [500 - (y - 500) * 0.75, 500 + (x - 500) * 0.75, z * 0.75];
    assert.ok(
      Math.hypot(
        ...rotated.samples[i].map((value, axis) => value - expected[axis]),
      ) < 1e-9,
    );
  }
});

test("artboard fitting preserves authored scale and fits the whole closed frame", () => {
  const full = compileSceneRoute(layout, [logo, definition(model), logo]);
  const small = compileSceneRoute(layout, [
    logo,
    definition(buildLoopFrame({ scale: 0.75 })),
    logo,
  ]);
  const scene = full.sceneRanges[1],
    smaller = small.sceneRanges[1];
  assert.ok(
    Math.abs(small.spanAt(smaller.start) / full.spanAt(scene.start) - 0.75) <
      1e-9,
  );
  assert.ok(Math.abs(smaller.width / scene.width - 0.75) < 1e-9);
  assert.equal(full.closureAt(scene.start), 1);
  assert.equal(full.closureAt(scene.start - full.length), 0);
  const ribbon = createRibbon(480);
  ribbon.configureRoute(full);
  for (let i = 0; i <= 40; i++) {
    ribbon.update((full.travel.at(-1) * i) / 40);
    assert.ok(ribbon.position.every(Number.isFinite));
    for (let j = 0; j < ribbon.normal.length; j += 3) {
      assert.ok(
        Math.abs(Math.hypot(...ribbon.normal.slice(j, j + 3)) - 1) < 1e-5,
      );
    }
  }
  ribbon.update(full.travel[1]);
  // Closed poses meet without overlapping rounded caps or a visible bulge.
  const lastRing = ribbon.position.length - 16 * 3;
  for (let j = 0; j < 16 * 3; j++)
    assert.ok(
      Math.abs(ribbon.position[j] - ribbon.position[lastRing + j]) < 1e-5,
    );
});

test("the checked-in SVG is reproducible and invalid depth/width combinations are rejected", () => {
  const svg = readFileSync(
    new URL("../public/assets/ribbon-loop-path.svg", import.meta.url),
    "utf8",
  );
  const options = JSON.parse(
    svg.match(/<metadata id="ribbon-generator">(.*?)<\/metadata>/)[1],
  );
  assert.equal(svg, buildLoopFrame(options).svg);
  assert.throws(() => buildLoopFrame({ stroke: 160 }), /loop diameter/);
  assert.throws(() => buildLoopFrame({ front: 0, back: -2 }), /clearance/);
  assert.throws(() => buildLoopFrame({ back: -190 }), /paper/);
  assert.throws(
    () =>
      parsePathDepth('[{"at":0,"z":0},{"at":0,"z":1},{"at":1,"z":0}]', 1000),
    /ordered/,
  );
});
