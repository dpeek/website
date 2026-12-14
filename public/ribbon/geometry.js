import { createTrackFrames } from "./frames.js";

// One continuous centerline assembled from the supplied 34 × 35 SVG strokes.
// The lower-left loop is traversed backwards to connect the D to the P.
export const MONOGRAM_SEGMENTS = [
  [
    [3.6, 2.5],
    [12.1005, 2.5],
    [15.6, 7.99976],
    [15.6, 12.5],
  ],
  [
    [15.6, 12.5],
    [15.6, 17.0002],
    [14.1, 22.5],
    [7.6, 22.5],
  ],
  [
    [7.6, 22.5],
    [4.68292, 22.5],
    [2.6, 20.0001],
    [2.6, 17.5],
  ],
  [
    [2.6, 17.5],
    [2.6, 14.9999],
    [4.68292, 12.5],
    [7.6, 12.5],
  ],
  [
    [7.6, 12.5],
    [24.6, 12.5],
  ],
  [
    [24.6, 12.5],
    [28.1005, 12.5],
    [30.6, 15.4999],
    [30.6, 18.5],
  ],
  [
    [30.6, 18.5],
    [30.6, 21.5001],
    [28.1005, 24.5],
    [24.6, 24.5],
  ],
  [
    [24.6, 24.5],
    [23.1, 24.5],
  ],
  // A 3.5-unit quarter-circle leaves a small visible inner radius beyond the
  // ribbon's 2.5-unit half-width, rather than folding the inner edge onto itself.
  [
    [23.1, 24.5],
    [21.167003, 24.5],
    [19.6, 26.067003],
    [19.6, 28],
  ],
  [
    [19.6, 28],
    [19.6, 32.5],
  ],
];

const mix = (a, b, t) => a + (b - a) * t;
export const PAPER_DEPTH = -0.18;
export const RIBBON_WIDTH = 5 / 35;
export const clamp = (value, min = 0, max = 1) =>
  Math.max(min, Math.min(max, value));
const unit = (v) => {
  const length = Math.hypot(...v) || 1;
  return v.map((value) => value / length);
};
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function pointOnSegment(points, t) {
  if (points.length === 2)
    return points[0].map((v, axis) => mix(v, points[1][axis], t));
  const u = 1 - t;
  return [0, 1].map(
    (axis) =>
      u ** 3 * points[0][axis] +
      3 * u ** 2 * t * points[1][axis] +
      3 * u * t ** 2 * points[2][axis] +
      t ** 3 * points[3][axis],
  );
}

export function sampleMonogram(steps = 240) {
  const samples = [];
  const distances = [];
  const segmentEnds = [];
  let length = 0;
  for (const segment of MONOGRAM_SEGMENTS) {
    for (let i = samples.length ? 1 : 0; i <= 48; i++) {
      const point = pointOnSegment(segment, i / 48);
      const previous = samples.at(-1);
      if (previous)
        length += Math.hypot(point[0] - previous[0], point[1] - previous[1]);
      samples.push(point);
      distances.push(length);
    }
    segmentEnds.push(length);
  }
  // Keep the D in front through its bottom. Descend over the 180-degree
  // counterclockwise left turn, ending at the horizontal join into the P.
  const riseEnd = segmentEnds[0];
  const descentStart = segmentEnds[1];
  const descentEnd = segmentEnds[3];
  const frontDepth = 0.09;
  const backDepth = -0.025;
  const entranceDepth = -0.002;
  function depthAt(distance) {
    if (distance < riseEnd) {
      const t = distance / riseEnd;
      return mix(entranceDepth, frontDepth, t * t * (3 - 2 * t));
    }
    if (distance <= descentStart) return frontDepth;
    if (distance >= descentEnd) return backDepth;
    const t = (distance - descentStart) / (descentEnd - descentStart);
    // Constant depth change per unit of curve length, with short eased joins
    // so the raised D and flat P don't acquire a crease at either end.
    const ease = 0.12;
    const ramp =
      t < ease
        ? (t * t) / (2 * ease * (1 - ease))
        : t > 1 - ease
          ? 1 - (1 - t) ** 2 / (2 * ease * (1 - ease))
          : (t - ease / 2) / (1 - ease);
    return mix(frontDepth, backDepth, ramp);
  }
  let cursor = 1;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const distance = (i / steps) * length;
    while (cursor < distances.length - 1 && distances[cursor] < distance)
      cursor++;
    const t =
      (distance - distances[cursor - 1]) /
      (distances[cursor] - distances[cursor - 1] || 1);
    const x = mix(samples[cursor - 1][0], samples[cursor][0], t);
    const y = mix(samples[cursor - 1][1], samples[cursor][1], t);
    const z = depthAt(distance);
    return [(x - 17) / 35, (17.5 - y) / 35, z];
  });
  return { points, length: length / 35 };
}

export function measureTrack(points) {
  const distances = [0];
  for (let i = 1; i < points.length; i++) {
    distances.push(
      distances[i - 1] +
        Math.hypot(
          ...points[i].map((value, axis) => value - points[i - 1][axis]),
        ),
    );
  }
  const length = distances.at(-1);
  function sample(distance) {
    if (distance >= length) return [...points.at(-1)];
    if (distance <= 0) return [...points[0]];
    let low = 0;
    let high = distances.length - 1;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if (distances[mid] < distance) low = mid;
      else high = mid;
    }
    const t = (distance - distances[low]) / (distances[high] - distances[low]);
    return points[low].map((value, axis) => mix(value, points[high][axis], t));
  }

  return { length, sample, distances };
}

// Parameterize the fixed XYZ track by arc length, then extend the P's stalk
// vertically. A ribbon is a sliding window of constant length on this track.
export function createMonogramTrack(steps = 960) {
  const { points } = sampleMonogram(steps);
  const track = measureTrack(points);
  const end = points.at(-1);
  return {
    length: track.length,
    sample: (distance) =>
      distance >= track.length
        ? [end[0], end[1] - (distance - track.length), end[2]]
        : track.sample(distance),
  };
}

// Negative arc lengths feed into the D: leftward behind the paper, around
// its left edge with a gentle upward rise, then rightward across its front.
export function createEntranceTrack(
  track,
  { edgeX, paperDepth = PAPER_DEPTH, rise = 0.18 },
) {
  const start = track.sample(0);
  const radius = start[2] - paperDepth;
  const frontLength = start[0] - edgeX;
  if (radius <= 0 || frontLength <= 0)
    throw new RangeError(
      "Entrance must start to the left and behind the logo.",
    );
  const rearY = start[1] - rise;
  const turn = measureTrack(
    Array.from({ length: 129 }, (_, i) => {
      const t = i / 128;
      const angle = t * Math.PI;
      return [
        edgeX - Math.sin(angle) * radius,
        rearY + rise * t * t * (3 - 2 * t),
        paperDepth - Math.cos(angle) * radius,
      ];
    }),
  );
  const turnLength = turn.length;
  const entryStart = -(frontLength + turnLength + track.length + 0.12);

  function sample(distance) {
    if (distance >= 0) return track.sample(distance);
    if (distance >= -frontLength)
      return [start[0] + distance, start[1], start[2]];
    if (distance >= -frontLength - turnLength) {
      return turn.sample(distance + frontLength + turnLength);
    }
    return [
      edgeX + (-frontLength - turnLength - distance),
      rearY,
      paperDepth - radius,
    ];
  }

  return { length: track.length, entryStart, sample };
}

export function createRearFeedTrack(track) {
  const start = track.sample(0),
    next = track.sample(track.length * 0.001);
  const tangent = unit(next.map((value, axis) => value - start[axis]));
  return {
    length: track.length,
    entryStart: -track.length * 1.05,
    sample: (distance) =>
      distance >= 0
        ? track.sample(distance)
        : start.map((value, axis) => value + tangent[axis] * distance),
  };
}

export function travelCenterline(track, progress, steps = 240, span = 1) {
  const offset =
    clamp(progress, (track.entryStart ?? 0) / track.length, Infinity) *
    track.length;
  return Array.from({ length: steps + 1 }, (_, i) =>
    track.sample(offset + (i / steps) * track.length * span),
  );
}

export function createRibbon(steps = 240) {
  const logoTrack = createMonogramTrack(Math.max(960, steps * 4));
  let routeTrack = logoTrack;
  let track = logoTrack;
  let span = 1;
  let widthAt = createTrackFrames(track, { flatUntil: Infinity });
  function updateFrames() {
    const first = routeTrack.sceneRanges?.[0];
    widthAt = createTrackFrames(track, {
      end: (routeTrack.totalLength ?? track.length) + track.length,
      flatUntil:
        first?.frameMode === "transport" ? 0 : (first?.end ?? Infinity),
      upright: first?.frameMode === "transport",
      guides: routeTrack.frameGuides,
    });
  }
  const halfWidth = RIBBON_WIDTH / 2;
  const halfDepth = 0.55 / 35;
  const bevel = 0.009;
  const section = [];
  for (let quadrant = 0; quadrant < 4; quadrant++) {
    const angle = (quadrant * Math.PI) / 2;
    const cx =
      Math.cos(angle + Math.PI / 4) > 0
        ? halfWidth - bevel
        : -halfWidth + bevel;
    const cz =
      Math.sin(angle + Math.PI / 4) > 0
        ? halfDepth - bevel
        : -halfDepth + bevel;
    for (let i = 0; i < 4; i++) {
      const a = angle + ((i / 3) * Math.PI) / 2;
      section.push({
        x: cx + Math.cos(a) * bevel,
        z: cz + Math.sin(a) * bevel,
        nx: Math.cos(a),
        nz: Math.sin(a),
      });
    }
  }
  const rings = [];
  const capSteps = 6;
  for (let i = 0; i < capSteps; i++)
    rings.push({ s: 0, cap: -Math.cos(((i / capSteps) * Math.PI) / 2) });
  for (let i = 0; i <= steps; i++) rings.push({ s: i / steps, cap: 0 });
  for (let i = 1; i <= capSteps; i++)
    rings.push({ s: 1, cap: Math.sin(((i / capSteps) * Math.PI) / 2) });
  const count = rings.length * section.length;
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const index = new Uint16Array((rings.length - 1) * section.length * 6);
  let offset = 0;
  for (let ring = 0; ring < rings.length; ring++) {
    for (let j = 0; j < section.length; j++) {
      const vertex = ring * section.length + j;
      uv[vertex * 2] = rings[ring].s;
      uv[vertex * 2 + 1] = j / section.length;
      if (ring === rings.length - 1) continue;
      const next = ring * section.length + ((j + 1) % section.length);
      index.set(
        [
          vertex,
          next,
          vertex + section.length,
          next,
          next + section.length,
          vertex + section.length,
        ],
        offset,
      );
      offset += 6;
    }
  }

  function update(progress) {
    const offset =
      clamp(progress, (track.entryStart ?? 0) / track.length, Infinity) *
      track.length;
    span = routeTrack.spanAt?.(offset) ?? 1;
    const centers = travelCenterline(track, progress, steps, span);
    const capScale = 1 - (routeTrack.closureAt?.(offset) ?? 0);
    // A pose uses one cross-section throughout the strip. Width and thickness
    // ease together between authored shapes, keeping caps and bevels in proportion.
    const widthScale =
      (routeTrack.widthAt?.(offset) ?? RIBBON_WIDTH) / RIBBON_WIDTH;
    for (let r = 0; r < rings.length; r++) {
      const { s } = rings[r];
      const cap = rings[r].cap * capScale;
      const i = Math.round(s * steps);
      const previous = centers[Math.max(0, i - 1)];
      const next = centers[Math.min(steps, i + 1)];
      const tangent = unit(next.map((value, axis) => value - previous[axis]));
      const width = widthAt(offset + s * track.length * span, tangent);
      const face = unit(cross(tangent, width));
      const taper = Math.sqrt(Math.max(0, 1 - cap * cap));
      for (let j = 0; j < section.length; j++) {
        const vertex = (r * section.length + j) * 3;
        const edge = section[j];
        const x = edge.x * widthScale;
        const z = edge.z * widthScale;
        // Sweep the outline through a semicircle in the ribbon plane, keeping
        // depth constant. Flat-face normals stay flat; only the edge turns.
        const n = unit(
          width.map(
            (value, axis) =>
              value * edge.nx * taper +
              tangent[axis] * cap * Math.abs(edge.nx) +
              face[axis] * edge.nz,
          ),
        );
        for (let axis = 0; axis < 3; axis++) {
          position[vertex + axis] =
            centers[i][axis] +
            tangent[axis] * cap * Math.abs(x) +
            width[axis] * x * taper +
            face[axis] * z;
          normal[vertex + axis] = n[axis];
        }
      }
    }
  }

  update(0);
  function configureRoute(documentTrack) {
    routeTrack = documentTrack;
    track = routeTrack;
    updateFrames();
    return routeTrack.travel;
  }
  function configureEntrance(options) {
    track = options.rearFeed
      ? createRearFeedTrack(routeTrack)
      : createEntranceTrack(routeTrack, options);
    updateFrames();
    return track.entryStart / track.length;
  }
  return {
    position,
    normal,
    uv,
    index,
    update,
    configureEntrance,
    configureRoute,
    get length() {
      return routeTrack.length;
    },
    get end() {
      return routeTrack.sample(routeTrack.length);
    },
    get track() {
      return track;
    },
    get span() {
      return span;
    },
  };
}
