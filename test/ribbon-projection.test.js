import test from "node:test";
import assert from "node:assert/strict";
import { Camera } from "../public/vendor/ogl/core/Camera.js";
import { Vec3 } from "../public/vendor/ogl/math/Vec3.js";
import { createPageProjection } from "../public/ribbon/paper.js";
import { PAPER_DEPTH, createMonogramTrack } from "../public/ribbon/geometry.js";

test("perspective keeps the depth-only paper aligned with its DOM outline", () => {
  for (const [width, height, scale, left] of [
    [375, 812, 176, 10],
    [1487, 826, 256, 167.5],
  ]) {
    const projection = createPageProjection(width, height, scale);
    const camera = new Camera(null, { near: 0.1, far: 3000, ...projection });
    camera.position.z = projection.distance;
    camera.updateMatrixWorld();
    // Include a paper edge scrolled above the viewport and a tall bottom edge.
    for (const [x, y] of [
      [left, -200],
      [width - left, 1800],
      [left + 4, 40],
    ]) {
      const point = new Vec3(
        (x - width / 2) * projection.paperScale,
        (height / 2 - y) * projection.paperScale,
        PAPER_DEPTH * scale,
      );
      camera.project(point);
      assert.ok(Math.abs(((point.x + 1) * width) / 2 - x) < 1e-9);
      assert.ok(Math.abs(((1 - point.y) * height) / 2 - y) < 1e-9);
    }
    const startZ = createMonogramTrack().sample(0)[2];
    const rearZ = 2 * PAPER_DEPTH - startZ;
    const projectWidth = (z) => {
      const point = new Vec3(scale / 2, 0, z * scale);
      camera.project(point);
      return point.x * width;
    };
    const ratio = projectWidth(rearZ) / projectWidth(startZ);
    assert.ok(
      ratio > 0.9 && ratio < 0.94,
      `Unexpected entrance scale: ${ratio}`,
    );
    assert.ok(Math.abs(projectWidth(0) - scale) < 1e-9);
  }
});
