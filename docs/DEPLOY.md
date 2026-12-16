# Deploying the site

`apps/web` builds to static files in `apps/web/dist`, plus an Apache `.htaccess` generated from the build. Any host that serves static files works; the generated `.htaccess` adds the security headers, caching, and canonical redirects on Apache.

## Configure

Site identity lives in [`site.config.ts`](../site.config.ts). Optional analytics and newsletter endpoints default to off in the repository so forks never inherit tracking or email endpoints; enable them per deployment through environment variables or a gitignored `apps/web/.env.local` (copied from [`apps/web/.env.example`](../apps/web/.env.example)):

| Setting / Env var            | Effect                                                                                                                                                                 |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PRODUCTION_HOST`            | Production hostname in `site.config.ts`; drives `SITE_CONFIG.origin` (canonical links, sitemap, `llms.txt`, mirrors, redirects) and the GA4 host check.                |
| `hsts`                       | In `site.config.ts`: emits `Strict-Transport-Security`. Turn it on only after HTTPS certs verify on both apex and `www`.                                               |
| `PUBLIC_GA4_ID`              | Optional Google Analytics 4 measurement id (`G-XXXXXXXXXX`). Unset, empty, `off`, or `none` builds without GA4.                                                        |
| `PUBLIC_NEWSLETTER_ENDPOINT` | Optional `https://` POST endpoint for the footer release-notes form (`{ email, list, website, startedAt }`). Unset omits the form and keeps its origin out of the CSP. |
| `PUBLIC_NEWSLETTER_LIST`     | Optional list slug posted to `PUBLIC_NEWSLETTER_ENDPOINT` (defaults to `releases`).                                                                                    |
| `PUBLIC_NEWSLETTER_ENGAGE`   | Set to `true` to include the cookie-free `?et=` engagement snippet posting to `<newsletter-origin>/engage`.                                                            |
| `PUBLIC_CLOUDFLARE_INSIGHTS` | Set to `true` to allow the Cloudflare Web Analytics beacon in the CSP and disclose it on `/privacy/`.                                                                  |

### Google Analytics 4

When `PUBLIC_GA4_ID` is set to a valid `G-XXXXXXXXXX` measurement id, the build loads GA4 only when the visitor is on `PRODUCTION_HOST`, with Google Signals and ad personalization disabled. An invalid id fails the build. The CSP in `.htaccess` follows the exact same environment variables, and `build-htaccess` fails if the built bundle and the resolved environment disagree, so rebuild the site whenever you change them.

## Build and verify a release

```sh
npm run release
```

`npm run release` refuses a placeholder origin (`localhost`, a reserved test or documentation domain, an IP address, or plain `http:`). It then builds the site, fails if the built HTML, sitemap, `llms.txt`, and `.htaccess` disagree about the origin, and runs `npm run ci:check` with `REQUIRE_DIST=1` so the built site tests and the hygiene scan of the output must pass too.

## What `.htaccess` contains

`scripts/build-htaccess.mjs` writes `apps/web/dist/.htaccess` after every `npm run build`:

- a Content Security Policy built from the SHA-256 hashes of every inline script and style in the output, with no `unsafe-inline` for scripts or stylesheets;
- `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and optional HSTS;
- immutable caching for hashed `/_astro/` chunks and shorter caching for everything else;
- for a real HTTPS origin, 301 redirects to HTTPS, from `www` to the apex, away from `index.html`, and to the trailing slash form of directories. ACME challenges under `/.well-known/` stay reachable over HTTP, and the HTTPS rule also checks `X-Forwarded-Proto` so a TLS-terminating proxy never causes a redirect loop.

## Upload

Upload the contents of `apps/web/dist`, including `.htaccess`, to the web root. If you deploy to a non-Apache static host (such as Cloudflare Pages, Netlify, or Vercel), port the headers and redirects generated in `apps/web/dist/.htaccess` to your host's `_headers` / `_redirects` format so the hash-based Content Security Policy stays active.

## Check the live site

```sh
node scripts/smoke-live.mjs https://boundui.com
```

The smoke test sends read-only `GET` requests without following redirects, checking every redirect hop, the custom 404 page, HTTP reachability of `/.well-known/` ACME challenges, static asset content types, and security headers, exiting `1` on any failure. Set `REQUIRE_HSTS=1` to require the HSTS header once `hsts` is enabled in `site.config.ts`.

## Publishing `@boundui/*` packages to npm

Six packages publish in dependency order: `@boundui/tokens`, `@boundui/contracts`, `@boundui/ui`, `@boundui/lint`, `@boundui/mcp`, and `@boundui/cli`.

### First-time bootstrap (`v0.2.0`)

npm OIDC trusted publishers can only be configured on packages that already exist on npm, and local `npm publish` cannot generate CI provenance attestations. For the initial bootstrap only (with explicit owner approval):

```sh
npm run build:packages && npm run ci:check && node scripts/tarball-consumer-smoke.mjs
for pkg in packages/tokens packages/contracts packages/ui packages/lint packages/mcp packages/cli; do
  npm publish --workspace="./$pkg" --access public --provenance=false
done
```

After the first version lands on npm:

1. In npm settings for each of the 6 `@boundui/*` packages, add a **Trusted Publisher** for GitHub repository `agambon/bound-ui`, workflow `publish-npm.yml`, and environment `npm`.
2. In GitHub repository settings, require manual reviewer approval on the `npm` environment.
3. Run `.github/workflows/publish-npm.yml` once via `workflow_dispatch` (which always runs `--dry-run`) to confirm npm `>= 11.5.1` and tarball verification.

### Ongoing releases (`v0.2.1+`)

Bump all 6 package versions together so they match the git release tag `v<version>`, push, and publish a GitHub Release. `publish-npm.yml` verifies and packs all 6 tarballs in an unprivileged `verify` job (zero `id-token` access during `npm ci`), then hands the tarballs to an isolated `publish` job gated by the `npm` environment to publish with OIDC `--provenance` and skip any package version already on npm.

## Repository maintenance scripts

| Script                               | Purpose                                                                                                                                                                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/build-htaccess.mjs`         | Writes `apps/web/dist/.htaccess`: CSP hashes, security headers, caching, and canonical redirects for a real HTTPS origin                                                                                                                 |
| `scripts/check-hygiene.mjs`          | Flags stray dashes in prose, local machine paths, lockfile entries that would break a Linux install, and doc count parity                                                                                                                |
| `scripts/check-protected-tokens.mjs` | Fails when a branch changes protected token sources, unless `ALLOW_PROTECTED_TOKEN_EDIT=1` (or the `approved-token-change` PR label in CI) records the acknowledgment (pair with `.github/CODEOWNERS` branch protection for enforcement) |
| `scripts/release.mjs`                | Production build with a real origin, then origin parity, `.htaccess`, and `ci:check` verification                                                                                                                                        |
| `scripts/smoke-live.mjs`             | Read-only post-deploy checks of redirects, status codes, content types, and security headers                                                                                                                                             |
| `scripts/tarball-consumer-smoke.mjs` | Packs all 6 packages and verifies clean installs, CLI init/build/scaffold, hooks, MCP, React 18.3 SSR, and `examples/reference-saas`                                                                                                     |
| `scripts/apply-brand-accent.mjs`     | Legacy monorepo helper that merges `brand-accent.json` into protected semantic token files (for new themes, prefer `/create/` + `npx @boundui/cli tokens build --theme bound.theme.json`)                                                |
| `scripts/codemods/migrate-v2.mjs`    | Example migration codemod template                                                                                                                                                                                                       |
