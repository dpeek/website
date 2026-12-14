# dpeek.com

- Use Bun for setup and scripts. Run `bun run orumai:setup` for a frozen install and `bun run oru verify` to check and build locally. The tests use Node's built-in test runner.
- Keep pages and assets under `public/`. Edit the ribbon source in `public/ribbon/`. Regenerate `public/vendor/ogl/` with `bun run vendor` when the pinned library changes.
- Start UI checks with `bun run oru browser guide`. In a managed session, use `bun run oru browser snapshot -i` on the open site and leave cleanup to the runner. For local desktop tools, use `bun run oru desktop guide`.
- `bun run preview` serves a local build. `bun run deploy` publishes to dpeek.com through Void on Cloudflare. Keep the separate Pigment route intact. See [deployment](README.md#deployment).
