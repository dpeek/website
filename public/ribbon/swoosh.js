import { measureTrack, PAPER_DEPTH, RIBBON_WIDTH } from "./geometry.js";

const ease = (t) => t * t * (3 - 2 * t);
export const SWOOSH_PROFILES = {
  about: { slope: 0.7, bow: -0.42, peak: 0.7, near: 0.36 },
  work: { slope: -1.1, bow: 0.18, peak: 1.15, near: 0.64 },
  notes: { slope: -0.25, bow: -0.8, peak: 0.9, near: 0.42 },
  contact: { slope: 0.5, bow: 0.6, peak: 0.75, near: 0.68 },
};
const cubic = (points, a, b, c, d, steps = 100) => {
  for (let i = points.length ? 1 : 0; i <= steps; i++) {
    const t = i / steps,
      u = 1 - t;
    points.push(
      a.map(
        (value, axis) =>
          u ** 3 * value +
          3 * u * u * t * b[axis] +
          3 * u * t * t * c[axis] +
          t ** 3 * d[axis],
      ),
    );
  }
};

// The same orbit for every card: emerge around the left paper edge, make one
// smooth pass behind the heading, then dive around the right edge. The rear
// connection continues down behind the sheet to the next card's left feed.
export function createSwooshPath({
  anchor,
  frame,
  paper,
  heading,
  card,
  viewport,
  distance,
  routeScale,
  colors,
  variant,
}) {
  const size = anchor.width,
    ratio = size / routeScale;
  const center = [anchor.left + size / 2, anchor.top + anchor.height / 2];
  const profile = SWOOSH_PROFILES[variant] ?? {
    slope: -0.9,
    bow: 0,
    peak: 0.95,
    near: 0.5,
  };
  const front = 0.12 / ratio,
    peak = profile.peak / ratio,
    back = (PAPER_DEPTH - 0.28) / ratio;
  const local = (x, y, z) => [
    ((x - viewport.width / 2) * (1 - (z * size) / distance) -
      (center[0] - viewport.width / 2)) /
      size,
    ((viewport.height / 2 - y) * (1 - (z * size) / distance) -
      (viewport.height / 2 - center[1])) /
      size,
    z,
  ];
  const rise = Math.min(120, Math.max(64, card.height * 0.17));
  const middle = heading.top + heading.height * 0.55;
  const curve = (t) =>
    profile.slope * (ease(t) - 0.5) + profile.bow * Math.sin(Math.PI * t) ** 2;
  const headingT = heading.width
    ? Math.max(
        0.15,
        Math.min(
          0.8,
          (heading.left + heading.width * 0.45 - paper.left) /
            (paper.right - paper.left),
        ),
      )
    : 0.5;
  const yAt = (t) => middle + rise * (curve(t) - curve(headingT));
  const leftY = yAt(0),
    rightY = yAt(1);
  const pitch = rise * 0.18;
  const points = [];
  function edgeTurn(
    target,
    side,
    y0,
    y1,
    z0,
    z1,
    pointAt = local,
    minRadius = size * 0.12,
  ) {
    const x = side === "left" ? paper.left : paper.right;
    const gutter = side === "left" ? paper.left : viewport.width - paper.right;
    // A narrow gutter must not squash the XZ bend into a hairpin. Let the
    // viewport crop the outer arc on phones instead of folding its inner face.
    const radius = Math.max(24, minRadius, Math.min(44, gutter * 0.65));
    const direction = side === "left" ? -1 : 1;
    for (let i = target.length ? 1 : 0; i <= 80; i++) {
      const t = i / 80,
        theta = t * Math.PI;
      const z = (z0 + z1) / 2 + ((z0 - z1) / 2) * Math.cos(theta);
      target.push(
        pointAt(
          x + direction * Math.sin(theta) * radius,
          y0 + (y1 - y0) * ease(t),
          z,
        ),
      );
    }
  }
  const feed = size * 0.55;
  cubic(
    points,
    local(paper.left + feed, leftY + pitch, back),
    local(paper.left + feed * 0.67, leftY + pitch, back),
    local(paper.left + feed * 0.33, leftY + pitch, back),
    local(paper.left, leftY + pitch, back),
  );
  edgeTurn(points, "left", leftY + pitch, leftY, back, front);
  // Constant physical width. Perspective provides the widening in the near
  // part of the swoosh; depth and slope ease to zero at both paper edges.
  for (let i = 1; i <= 320; i++) {
    const t = i / 320;
    const phase = t ** (Math.log(0.5) / Math.log(profile.near));
    const z = front + (peak - front) * Math.sin(Math.PI * phase) ** 2;
    points.push(local(paper.left + (paper.right - paper.left) * t, yAt(t), z));
  }
  edgeTurn(points, "right", rightY, rightY + pitch, front, back);
  const a = points.at(-1);
  cubic(
    points,
    a,
    local(paper.right - feed * 0.33, rightY + pitch, back),
    local(paper.right - feed * 0.67, rightY + pitch, back),
    local(paper.right - feed, rightY + pitch, back),
  );
  const measured = measureTrack(points);
  const samples = Array.from({ length: 961 }, (_, i) =>
    measured.sample((measured.length * i) / 960),
  );
  return {
    points: samples,
    length: measureTrack(samples).length,
    width: (RIBBON_WIDTH * 0.85) / ratio,
    fit: "artboard",
    colors,
    frameMode: "transport",
    connectFrom({ a, b, outgoing, incoming }) {
      const from = [
        (a[0] - frame.center[0]) / ratio,
        (a[1] - frame.center[1]) / ratio,
        a[2] / ratio,
      ];
      const to = [
        (b[0] - frame.center[0]) / ratio,
        (b[1] - frame.center[1]) / ratio,
        b[2] / ratio,
      ];
      const reach = Math.min(
        1.0 / ratio,
        Math.hypot(...to.map((value, axis) => value - from[axis])) * 0.25,
      );
      const join = [];
      let faceAt;
      if (a[2] > PAPER_DEPTH) {
        // Compose the exit against the projected paper edge. Keep its vertical
        // offsets relative to the stalk so it doesn't inherit the next card's Y.
        const factor = distance / (distance - from[2] * size);
        const fromX =
          viewport.width / 2 +
          (center[0] - viewport.width / 2 + from[0] * size) * factor;
        const exitPoint = (x, drop, z) => [
          local(x, 0, z)[0],
          from[1] - drop / size,
          z,
        ];
        const exitDepth = 1.2 / ratio;
        const exitDrop = size * 0.26;
        const rearDrop = size * 0.08;
        const run = (paper.right - fromX) * 0.4;
        const frontHandle = Math.min(reach, 0.19 / ratio);
        cubic(
          join,
          from,
          from.map((value, axis) => value + outgoing[axis] * frontHandle),
          exitPoint(paper.right - run, exitDrop, exitDepth),
          exitPoint(paper.right, exitDrop, exitDepth),
          120,
        );
        // Keep the broad face visible at the closest point, before the wrap rolls it away.
        faceAt = join.length - 1;
        edgeTurn(
          join,
          "right",
          exitDrop,
          rearDrop,
          exitDepth,
          back,
          exitPoint,
          size * 0.3,
        );
        const rearRun = Math.min(
          size * 0.42,
          (paper.right - paper.left) * 0.16,
        );
        const rear = exitPoint(paper.right - rearRun, rearDrop, back);
        join.push(rear);
        cubic(
          join,
          rear,
          exitPoint(paper.right - rearRun * 2, rearDrop, back),
          to.map((value, axis) => value - incoming[axis] * reach),
          to,
          160,
        );
      } else {
        cubic(
          join,
          from,
          from.map((value, axis) => value + outgoing[axis] * reach),
          to.map((value, axis) => value - incoming[axis] * reach),
          to,
          160,
        );
      }
      return {
        points: join.map((point) => [
          point[0] * ratio + frame.center[0],
          point[1] * ratio + frame.center[1],
          point[2] * ratio,
        ]),
        faceAt,
      };
    },
  };
}
