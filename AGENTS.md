# AGENTS.md

Guidelines for working on this repository.

## Project Overview

- Static, zero-build vanilla HTML/CSS/JS pastebin hosted on GitHub Pages (`pb.zer0.hu`).
- Backend storage: `https://keyvalue.immanuel.co/api/KeyVal` (`appKey: emob4cwh`).
- Keep changes simple, clean, and dependency-free (no bundlers or frameworks).

## Key Constraints & Conventions

- **1024-char value limit:** Always encode payloads with `deflate-raw` + URL-safe Base64url (`encodeText` / `decodeText` in `script.js`). Do not waste bytes in the paste payload.
- **History format:** Local history is stored in `localStorage` (`pb_local_history`). Remote history uses compressed TSV (`id\tname` per line) and stays backward-compatible with JSON objects.
- **Clean URLs:** Routes must stay in `/<id>` form (no query parameters). `404.html` passes the ID via `sessionStorage`.
- **UI language:** English only. Default theme is `dark`.
- **API calls:** Route requests through `fetchWithRetry` (5 retries with exponential backoff).
- **SVG visibility:** Do not use `.hidden` on `SVGElement`; control icon visibility via CSS (`[data-theme="..."]`).
- **Verification:** Run `node --check script.js` after JavaScript changes.

## Commit Messages

Always use [Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>(<optional scope>): <short imperative summary>
```

Common types: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `chore`.

## Versioning & Changelog

- Follow [Semantic Versioning](https://semver.org/) (`MAJOR.MINOR.PATCH`).
- Always update [CHANGELOG.md](CHANGELOG.md) (Keep a Changelog format) and the footer version link in `index.html` when shipping user-facing changes or fixes.
- Tag releases with matching annotated Git tags (e.g., `v0.1.0`).
