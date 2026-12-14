import test from "node:test";
import assert from "node:assert/strict";
import { createSwooshPath, SWOOSH_PROFILES } from "../public/ribbon/swoosh.js";
import { compileSceneRoute } from "../public/ribbon/document-route.js";
import {
  createRibbon,
  createRearFeedTrack,
  travelCenterline,
  sampleMonogram,
  PAPER_DEPTH,
} from "../public/ribbon/geometry.js";

function fixture(width) {
  const mobile = width < 768,
    height = mobile ? 812 : 1028;
  const size = mobile ? 176 : Math.min(272, width * 0.22);
  const margin = Math.max(8, Math.min(40, width * 0.045 - 6.4));
  const paperWidth = Math.min(1152, width - margin * 2);
  const left = (width - paperWidth) / 2,
    right = left + paperWidth;
  const centerX = right - Math.min(48, width * 0.04) - size / 2;
  const anchor = {
    left: centerX - size / 2,
    top: 514 - size / 2,
    width: size,
    height: size,
  };
  return {
    anchor,
    paper: { left, right },
    heading: { top: mobile ? 240 : 300, height: mobile ? 90 : 150 },
    card: { height: height - 248 },
    viewport: { width, height },
    distance: size * 4,
    routeScale: size,
  };
}
function projected(context, point) {
  const { anchor, viewport, distance } = context;
  const factor = distance / (distance - point[2] * anchor.width);
  return [
    viewport.width / 2 +
      (anchor.left +
        anchor.width / 2 -
        viewport.width / 2 +
        point[0] * anchor.width) *
        factor,
    viewport.height / 2 -
      (viewport.height / 2 -
        anchor.top -
        anchor.height / 2 +
        point[1] * anchor.width) *
        factor,
  ];
}
function crossings(points) {
  const result = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    if ((a[2] - PAPER_DEPTH) * (b[2] - PAPER_DEPTH) >= 0) continue;
    const t = (PAPER_DEPTH - a[2]) / (b[2] - a[2]);
    result.push(a.map((value, axis) => value + (b[axis] - value) * t));
  }
  return result;
}
for (const width of [375, 768, 1487]) {
  test(`the spiral emerges left, crosses once and dives right at ${width}px`, () => {
    const context = fixture(width);
    const frames = Array.from({ length: 5 }, (_, i) => ({
      center: [0, -i * 3],
      scale: 1,
    }));
    const definitions = frames.map((frame) =>
      createSwooshPath({ ...context, frame }),
    );
    const shape = definitions[0];
    const changes = crossings(shape.points);
    assert.equal(changes.length, 2);
    assert.ok(projected(context, changes[0])[0] < context.paper.left);
    assert.ok(projected(context, changes[1])[0] > context.paper.right);
    const front = shape.points
      .filter((point) => point[2] >= 0.12 - 1e-8)
      .map((point) => projected(context, point));
    for (let i = 1; i < front.length; i++)
      assert.ok(front[i][0] >= front[i - 1][0] - 0.1);
    const depths = shape.points
      .filter((point) => point[2] >= 0.12 - 1e-8)
      .map((point) => point[2]);
    const magnification = (z) =>
      context.distance / (context.distance - z * context.anchor.width);
    assert.ok(
      magnification(Math.max(...depths)) / magnification(Math.min(...depths)) >
        1.2,
    );
    const route = compileSceneRoute({ frames }, definitions);
    for (const part of route.parts.filter(
      (part) => part.kind === "connector",
    )) {
      assert.ok(part.points.every((point) => point[2] < PAPER_DEPTH));
    }
    const ribbon = createRibbon(480);
    ribbon.configureRoute(route);
    ribbon.configureEntrance({ rearFeed: true });
    for (let i = 0; i <= 30; i++) {
      ribbon.update(-1.05 + ((route.travel.at(-1) + 1.05) * i) / 30);
      assert.ok(ribbon.position.every(Number.isFinite));
      for (let j = 0; j < ribbon.normal.length; j += 3) {
        assert.ok(
          Math.abs(Math.hypot(...ribbon.normal.slice(j, j + 3)) - 1) < 1e-5,
        );
      }
    }
  });
}
test("the same swoosh follows heading position without changing its physical width", () => {
  const context = fixture(1487),
    frame = { center: [0, 0], scale: 1 };
  const first = createSwooshPath({ ...context, frame });
  const moved = createSwooshPath({
    ...context,
    frame,
    heading: { ...context.heading, top: context.heading.top + 100 },
  });
  const middle = (shape) =>
    projected(context, shape.points.filter((point) => point[2] > 0.94)[0]);
  assert.ok(Math.abs(middle(moved)[1] - middle(first)[1] - 100) < 0.5);
  assert.equal(moved.width, first.width);
});
test("the entrance feeds from the back plane and joins the orbit continuously", () => {
  const context = fixture(1487),
    shape = createSwooshPath({
      ...context,
      frame: { center: [0, 0], scale: 1 },
    });
  const route = compileSceneRoute({ frames: [{ center: [0, 0], scale: 1 }] }, [
    shape,
  ]);
  const feed = createRearFeedTrack(route);
  assert.deepEqual(feed.sample(0), route.sample(0));
  assert.deepEqual(
    feed.sample(route.length / 2),
    route.sample(route.length / 2),
  );
  assert.ok(
    travelCenterline(feed, feed.entryStart / feed.length).every(
      (point) => point[2] < PAPER_DEPTH,
    ),
  );
});

test("section profiles have distinct curves and depth, with the same safe edge turns", () => {
  for (const width of [375, 1487]) {
    const context = fixture(width),
      frame = { center: [0, 0], scale: 1 };
    const shapes = Object.keys(SWOOSH_PROFILES).map((variant) =>
      createSwooshPath({ ...context, frame, variant }),
    );
    for (const shape of shapes) {
      const changes = crossings(shape.points);
      assert.equal(changes.length, 2);
      assert.ok(projected(context, changes[0])[0] < context.paper.left);
      assert.ok(projected(context, changes[1])[0] > context.paper.right);
      assert.ok(shape.points.flat().every(Number.isFinite));
    }
    for (let i = 1; i < shapes.length; i++) {
      assert.notDeepEqual(shapes[i].points, shapes[i - 1].points);
      assert.notEqual(
        Math.max(...shapes[i].points.map((p) => p[2])),
        Math.max(...shapes[i - 1].points.map((p) => p[2])),
      );
    }
  }
});

test("the monogram exit swells, wraps outside the right edge, then runs flat behind the paper", () => {
  for (const width of [375, 768, 1487]) {
    const context = fixture(width);
    const frames = [
      { center: [0, 0], scale: 1 },
      { center: [0, -3], scale: 1 },
    ];
    const logo = sampleMonogram(960);
    const swoosh = createSwooshPath({
      ...context,
      frame: frames[1],
      variant: "about",
    });
    const route = compileSceneRoute({ frames }, [logo, swoosh]);
    const intro = route.parts[0];
    assert.deepEqual(intro.points, logo.points);
    const join = route.parts.find((p) => p.kind === "connector");
    const peak = Math.max(...join.points.map((point) => point[2]));
    assert.ok(
      context.distance / (context.distance - peak * context.routeScale) > 1.35,
    );
    const changes = crossings(join.points);
    assert.equal(changes.length, 1);
    const inNextFrame = changes[0].map(
      (v, axis) => v - (frames[1].center[axis] ?? 0),
    );
    assert.ok(
      projected(context, inNextFrame)[0] >
        context.paper.right + context.anchor.width * 0.15,
    );
    const behind = join.points.findIndex(
      (point) => Math.abs(point[2] - swoosh.points[0][2]) < 1e-10,
    );
    const [edge, rear, descent] = join.points.slice(behind, behind + 3);
    assert.ok(edge[0] - rear[0] > 0.25);
    assert.equal(edge[1], rear[1]);
    assert.ok(Math.abs(edge[2] - rear[2]) < 1e-10);
    assert.ok(descent[1] < rear[1]);
    const ribbon = createRibbon(480);
    ribbon.configureRoute(route);
    const { at } = route.frameGuides[0];
    const offset = at - route.length / 2;
    ribbon.update(offset / route.length);
    const ring =
      6 + Math.round(((at - offset) / (route.length * ribbon.span)) * 480);
    assert.ok(
      ribbon.normal[(ring * 16 + 3) * 3 + 2] > 0.98,
      "The closest part should face the camera",
    );
    for (let i = 0; i <= 30; i++) {
      ribbon.update((route.travel[1] * i) / 30);
      assert.ok(ribbon.position.every(Number.isFinite));
    }
  }
});

test("edge turns keep adjacent ribbon frames smooth without folding the strip", () => {
  for (const width of [375, 1487]) {
    const context = fixture(width),
      frame = { center: [0, 0], scale: 1 };
    const shape = createSwooshPath({ ...context, frame, variant: "about" });
    const route = compileSceneRoute({ frames: [frame] }, [shape]);
    const ribbon = createRibbon(480);
    ribbon.configureRoute(route);
    ribbon.update(0);
    let minimumDot = 1;
    // Six cap rings precede the 481 body rings. Compare corresponding normals
    // along the body, not across the intentionally rounded cross-section.
    for (let r = 6; r < 486; r++) {
      for (let j = 0; j < 16; j++) {
        const a = (r * 16 + j) * 3,
          b = a + 48;
        const dot = [0, 1, 2].reduce(
          (sum, axis) =>
            sum + ribbon.normal[a + axis] * ribbon.normal[b + axis],
          0,
        );
        minimumDot = Math.min(minimumDot, dot);
      }
    }
    assert.ok(
      minimumDot > 0.95,
      `${width}px edge frame jumps ${(Math.acos(minimumDot) * 180) / Math.PI} degrees`,
    );
  }
});

test("each swoosh retains its broad front face after travelling through the full deck", () => {
  const context = fixture(1487);
  const variants = ["about", "work", "contact"];
  const frames = Array.from({ length: variants.length + 1 }, (_, i) => ({
    center: [0, -i * 3],
    scale: 1,
  }));
  const definitions = [
    sampleMonogram(960),
    ...variants.map((variant, i) =>
      createSwooshPath({ ...context, frame: frames[i + 1], variant }),
    ),
  ];
  const route = compileSceneRoute({ frames }, definitions),
    ribbon = createRibbon(480);
  ribbon.configureRoute(route);
  for (let i = 1; i < definitions.length; i++) {
    ribbon.update(route.travel[i]);
    const range = route.sceneRanges[i];
    const ring =
      6 +
      Math.round(
        ((range.frameAnchor - range.start) / (range.end - range.start)) * 480,
      );
    // The front face's normal must face the viewer at its nearest point.
    assert.ok(
      ribbon.normal[(ring * 16 + 3) * 3 + 2] > 0.98,
      `Scene ${i} rolled edge-on`,
    );
  }
});
