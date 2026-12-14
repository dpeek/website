import { measureTrack, clamp, RIBBON_WIDTH } from "./geometry.js";

const unit = (vector) => {
  const length = Math.hypot(...vector) || 1;
  return vector.map((value) => value / length);
};
const ease = (t) => {
  t = clamp(t);
  return t * t * (3 - 2 * t);
};

// Square artboards remain in document flow. Coordinates are relative to the
// first artboard; the viewport never participates in shaping the route.
export function measureDocumentRoute(rects, scrollTop) {
  const first = rects[0];
  const scale = first.width;
  const origin = {
    x: first.left + first.width / 2,
    y: first.top + first.height / 2 + scrollTop,
  };
  const frames = rects.map((rect) => {
    const centerY = rect.top + rect.height / 2 + scrollTop;
    return {
      center: [
        (rect.left + rect.width / 2 - origin.x) / scale,
        -(centerY - origin.y) / scale,
      ],
      scale: rect.width / scale,
    };
  });
  return { origin, scale, frames };
}

export function documentPlacement(
  route,
  scrollTop,
  viewportWidth,
  viewportHeight,
) {
  return [
    route.origin.x - viewportWidth / 2,
    viewportHeight / 2 - route.origin.y + scrollTop,
    0,
  ];
}

export function compileSceneRoute(layout, definitions) {
  const materialLength = definitions[0].length;
  const points = [];
  const parts = [];
  const ranges = [];
  for (let i = 0; i < definitions.length; i++) {
    const frame = layout.frames[i];
    // Uniform fitting preserves the strip's physical length between poses.
    // Matching-length authored assets fill matching-size artboards exactly.
    // Generated artboard shapes retain their authored scale. Other SVGs keep
    // the original fixed-length fit used by the monogram and bulb.
    const fit =
      definitions[i].fit === "artboard"
        ? 1
        : materialLength / (definitions[i].length * frame.scale);
    const factor = frame.scale * fit;
    const scene = definitions[i].points.map((point) => [
      point[0] * factor + frame.center[0],
      point[1] * factor + frame.center[1],
      point[2] * factor,
    ]);
    if (i) {
      const a = points.at(-1);
      const b = scene[0];
      const outgoing = unit(
        a.map((value, axis) => value - points.at(-2)[axis]),
      );
      const incoming = unit(scene[1].map((value, axis) => value - b[axis]));
      const startIndex = points.length - 1;
      let faceIndex;
      if (definitions[i].connectFrom) {
        const connection = definitions[i].connectFrom({
          a,
          b,
          outgoing,
          incoming,
        });
        points.push(...connection.points.slice(1));
        if (connection.faceAt !== undefined)
          faceIndex = startIndex + connection.faceAt;
      } else {
        const distance = Math.hypot(...b.map((value, axis) => value - a[axis]));
        // Give the strip room to turn before reaching the authored tangent.
        // Short handles concentrated almost the entire turn at the next shape.
        const handle = Math.min(distance * 0.5, materialLength * 0.45);
        const c1 = a.map((value, axis) => value + outgoing[axis] * handle);
        const c2 = b.map((value, axis) => value - incoming[axis] * handle);
        const toward = unit(b.map((value, axis) => value - a[axis]));
        const reversal = Math.max(
          0,
          -incoming.reduce((dot, value, axis) => dot + value * toward[axis], 0),
        );
        // A backward-facing entrance needs lateral room as well as longer
        // tangents. A fifth-degree curve lets the turn bow away from the shape
        // while preserving the authored directions at both ends.
        // Bow away from the incoming tangent, with more room for larger reversals.
        const bow = distance * 0.25 * reversal;
        let side = unit([toward[1], -toward[0], 0]);
        if (
          side.reduce((dot, value, axis) => dot + value * incoming[axis], 0) > 0
        )
          side = side.map((value) => -value);
        const controls = [
          a,
          a.map((value, axis) => value + (outgoing[axis] * handle) / 2),
          c1.map((value, axis) => value + side[axis] * bow),
          c2.map((value, axis) => value + side[axis] * bow),
          b.map((value, axis) => value - (incoming[axis] * handle) / 2),
          b,
        ];
        const coefficients = [1, 5, 10, 10, 5, 1];
        for (let j = 1; j <= 128; j++) {
          const t = j / 128;
          const u = 1 - t;
          const xy = [0, 1].map((axis) =>
            controls.reduce(
              (sum, point, k) =>
                sum +
                coefficients[k] *
                  u ** (controls.length - 1 - k) *
                  t ** k *
                  point[axis],
              0,
            ),
          );
          // Stay between the authored endpoint depths instead of dipping into
          // the paper. Ease the join to preserve the logos' flat end tangents.
          const z = a[2] + (b[2] - a[2]) * ease(t);
          points.push([...xy, z]);
        }
      }
      parts.push({
        kind: "connector",
        index: i - 1,
        startIndex,
        endIndex: points.length - 1,
        faceIndex,
      });
    }
    const startIndex = i ? points.length - 1 : 0;
    points.push(...(i ? scene.slice(1) : scene));
    const range = {
      kind: "scene",
      index: i,
      startIndex,
      endIndex: points.length - 1,
      fit,
      width: (definitions[i].width ?? RIBBON_WIDTH) * factor,
      closed: definitions[i].closed,
      frameMode: definitions[i].frameMode,
    };
    ranges.push(range);
    parts.push(range);
  }
  const measured = measureTrack(points);
  const end = points.at(-1);
  const tangent = unit(end.map((value, axis) => value - points.at(-2)[axis]));
  const frameGuides = [];
  for (const part of parts) {
    part.start = measured.distances[part.startIndex];
    part.end = measured.distances[part.endIndex];
    part.points = points.slice(part.startIndex, part.endIndex + 1);
    if (part.faceIndex !== undefined) {
      const at = measured.distances[part.faceIndex];
      frameGuides.push({ start: at, end: at, at });
    }
    if (part.frameMode === "transport") {
      let nearest = part.startIndex;
      for (let i = part.startIndex + 1; i <= part.endIndex; i++)
        if (points[i][2] > points[nearest][2]) nearest = i;
      part.frameAnchor = measured.distances[nearest];
      frameGuides.push({
        start: part.start,
        end: part.end,
        at: part.frameAnchor,
      });
    }
  }
  function poseValue(distance, value) {
    for (let i = 1; i < ranges.length; i++) {
      if (distance < ranges[i].start) {
        const previous = ranges[i - 1];
        return (
          value(previous) +
          (value(ranges[i]) - value(previous)) *
            ease(
              (distance - previous.start) / (ranges[i].start - previous.start),
            )
        );
      }
    }
    return value(ranges.at(-1));
  }
  return {
    length: materialLength,
    totalLength: measured.length,
    parts,
    sceneRanges: ranges,
    frameGuides,
    travel: ranges.map((range) => range.start / materialLength),
    widthAt(distance) {
      return poseValue(distance, (range) => range.width);
    },
    spanAt(distance) {
      return poseValue(
        distance,
        (range) => (range.end - range.start) / materialLength,
      );
    },
    closureAt(distance) {
      return Math.max(
        0,
        ...ranges
          .filter((range) => range.closed)
          .map(
            (range) =>
              1 -
              ease(Math.abs(distance - range.start) / (materialLength * 0.04)),
          ),
      );
    },
    sample(distance) {
      if (distance <= measured.length) return measured.sample(distance);
      return end.map(
        (value, axis) => value + tangent[axis] * (distance - measured.length),
      );
    },
  };
}
