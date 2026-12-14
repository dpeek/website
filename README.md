# dpeek.com

The website is plain HTML, CSS and JavaScript under `public/`. The optional
scroll-driven ribbon uses OGL. Void builds the site with Vite and deploys
directly to the `dpeek-site` Cloudflare Worker.

## Local development

Use Bun 1.4.4 or later and Node.js 24.22+ on the 24.x line or 26.12+.

```sh
bun run orumai:setup
bun run dev
```

Open <http://127.0.0.1:8787> or the URL printed by Vite. Stop it with Ctrl-C.

```sh
bun run oru commands --json
bun run oru verify
bun run preview
```

Verification checks formatting, types for the configuration and server code,
lint and the Node test suite. It then builds the app and starts a temporary
local Worker to check public files, clean URLs, redirects, the 404 page and
video seeking. The last command above serves the build locally for inspection.

Use `bun run oru format` for maintained JavaScript, TypeScript and project
configuration. The authored HTML, CSS and artwork and the vendored OGL source
are outside the formatter's scope. Use `bun run oru browser guide` to test
the site in a local or runner-managed browser.

## Files and layout

- `public/index.html` — semantic home page; starter copy adapted from the existing site.
- `public/styles.css` — base typography, colors, layout, and responsive rules.
- `public/work.html` — `/work`, a vertical snapping card for each project, without GL.
- `public/work.css` — responsive work cards and continuous project detail layout.
- `public/work/estii.html` — first optional project story at `/work/estii`.
- `public/assets/work/` — locally served project screenshots.
- `public/site-chrome.js` — shared header/footer measurements for continuous pages.
- `public/resume.html` — standalone resume at `/resume`, with content from the existing site.
- `public/resume.css` — responsive reading layout and a separate A4 print layout.
- `public/resume.js` — printer icon action, importing the shared header/footer measurements.
- `public/assets/david-peek.jpg` — locally served portrait from the supplied media URL.
- `public/deck.js` — vertical card navigation, active section links, and measured header/footer clearance.
- `public/deck-position.js` — shared snap-position measurement and continuous scene progress.
- `public/assets/monogram.png` — supplied raster DP monogram.
- `public/favicon.svg`, `public/favicon.ico`, and `public/apple-touch-icon.png` — square browser and home-screen icons derived from the DP mark.
- `public/assets/social-card.jpg` — shared 1200 × 630 Open Graph image.
- `public/blog.html`, `public/blog/`, and `public/blog.css` — the existing blog index and articles in the site's reading layout.
- `public/assets/paper-grain.svg` — repeating procedural grain shared by the paper surface and background.
- `public/assets/dp-source.svg` — the supplied original SVG, preserved as the geometry reference.
- `public/assets/monogram-rest.svg` — portable SVG fallback using those curves and simpler gradients.
- `public/assets/ribbon-logo-path.svg` — editable DP SVG centerline.
- `public/assets/ribbon-bulb-path.svg` — retained bulb experiment; not used by the active cards.
- `public/assets/ribbon-loop-path.svg` — retained generated-frame experiment.
- `scripts/generate-loop.mjs` — frame dimensions, rotation, scale, width and depth controls.
- `public/ribbon/depth.js` — authored SVG depth stops and smooth interpolation.
- `public/ribbon/paths.js` — cached SVG sampling and responsive path interpolation.
- `public/ribbon/geometry.js` — depth profile, ribbon cross-section, and travel along the track.
- `public/ribbon/document-route.js` — document anchors, pose fitting, and tangent connectors.
- `public/ribbon/swoosh.js` — shared spiral around the paper, positioned from each heading.
- `public/ribbon/route-debug.js` — projected SVG guides and anchor markers.
- `public/ribbon/ribbon.js` — optional OGL renderer, shaders, and scroll integration.
- `public/vendor/ogl/` — the pinned OGL source modules required by the renderer.
- `public/404.html` — real not-found page, rather than a client-side router fallback.
- `void.config.ts` — static directory and Cloudflare configuration.

The content shell is centered and capped at `64rem`. Paragraphs use a shorter
`62ch` reading measure. Content gutters scale smoothly from `1.25rem` to `3rem`,
and the outer paper margin from `0.5rem` to `2.5rem`, using viewport-based
`clamp()` values. Header padding, heading sizes, and section spacing are fluid
too. A `48rem` breakpoint puts the copy and ribbon anchor side by side.

Four vertical cards introduce David, describe how he works, show Estii and
OpenSurf side by side, and invite contact. The document uses native `scroll-snap-type: y mandatory`;
there is no nested carousel, wheel interception, or swipe library. Each card fits
the viewport with equal space reserved for the measured header and footer. Long
copy scrolls within its card and becomes keyboard-focusable when it overflows.
The last card's snap position reveals the footer without a separate final scroll.
The header links to Work and Resume. Up/Down and
Home/End navigate cards when the main region itself has keyboard focus. Native
links and scrolling still work without JavaScript. A normal-flow end marker
provides a final snap target for the footer reveal; the sticky footer itself
keeps its existing position beneath the paper.

The page sits on a warm paper surface above a slightly darker background. Its
grain comes from a small, tiled SVG turbulence filter, with no raster texture or
JavaScript. Adjust `--color-paper`, `--color-background`, and `.page-surface`'s
`box-shadow` in the stylesheet; the SVG's `feFuncA` slope controls grain strength.
The header's top edge and the bottom of the document fade to their solid colours
so they meet Safari's background extensions without a grain seam.
Both surfaces have a masked `1px` gradient rim: bright at the top right, shading
gently toward the bottom left. `--surface-edge` controls that embossing effect,
and `--surface-radius` sets the shared `4px` corners. The header's rim starts
invisible and fades in as its background expands, without affecting the content
layout or showing a crease before content scrolls underneath.

The header and main content share that paper wrapper. The footer follows it in
document order, with `position: sticky` at the bottom of the viewport and a lower
stacking level. As the paper scrolls away, it reveals the footer on the background.
The footer reserves its own natural height, so no JavaScript or fixed-height
spacer is needed. Keyboard focus returns it to normal flow so covered links can
be scrolled into view.

The header sticks to the top of the viewport within the paper surface. A CSS
scroll animation squares its top corners as it reaches the viewport edge. Over
the next `3rem` of scrolling, the background expands, the lower corner radii grow
from zero to match the overhang on each side, and a subtle gradient fades in
along the bottom edge. A fluid `clamp()` takes the background edge to edge on
small screens and tapers to a `1%` overhang per side on larger screens. The logo,
text, and navigation keep their original size and alignment. Horizontal overflow
is clipped at the root to accommodate classic scrollbars. Reduced-motion
preferences disable the expansion. Anchor navigation reserves space above
sections for the sticky header.

## Fonts

[Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) headings pair with
[DM Sans](https://fonts.google.com/specimen/DM+Sans) body copy and navigation.
Both are variable WOFF2 fonts downloaded from Google Fonts and self-hosted in
`public/assets/fonts/`, alongside their SIL Open Font License files. These are
the upright Latin subsets; additional scripts or true italics need their own
font files if introduced later.

Space Grotesk covers weights 500–700 and DM Sans covers 400–700. DM Sans optical
sizing is automatic. Both pages preload the fonts, and `font-display: swap` keeps text
readable while they load. No Google Fonts requests happen in the visitor's
browser. Change `--font-heading`, `--font-body`, and the `@font-face` rules at
the top of `public/styles.css` to switch families; there is no font package to install.

## Deployment

[Void deploys directly to Cloudflare](https://void.cloud/integrations/cloudflare)
using the account and custom domain in [void.config.ts](void.config.ts).
Check the signed-in account before publishing. Run `bun run void cloudflare login`
if needed.

```sh
bun run void cloudflare status
bun run oru verify
bun run deploy
```

`bun run deploy` publishes to [dpeek.com](https://dpeek.com). The runner uses
`orumai:verify` and `orumai:deploy` for the same steps. Production uses
`void deploy --platform cloudflare`. The private platform commands are
disabled in [oru.config.ts](oru.config.ts). Keep `.void/` and local
credentials out of Git. Commit `bun.lock` and any changes to `void.lock.json`.

For a local preview, use `bun run build` followed by `bun run preview`.
There is no separate preview Worker. The more specific `/pigment*` route
belongs to Pigment. Check `/pigment/` after publishing and leave that
route in its own repository.

Void routes site requests through the Worker before serving static files.
This includes requests for ordinary pages and assets. The previous deployment
only ran the Worker first for the StreamWolf video. Check Worker usage in
Cloudflare when comparing the two deployments.

Canonical URLs, share images and `sitemap.xml` use `https://dpeek.com`.
`public/_redirects` maps `/projects`, `/about` and `/contact` to their replacements.

## Growing the site

Add HTML and assets inside `public/`. Vite copies these files without
rewriting their contents. Void serves clean page URLs and the custom
`404.html`. The [StreamWolf route](routes/assets/work/streamwolf-netflix.mp4.ts)
uses `media-worker.js` to serve byte ranges for playback and seeking.

## Work pages

`/work` uses the home page’s native vertical snapping, sticky header, paper and
revealed footer, with one card per project. It loads `deck.js` without the optional
ribbon renderer or debugging controls. Work stays active in the header while
moving between cards. Taller cards grow to fit their copy and screenshots, so
all project content scrolls with the page.

Edit the ordinary HTML in `public/work.html` to add or reorder a project. Each
section has `data-card`, a stable ID for fragment links, an accessible heading,
a summary, a description, links and an image.
Only add a story link when the corresponding detail page exists. Other projects
can link straight to their website.

Detail pages live at `public/work/<slug>.html`; Cloudflare serves them at
`/work/<slug>`. `work/estii.html` demonstrates the layout and return link. These
are continuous documents using `site-chrome.js`, rather than snapping decks.
No router, content framework or additional dependency is required.

Initial copy and screenshots for Estii, StreamWolf and OpenSurf came from
<https://dpeek.com/projects>, with the Estii story based on the existing resume.
Verifi Labs copy and its landing-page capture came from <https://verifi-labs.com>.
Everstock copy was informed by the local app’s README and source, and its recipe
gallery was captured from the local development app at `http://localhost:6001/`.
All images are checked in locally; the page does not depend on those servers.

## Ribbon overlay

The intro keeps the original DP monogram and its entrance around the paper. The
remaining three cards use broad, smooth swooshes behind their headings. About has
a shallow bowl, Work a rising sweep, and Contact a soft dip.
`SWOOSH_PROFILES` in `swoosh.js` controls their slope, bow, peak depth and the
position of the nearest point. All retain one continuous left-to-right pass. The strip comes
from behind the paper around the left edge, crosses the foreground, and dives
behind the right edge. It then travels down behind the sheet to the next card’s
left feed, forming a single continuous spiral through the document after the
monogram. On scrolling away from the intro, its P stalk turns smoothly towards
the right edge and descends behind the sheet before feeding the next left turn.
The resting monogram itself is unchanged. The original sticky header, card snapping and footer reveal
remain in place.

The section themes remain rose, teal, blue and plum. Each card defines
`--section-accent`, `--ribbon-start` and `--ribbon-end` in `styles.css`; the GL strip
and its inline SVG fallback share those ribbon colours. Headings and project titles
use the normal black ink. All `.card-copy` content sits at stacking
level 3, above the canvas at 2; the sticky header sits at 5, above both. Text and
links retain their ordinary HTML interaction.

`data-ribbon-pose="swoosh"` selects the procedural route. `swoosh.js` measures each
heading, card and paper boundary at that card’s snap position. The path is fixed
in document coordinates as the user scrolls, with perspective-correct turns at
both edges. Heading resize and internal copy scrolling update the measurements.
The calibration anchors are positioned absolutely and reserve no content space.

The strip has a constant physical width. The middle of the front pass lifts
closer to the camera, making it appear wider; it narrows as it recedes at the
edges. XY position, depth and slope ease at the joins, with no extra front-facing
loops or project-specific detours. Rear connectors remain behind the paper.
Strip length eases between poses to fit the authored composition.

Cross-section orientation is transported continuously along the fixed track in
`frames.js`, with a facing guide at each swoosh’s nearest point. This avoids the
twist caused by recomputing an XY perpendicular near depth-facing tangents;
hidden joins blend the roll between poses. The monogram retains its original
frame. Edge turns have a minimum bend radius instead of shrinking to fit narrow
gutters; the viewport crops the outer arc on small screens. Frame tables rebuild
with the route, and the existing 480-segment mesh is reused during scrolling.

A one-second ease-in/strong ease-out entrance feeds the monogram from behind the
paper around the first left edge. Scrolling takes over immediately, and deep
links skip the entrance. Rendering pauses at rest, when the document is hidden,
or when the deck is well out of view.

One transparent, pointer-transparent canvas renders the strip and its soft shadow.
An invisible rounded GL proxy writes only depth to hide the rear feed, without
capturing or repainting HTML. Camera calibration and the paper proxy live in
`paper.js`. The shadow uses a silhouette mask and two blur passes, composited at
12% opacity onto the paper. Mask targets use half CSS resolution, capped at 0.5
million pixels each; the drawing buffer is capped at 3 million pixels and DPR 1.75.
Adjust shadow settings in `shadow.js`. This is authored path travel, not a cloth
simulation.

### Authoring and debugging

The **Guides** button appears on the local development site. It toggles the
guides without changing layout or animation. Teal squares and dots
mark the document anchors, teal paths show resting poses, and purple dashed paths
show the entrance and connections, including concealed sections. The projected
SVG uses the same camera as the GL ribbon. Guides are excluded from pointer input
and their path projection pauses while hidden.

The original DP curve is retained in `assets/ribbon-logo-path.svg`. SVG-backed poses remain available for
experiments: `data-ribbon-path` selects a source, with optional
`data-ribbon-path-vertical` and `data-ribbon-path-horizontal` variants that blend
between 640px and 896px. A single continuous `#ribbon-path` is sampled and cached
with native SVG APIs. Rectangular viewBoxes are centred without stretching; the
path’s numeric `stroke-width` controls ribbon width. The default fit preserves a
shared length. `data-ribbon-fit="artboard"` instead retains authored scale while
the strip changes length to fit, and `data-ribbon-closed="true"` closes its caps at
rest. Coordinates must be directly in the viewBox, without transforms.

An SVG may supply ordered JSON colour stops in `<metadata id="ribbon-colors">`,
using `{ "at": 0, "color": "#9fd3ed" }` entries from 0 to 1. Similarly,
`<metadata id="ribbon-depth">` accepts `{ "at": 0, "z": 90 }` entries: positions
are fractions of planar arc length and Z uses SVG units. Equal depths hold a
plane; differing depths ease between stops. `data-depth="dp"` selects the original
monogram profile. Distinct palettes compile into the shader once, and connections
blend adjacent end colours without extra colour buffers, textures or render passes.

The earlier bulb and loop-frame sources are retained as experiments. Regenerate
the latter with `bun run generate:loop`; `scripts/generate-loop.mjs` exposes width,
height, radius, stroke, scale, rotation and front/back depth flags. For example:

```sh
bun run generate:loop --width 480 --height 400 --radius 75 --stroke 56 --scale 0.9 --rotation 20
```

Without JavaScript or WebGL, after context loss, or with reduced motion, the
monogram and themed SVG folds remain visible. Motion preference changes are
handled while the page is open. The renderer tries WebGL 2, then WebGL 1.

OGL `1.0.11` is pinned in `package.json`. Its 19 required source modules are
committed under `public/vendor/ogl/` with the Unlicense, so the browser makes no
CDN requests for OGL. After updating OGL, regenerate and
commit these files with:

```sh
bun run vendor
```

Geometry and browser-boundary fallback checks use Node's built-in test runner:

```sh
bun run test
```

These check curve continuity, crossing depth, valid mesh data, normals, flat end
faces, constant
length, travel along the fixed track, the straight exit, reversal, the entrance's
depth and upward edge wrap, valid entrance frames, perspective alignment with the
DOM paper, fixed document anchoring, complete repeated SVG poses, tangent connectors,
responsive path interpolation, debug projection, continued travel beyond the logo, card progress across unequal heights, footer clamping, reduced motion,
and unavailable WebGL.
Visually check the entrance and resting, intermediate, and fully exited poses on
desktop/mobile when changing the curves.

References: [existing site](https://dpeek.com/),
[Cloudflare Static Assets](https://developers.cloudflare.com/workers/static-assets/),
[Void](https://void.cloud/guide/).
