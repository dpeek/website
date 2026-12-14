import {
  measureTrack,
  sampleMonogram,
  clamp,
  RIBBON_WIDTH,
} from "./geometry.js";
import { parsePathColors } from "./colors.js";
import { parsePathDepth, samplePathDepth } from "./depth.js";

const cache = new Map();
const STEPS = 960;
const depth = sampleMonogram(STEPS).points.map((point) => point[2]);

export function responsivePathMix(width) {
  const t = clamp((width - 640) / 256);
  return t * t * (3 - 2 * t);
}

export function blendPaths(vertical, horizontal, mix) {
  const points = vertical.points.map((point, i) =>
    point.map(
      (value, axis) => value + (horizontal.points[i][axis] - value) * mix,
    ),
  );
  const width =
    (vertical.width ?? RIBBON_WIDTH) +
    ((horizontal.width ?? RIBBON_WIDTH) - (vertical.width ?? RIBBON_WIDTH)) *
      mix;
  return {
    points,
    width,
    fit: vertical.fit,
    closed: vertical.closed && horizontal.closed,
    length: measureTrack(points).length,
  };
}

export function normalizeSvgPoint(point, box, z = -0.025) {
  const size = Math.max(box[2], box[3]);
  return [
    (point.x - box[0] - box[2] / 2) / size,
    -(point.y - box[1] - box[3] / 2) / size,
    z,
  ];
}

async function readSvg(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Cannot load ribbon path: ${url}`);
  const svg = new DOMParser().parseFromString(
    await response.text(),
    "image/svg+xml",
  ).documentElement;
  const box = svg
    .getAttribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  const path = svg.querySelector("#ribbon-path, path");
  if (
    !path ||
    box?.length !== 4 ||
    !box.every(Number.isFinite) ||
    box[2] <= 0 ||
    box[3] <= 0
  ) {
    throw new Error(`Ribbon SVG needs a path and valid viewBox: ${url}`);
  }
  const colors = parsePathColors(
    svg.querySelector("#ribbon-colors")?.textContent,
  );
  const size = Math.max(box[2], box[3]);
  const depths = parsePathDepth(
    svg.querySelector("#ribbon-depth")?.textContent,
    size,
  );
  // Attach briefly for SVG geometry APIs in browsers that require a live tree.
  const source = document.importNode(svg, true);
  source.setAttribute("width", "0");
  source.setAttribute("height", "0");
  source.setAttribute("aria-hidden", "true");
  source.style.cssText =
    "position:absolute;overflow:hidden;pointer-events:none";
  document.body.append(source);
  try {
    const curve = source.querySelector("#ribbon-path, path");
    const length = curve.getTotalLength();
    if (!Number.isFinite(length) || length <= 0)
      throw new Error(`Empty ribbon path: ${url}`);
    const width =
      Number(curve.getAttribute("stroke-width") || RIBBON_WIDTH * size) / size;
    if (!Number.isFinite(width) || width <= 0)
      throw new Error(`Invalid ribbon stroke width: ${url}`);
    const points = Array.from({ length: STEPS + 1 }, (_, i) => {
      const point = curve.getPointAtLength((length * i) / STEPS);
      const z = depths
        ? samplePathDepth(depths, i / STEPS)
        : curve.dataset.depth === "dp"
          ? depth[i]
          : -0.025;
      return normalizeSvgPoint(point, box, z);
    });
    return {
      points,
      width,
      colors,
      fit: curve.dataset.ribbonFit,
      closed: curve.dataset.ribbonClosed === "true",
      length: measureTrack(points).length,
    };
  } finally {
    source.remove();
  }
}

function loadPath(url) {
  if (!cache.has(url)) cache.set(url, readSvg(url));
  return cache.get(url);
}

export function loadScenePaths(scenes) {
  return Promise.all(
    scenes.map(async (scene) => {
      if (scene.dataset.ribbonPose) {
        const style = getComputedStyle(scene);
        const colors = parsePathColors(
          JSON.stringify([
            { at: 0, color: style.getPropertyValue("--ribbon-start").trim() },
            { at: 1, color: style.getPropertyValue("--ribbon-end").trim() },
          ]),
        );
        return { vertical: { colors }, horizontal: { colors } };
      }
      const base = scene.dataset.ribbonPath;
      const [vertical, horizontal] = await Promise.all([
        loadPath(scene.dataset.ribbonPathVertical || base),
        loadPath(scene.dataset.ribbonPathHorizontal || base),
      ]);
      return { vertical, horizontal };
    }),
  );
}
