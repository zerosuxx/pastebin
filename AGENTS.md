# AGENTS.md

Guidelines for working on this repository.

## Project Overview

- Static, zero-build vanilla HTML/CSS/JS pastebin hosted on GitHub Pages (`pb.zer0.hu`).
- Backend storage: `https://keyvalue.immanuel.co/api/KeyVal` (`appKey: emob4cwh`).
- Keep changes simple, clean, and dependency-free (no bundlers or frameworks).

## Key Constraints & Conventions

- **API URL path limit (`maxUrlLength = 260`):** `keyvalue.immanuel.co` runs ASP.NET with a 260-char path limit (`/api/KeyVal/UpdateValue/emob4cwh/<key>/<value>`), so 6-char paste keys allow max **220** value chars (`getMaxValueLengthForKey` calculates the dynamic limit for history keys). Shared encoding/encryption/chunking/API logic lives in `assets/js/core.js` (used by both browser `assets/js/script.js` and Node.js fallback in `copy`/`paste`). Always encode payloads with `deflate-raw` + URL-safe Base64url (`encodeText` / `decodeText`).
- **History format:** Local history is stored in `localStorage` (`pb_local_history`). Remote history uses compressed TSV (`id\tname` per line) and stays backward-compatible with JSON objects.
- **Clean URLs:** Routes must stay in `/<id>` form (no query parameters). `404.html` passes the ID via `sessionStorage`.
- **UI language:** English only. Default theme is `dark`.
- **API calls:** Route requests through `fetchWithRetry` (5 retries with exponential backoff).
- **SVG visibility:** Do not use `.hidden` on `SVGElement`; control icon visibility via CSS (`[data-theme="..."]`).
- **Keep core logic & CLI fallbacks in sync:** Whenever shared logic changes (encoding, encryption, chunking, timestamp format, TSV history format, URL limits), update `assets/js/core.js` (used by both browser `assets/js/script.js` and Node.js fallback) **and** the `python3` / pure `sh` fallbacks in `copy` and `paste` together.
- **Verification:** Run `node --check assets/js/core.js`, `node --check assets/js/script.js`, `sh -n copy`, `sh -n paste`, and `node tests/integration.test.js` after changes.

## Commit Messages

Always use [Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>(<optional scope>): <short imperative summary>
```

Common types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `chore`.

## Versioning & Changelog

- Follow [Semantic Versioning](https://semver.org/) (`MAJOR.MINOR.PATCH`).
- Always update [CHANGELOG.md](CHANGELOG.md) (Keep a Changelog format) and the footer version link in `index.html` when shipping user-facing changes or fixes.
- Create a matching annotated Git tag for every release and push each tag to `origin` (e.g., `git tag -a v0.1.0 -m "Release v0.1.0" <commit>` followed by `git push origin v0.1.0`).
