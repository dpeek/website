// Copy only the OGL module graph used by the ribbon. Committed browser assets
// keep development and deployment buildless; rerun after updating OGL.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = resolve(root, "node_modules/ogl/src");
const destination = resolve(root, "public/vendor/ogl");
const names = [
  "Renderer",
  "Camera",
  "Transform",
  "Geometry",
  "Program",
  "Mesh",
  "RenderTarget",
];
const copied = new Set();

async function copy(module) {
  if (copied.has(module)) return;
  copied.add(module);
  const code = await readFile(module, "utf8");
  const target = resolve(destination, relative(source, module));
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, code);
  for (const match of code.matchAll(/from\s+['"]([.][^'"]+)['"]/g)) {
    await copy(resolve(dirname(module), match[1]));
  }
}

for (const name of names) await copy(resolve(source, `core/${name}.js`));
await writeFile(
  resolve(destination, "index.js"),
  names
    .map((name) => `export { ${name} } from './core/${name}.js';`)
    .join("\n") + "\n",
);
const { version, license } = JSON.parse(
  await readFile(resolve(root, "node_modules/ogl/package.json")),
);
await writeFile(
  resolve(destination, "NOTICE.txt"),
  `OGL ${version}\nAuthor: Nathan Gordon and contributors\nLicense: ${license}\nSource: https://github.com/oframe/ogl\n\nUnmodified source modules copied by scripts/vendor-ogl.mjs.\n`,
);
const readme = await readFile(
  resolve(root, "node_modules/ogl/README.md"),
  "utf8",
);
await writeFile(
  resolve(destination, "UNLICENSE.txt"),
  readme.slice(readme.indexOf("## Unlicense") + "## Unlicense".length).trim() +
    "\n",
);
console.log(`Vendored OGL ${version}: ${copied.size} modules.`);
