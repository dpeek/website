import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const entry = new URL("../public/ribbon/ribbon.js", import.meta.url).href;

function runBrowserBoundary(code) {
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", code],
    {
      encoding: "utf8",
      timeout: 5000,
    },
  );
  assert.equal(result.status, 0, result.stderr || result.error?.message);
}

test("reduced motion leaves the static SVG fallback alone and never creates a GPU canvas", () => {
  runBrowserBoundary(`
    import assert from 'node:assert/strict';
    let canvases = 0;
    globalThis.matchMedia = () => ({ matches: true, addEventListener() {} });
    globalThis.document = {
      documentElement: { dataset: {} },
      querySelector: () => ({}),
      createElement() { canvases++; throw new Error('Unexpected canvas'); },
    };
    await import(${JSON.stringify(entry)});
    assert.equal(canvases, 0);
  `);
});

test("unavailable WebGL exits before hiding the SVG or attaching a canvas", () => {
  runBrowserBoundary(`
    import assert from 'node:assert/strict';
    let finish;
    const checked = new Promise(resolve => { finish = resolve; });
    const contexts = [];
    let attached = 0;
    let hidden = false;
    globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
    globalThis.document = {
      documentElement: { dataset: { ribbonStartup: 'pending' } },
      querySelector: () => ({
        append() { attached++; },
        classList: { add() { hidden = true; } },
      }),
      createElement: () => ({ getContext(kind) {
        contexts.push(kind);
        if (contexts.length === 2) finish();
        return null;
      } }),
    };
    await import(${JSON.stringify(entry)});
    await checked;
    assert.deepEqual(contexts, ['webgl2', 'webgl']);
    assert.equal(attached, 0);
    assert.equal(hidden, false);
    assert.equal(document.documentElement.dataset.ribbonStartup, undefined);
  `);
});
