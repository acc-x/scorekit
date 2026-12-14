# Web typography

Leave `brand.typography` out of a template to use system fonts. The two AX
templates explicitly select `displayFont: "DM Sans"` for headings and
`bodyFont: "Inter"` for body copy. Each role is independent. An unrecognised
value falls back to the device font. Font names from templates never become CSS or URLs.

The [root layout](../../apps/web/src/app/layout.tsx) registers local files with
Next.js. Attach the variables to the document root because the theme resolves
its properties there. Preloading is disabled so a neutral page requests neither
file. The build can still contain both files. This is a typography setting,
not an asset removal or branding switch. The [PDF renderer](PDF-RENDERER.md)
uses its own fonts.

## Sources and redistribution

These unmodified Latin variable WOFF2 files in `apps/web/src/app/fonts/`
are covered by the SIL Open Font License 1.1. Keep the linked notices with
redistributions. Both notices are also served under the site's `/fonts/` path.

| File | Fontsource package | Copyright and licence |
| --- | --- | --- |
| dm-sans-latin-wght-normal.woff2 | [@fontsource-variable/dm-sans 5.3.1](https://www.npmjs.com/package/@fontsource-variable/dm-sans/v/5.3.1) | [DM Sans](../../apps/web/public/fonts/dm-sans-OFL.txt) |
| inter-latin-wght-normal.woff2 | [@fontsource-variable/inter 5.3.2](https://www.npmjs.com/package/@fontsource-variable/inter/v/5.3.2) | [Inter](../../apps/web/public/fonts/inter-OFL.txt) |

To refresh a face, extract `package/files/<filename>` and `package/LICENSE`
from the pinned package. Check the weight range, update the source and notice,
and run `pnpm test:browser` for both root and nested routes. To add another
face, register it in the root layout and map its exact name to a theme variable.
Check the required language coverage. Unsupported glyphs use system fallback.

To check a neutral example, use a throwaway checkout. Register the
`src/test/garden-check` content and questions from `apps/web` in the two
registries as in the garden-check test. Set both template selectors to
`garden-check` and run the local demo. With a fresh browser cache, the landing
page and quiz should show a system family in computed styles and zero font
requests in the Network panel. Leave this fixture out of the shipped registry.
