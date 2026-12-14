// Default DP palette; individual SVGs can supply arc-length colour anchors in
// <metadata id="ribbon-colors">. Connectors blend their neighbouring end colours.
export const PATH_COLORS = [
  { at: 0, color: "#cf0e66", point: "D start / entrance" },
  { at: 0.38, color: "#d4091a", point: "D loop" },
  { at: 0.69, color: "#6e0604", point: "P crossbar" },
  { at: 0.9, color: "#fa6604", point: "P bend" },
  { at: 1, color: "#ff9c06", point: "P tip" },
];

export function parsePathColors(source) {
  if (!source?.trim()) return PATH_COLORS;
  const stops = JSON.parse(source);
  if (
    !Array.isArray(stops) ||
    stops.length < 2 ||
    stops[0]?.at !== 0 ||
    stops.at(-1)?.at !== 1 ||
    !stops.every(
      (stop, i) =>
        Number.isFinite(stop?.at) &&
        stop.at >= 0 &&
        stop.at <= 1 &&
        /^#[0-9a-f]{6}$/i.test(stop.color) &&
        (!i || stop.at > stops[i - 1].at),
    )
  ) {
    throw new Error("Ribbon colours need ordered hex stops from 0 to 1.");
  }
  return stops;
}

const glslFloat = (value) => Number(value).toFixed(6);
const linearColor = (hex) =>
  `vec3(${[1, 3, 5]
    .map((start) =>
      glslFloat((parseInt(hex.slice(start, start + 2), 16) / 255) ** 2.2),
    )
    .join(", ")})`;

function paletteShader(name, colors) {
  return /* glsl */ `
    vec3 ${name}(float distance) {
      ${colors
        .slice(1)
        .map((stop, i) => {
          const previous = colors[i];
          return `if (distance < ${glslFloat(stop.at)}) {
          return mix(${linearColor(previous.color)}, ${linearColor(stop.color)},
            smoothstep(${glslFloat(previous.at)}, ${glslFloat(stop.at)}, distance));
        }`;
        })
        .join("\n")}
      return ${linearColor(colors.at(-1).color)};
    }
  `;
}

// Compile each distinct palette only once. The frame loop changes two scalar
// uniforms; colour regions stay fixed on the actual path through every pose.
export function sceneColorShader(definitions) {
  const palettes = new Map();
  const register = (colors) => {
    colors ??= PATH_COLORS;
    const key = JSON.stringify(colors.map(({ at, color }) => [at, color]));
    if (!palettes.has(key)) {
      const name = `palette${palettes.size}`;
      palettes.set(key, { name, source: paletteShader(name, colors) });
    }
    return palettes.get(key).name;
  };
  const scenes = definitions.map(({ vertical, horizontal }, i) => {
    const a = register(vertical.colors);
    const b = register(horizontal.colors);
    return `vec3 sceneColor${i}(float distance) {
      return ${a === b ? `${a}(distance)` : `mix(${a}(distance), ${b}(distance), uPathMix)`};
    }`;
  });
  return /* glsl */ `
    uniform vec2 uSceneRanges[${definitions.length}];
    uniform float uPathMix;
    ${[...palettes.values()].map((palette) => palette.source).join("\n")}
    ${scenes.join("\n")}
    vec3 trackColor(float distance) {
      ${definitions
        .map(
          (_, i) => `
        if (distance <= uSceneRanges[${i}].y) {
          return sceneColor${i}(clamp((distance - uSceneRanges[${i}].x)
            / (uSceneRanges[${i}].y - uSceneRanges[${i}].x), 0.0, 1.0));
        }
        ${
          i < definitions.length - 1
            ? `if (distance < uSceneRanges[${i + 1}].x) {
          return mix(sceneColor${i}(1.0), sceneColor${i + 1}(0.0),
            smoothstep(uSceneRanges[${i}].y, uSceneRanges[${i + 1}].x, distance));
        }`
            : ""
        }
      `,
        )
        .join("\n")}
      return sceneColor${definitions.length - 1}(1.0);
    }
  `;
}
