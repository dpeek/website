import { clamp, createRibbon, PAPER_DEPTH } from "./geometry.js";
import {
  createPageProjection,
  createPaperGeometry,
  paperVertex,
  paperFragment,
} from "./paper.js";
import { createRibbonShadow } from "./shadow.js";
import { sceneColorShader } from "./colors.js";
import { cardOffsets, locateCard } from "../deck-position.js";
import {
  measureDocumentRoute,
  documentPlacement,
  compileSceneRoute,
} from "./document-route.js";
import { loadScenePaths, blendPaths, responsivePathMix } from "./paths.js";
import { createRouteDebug } from "./route-debug.js";
import { createSwooshPath } from "./swoosh.js";

const stage = document.querySelector("[data-ribbon-anchor]");
const deck = document.querySelector(".card-deck");
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const root = document.documentElement;
let dispose = null;
let loading = false;
const ENTRANCE_DURATION = 1000;

const vertex = /* glsl */ `
  attribute vec3 position;
  attribute vec3 normal;
  attribute vec2 uv;
  uniform mat4 modelViewMatrix;
  uniform mat4 projectionMatrix;
  uniform mat3 normalMatrix;
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying float vAlong;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vPosition = position;
    vAlong = uv.x;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = (definitions) => /* glsl */ `
  precision highp float;
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying float vAlong;
  uniform float uPaperRightPx;
  uniform float uPaperDepth;
  uniform float uTrackOffset;
  uniform float uTrackSpan;
  ${sceneColorShader(definitions)}
  void main() {
    // Keep the concealed feed inside the paper's right edge on narrow pages.
    // The exposed turn around the left edge still uses real depth occlusion.
    if (vAlong * uTrackSpan + uTrackOffset < 0.0
      && vPosition.z < uPaperDepth && gl_FragCoord.x > uPaperRightPx) discard;
    vec3 n = normalize(vNormal);
    vec3 light = normalize(vec3(0.65, 0.95, 1.35));
    vec3 halfVector = normalize(light + vec3(0.0, 0.0, 1.0));
    float diffuse = max(dot(n, light), 0.0);
    float specular = pow(max(dot(n, halfVector), 0.0), 48.0);
    vec3 base = trackColor(vAlong * uTrackSpan + uTrackOffset);
    vec3 lit = base * (0.42 + diffuse * 0.72);
    lit += vec3(1.0, 0.94, 0.86) * specular * 0.30;
    lit += base * pow(1.0 - abs(n.z), 3.0) * 0.08;
    gl_FragColor = vec4(pow(lit, vec3(1.0 / 2.2)), 1.0);
  }
`;

function finishStartup() {
  if (root.dataset.ribbonStartup === "pending")
    delete root.dataset.ribbonStartup;
}

async function activate() {
  if (
    !stage ||
    !deck ||
    motion.matches ||
    root.dataset.ribbonStartup === "fallback" ||
    dispose ||
    loading
  )
    return;
  loading = true;
  let renderer;
  let geometry;
  let program;
  let paperGeometry;
  let paperProgram;
  let shadow;
  let debug;
  let canvas;
  let events;
  let resizeObserver;
  let intersectionObserver;
  let frame = 0;
  let stopped = false;

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    events?.abort();
    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();
    deck.classList.remove("ribbon-active");
    finishStartup();
    delete stage.dataset.ribbonProgress;
    delete stage.dataset.ribbonPhase;
    canvas?.remove();
    debug?.remove();
    if (renderer && !renderer.gl.isContextLost()) {
      shadow?.remove();
      geometry?.remove();
      program?.remove();
      paperGeometry?.remove();
      paperProgram?.remove();
      renderer.gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    dispose = null;
  };

  try {
    // Importing the renderer is the only optional library load on the site.
    const {
      Renderer,
      Camera,
      Transform,
      Geometry,
      Program,
      Mesh,
      RenderTarget,
    } = await import("../vendor/ogl/index.js");
    if (motion.matches || root.dataset.ribbonStartup === "fallback") return;
    canvas = document.createElement("canvas");
    const attributes = {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
      powerPreference: "low-power",
    };
    const context =
      canvas.getContext("webgl2", attributes) ||
      canvas.getContext("webgl", attributes);
    if (!context) return;
    renderer = new Renderer({ canvas, ...attributes, dpr: 1 });
    const gl = renderer.gl;
    gl.clearColor(0, 0, 0, 0);
    canvas.className = "ribbon-layer";
    canvas.setAttribute("aria-hidden", "true");
    canvas.dataset.renderer = renderer.isWebgl2 ? "webgl2" : "webgl";
    canvas.hidden = true;

    const surface = document.querySelector(".page-surface");
    const cards = [...deck.querySelectorAll("[data-card]")];
    const scenes = [stage, ...cards.slice(1)];
    const definitions = await loadScenePaths(scenes);
    if (motion.matches || root.dataset.ribbonStartup === "fallback") {
      cleanup();
      return;
    }

    const ribbon = createRibbon(480);
    geometry = new Geometry(gl, {
      position: { size: 3, data: ribbon.position, usage: gl.DYNAMIC_DRAW },
      normal: { size: 3, data: ribbon.normal, usage: gl.DYNAMIC_DRAW },
      uv: { size: 2, data: ribbon.uv },
      index: { data: ribbon.index },
    });
    program = new Program(gl, {
      vertex,
      fragment: fragment(definitions),
      cullFace: null,
      uniforms: {
        uPaperRightPx: { value: 1 },
        uPaperDepth: { value: PAPER_DEPTH },
        uTrackOffset: { value: 0 },
        uSceneRanges: { value: cards.map(() => [0, 1]) },
        uTrackSpan: { value: 1 },
        uPathMix: { value: 0 },
      },
    });
    if (!gl.getProgramParameter(program.program, gl.LINK_STATUS))
      throw new Error("Ribbon shader did not link.");
    const scene = new Transform();
    const camera = new Camera(gl, { near: 0.1, far: 3000 });
    const mesh = new Mesh(gl, { geometry, program, frustumCulled: false });
    mesh.setParent(scene);
    surface.append(canvas);
    debug = createRouteDebug(surface);
    paperGeometry = new Geometry(gl, createPaperGeometry());
    paperProgram = new Program(gl, {
      vertex: paperVertex,
      fragment: paperFragment,
      cullFace: null,
      uniforms: { uSize: { value: [1, 1] }, uRadius: { value: 4 } },
    });
    if (!gl.getProgramParameter(paperProgram.program, gl.LINK_STATUS))
      throw new Error("Paper shader did not link.");
    const paper = new Mesh(gl, {
      geometry: paperGeometry,
      program: paperProgram,
      frustumCulled: false,
    });
    shadow = createRibbonShadow({
      gl,
      renderer,
      Geometry,
      Program,
      Mesh,
      RenderTarget,
      ribbonGeometry: geometry,
      paper,
    });
    events = new AbortController();
    const { signal } = events;
    let visible = true;
    let width = 0;
    let height = 0;
    let progress = 0;
    let initialized = false;
    let previousTime = 0;
    let previousPose = null;
    let entering =
      scrollY < 2 && (!location.hash || location.hash === "#intro");
    let entranceElapsed = 0;
    let entranceStart = 0;
    let projection;
    let offsets = [];
    let route;

    function cardPosition() {
      return locateCard(scrollY, offsets);
    }

    function scrollProgress() {
      const { index, next, mix } = cardPosition();
      const a = route.travel[index];
      const b = route.travel[next];
      return a + (b - a) * mix;
    }

    function requestRender() {
      if (!frame && !stopped && visible && !document.hidden)
        frame = requestAnimationFrame(render);
    }

    function resize() {
      width = document.documentElement.clientWidth;
      height = innerHeight;
      // Bound the drawing buffer on large/high-density displays.
      renderer.dpr = Math.min(
        devicePixelRatio || 1,
        1.75,
        Math.sqrt(3_000_000 / (width * height)),
      );
      renderer.setSize(width, height);
      const inset =
        parseFloat(
          getComputedStyle(document.documentElement).scrollPaddingBlockStart,
        ) || 0;
      offsets = cardOffsets(cards, scrollY, inset);
      const rect = stage.getBoundingClientRect();
      const cardRects = cards.map((card) => card.getBoundingClientRect());
      // Generated curves share the monogram's scale and use each card's center.
      const sceneRects = [
        rect,
        ...cardRects.slice(1).map((card) => ({
          left: card.left + (card.width - rect.width) / 2,
          top: card.top + (card.height - rect.width) / 2,
          width: rect.width,
          height: rect.width,
        })),
      ];
      route = measureDocumentRoute(sceneRects, scrollY);
      const paperRect = surface.getBoundingClientRect();
      projection = createPageProjection(width, height, rect.width);
      const mix = responsivePathMix(width);
      program.uniforms.uPathMix.value = mix;
      const compiled = compileSceneRoute(
        route,
        definitions.map((definition, index) => {
          if (!scenes[index].dataset.ribbonPose)
            return blendPaths(definition.vertical, definition.horizontal, mix);
          const shift = scrollY - offsets[index];
          const heading = cards[index]
            .querySelector("h1, h2")
            .getBoundingClientRect();
          const anchor = sceneRects[index];
          return createSwooshPath({
            anchor: { ...anchor, top: anchor.top + shift },
            frame: route.frames[index],
            paper: { left: paperRect.left, right: paperRect.right },
            heading: {
              left: heading.left,
              top: heading.top + shift,
              width: heading.width,
              height: heading.height,
            },
            card: cardRects[index],
            viewport: { width, height },
            distance: projection.distance,
            routeScale: route.scale,
            colors: definition.vertical.colors,
            variant: cards[index].id,
          });
        }),
      );
      route.travel = ribbon.configureRoute(compiled);
      program.uniforms.uSceneRanges.value = compiled.sceneRanges.map(
        (range) => [range.start / compiled.length, range.end / compiled.length],
      );
      stage.dataset.ribbonLayout =
        mix === 0 ? "vertical" : mix === 1 ? "horizontal" : "blend";
      camera.position.z = projection.distance;
      camera.perspective({ fov: projection.fov, aspect: projection.aspect });
      const stageX = rect.left + rect.width / 2 - width / 2;
      entranceStart = ribbon.configureEntrance({
        rearFeed: Boolean(stage.dataset.ribbonPose),
        edgeX:
          ((paperRect.left - width / 2) * projection.paperScale - stageX) /
          rect.width,
      });
      debug.update(ribbon.track, compiled.parts);
      previousPose = null;
      if (initialized && !entering) progress = scrollProgress();
      paperProgram.uniforms.uRadius.value =
        parseFloat(getComputedStyle(surface).borderTopLeftRadius) || 0;
      shadow.resize(width, height, rect.width);
      requestRender();
    }

    function render(time) {
      frame = 0;
      if (stopped || document.hidden || !visible) return;
      if (!initialized && root.dataset.ribbonStartup === "fallback") {
        cleanup();
        return;
      }
      try {
        const dt = Math.min(64, time - previousTime || 16);
        previousTime = time;
        let target;
        if (entering) {
          entranceElapsed += dt;
          const t = clamp(entranceElapsed / ENTRANCE_DURATION);
          // Ease in so the edge wrap reads, then settle with a strong ease-out.
          target = entranceStart * (1 - t * t) ** 3;
          progress = target;
          if (t === 1) entering = false;
        } else {
          target = scrollProgress();
          if (!initialized) progress = target;
          else progress += (target - progress) * (1 - Math.exp(-dt / 65));
        }
        if (Math.abs(target - progress) < 0.0001) progress = target;
        initialized = true;
        if (
          previousPose === null ||
          Math.abs(progress - previousPose) > 0.00001
        ) {
          ribbon.update(progress);
          program.uniforms.uTrackOffset.value = progress;
          program.uniforms.uTrackSpan.value = ribbon.span;
          geometry.attributes.position.needsUpdate = true;
          geometry.attributes.normal.needsUpdate = true;
          previousPose = progress;
        }
        // The track belongs to the document. Only the strip's offset changes
        // between cards; never reposition the logo to follow the viewport.
        const scale = route.scale;
        mesh.scale.set(scale, scale, scale);
        mesh.position.set(...documentPlacement(route, scrollY, width, height));
        const paperRect = surface.getBoundingClientRect();
        program.uniforms.uPaperRightPx.value =
          (paperRect.right - 1) * renderer.dpr;
        const paperScale = projection.paperScale;
        paper.scale.set(
          paperRect.width * paperScale,
          paperRect.height * paperScale,
          1,
        );
        paper.position.set(
          (paperRect.left + paperRect.width / 2 - width / 2) * paperScale,
          (height / 2 - paperRect.top - paperRect.height / 2) * paperScale,
          PAPER_DEPTH * scale,
        );
        paperProgram.uniforms.uSize.value = [paperRect.width, paperRect.height];
        gl.colorMask(true, true, true, true);
        shadow.renderMask(mesh, camera);
        renderer.bindFramebuffer();
        renderer.setViewport(width * renderer.dpr, height * renderer.dpr);
        // Clear transparently, write the paper's depth without repainting the
        // HTML, then let the depth buffer hide ribbon sections behind it.
        gl.colorMask(true, true, true, true);
        renderer.setDepthMask(true);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.colorMask(false, false, false, false);
        renderer.render({ scene: paper, camera, clear: false });
        gl.colorMask(true, true, true, true);
        shadow.renderSurface(camera);
        renderer.render({ scene, camera, clear: false });
        if (canvas.hidden) deck.classList.add("ribbon-active");
        canvas.hidden = false;
        finishStartup();
        stage.dataset.ribbonProgress = progress.toFixed(3);
        stage.dataset.ribbonPhase = entering ? "entering" : "scroll";
        debug.render(
          route,
          scrollY,
          width,
          height,
          projection.distance,
          document.querySelector(".site-header").getBoundingClientRect().bottom,
          paperRect.bottom,
        );
        if (entering || progress !== target) requestRender();
      } catch (error) {
        cleanup();
        console.warn(
          "Ribbon unavailable; showing the static SVG fallback.",
          error,
        );
      }
    }

    window.addEventListener(
      "scroll",
      () => {
        // Scrolling takes over immediately, advancing along the same track
        // instead of restarting or jumping directly to the finished logo.
        if (scrollY > 2) entering = false;
        requestRender();
      },
      { passive: true, signal },
    );
    window.addEventListener("resize", resize, { passive: true, signal });
    deck.addEventListener("scroll", resize, {
      capture: true,
      passive: true,
      signal,
    });
    document.addEventListener("visibilitychange", requestRender, { signal });
    window.addEventListener("ribbondebugchange", requestRender, { signal });
    canvas.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        cleanup();
      },
      { signal },
    );
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(deck);
    resizeObserver.observe(stage);
    deck
      .querySelectorAll("h1, h2")
      .forEach((heading) => resizeObserver.observe(heading));
    intersectionObserver = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) {
          cancelAnimationFrame(frame);
          frame = 0;
          canvas.hidden = true;
        } else requestRender();
      },
      { rootMargin: "400px 0px" },
    );
    intersectionObserver.observe(deck);
    dispose = cleanup;
    resize();
    document.fonts.ready.then(() => {
      if (!stopped) resize();
    });
  } catch (error) {
    cleanup();
    console.warn("Ribbon unavailable; showing the static SVG fallback.", error);
  } finally {
    loading = false;
    if (!dispose) finishStartup();
  }
}

motion.addEventListener("change", () => {
  if (motion.matches) dispose?.();
  else activate();
});
activate();
