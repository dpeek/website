import test from "node:test";
import assert from "node:assert/strict";
import {
  MONOGRAM_SEGMENTS,
  PAPER_DEPTH,
  createRibbon,
  sampleMonogram,
  createMonogramTrack,
  createEntranceTrack,
  travelCenterline,
} from "../public/ribbon/geometry.js";

test("the SVG strokes form one continuous path with the supplied endpoints", () => {
  assert.deepEqual(MONOGRAM_SEGMENTS[0][0], [3.6, 2.5]);
  assert.deepEqual(MONOGRAM_SEGMENTS.at(-1).at(-1), [19.6, 32.5]);
  for (let i = 1; i < MONOGRAM_SEGMENTS.length; i++) {
    assert.deepEqual(MONOGRAM_SEGMENTS[i][0], MONOGRAM_SEGMENTS[i - 1].at(-1));
  }
  const { points } = sampleMonogram();
  // The supplied D passes in front of the horizontal stroke at (15.6, 12.5).
  const crossing = points.filter(
    ([x, y]) => Math.hypot(x * 35 + 17 - 15.6, 17.5 - y * 35 - 12.5) < 0.6,
  );
  assert.ok(
    Math.max(...crossing.map((p) => p[2])) -
      Math.min(...crossing.map((p) => p[2])) >
      0.06,
  );
});

test("all scroll poses have finite vertices, unit normals, and valid triangles", () => {
  const ribbon = createRibbon();
  const vertexCount = ribbon.position.length / 3;
  assert.equal(ribbon.normal.length, ribbon.position.length);
  assert.equal(ribbon.uv.length, vertexCount * 2);
  assert.equal(ribbon.index.length % 3, 0);
  assert.ok(ribbon.index.every((value) => value < vertexCount));
  for (let step = 0; step <= 40; step++) {
    ribbon.update(step / 40);
    assert.ok(ribbon.position.every(Number.isFinite));
    for (let i = 0; i < ribbon.normal.length; i += 3) {
      const magnitude = Math.hypot(
        ribbon.normal[i],
        ribbon.normal[i + 1],
        ribbon.normal[i + 2],
      );
      assert.ok(Math.abs(magnitude - 1) < 0.00001);
    }
  }
});

test("D stays in front through its bottom, then descends over the 180-degree turn into P", () => {
  const { points } = sampleMonogram(4800);
  const nearest = (x, y, from, to) => {
    let result = from;
    const distance = (i) =>
      Math.hypot(points[i][0] * 35 + 17 - x, 17.5 - points[i][1] * 35 - y);
    for (let i = from + 1; i <= to; i++)
      if (distance(i) < distance(result)) result = i;
    return result;
  };
  const midpoint = nearest(15.6, 12.5, 0, 2000);
  const bottom = nearest(7.6, 22.5, midpoint, 2200);
  const flatJoin = nearest(7.6, 12.5, bottom, 3000);
  const high = points[bottom][2];
  const low = points[flatJoin][2];
  assert.ok(Math.abs(high - 0.09) < 1e-5);
  assert.ok(Math.abs(low + 0.025) < 1e-5);
  assert.ok(
    points.slice(midpoint + 1, bottom).every((point) => point[2] === 0.09),
  );
  const leftTurn = nearest(2.6, 17.5, bottom, flatJoin);
  assert.ok(Math.abs(points[leftTurn][2] - (high + low) / 2) < 1e-4);
  for (const t of [0.25, 0.5, 0.75]) {
    const z = points[Math.round(bottom + (flatJoin - bottom) * t)][2];
    assert.ok(Math.abs((high - z) / (high - low) - t) < 0.04);
  }
  for (let i = bottom + 1; i <= flatJoin; i++)
    assert.ok(points[i][2] <= points[i - 1][2] + 1e-8);
  assert.ok(points.slice(flatJoin + 1).every((point) => point[2] === -0.025));
});

test("travelling down the stalk increases vertical reach, and reversing restores the monogram", () => {
  const ribbon = createRibbon();
  const rest = ribbon.position.slice();
  const height = (positions) => {
    const y = positions.filter((_, i) => i % 3 === 1);
    return Math.max(...y) - Math.min(...y);
  };
  ribbon.update(1);
  assert.ok(height(ribbon.position) > height(rest) * 2);
  ribbon.update(0);
  assert.deepEqual(ribbon.position, rest);
});

test("the trailing end follows the same fixed curve previously occupied by the ribbon", () => {
  const track = createMonogramTrack();
  const initial = travelCenterline(track, 0, 100);
  for (const fraction of [0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
    const tail = travelCenterline(track, fraction, 100)[0];
    const expected = initial[Math.round(fraction * 100)];
    assert.ok(
      Math.hypot(...tail.map((value, axis) => value - expected[axis])) < 1e-12,
    );
  }
});

test("material points advance along the track, rather than reshaping or recentering it", () => {
  const track = createMonogramTrack();
  const before = travelCenterline(track, 0.2, 100);
  const after = travelCenterline(track, 0.45, 100);
  // A point 25% behind takes the previous point's exact XYZ position after
  // advancing another 25% of the ribbon length, including at the crossing.
  for (let i = 0; i <= 75; i++) {
    assert.ok(
      Math.hypot(...after[i].map((v, axis) => v - before[i + 25][axis])) <
        1e-12,
    );
  }
});

test("after leaving the logo, the whole ribbon lies on the P stalk’s straight extension", () => {
  const track = createMonogramTrack();
  const end = track.sample(track.length);
  const straight = travelCenterline(track, 1, 100);
  for (let i = 0; i < straight.length; i++) {
    assert.equal(straight[i][0], end[0]);
    assert.equal(straight[i][2], end[2]);
    assert.ok(
      Math.abs(straight[i][1] - (end[1] - (i / 100) * track.length)) < 1e-12,
    );
  }
});

test("the sliding window preserves ribbon length throughout the curved track and straight exit", () => {
  const track = createMonogramTrack();
  for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
    const points = travelCenterline(track, progress, 960);
    const length = points
      .slice(1)
      .reduce(
        (sum, point, i) =>
          sum +
          Math.hypot(...point.map((value, axis) => value - points[i][axis])),
        0,
      );
    assert.ok(Math.abs(length - track.length) < 0.002);
  }
});

test("rounded ends have flat front and back faces instead of domed tips", () => {
  const ribbon = createRibbon();
  ribbon.update(1); // The straight exit gives us a common face plane in XYZ.
  const z = ribbon.position.filter((_, i) => i % 3 === 2);
  for (const plane of [Math.min(...z), Math.max(...z)]) {
    for (const end of [0, 1]) {
      let flatArea = 0;
      for (let i = 0; i < ribbon.index.length; i += 3) {
        const vertices = Array.from(ribbon.index.subarray(i, i + 3));
        if (!vertices.every((vertex) => ribbon.uv[vertex * 2] === end))
          continue;
        const points = vertices.map((vertex) =>
          Array.from(ribbon.position.subarray(vertex * 3, vertex * 3 + 3)),
        );
        if (!points.every((point) => Math.abs(point[2] - plane) < 1e-7))
          continue;
        const [a, b, c] = points;
        flatArea +=
          Math.abs(
            (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
          ) / 2;
      }
      assert.ok(
        flatArea > 0.003,
        `End ${end} has no flat face on plane ${plane}`,
      );
    }
  }
});

test("the entrance starts horizontally behind the paper then rises around its left edge", () => {
  const track = createEntranceTrack(createMonogramTrack(), { edgeX: -3.5 });
  const startProgress = track.entryStart / track.length;
  const initial = travelCenterline(track, startProgress);
  assert.ok(
    initial.every((point) => point[0] > -3.5 && point[2] < PAPER_DEPTH),
  );
  assert.ok(initial.every((point) => point[1] === initial[0][1]));
  const feed = Array.from({ length: 1001 }, (_, i) =>
    track.sample(track.entryStart * (1 - i / 1000)),
  );
  assert.ok(feed.some((point) => point[0] < -3.6 && point[2] < PAPER_DEPTH));
  assert.ok(feed.some((point) => point[0] < -3.6 && point[2] > PAPER_DEPTH));
  assert.ok(Math.abs(feed.at(-1)[1] - initial[0][1] - 0.18) < 1e-12);
  assert.ok(feed.every((point, i) => !i || point[1] >= feed[i - 1][1] - 1e-12));
  // The upward turn is measured in XYZ, keeping the material length constant.
  for (const progress of [-1.2, -0.7, -0.1]) {
    const points = travelCenterline(track, progress, 1920);
    const length = points
      .slice(1)
      .reduce(
        (sum, point, i) =>
          sum +
          Math.hypot(...point.map((value, axis) => value - points[i][axis])),
        0,
      );
    assert.ok(Math.abs(length - track.length) < 0.002);
  }
});

test("the entrance joins the original logo and scroll track without changing their geometry", () => {
  const original = createRibbon();
  const arriving = createRibbon();
  arriving.configureEntrance({ edgeX: -3.5 });
  for (const progress of [0, 0.2, 0.7, 1]) {
    original.update(progress);
    arriving.update(progress);
    assert.deepEqual(arriving.position, original.position);
    assert.deepEqual(arriving.normal, original.normal);
  }
});

test("the 3D edge turn keeps valid ribbon frames while passing through a Z-facing tangent", () => {
  const ribbon = createRibbon();
  const start = ribbon.configureEntrance({ edgeX: -3.5 });
  for (let i = 0; i <= 40; i++) {
    ribbon.update(start * (1 - i / 40));
    assert.ok(ribbon.position.every(Number.isFinite));
    for (let j = 0; j < ribbon.normal.length; j += 3) {
      assert.ok(
        Math.abs(
          Math.hypot(
            ribbon.normal[j],
            ribbon.normal[j + 1],
            ribbon.normal[j + 2],
          ) - 1,
        ) < 1e-5,
      );
    }
  }
});
