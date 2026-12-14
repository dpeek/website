// An invisible depth-only copy of the DOM paper. Its rounded outline follows
// the real element every frame; color writes are disabled by the render pass.
export const paperVertex = /* glsl */ `
  attribute vec3 position;
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  varying vec2 vLocal;
  void main() {
    vLocal = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const paperFragment = /* glsl */ `
  precision highp float;
  uniform vec2 uSize;
  uniform float uRadius;
  varying vec2 vLocal;
  void main() {
    vec2 q = abs(vLocal * uSize) - uSize * 0.5 + uRadius;
    float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
    if (edge > 0.0) discard;
    gl_FragColor = vec4(0.0);
  }
`;

export function createPaperGeometry() {
  return {
    position: {
      size: 3,
      data: new Float32Array([
        -0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0,
      ]),
    },
    index: { data: new Uint16Array([0, 1, 2, 0, 2, 3]) },
  };
}
import { PAPER_DEPTH } from "./geometry.js";

// At Z=0 one world unit is one CSS pixel. A camera four ribbon widths away
// gives the rear feed about 8% foreshortening, consistently across screen sizes.
export function createPageProjection(width, height, ribbonWidth) {
  const distance = ribbonWidth * 4;
  return {
    distance,
    fov: (2 * Math.atan(height / (2 * distance)) * 180) / Math.PI,
    aspect: width / height,
    // Unproject the DOM paper onto its deeper plane so its silhouette stays
    // pixel-aligned instead of shrinking toward the viewport's center.
    paperScale: (distance - PAPER_DEPTH * ribbonWidth) / distance,
  };
}
