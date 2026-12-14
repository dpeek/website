import test from "node:test";
import assert from "node:assert/strict";
import {
  measureDocumentRoute,
  compileSceneRoute,
  documentPlacement,
} from "../public/ribbon/document-route.js";
import {
  createMonogramTrack,
  sampleMonogram,
  measureTrack,
  travelCenterline,
  createRibbon,
  PAPER_DEPTH,
  RIBBON_WIDTH,
} from "../public/ribbon/geometry.js";
import {
  blendPaths,
  responsivePathMix,
  normalizeSvgPoint,
} from "../public/ribbon/paths.js";
import { projectRoutePoint } from "../public/ribbon/route-debug.js";
import { Camera } from "../public/vendor/ogl/core/Camera.js";
import { Vec3 } from "../public/vendor/ogl/math/Vec3.js";

const rectsAt = (scroll) =>
  [200, 950, 1700, 2450].map((top) => ({
    left: 800,
    top: top - scroll,
    width: 250,
    height: 250,
  }));
const points = sampleMonogram(960).points;
const logo = { points, length: measureTrack(points).length };
const definitions = Array(4).fill(logo);
const layout = measureDocumentRoute(rectsAt(0), 0);
const track = compileSceneRoute(layout, definitions);
const close = (a, b, tolerance = 1e-8) =>
  assert.ok(Math.hypot(...a.map((value, axis) => value - b[axis])) < tolerance);

test("artboards and their compiled route stay fixed in the document while scrolling", () => {
  assert.deepEqual(measureDocumentRoute(rectsAt(620), 620), layout);
  const before = documentPlacement(layout, 200, 1400, 900);
  const after = documentPlacement(layout, 620, 1400, 900);
  assert.equal(after[0], before[0]);
  assert.equal(after[1] - before[1], 420);
});

test("each snap pose reproduces the entire logo in its own square artboard", () => {
  const first = travelCenterline(track, track.travel[0], 240);
  for (let scene = 1; scene < definitions.length; scene++) {
    const settled = travelCenterline(track, track.travel[scene], 240);
    for (let i = 0; i < settled.length; i++) {
      close(
        settled[i],
        first[i].map(
          (value, axis) => value + (layout.frames[scene].center[axis] || 0),
        ),
      );
    }
    assert.ok(
      Math.abs(
        track.sceneRanges[scene].end -
          track.sceneRanges[scene].start -
          track.length,
      ) < 1e-8,
    );
  }
});

test("connections follow SVG entry/exit directions and stay above the paper", () => {
  for (const part of track.parts.filter((part) => part.kind === "connector")) {
    const sceneBefore = track.parts.find(
      (scene) => scene.kind === "scene" && scene.index === part.index,
    );
    const sceneAfter = track.parts.find(
      (scene) => scene.kind === "scene" && scene.index === part.index + 1,
    );
    close(part.points[0], sceneBefore.points.at(-1));
    close(part.points.at(-1), sceneAfter.points[0]);
    const depths = [sceneBefore.points.at(-1)[2], sceneAfter.points[0][2]];
    assert.ok(part.points.every((point) => point[2] > PAPER_DEPTH));
    assert.ok(
      part.points.every(
        (point) =>
          point[2] >= Math.min(...depths) - 1e-9 &&
          point[2] <= Math.max(...depths) + 1e-9,
      ),
    );
    const direction = (a, b) => {
      const vector = b.map((value, axis) => value - a[axis]);
      const length = Math.hypot(...vector);
      return vector.map((value) => value / length);
    };
    const outgoing = direction(
      sceneBefore.points.at(-2),
      sceneBefore.points.at(-1),
    );
    const joinStart = direction(part.points[0], part.points[1]);
    const incoming = direction(sceneAfter.points[0], sceneAfter.points[1]);
    const joinEnd = direction(part.points.at(-2), part.points.at(-1));
    assert.ok(
      outgoing.reduce((dot, value, axis) => dot + value * joinStart[axis], 0) >
        0.97,
    );
    assert.ok(
      incoming.reduce((dot, value, axis) => dot + value * joinEnd[axis], 0) >
        0.97,
    );
    // The final eighth of the approach should already face the next shape,
    // rather than concentrating a right-angle turn at the join itself.
    const approach = direction(part.points.at(-17), part.points.at(-1));
    assert.ok(
      incoming.reduce((dot, value, axis) => dot + value * approach[axis], 0) >
        Math.cos(Math.PI / 12),
    );
  }
});

test("a single fixed-length ribbon can traverse all repeated logos and their joins", () => {
  const ribbon = createRibbon();
  ribbon.configureRoute(track);
  const entrance = ribbon.configureEntrance({ edgeX: -3.5 });
  for (let i = 0; i <= 60; i++) {
    ribbon.update(entrance + ((track.travel.at(-1) - entrance) * i) / 60);
    assert.ok(ribbon.position.every(Number.isFinite));
    for (let j = 0; j < ribbon.normal.length; j += 3)
      assert.ok(
        Math.abs(Math.hypot(...ribbon.normal.slice(j, j + 3)) - 1) < 1e-5,
      );
  }
});

test("backward-facing entrances get a broad turn instead of a pinched U-turn", () => {
  const rotated = {
    ...logo,
    points: logo.points.map(([x, y, z]) => [-y, x, z]),
  };
  const route = compileSceneRoute(layout, [logo, rotated]);
  const join = route.parts.find((part) => part.kind === "connector").points;
  let radius = Infinity;
  for (let i = 1; i < join.length - 1; i++) {
    const ab = join[i].map((value, axis) => value - join[i - 1][axis]);
    const ac = join[i + 1].map((value, axis) => value - join[i - 1][axis]);
    const bc = join[i + 1].map((value, axis) => value - join[i][axis]);
    const cross = Math.abs(ab[0] * ac[1] - ab[1] * ac[0]);
    if (cross > 1e-12)
      radius = Math.min(
        radius,
        (Math.hypot(...ab) * Math.hypot(...ac) * Math.hypot(...bc)) /
          (2 * cross),
      );
  }
  assert.ok(radius > 0.1, `Approach radius ${radius} is too tight`);
  const incoming = rotated.points[1].map(
    (value, axis) => value - rotated.points[0][axis],
  );
  const approach = join.at(-1).map((value, axis) => value - join.at(-2)[axis]);
  const alignment =
    incoming.reduce((dot, value, axis) => dot + value * approach[axis], 0) /
    (Math.hypot(...incoming) * Math.hypot(...approach));
  assert.ok(alignment > 0.99);
});

test("portrait and landscape SVG samples blend continuously with viewport width", () => {
  const vertical = {
    points: [
      [0, -0.5, 0],
      [0, 0.5, 0],
    ],
    width: 0.05,
    length: 1,
  };
  const horizontal = {
    points: [
      [-0.5, 0, 0],
      [0.5, 0, 0],
    ],
    width: 0.15,
    length: 1,
  };
  assert.equal(responsivePathMix(375), 0);
  assert.equal(responsivePathMix(1200), 1);
  assert.equal(responsivePathMix(768), 0.5);
  assert.deepEqual(blendPaths(vertical, horizontal, 0.5).points, [
    [-0.25, -0.25, 0],
    [0.25, 0.25, 0],
  ]);
  assert.ok(Math.abs(blendPaths(vertical, horizontal, 0.5).width - 0.1) < 1e-9);
  const blended = compileSceneRoute(
    {
      frames: [
        { center: [0, 0], scale: 1 },
        { center: [0, -4], scale: 1 },
      ],
    },
    [vertical, blendPaths(vertical, horizontal, 0.5)],
  );
  assert.ok(
    Math.abs(blended.sceneRanges[1].end - blended.sceneRanges[1].start - 1) <
      1e-9,
  );
});

test("portrait SVGs remain centred and retain their proportions in a square artboard", () => {
  const box = [10, 20, 218, 320];
  close(normalizeSvgPoint({ x: 119, y: 180 }, box), [0, 0, -0.025]);
  close(normalizeSvgPoint({ x: 10, y: 20 }, box), [-109 / 320, 0.5, -0.025]);
  close(normalizeSvgPoint({ x: 228, y: 340 }, box), [109 / 320, -0.5, -0.025]);
});

test("ribbon width reaches each authored pose smoothly without changing centreline length", () => {
  const narrow = { ...logo, width: RIBBON_WIDTH / 4 };
  const fitted = compileSceneRoute(layout, [logo, narrow, logo, narrow]);
  for (let i = 0; i < fitted.sceneRanges.length; i++) {
    const range = fitted.sceneRanges[i];
    assert.ok(
      Math.abs(
        fitted.widthAt(range.start) - (i % 2 ? RIBBON_WIDTH / 4 : RIBBON_WIDTH),
      ) < 1e-9,
    );
  }
  for (let i = 0; i <= 100; i++) {
    const width = fitted.widthAt((fitted.totalLength * i) / 100);
    assert.ok(width >= RIBBON_WIDTH / 4 && width <= RIBBON_WIDTH);
  }
  const strip = createRibbon();
  strip.configureRoute({
    length: 1,
    sample: (distance) => [distance, 0, 0.1],
    widthAt: (distance) => (distance <= 0 ? RIBBON_WIDTH : RIBBON_WIDTH / 4),
  });
  const spans = () =>
    [0, 1, 2].map((axis) => {
      const values = strip.position.filter((_, i) => i % 3 === axis);
      return Math.max(...values) - Math.min(...values);
    });
  strip.update(0);
  const wide = spans();
  strip.update(1);
  const thin = spans();
  assert.ok(Math.abs(thin[1] / wide[1] - 0.25) < 1e-6);
  assert.ok(Math.abs(thin[2] / wide[2] - 0.25) < 1e-6);
  // The cap extension shrinks with width; the actual material remains length 1.
  assert.ok(Math.abs(thin[0] - thin[1] - 1) < 1e-6);
  assert.ok(strip.normal.every(Number.isFinite));
});

test("the debug SVG uses exactly the same perspective projection as the GL route", () => {
  const width = 1400,
    height = 900,
    distance = 1000,
    scroll = 650;
  const camera = new Camera(null, {
    near: 0.1,
    far: 3000,
    aspect: width / height,
    fov: (2 * Math.atan(height / (2 * distance)) * 180) / Math.PI,
  });
  camera.position.z = distance;
  camera.updateMatrixWorld();
  for (const point of [points[0], points[200], [0, -4, -0.5]]) {
    const placement = documentPlacement(layout, scroll, width, height);
    const world = new Vec3(
      ...point.map((value, axis) => value * layout.scale + placement[axis]),
    );
    camera.project(world);
    close(projectRoutePoint(point, layout, scroll, width, height, distance), [
      ((world.x + 1) * width) / 2,
      ((1 - world.y) * height) / 2,
    ]);
  }
});

test("the fixed-length strip continues beyond the final SVG without clamping", () => {
  const base = createMonogramTrack();
  const first = travelCenterline(base, 1),
    later = travelCenterline(base, 5);
  assert.ok(Math.abs(first[0][1] - later[0][1] - 4 * base.length) < 1e-9);
});
