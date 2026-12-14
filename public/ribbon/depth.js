// Authored Z values use the SVG's units; arc-length positions run from 0 to 1.
export function parsePathDepth(source, size) {
  if (!source?.trim()) return null;
  const stops = JSON.parse(source);
  if (
    !Array.isArray(stops) ||
    stops.length < 2 ||
    stops[0]?.at !== 0 ||
    stops.at(-1)?.at !== 1 ||
    !stops.every(
      (stop, i) =>
        Number.isFinite(stop?.at) &&
        Number.isFinite(stop.z) &&
        stop.at >= 0 &&
        stop.at <= 1 &&
        (!i || stop.at > stops[i - 1].at),
    )
  ) {
    throw new Error("Ribbon depth needs ordered finite stops from 0 to 1.");
  }
  return stops.map(({ at, z }) => ({ at, z: z / size }));
}

export function samplePathDepth(stops, position) {
  if (position <= 0) return stops[0].z;
  for (let i = 1; i < stops.length; i++) {
    if (position <= stops[i].at) {
      const previous = stops[i - 1];
      const t = (position - previous.at) / (stops[i].at - previous.at);
      return previous.z + (stops[i].z - previous.z) * t * t * (3 - 2 * t);
    }
  }
  return stops.at(-1).z;
}
