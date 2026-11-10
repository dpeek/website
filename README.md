# dpeek.com

A personal website made with HTML and CSS, hosted on Cloudflare Workers Static Assets.
The browser has no JavaScript or runtime dependencies. Wrangler is the only direct
development dependency; there is no build step or generated site to maintain.

## Local development

Use Node.js 22.12 or newer (a current LTS release is recommended).

```sh
npm ci
npm run dev
```

Open <http://127.0.0.1:8787>. Wrangler serves `public/` with live reload and
Cloudflare’s asset routing. Stop it with Ctrl-C.

```sh
npm run check
```

This validates deployment configuration with a Wrangler dry run; it does not deploy
or constitute a browser/accessibility test.

## Files and layout

- `public/index.html` — semantic home page; starter copy adapted from the existing site.
- `public/styles.css` — base typography, colors, layout, and responsive rules.
- `public/assets/monogram.png` — supplied DP monogram, used unchanged in the header and favicon.
- `public/assets/paper-grain.svg` — repeating procedural grain shared by the paper surface and background.
- `public/404.html` — real not-found page, rather than a client-side router fallback.
- `wrangler.jsonc` — static directory and Cloudflare configuration.

The content shell is centered and capped at `64rem`. Paragraphs use a shorter
`62ch` reading measure. Content gutters scale smoothly from `1.25rem` to `3rem`,
and the outer paper margin from `0.5rem` to `2.5rem`, using viewport-based
`clamp()` values. Header padding, heading sizes, and section spacing are fluid
too. A `40rem` breakpoint increases body type and splits the project list.

The page sits on a warm paper surface above a slightly darker background. Its
grain comes from a small, tiled SVG turbulence filter, with no raster texture or
JavaScript. Adjust `--color-paper`, `--color-background`, and `.page-surface`'s
`box-shadow` in the stylesheet; the SVG's `feFuncA` slope controls grain strength.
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
scroll animation squares its top corners as it reaches the viewport edge. The
bottom corners shrink with the remaining gap to the viewport sides, becoming
square when the mobile background reaches full width and staying at `4px` on
larger screens. A separate CSS
scroll timeline expands a decorative background layer over the first `3rem` of
scrolling after it sticks, alongside its shadow. A fluid `clamp()` sets the final
width: edge to edge on small screens, tapering smoothly to `102%` of the paper
width on larger screens, with no width breakpoint. The logo, text, and navigation
retain their original size and alignment; only the background grows.
Horizontal overflow is clipped at the root
to accommodate classic scrollbars. Reduced-motion preferences disable the
expansion. Browsers without scroll-driven animation support keep the sticky
header without the expansion or shadow. Anchor navigation reserves space above
sections for the header.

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

```sh
npx wrangler login
npm run deploy
```

Deploys the static files to a Worker named `dpeek` in the selected Cloudflare
account. Review that name before the first deployment if the account already
contains a Worker with that name. Connect `dpeek.com` as a custom domain in
Cloudflare when the replacement is ready; this scaffold does not change the live
site or configure DNS.

With Workers Builds, use `npm ci` to install dependencies, no build command, and
`npm run deploy` as the deploy command.

## Growing the site

Add ordinary HTML pages and assets inside `public/`; no routing abstraction is
required. Cloudflare serves HTML pages with its standard asset routing.

Wrangler was chosen over Void/Vite for this first static version to keep tooling
small. Cloudflare bindings can be added later by introducing a Worker entry point
and configuring its bindings in `wrangler.jsonc`. The HTML/CSS can stay as it is.

The GL layer is deliberately deferred. A later, optional browser module can mount
a transparent canvas above the content without taking over its rendering or
layout. Keep the document usable without graphics support, allow pointer events
through decorative graphics, and respect reduced-motion preferences when that
layer is introduced. No renderer, empty canvas, or scroll code is loaded now.

References: [existing site](https://dpeek.com/),
[Cloudflare Static Assets](https://developers.cloudflare.com/workers/static-assets/),
[Void](https://void.cloud/guide/).
