# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.23.0] - 2026-12-31

### Added
- Added a browser-based GitHub Contents API proof-of-concept page (`gh.html`) supporting repo auto-resolution from token, file read/commit, and automatic branch creation on missing branch `404` responses.
- Added a portable Bash 3.2+ `configure` script to create and update `~/.config/pastebin/config.json` (`provider`, `auth_type`, `token`) with `0600` permissions.
- Added `PASTEBIN_RUNTIME` environment variable override (`node`, `python`, `sh`) and `stderr` runtime logging (`Using runtime: <runtime>`) to `copy` and `paste`.

### Tests
- Added integration test coverage for runtime `stderr` logging, `PASTEBIN_RUNTIME` overrides, and the `configure` script.

## [0.22.2] - 2026-12-31

### Changed
- Stacked the result link bar on its own full-width row above the encrypt/history/save controls in the editor footer.

## [0.22.1] - 2026-12-31

### Fixed
- Centered the `+` icon inside the header `New paste` button by using an SVG icon matching the other header buttons.
- Fixed input, control, and CLI command box heights to match their adjacent buttons across the page (`.input.header-history-input`, `.checkbox-label`, `.encrypt-password-input`, and `.cli-command` / `.cli-copy-btn`).

## [0.22.0] - 2026-12-31

### Added
- Automatically substitute the current paste ID from the URL and the loaded History Key into the CLI commands at the bottom of the page.

## [0.21.0] - 2026-12-31

### Added
- Added interactive Ctrl+P, Ctrl+K, and Ctrl+N prompts to the `copy` command for password, history key, and paste name.

### Tests
- Added PTY integration coverage for the interactive shortcuts across Node, Python, and pure shell fallbacks.

## [0.20.16] - 2026-12-31

### Fixed
- Prevented stdin-fed `copy` scripts from treating the remaining script source as paste content.

### Tests
- Added PTY integration coverage for interactive `curl | sh` input on Node, Python, and pure shell fallbacks.

## [0.20.15] - 2026-12-31

### Fixed
- Prompt for paste content from the controlling terminal when `copy` is launched as `curl ... | sh` with no piped content.

## [0.20.14] - 2026-12-31

### Added
- Added optional password encryption as the third `copy` CLI argument and an encrypted marker in the View Paste modal.
- Added interactive password prompts for encrypted `paste` CLI reads.

### Changed
- Made Node.js the first CLI runtime, followed by Python and then the pure shell fallback.

## [0.20.13] - 2026-12-31

### Fixed
- Matched the command-line tools box width to the editor and history cards.

## [0.20.11] - 2026-12-31

### Added
- Added a `copy` CLI example using a History Key and paste name.

### Changed
- Sorted history entries by timestamp, newest first.

## [0.20.12] - 2026-12-31

### Changed
- Added a copy button to the basic `copy` CLI example.

## [0.20.10] - 2026-12-31

### Changed
- Split the paste CLI examples into separate commands and added a copy button for each.

## [0.20.8] - 2026-12-31

### Changed
- Moved the History Key input and remote history control into the sticky site header, using an enter icon and removing the API URL copy button.

## [0.20.9] - 2026-12-31

### Added
- Added a footer information box with examples for the `copy` and `paste` shell scripts.

## [0.20.1] - 2026-12-30

### Changed
- Changed the header New Paste button to a compact plus icon.

## [0.20.2] - 2026-12-30

### Changed
- Displayed multipart encoded values as ordered raw lines so the copy action returns only the encoded values.

## [0.20.3] - 2026-12-30

### Changed
- Made the editor use one text field for multipart pastes and added multipart encoded value support to the decoder.

## [0.20.4] - 2026-12-30

### Added
- Added separate per-part save progress and result indicators while keeping the editor in one field.

## [0.20.5] - 2026-12-30

### Fixed
- Kept View Paste metadata inside the modal header beside the close button.
- Showed the estimated multipart count and total encoded size in the editor meter before saving.

## [0.20.6] - 2026-12-30

### Fixed
- Wrapped metadata in both the View Paste and Decode Value modal headers.

## [0.20.7] - 2026-12-31

### Fixed
- Allowed the editor status text to wrap on narrow screens instead of clipping the paste ID and timestamp.

## [0.20.0] - 2026-12-30

### Added
- Added a copyable `paste` CLI command to the View Paste modal.

### Fixed
- Prevented long paste titles from overlapping the close button on narrow screens.

## [0.19.1] - 2026-12-30

### Changed
- Reorganized static assets into `assets/css/`, `assets/js/`, and `assets/images/` and updated all references across HTML, CLI scripts, tests, CI, and docs.

## [0.19.0] - 2026-12-30

### Added
- `Copy ID` (`#` hash icon) button in the result bar, history items, `View` modal, and `QR` modal.

### Changed
- Moved the GitHub icon button in the header after the theme switcher.
- Pretty-printed JSON output (2-space indent) consistently across all 3 `copy` CLI fallbacks (`python3`, `node`, `sh`).

## [0.18.0] - 2026-12-30

### Added
- Integration test suite (`tests/integration.test.js`) with a local mock `keyvalue.immanuel.co` server enforcing the 260-char URL path limit across all 3 CLI fallbacks (`python3`, `node`, pure `sh + curl + base64`).
- GitHub Actions CI workflow (`.github/workflows/ci.yml`) running syntax checks and integration tests (including Python `cryptography` AES-GCM tests) on push and PR.
- Optional `PB_API_BASE` override in `core.js`, `copy`, and `paste` for testing against mock servers.

### Fixed
- `copy` and `paste` pure `sh` fallback failed with `APP_KEY: unbound variable` because `APP_KEY` extraction ran after the fallback branch.
- `paste` pure `sh` fallback failed on BSD `tr` with `tr: illegal option -- _`; added `--` before `'-_'` / `'+/'`.

## [0.17.0] - 2026-12-30

### Added
- Extracted shared pure logic (compression, AES-256-GCM encryption, chunking, API client, TSV history helpers) into `core.js` for reuse by both the browser (`script.js`) and Node.js.
- Added Node.js fallback in `copy` and `paste` CLI scripts (`python3` → `node` using `core.js` → pure `sh` + `curl` + `base64`).

## [0.16.0] - 2026-12-30

### Added
- Pure POSIX `sh` + `curl` + `base64` fallback in `copy` and `paste` CLI scripts when `python3` is not installed (plain Base64url `0` prefix and multi-part chunking).

## [0.15.1] - 2026-12-30

### Changed
- `copy` CLI script now prompts for interactive input (`Ctrl+D` to save) when `stdin` is a TTY.

## [0.15.0] - 2026-12-30

### Added
- `copy` and `paste` CLI scripts served at `pb.zer0.hu/copy` and `pb.zer0.hu/paste` that read `APP_KEY` from `script.js`, support multi-part chunking, optional history key (`$1`) and paste name (`$2`), JSON output (`copy`), and AES-256-GCM decryption (`paste`).
- Documented CLI usage in `README.md`.

## [0.14.0] - 2026-12-30

### Added
- Displayed the stored raw encoded value(s) (with part IDs for multi-part pastes) underneath the code preview box in the `View` modal.

### Changed
- Moved the `View` modal code copy button next to the file title and added a copy icon button next to the `Encoded Value` label.

## [0.13.0] - 2026-12-30

### Added
- Optional client-side AES-256-GCM encryption (`Encrypt` checkbox + password input) using native Web Crypto API (`PBKDF2-SHA256`, compress-then-encrypt).
- Shared salt/IV derivation for encrypted multi-part pastes (Part 1 stores salt + IV + tag; Parts 2..N derive IV from `partIndex` and only pay the 16-byte GCM tag overhead).
- Password prompt when opening encrypted pastes or previewing them in the `View` modal, plus password field inside the `Decode Value` modal.

## [0.12.0] - 2026-12-30

### Added
- `Decode Value` icon button in the header that opens a modal to live-decode stored `keyvalue.immanuel.co` payloads (single pastes, multi-part parts, and TSV history with formatted timestamps).

## [0.11.1] - 2026-12-30

### Changed
- Displayed seconds in saved timestamps (`YYYY-MM-DD HH:mm:ss`).

## [0.11.0] - 2026-12-30

### Added
- `Copy KeyValue API URL` (database icon) button on each history item.

## [0.10.0] - 2026-12-30

### Fixed
- Adjusted value limit to match `keyvalue.immanuel.co`'s actual ASP.NET `maxUrlLength = 260` path limit (`220` chars per 6-char paste ID, `204` chunk target margin, and dynamic `226 - historyKey.length` limit for remote history), preventing HTTP 400 errors on save.

## [0.9.0] - 2026-12-30

### Added
- Remote delete (trash icon) button on history items that confirms and clears the paste (including all linked multi-part keys) from `keyvalue.immanuel.co` and removes it from history.
- `Copy KeyValue API URL` icon button next to the `History Key` input.

### Changed
- Moved the `History Key` input and `Load` button into the History section; editor top toolbar now shows only the full-width `Name` input.

## [0.8.0] - 2026-12-30

### Added
- Per-block save status badges (`Saving...`, `✓ Saved`, `✕ Failed` with error tooltip) on multi-part pastes during and after saving.

## [0.7.1] - 2026-12-30

### Fixed
- Multi-part chunking could overflow the 1024-char limit when saving because the `000000` dummy ID/timestamp compressed smaller than real random IDs. Now uses non-repeating placeholders (`a9zQ7x` / `t8mK3p`) and a 24-char safety margin (`CHUNK_TARGET_LENGTH = 1000`).

## [0.7.0] - 2026-12-30

### Added
- Saved date/time timestamps stored as compact base36 Unix seconds in paste payloads (`\x1f<ts>`), remote TSV history (`id\tname\tts`), and `localStorage` (`{ name, ts }`), all backward-compatible with older entries.
- Displayed saved timestamps in the editor status bar, `View` modal header, and history list items.

## [0.6.0] - 2026-12-30

### Added
- Confirmation prompt when leaving/reloading the page (`beforeunload`) or overwriting/clearing the editor with unsaved changes.

### Changed
- Clicking a history item now opens `/<id>` in a new tab instead of overwriting the current editor.

## [0.5.0] - 2026-12-30

### Added
- PowerShell syntax highlighting (`powershell` language grammar from `highlight.js`) with `.ps1`, `.psm1`, and `.psd1` extension auto-detection.

## [0.4.1] - 2026-12-30

### Changed
- Styled the `Don't save to history` toggle with a custom emerald checkbox and pill container.
- Replaced `View` and `Load` text buttons on history items with icon buttons.

## [0.4.0] - 2026-12-30

### Added
- `View` button on history items to preview pastes (with syntax highlighting, `Copy`, and `Load`) in a modal without overwriting the editor.
- Explicit `Load` button on history items.

### Changed
- History items now span full card width for better readability and responsive button layout.
- Replaced `Copy Link` text buttons with link icon buttons in the result bar and QR modal.

## [0.3.0] - 2026-12-30

### Added
- `Don't save to history` checkbox next to `Save Paste` to skip saving to both local and remote history.

## [0.2.0] - 2026-12-30

### Added
- `Clear` button on multi-part editor blocks to remove an entire part block and renumber remaining parts.

## [0.1.0] - 2026-12-30

### Added
- Static zero-build pastebin web app hosted at `pb.zer0.hu` backed by `keyvalue.immanuel.co`.
- Browser-native `deflate-raw` + URL-safe Base64url compression to maximize capacity within the 1024-character limit.
- Clean `/<id>` URLs via `404.html` SPA redirect using `sessionStorage` (no query params).
- Automatic multi-part splitting across linked code editor blocks when snippets exceed 1024 compressed characters.
- Local history persistence in `localStorage` (`pb_local_history`) plus optional remote History Key sync using compressed TSV (`id\tname`, backward-compatible with JSON).
- Persisted last-used History Key (`pb_history_key`) and source badges (`local`, `<historyKey>`, `local + <historyKey>`) on history items.
- Resilient API client with 5 retries and exponential backoff + jitter (`fetchWithRetry`).
- Modern dark-first UI with emerald/teal accent, persistent dark/light theme toggle, responsive layout, and custom SVG favicon.
- Language-specific syntax highlighting (`highlight.js`) with auto-detection from file extension and content.
- Lightweight client-side syntax validation badge (`✓ valid` / `✕ invalid`) for JSON, JavaScript, XML/SVG, and CSS.
- QR code modal and icon buttons next to `Copy Link` and on each history item.
- GitHub repository link in the header and changelog version link in the footer.
- `README.md` and `AGENTS.md` documentation.
