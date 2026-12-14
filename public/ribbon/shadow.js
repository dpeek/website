import { PAPER_DEPTH } from "./geometry.js";
import { paperVertex } from "./paper.js";

const maskVertex = /* glsl */ `
  attribute vec3 position;
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  uniform float uPaperDepth;
  uniform float uPaperViewZ;
  uniform float uCameraDistance;
  varying float vHeight;
  void main() {
    vHeight = position.z - uPaperDepth;
    // A light near the viewer, above and to the right, avoids an exaggerated
    // sideways separation as perspective shifts the deeper paper plane.
    vec3 source = (modelViewMatrix * vec4(position, 1.0)).xyz;
    vec2 light = vec2(0.17, 0.25) * uCameraDistance;
    vec2 projected = light + (source.xy - light) * (uPaperViewZ / source.z);
    gl_Position = projectionMatrix * vec4(projected, uPaperViewZ, 1.0);
  }
`;

const maskFragment = /* glsl */ `
  precision highp float;
  varying float vHeight;
  void main() {
    if (vHeight <= 0.0) discard;
    // Fade where the ribbon crosses the paper plane during its entrance.
    float coverage = smoothstep(0.0, 0.025, vHeight);
    gl_FragColor = vec4(vec3(coverage), 1.0);
  }
`;

const blurVertex = /* glsl */ `
  attribute vec3 position;
  varying vec2 vUv;
  void main() {
    vUv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position, 1.0);
  }
`;

const blurFragment = /* glsl */ `
  precision highp float;
  uniform sampler2D uTexture;
  uniform vec2 uDirection;
  varying vec2 vUv;
  void main() {
    float value = texture2D(uTexture, vUv).r * 0.227027;
    value += texture2D(uTexture, vUv + uDirection * 1.384615).r * 0.316216;
    value += texture2D(uTexture, vUv - uDirection * 1.384615).r * 0.316216;
    value += texture2D(uTexture, vUv + uDirection * 3.230769).r * 0.070270;
    value += texture2D(uTexture, vUv - uDirection * 3.230769).r * 0.070270;
    gl_FragColor = vec4(vec3(value), 1.0);
  }
`;

const surfaceFragment = /* glsl */ `
  precision highp float;
  uniform vec2 uSize;
  uniform float uRadius;
  uniform sampler2D uShadow;
  uniform vec2 uResolution;
  varying vec2 vLocal;
  void main() {
    vec2 q = abs(vLocal * uSize) - uSize * 0.5 + uRadius;
    float edge = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uRadius;
    if (edge > 0.0) discard;
    float shadow = texture2D(uShadow, gl_FragCoord.xy / uResolution).r;
    gl_FragColor = vec4(0.0, 0.0, 0.0, shadow * 0.12);
  }
`;

export function createRibbonShadow({
  gl,
  renderer,
  Geometry,
  Program,
  Mesh,
  RenderTarget,
  ribbonGeometry,
  paper,
}) {
  const targets = [0, 1].map(
    () => new RenderTarget(gl, { width: 1, height: 1, depth: false }),
  );
  const maskProgram = new Program(gl, {
    vertex: maskVertex,
    fragment: maskFragment,
    cullFace: null,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uPaperDepth: { value: PAPER_DEPTH },
      uPaperViewZ: { value: -1 },
      uCameraDistance: { value: 1 },
    },
  });
  const mask = new Mesh(gl, {
    geometry: ribbonGeometry,
    program: maskProgram,
    frustumCulled: false,
  });
  const blurGeometry = new Geometry(gl, {
    position: {
      size: 3,
      data: new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]),
    },
  });
  const blurProgram = new Program(gl, {
    vertex: blurVertex,
    fragment: blurFragment,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTexture: { value: targets[0].texture },
      uDirection: { value: [0, 0] },
    },
  });
  const blur = new Mesh(gl, {
    geometry: blurGeometry,
    program: blurProgram,
    frustumCulled: false,
  });
  // This pass is clipped to the paper and drawn before the ribbon; skipping
  // depth testing also avoids precision conflicts with the coplanar proxy.
  const surfaceProgram = new Program(gl, {
    vertex: paperVertex,
    fragment: surfaceFragment,
    cullFace: null,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uSize: paper.program.uniforms.uSize,
      uRadius: paper.program.uniforms.uRadius,
      uShadow: { value: targets[0].texture },
      uResolution: { value: [1, 1] },
    },
  });
  // Preserve coverage when compositing onto the transparent canvas.
  surfaceProgram.setBlendFunc(
    gl.SRC_ALPHA,
    gl.ONE_MINUS_SRC_ALPHA,
    gl.ONE,
    gl.ONE_MINUS_SRC_ALPHA,
  );
  const surface = new Mesh(gl, {
    geometry: paper.geometry,
    program: surfaceProgram,
    frustumCulled: false,
  });
  const programs = [maskProgram, blurProgram, surfaceProgram];
  for (const program of programs) {
    if (!gl.getProgramParameter(program.program, gl.LINK_STATUS))
      throw new Error("Ribbon shadow shader did not link.");
  }
  let viewportWidth = 1;
  let viewportHeight = 1;
  let softness = 1;

  return {
    resize(width, height, ribbonWidth) {
      viewportWidth = width;
      viewportHeight = height;
      softness = ribbonWidth * 0.009;
      // Half CSS resolution is enough for a soft mask; cap each target at 0.5MP.
      const density = Math.min(0.5, Math.sqrt(500_000 / (width * height)));
      for (const target of targets) {
        target.setSize(
          Math.max(1, Math.round(width * density)),
          Math.max(1, Math.round(height * density)),
        );
        renderer.bindFramebuffer(target);
        if (
          gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE
        ) {
          throw new Error("Ribbon shadow framebuffer is unavailable.");
        }
      }
      renderer.bindFramebuffer();
      surfaceProgram.uniforms.uResolution.value = [
        gl.canvas.width,
        gl.canvas.height,
      ];
    },
    renderMask(mesh, camera) {
      mask.position.copy(mesh.position);
      mask.scale.copy(mesh.scale);
      maskProgram.uniforms.uPaperViewZ.value =
        PAPER_DEPTH * mesh.scale.z - camera.position.z;
      maskProgram.uniforms.uCameraDistance.value = camera.position.z;
      renderer.render({ scene: mask, camera, target: targets[0], clear: true });
      blurProgram.uniforms.uTexture.value = targets[0].texture;
      blurProgram.uniforms.uDirection.value = [softness / viewportWidth, 0];
      renderer.render({ scene: blur, target: targets[1], clear: true });
      blurProgram.uniforms.uTexture.value = targets[1].texture;
      blurProgram.uniforms.uDirection.value = [0, softness / viewportHeight];
      renderer.render({ scene: blur, target: targets[0], clear: true });
    },
    renderSurface(camera) {
      surface.position.copy(paper.position);
      surface.scale.copy(paper.scale);
      renderer.render({ scene: surface, camera, clear: false });
    },
    remove() {
      blurGeometry.remove();
      for (const program of programs) program.remove();
      for (const target of targets) {
        for (const texture of target.textures)
          gl.deleteTexture(texture.texture);
        gl.deleteFramebuffer(target.buffer);
      }
    },
  };
}
