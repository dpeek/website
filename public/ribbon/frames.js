const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (v) => {
  const length = Math.hypot(...v) || 1;
  return v.map((value) => value / length);
};
const perpendicular = (width, tangent) =>
  unit(width.map((value, i) => value - tangent[i] * dot(width, tangent)));
const paperWidth = (tangent) => unit([-tangent[1], tangent[0], 0]);

// Apply the smallest rotation taking one tangent to another. Unlike deriving
// width from XY independently at each ring, this remains continuous through Z.
function transport(width, from, to) {
  const axis = cross(from, to),
    cosine = Math.max(-1, Math.min(1, dot(from, to)));
  if (cosine < -0.999999) return perpendicular(width, to);
  const turn = cross(axis, width),
    correction = cross(axis, turn);
  return perpendicular(
    width.map((value, i) => value + turn[i] + correction[i] / (1 + cosine)),
    to,
  );
}

// Frames belong to the fixed track, not the moving strip window. This prevents
// the material rolling differently as its head/tail crosses the same bend.
export function createTrackFrames(
  track,
  { end = track.length, flatUntil = 0, upright = false, guides = [] } = {},
) {
  const epsilon = track.length / 8192;
  const tangentAt = (distance) => {
    const before = track.sample(distance - epsilon),
      after = track.sample(distance + epsilon);
    return unit(after.map((value, i) => value - before[i]));
  };
  const seed = (distance) => {
    const tangent = tangentAt(distance);
    return {
      distance,
      tangent,
      width: upright ? perpendicular([0, 1, 0], tangent) : paperWidth(tangent),
    };
  };
  function build(start, finish) {
    const count = Math.min(
      16384,
      Math.max(
        256,
        Math.ceil((Math.abs(finish - start) / track.length) * 1024),
      ),
    );
    const frames = [seed(start)];
    for (let i = 1; i <= count; i++) {
      const distance = start + ((finish - start) * i) / count;
      const tangent = tangentAt(distance),
        previous = frames.at(-1);
      frames.push({
        distance,
        tangent,
        width: transport(previous.width, previous.tangent, tangent),
      });
    }
    return finish < start ? frames.reverse() : frames;
  }
  const rear = track.entryStart < 0 ? build(0, track.entryStart) : null;
  const forward = Number.isFinite(flatUntil) ? build(flatUntil, end) : null;
  const rawAt = (distance, tangent) => {
    if (distance >= 0 && distance <= flatUntil && !upright)
      return paperWidth(tangent);
    const frames = distance < 0 ? rear : forward;
    if (!frames) return paperWidth(tangent);
    let low = 0,
      high = frames.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (frames[middle].distance < distance) low = middle;
      else high = middle;
    }
    const a = frames[low],
      b = frames[high];
    const t = Math.max(
      0,
      Math.min(1, (distance - a.distance) / (b.distance - a.distance || 1)),
    );
    const wa = transport(a.width, a.tangent, tangent),
      wb = transport(b.width, b.tangent, tangent);
    return perpendicular(
      wa.map((value, i) => value + (wb[i] - value) * t),
      tangent,
    );
  };
  // Each front pass faces the page. Carry that roll continuously around its
  // edges, and blend to the next pose only along the concealed connection.
  const rolls = [
    { distance: Number.isFinite(flatUntil) ? flatUntil : 0, angle: 0 },
  ];
  for (const guide of guides) {
    const tangent = tangentAt(guide.at),
      width = rawAt(guide.at, tangent),
      target = paperWidth(tangent);
    let angle = Math.atan2(
      dot(cross(width, target), tangent),
      dot(width, target),
    );
    const previous = rolls.at(-1).angle;
    while (angle - previous > Math.PI) angle -= Math.PI * 2;
    while (angle - previous < -Math.PI) angle += Math.PI * 2;
    rolls.push(
      { distance: guide.start, angle },
      { distance: guide.end, angle },
    );
  }
  return (distance, tangent) => {
    const width = rawAt(distance, tangent);
    if (!guides.length || distance <= flatUntil) return width;
    let angle = rolls.at(-1).angle;
    for (let i = 1; i < rolls.length; i++) {
      if (distance > rolls[i].distance) continue;
      const a = rolls[i - 1],
        b = rolls[i];
      let t = Math.max(
        0,
        Math.min(1, (distance - a.distance) / (b.distance - a.distance || 1)),
      );
      t = t * t * (3 - 2 * t);
      angle = a.angle + (b.angle - a.angle) * t;
      break;
    }
    const turn = cross(tangent, width);
    return width.map(
      (value, i) => value * Math.cos(angle) + turn[i] * Math.sin(angle),
    );
  };
}
