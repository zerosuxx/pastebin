# Pastebin

Minimal, zero-build pastebin web app hosted at **pb.zer0.hu** and backed by [`keyvalue.immanuel.co`](https://keyvalue.immanuel.co/).

## CLI Usage

Both scripts dynamically read `APP_KEY` from `https://pb.zer0.hu/assets/js/core.js` via `curl` and use the fallback chain: **`node` (loads shared `assets/js/core.js`) → `python3` → pure `sh` + `curl` + `base64`**.

### Paste (read)

```sh
curl -fsSL https://pb.zer0.hu/paste | sh -s -- <id>
curl -fsSL https://pb.zer0.hu/paste | sh -s -- <id> <password>
```

When run from an interactive terminal, `paste` prompts for the password if an encrypted paste is opened without the second argument.

### Copy (save from stdin)

Outputs pretty-printed JSON (`id`, `url`, plus `parts` for multi-part pastes) and automatically chunks large inputs just like the web UI.

```sh
# Without history key
echo "hello world" | sh -c "$(curl -fsSL https://pb.zer0.hu/copy)"

# Prompt for content in an interactive terminal
curl -fsSL https://pb.zer0.hu/copy | sh

# With history key and optional paste name
sh -c "$(curl -fsSL https://pb.zer0.hu/copy)" -- my-history-key notes.txt < notes.txt

# With history key, paste name, and encryption password
sh -c "$(curl -fsSL https://pb.zer0.hu/copy)" -- my-history-key notes.txt my-password < notes.txt
```

The optional arguments are `copy [history-key] [name] [password]`. A password encrypts the paste with AES-256-GCM.

- **`node` (18+):** Reuses `assets/js/core.js` directly, including AES-256-GCM encryption and decryption with no extra packages.
- **`python3`:** Fallback with compression, multi-part chunking, history sync, and AES-256-GCM support when the `cryptography` package is installed.
- **`sh` + `curl` + `base64`:** Plain Base64url and multi-part chunking when neither Node nor Python is available; encryption requires Node or Python with `cryptography`.

## Features

- **Compression:** Uses browser-native `deflate-raw` (`CompressionStream` / `DecompressionStream`) + Base64url encoding (auto-falls back to plain Base64url if shorter) to maximize snippet size within the `keyvalue.immanuel.co` URL path limit (220 chars per 6-char paste key).
- **Syntax Highlighting:** Live language-specific highlighting via `highlight.js` with auto-detection from file extension and snippet content.
- **Clean URLs:** Pastes are served at `/<id>` (GitHub Pages SPA redirect handled by `404.html` via `sessionStorage`, no query params).
- **History Sync:**
  - Always saved locally in `localStorage` (`pb_local_history`).
  - Optional remote **History Key** stores entries as compressed TSV (`id\tname\tts`), backward-compatible with JSON.
  - Last used history key is persisted in `localStorage` (`pb_history_key`).
- **Resilient API Client:** Automatic retry with exponential backoff (up to 5 retries + jitter) on network errors, `429`, and `5xx`.
- **Dark / Light Theme:** Dark by default with a persistent theme toggle.
- **Keyboard Shortcuts:** `Ctrl/Cmd + S` to save, `Tab` to insert 2 spaces in the editor.

## Structure

- `index.html` – App markup
- `assets/css/styles.css` – Theme variables, responsive layout, editor & syntax colors
- `assets/js/core.js` – Shared compression, encryption, chunking, API client & history helpers (browser + Node.js)
- `assets/js/script.js` – UI logic, syntax highlighting, syntax validation, modals & local history
- `assets/images/favicon.svg` – Brand favicon
- `copy` – CLI script to save stdin (with multi-part chunking & history sync)
- `paste` – CLI script to fetch/decrypt pastes to stdout
- `404.html` – GitHub Pages SPA fallback for `/<id>` routes
- `CNAME` – Custom domain (`pb.zer0.hu`)
