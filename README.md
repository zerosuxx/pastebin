# Pastebin

Minimal, zero-build pastebin web app hosted at **pb.zer0.hu** and backed by [`keyvalue.immanuel.co`](https://keyvalue.immanuel.co/).

## Features

- **Compression:** Uses browser-native `deflate-raw` (`CompressionStream` / `DecompressionStream`) + Base64url encoding (auto-falls back to plain Base64url if shorter) to maximize snippet size within the `keyvalue.immanuel.co` URL path limit (220 chars per 6-char paste key).
- **Syntax Highlighting:** Live language-specific highlighting via `highlight.js` with auto-detection from file extension and snippet content.
- **Clean URLs:** Pastes are served at `/<id>` (GitHub Pages SPA redirect handled by `404.html` via `sessionStorage`, no query params).
- **History Sync:**
  - Always saved locally in `localStorage` (`pb_local_history`).
  - Optional remote **History Key** stores entries as compressed TSV (`id\tname`), backward-compatible with JSON.
  - Last used history key is persisted in `localStorage` (`pb_history_key`).
- **Resilient API Client:** Automatic retry with exponential backoff (up to 5 retries + jitter) on network errors, `429`, and `5xx`.
- **Dark / Light Theme:** Dark by default with a persistent theme toggle.
- **Keyboard Shortcuts:** `Ctrl/Cmd + S` to save, `Tab` to insert 2 spaces in the editor.

## Structure

- `index.html` – App markup
- `styles.css` – Theme variables, responsive layout, editor & syntax colors
- `script.js` – Compression, API client, history sync, syntax highlighting
- `404.html` – GitHub Pages SPA fallback for `/<id>` routes
- `favicon.svg` – Brand favicon
- `CNAME` – Custom domain (`pb.zer0.hu`)
