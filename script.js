const APP_KEY = 'emob4cwh';
const API_BASE = 'https://keyvalue.immanuel.co/api/KeyVal';
const UPDATE_PATH_PREFIX = `/api/KeyVal/UpdateValue/${APP_KEY}/`;
const MAX_PATH_LENGTH = 260;
const ID_LENGTH = 6;
const MAX_VALUE_LENGTH = MAX_PATH_LENGTH - UPDATE_PATH_PREFIX.length - ID_LENGTH - 1;
const CHUNK_TARGET_LENGTH = MAX_VALUE_LENGTH - 16;
const API_MAX_RETRIES = 5;
const API_RETRY_BASE_DELAY_MS = 300;
const HISTORY_STORAGE_KEY = 'pb_history_key';
const LOCAL_HISTORY_STORAGE_KEY = 'pb_local_history';
const THEME_STORAGE_KEY = 'pb_theme';
const REDIRECT_ID_KEY = 'pb_redirect_id';
const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const DUMMY_NEXT_ID = 'a9zQ7x';
const DUMMY_TS = 't8mK3p';
const PART_MARKER = '\x1e';
const TS_MARKER = '\x1f';
const ENC_PREFIX_HEAD = '2';
const ENC_PREFIX_CONT = '3';
const ENC_SALT_BYTES = 8;
const ENC_IV_BYTES = 12;
const ENC_TAG_BYTES = 16;
const ENC_PBKDF2_ITERATIONS = 100000;

const EXTENSION_LANGUAGE_MAP = {
    js: 'javascript',
    mjs: 'javascript',
    cjs: 'javascript',
    jsx: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    py: 'python',
    html: 'xml',
    htm: 'xml',
    xml: 'xml',
    svg: 'xml',
    css: 'css',
    scss: 'css',
    json: 'json',
    sh: 'bash',
    bash: 'bash',
    zsh: 'bash',
    ps1: 'powershell',
    psm1: 'powershell',
    psd1: 'powershell',
    sql: 'sql',
    yml: 'yaml',
    yaml: 'yaml',
    md: 'markdown',
    markdown: 'markdown',
    go: 'go',
    rs: 'rust',
    c: 'cpp',
    h: 'cpp',
    cpp: 'cpp',
    cc: 'cpp',
    hpp: 'cpp',
    php: 'php',
    txt: 'plaintext',
};

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const elements = {
    form: document.getElementById('paste-form'),
    nameInput: document.getElementById('paste-name'),
    historyKeyInput: document.getElementById('history-key'),
    loadHistoryBtn: document.getElementById('load-history-btn'),
    copyHistoryUrlBtn: document.getElementById('copy-history-url-btn'),
    editorBlocks: document.getElementById('editor-blocks'),
    languageSelect: document.getElementById('language-select'),
    detectedLangBadge: document.getElementById('detected-lang-badge'),
    syntaxBadge: document.getElementById('syntax-badge'),
    editorModeLabel: document.getElementById('editor-mode-label'),
    resplitBtn: document.getElementById('resplit-btn'),
    copyCodeBtn: document.getElementById('copy-code-btn'),
    clearBtn: document.getElementById('clear-btn'),
    newPasteBtn: document.getElementById('new-paste-btn'),
    saveBtn: document.getElementById('save-btn'),
    meterFill: document.getElementById('meter-fill'),
    sizeLabel: document.getElementById('size-label'),
    compressionLabel: document.getElementById('compression-label'),
    resultBar: document.getElementById('result-bar'),
    resultLink: document.getElementById('result-link'),
    qrUrlBtn: document.getElementById('qr-url-btn'),
    copyUrlBtn: document.getElementById('copy-url-btn'),
    skipHistoryCheckbox: document.getElementById('skip-history-checkbox'),
    encryptCheckbox: document.getElementById('encrypt-checkbox'),
    encryptPasswordInput: document.getElementById('encrypt-password'),
    qrModal: document.getElementById('qr-modal'),
    qrModalTitle: document.getElementById('qr-modal-title'),
    qrCodeContainer: document.getElementById('qr-code-container'),
    qrModalUrl: document.getElementById('qr-modal-url'),
    qrModalClose: document.getElementById('qr-modal-close'),
    qrModalCopy: document.getElementById('qr-modal-copy'),
    viewModal: document.getElementById('view-modal'),
    viewModalTitle: document.getElementById('view-modal-title'),
    viewModalMeta: document.getElementById('view-modal-meta'),
    viewModalCode: document.getElementById('view-modal-code'),
    viewModalRawSection: document.getElementById('view-modal-raw-section'),
    viewModalRawLabel: document.getElementById('view-modal-raw-label'),
    viewModalRaw: document.getElementById('view-modal-raw'),
    viewModalRawCopy: document.getElementById('view-modal-raw-copy'),
    viewModalClose: document.getElementById('view-modal-close'),
    viewModalCopy: document.getElementById('view-modal-copy'),
    viewModalLoad: document.getElementById('view-modal-load'),
    decodeModalBtn: document.getElementById('decode-modal-btn'),
    decodeModal: document.getElementById('decode-modal'),
    decodeModalClose: document.getElementById('decode-modal-close'),
    decodeMeta: document.getElementById('decode-meta'),
    decodeInput: document.getElementById('decode-input'),
    decodePasswordRow: document.getElementById('decode-password-row'),
    decodePasswordInput: document.getElementById('decode-password'),
    decodeOutput: document.getElementById('decode-output'),
    decodeClearBtn: document.getElementById('decode-clear-btn'),
    decodeCopyBtn: document.getElementById('decode-copy-btn'),
    historyMeta: document.getElementById('history-meta'),
    historyList: document.getElementById('history-list'),
    toastContainer: document.getElementById('toast-container'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
};

let remoteHistory = {};
let localHistory = readLocalHistory();
let blockRefs = [];
let meterSeq = 0;

/* -------------------------------- Theme --------------------------------- */

function applyTheme(theme) {
    const resolved = theme === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', resolved);
    const isDark = resolved === 'dark';
    const nextLabel = isDark ? 'Switch to light theme' : 'Switch to dark theme';
    elements.themeToggleBtn.title = nextLabel;
    elements.themeToggleBtn.setAttribute('aria-label', nextLabel);
    try {
        localStorage.setItem(THEME_STORAGE_KEY, resolved);
    } catch {
        // Ignore storage errors
    }
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    applyTheme(current === 'dark' ? 'light' : 'dark');
}

/* ------------------------- Syntax Highlighting -------------------------- */

function detectLanguageFromName(name) {
    const trimmed = name.trim().toLowerCase();
    const dotIdx = trimmed.lastIndexOf('.');
    if (dotIdx === -1 || dotIdx === trimmed.length - 1) return '';
    const ext = trimmed.slice(dotIdx + 1);
    return EXTENSION_LANGUAGE_MAP[ext] || '';
}

function resolveHighlightLanguage() {
    const selectedLang = elements.languageSelect.value;
    if (selectedLang !== 'auto') {
        return { lang: selectedLang, isAuto: false };
    }
    const fromExt = detectLanguageFromName(elements.nameInput.value);
    if (fromExt) {
        return { lang: fromExt, isAuto: true };
    }
    return { lang: '', isAuto: true };
}

function updateBlockHighlight(ref, resolvedLang, autoDetectedFallback) {
    const code = ref.textarea.value;
    const renderSource = code.endsWith('\n') ? `${code} ` : code;

    if (!code) {
        ref.codeEl.textContent = '';
        ref.codeEl.className = '';
        return '';
    }

    if (typeof window.hljs === 'undefined') {
        ref.codeEl.textContent = renderSource;
        ref.codeEl.className = '';
        return '';
    }

    const targetLang = resolvedLang.lang || autoDetectedFallback || '';

    if (targetLang === 'plaintext') {
        ref.codeEl.textContent = renderSource;
        ref.codeEl.className = 'hljs language-plaintext';
        return '';
    }

    try {
        if (targetLang && window.hljs.getLanguage(targetLang)) {
            const result = window.hljs.highlight(renderSource, { language: targetLang });
            ref.codeEl.innerHTML = result.value;
            ref.codeEl.className = `hljs language-${targetLang}`;
            return targetLang;
        }
        const result = window.hljs.highlightAuto(renderSource);
        ref.codeEl.innerHTML = result.value;
        ref.codeEl.className = 'hljs';
        return result.language || '';
    } catch {
        ref.codeEl.textContent = renderSource;
        ref.codeEl.className = '';
        return '';
    }
}

function updateAllHighlights() {
    const resolved = resolveHighlightLanguage();
    const fullText = getFullContent();

    let detectedFallback = '';
    if (resolved.isAuto && !resolved.lang && fullText && typeof window.hljs !== 'undefined') {
        try {
            detectedFallback = window.hljs.highlightAuto(fullText).language || '';
        } catch {
            detectedFallback = '';
        }
    }

    let badgeLang = '';
    for (const ref of blockRefs) {
        const lang = updateBlockHighlight(ref, resolved, detectedFallback);
        if (lang && !badgeLang) badgeLang = lang;
        syncBlockScroll(ref);
    }

    if (resolved.isAuto && badgeLang) {
        elements.detectedLangBadge.textContent = badgeLang;
        elements.detectedLangBadge.hidden = false;
    } else {
        elements.detectedLangBadge.hidden = true;
    }

    const effectiveLang = resolved.lang || badgeLang || '';
    updateSyntaxBadge(fullText, effectiveLang);
}

/* -------------------------- Syntax Validation --------------------------- */

function validateCssSyntax(code) {
    const stack = [];
    let inString = '';
    let inComment = false;
    const pairs = { '{': '}', '(': ')', '[': ']' };
    const closers = new Set(Object.values(pairs));

    for (let i = 0; i < code.length; i++) {
        const ch = code[i];
        const next = code[i + 1];

        if (inComment) {
            if (ch === '*' && next === '/') {
                inComment = false;
                i++;
            }
            continue;
        }

        if (inString) {
            if (ch === '\\') {
                i++;
            } else if (ch === inString) {
                inString = '';
            }
            continue;
        }

        if (ch === '/' && next === '*') {
            inComment = true;
            i++;
            continue;
        }

        if (ch === '"' || ch === "'") {
            inString = ch;
            continue;
        }

        if (pairs[ch]) {
            stack.push(pairs[ch]);
        } else if (closers.has(ch)) {
            if (stack.length === 0 || stack.pop() !== ch) {
                return { status: 'invalid', message: `Unexpected "${ch}"` };
            }
        }
    }

    if (inComment) return { status: 'invalid', message: 'Unclosed comment' };
    if (inString) return { status: 'invalid', message: 'Unclosed string' };
    if (stack.length > 0) return { status: 'invalid', message: `Missing "${stack[stack.length - 1]}"` };
    return { status: 'valid', message: 'Valid CSS syntax' };
}

function validateXmlSyntax(code) {
    const trimmed = code.trim();
    const isHtmlDoc = /^<!doctype\s+html/i.test(trimmed) || /<html[\s>]/i.test(trimmed);
    const name = elements.nameInput.value.trim().toLowerCase();
    if (isHtmlDoc || name.endsWith('.html') || name.endsWith('.htm')) {
        return null;
    }

    const parser = new DOMParser();
    const doc = parser.parseFromString(code, 'application/xml');
    const errorEl = doc.querySelector('parsererror');
    if (errorEl) {
        const msg = (errorEl.textContent || 'Invalid XML').trim().split('\n')[0];
        return { status: 'invalid', message: msg };
    }
    return { status: 'valid', message: 'Valid XML syntax' };
}

function validateSyntax(code, lang) {
    if (!code.trim() || !lang || lang === 'plaintext') {
        return null;
    }

    if (lang === 'json') {
        try {
            JSON.parse(code);
            return { status: 'valid', message: 'Valid JSON' };
        } catch (err) {
            return { status: 'invalid', message: err.message || 'Invalid JSON' };
        }
    }

    if (lang === 'javascript') {
        if (/^\s*(import|export)\b/m.test(code)) {
            return null;
        }
        try {
            // Parses without executing
            new Function(code);
            return { status: 'valid', message: 'Valid JavaScript syntax' };
        } catch (err) {
            return { status: 'invalid', message: err.message || 'Invalid JavaScript syntax' };
        }
    }

    if (lang === 'xml') {
        return validateXmlSyntax(code);
    }

    if (lang === 'css') {
        return validateCssSyntax(code);
    }

    return null;
}

function updateSyntaxBadge(code, lang) {
    const result = validateSyntax(code, lang);
    const badge = elements.syntaxBadge;
    if (!result) {
        badge.hidden = true;
        badge.className = 'syntax-badge';
        badge.textContent = '';
        badge.removeAttribute('title');
        return;
    }

    badge.hidden = false;
    badge.className = `syntax-badge is-${result.status}`;
    badge.textContent = result.status === 'valid' ? '✓ valid' : '✕ invalid';
    badge.title = result.message;
}

function syncBlockScroll(ref) {
    ref.preEl.scrollTop = ref.textarea.scrollTop;
    ref.preEl.scrollLeft = ref.textarea.scrollLeft;
}

/* ----------------------------- KeyValue API ----------------------------- */

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function shouldRetryStatus(status) {
    return status === 429 || status >= 500;
}

async function fetchWithRetry(url, options = {}, maxRetries = API_MAX_RETRIES) {
    let lastError;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            const res = await fetch(url, options);
            if (res.ok || !shouldRetryStatus(res.status) || attempt === maxRetries) {
                return res;
            }
            lastError = new Error(`HTTP ${res.status}`);
        } catch (err) {
            lastError = err;
            if (attempt === maxRetries) {
                throw lastError;
            }
        }

        const backoff = API_RETRY_BASE_DELAY_MS * Math.pow(2, attempt);
        const jitter = Math.floor(Math.random() * 100);
        await sleep(backoff + jitter);
    }

    throw lastError || new Error('Request failed');
}

function buildGetValueUrl(itemKey) {
    return `${API_BASE}/GetValue/${encodeURIComponent(APP_KEY)}/${encodeURIComponent(itemKey)}`;
}

async function getValue(itemKey) {
    const res = await fetchWithRetry(buildGetValueUrl(itemKey));
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
    }
    const raw = await res.text();
    return unwrapApiString(raw);
}

function getMaxValueLengthForKey(itemKey) {
    const encodedKeyLen = encodeURIComponent(itemKey).length;
    return Math.max(0, MAX_PATH_LENGTH - UPDATE_PATH_PREFIX.length - encodedKeyLen - 1);
}

async function updateValue(itemKey, itemVal) {
    const maxLen = getMaxValueLengthForKey(itemKey);
    if (itemVal.length > maxLen) {
        throw new Error(`Value exceeds URL limit (${itemVal.length} / ${maxLen})`);
    }
    const res = await fetchWithRetry(
        `${API_BASE}/UpdateValue/${encodeURIComponent(APP_KEY)}/${encodeURIComponent(itemKey)}/${itemVal}`,
        { method: 'POST' }
    );
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
    }
    return res.text();
}

function unwrapApiString(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    try {
        const parsed = JSON.parse(trimmed);
        return typeof parsed === 'string' ? parsed : JSON.stringify(parsed);
    } catch {
        if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
            return trimmed.slice(1, -1);
        }
        return trimmed;
    }
}

/* ------------------------ Compression & Encoding ------------------------ */

function bytesToBase64Url(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
    const normalized = str.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (normalized.length % 4)) % 4;
    const binary = atob(normalized + '='.repeat(padLen));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

async function pipeThroughStream(bytes, stream) {
    const writer = stream.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const buffer = await new Response(stream.readable).arrayBuffer();
    return new Uint8Array(buffer);
}

/**
 * Encodes a UTF-8 string using either deflate-raw + base64url (prefix "1")
 * or plain base64url (prefix "0"), choosing whichever yields fewer chars.
 */
async function encodeText(text) {
    const rawBytes = textEncoder.encode(text);
    const plain = `0${bytesToBase64Url(rawBytes)}`;

    if (typeof CompressionStream === 'undefined') {
        return { encoded: plain, rawLength: rawBytes.length, compressed: false };
    }

    const compressedBytes = await pipeThroughStream(rawBytes, new CompressionStream('deflate-raw'));
    const deflated = `1${bytesToBase64Url(compressedBytes)}`;

    if (deflated.length < plain.length) {
        return { encoded: deflated, rawLength: rawBytes.length, compressed: true };
    }
    return { encoded: plain, rawLength: rawBytes.length, compressed: false };
}

async function decodeText(encoded) {
    if (!encoded) return '';
    const prefix = encoded[0];
    const body = encoded.slice(1);

    if (prefix === '1') {
        if (typeof DecompressionStream === 'undefined') {
            throw new Error('This browser does not support DecompressionStream.');
        }
        const bytes = base64UrlToBytes(body);
        const decompressed = await pipeThroughStream(bytes, new DecompressionStream('deflate-raw'));
        return textDecoder.decode(decompressed);
    }

    if (prefix === '0') {
        return textDecoder.decode(base64UrlToBytes(body));
    }

    return textDecoder.decode(base64UrlToBytes(encoded));
}

/* --------------------- Encryption (AES-256-GCM) ------------------------- */

function isEncryptedValue(encoded) {
    return typeof encoded === 'string' && (encoded[0] === ENC_PREFIX_HEAD || encoded[0] === ENC_PREFIX_CONT);
}

async function packCompressBytes(text) {
    const rawBytes = textEncoder.encode(text);
    const plain = new Uint8Array(1 + rawBytes.length);
    plain[0] = 0;
    plain.set(rawBytes, 1);

    if (typeof CompressionStream === 'undefined') {
        return plain;
    }

    const compressedBytes = await pipeThroughStream(rawBytes, new CompressionStream('deflate-raw'));
    if (compressedBytes.length + 1 < plain.length) {
        const deflated = new Uint8Array(1 + compressedBytes.length);
        deflated[0] = 1;
        deflated.set(compressedBytes, 1);
        return deflated;
    }
    return plain;
}

async function unpackCompressBytes(packed) {
    if (!packed || packed.length === 0) return '';
    const flag = packed[0];
    const body = packed.subarray(1);

    if (flag === 1) {
        if (typeof DecompressionStream === 'undefined') {
            throw new Error('This browser does not support DecompressionStream.');
        }
        const decompressed = await pipeThroughStream(body, new DecompressionStream('deflate-raw'));
        return textDecoder.decode(decompressed);
    }
    return textDecoder.decode(body);
}

async function deriveAesKey(password, salt) {
    const keyMaterial = await crypto.subtle.importKey(
        'raw',
        textEncoder.encode(password),
        'PBKDF2',
        false,
        ['deriveKey']
    );
    return crypto.subtle.deriveKey(
        {
            name: 'PBKDF2',
            salt,
            iterations: ENC_PBKDF2_ITERATIONS,
            hash: 'SHA-256',
        },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
    );
}

function derivePartIv(ivBase, partIndex) {
    const iv = new Uint8Array(ivBase);
    const view = new DataView(iv.buffer, iv.byteOffset, iv.byteLength);
    const offset = iv.length - 4;
    view.setUint32(offset, (view.getUint32(offset) ^ partIndex) >>> 0);
    return iv;
}

async function encryptPart(text, key, salt, ivBase, partIndex) {
    const packed = await packCompressBytes(text);
    const iv = derivePartIv(ivBase, partIndex);
    const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, packed);
    const cipherBytes = new Uint8Array(cipherBuf);

    if (partIndex === 0) {
        const combined = new Uint8Array(salt.length + ivBase.length + cipherBytes.length);
        combined.set(salt, 0);
        combined.set(ivBase, salt.length);
        combined.set(cipherBytes, salt.length + ivBase.length);
        return `${ENC_PREFIX_HEAD}${bytesToBase64Url(combined)}`;
    }
    return `${ENC_PREFIX_CONT}${bytesToBase64Url(cipherBytes)}`;
}

async function decryptHeadPart(encoded, password) {
    const combined = base64UrlToBytes(encoded.slice(1));
    if (combined.length < ENC_SALT_BYTES + ENC_IV_BYTES + ENC_TAG_BYTES + 1) {
        throw new Error('Encrypted payload is truncated or invalid.');
    }
    const salt = combined.subarray(0, ENC_SALT_BYTES);
    const ivBase = combined.subarray(ENC_SALT_BYTES, ENC_SALT_BYTES + ENC_IV_BYTES);
    const cipherBytes = combined.subarray(ENC_SALT_BYTES + ENC_IV_BYTES);
    const key = await deriveAesKey(password, salt);

    let plainBuf;
    try {
        plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: derivePartIv(ivBase, 0) }, key, cipherBytes);
    } catch {
        throw new Error('Wrong password or corrupted encrypted data.');
    }

    const text = await unpackCompressBytes(new Uint8Array(plainBuf));
    return { text, key, salt, ivBase };
}

async function decryptContPart(encoded, key, ivBase, partIndex) {
    const cipherBytes = base64UrlToBytes(encoded.slice(1));
    let plainBuf;
    try {
        plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: derivePartIv(ivBase, partIndex) }, key, cipherBytes);
    } catch {
        throw new Error('Wrong password or corrupted encrypted part.');
    }
    return unpackCompressBytes(new Uint8Array(plainBuf));
}

async function estimateEncodedLength(text, partIndex, isEncrypted) {
    if (!isEncrypted) {
        const { encoded, rawLength, compressed } = await encodeText(text);
        return { length: encoded.length, rawLength, compressed };
    }
    const packed = await packCompressBytes(text);
    const overhead = partIndex === 0
        ? ENC_SALT_BYTES + ENC_IV_BYTES + ENC_TAG_BYTES
        : ENC_TAG_BYTES;
    const totalBytes = packed.length + overhead;
    const b64Len = Math.ceil((totalBytes * 4) / 3);
    return {
        length: 1 + b64Len,
        rawLength: textEncoder.encode(text).length,
        compressed: packed[0] === 1,
    };
}

function nowTs() {
    return Math.floor(Date.now() / 1000).toString(36);
}

function formatTimestamp(ts36) {
    if (!ts36 || typeof ts36 !== 'string') return '';
    const sec = parseInt(ts36, 36);
    if (!Number.isFinite(sec) || sec <= 0) return '';
    const d = new Date(sec * 1000);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function cleanPasteName(name) {
    return name.replace(/[\r\n\x1f]+/g, ' ').trim();
}

function formatNameHeader(name, ts = '') {
    const cleanName = cleanPasteName(name);
    return ts ? `${cleanName}${TS_MARKER}${ts}` : cleanName;
}

function parseNameHeader(headerLine) {
    const sepIdx = headerLine.indexOf(TS_MARKER);
    if (sepIdx === -1) {
        return { name: headerLine, ts: '' };
    }
    return {
        name: headerLine.slice(0, sepIdx),
        ts: headerLine.slice(sepIdx + 1),
    };
}

function serializePaste(name, content, ts = '') {
    return `${formatNameHeader(name, ts)}\n${content}`;
}

function parsePaste(raw) {
    const idx = raw.indexOf('\n');
    if (idx === -1) {
        return { name: '', ts: '', content: raw };
    }
    const { name, ts } = parseNameHeader(raw.slice(0, idx));
    return {
        name,
        ts,
        content: raw.slice(idx + 1),
    };
}

function serializeMultiPart(index, nextId, name, chunk, ts = '') {
    if (index === 0) {
        return `${PART_MARKER}${nextId}\n${formatNameHeader(name, ts)}\n${chunk}`;
    }
    return `${PART_MARKER}${nextId}\n${chunk}`;
}

function parseStoredPayload(raw) {
    if (raw.startsWith(PART_MARKER)) {
        const nlIdx = raw.indexOf('\n');
        if (nlIdx !== -1) {
            return {
                isMultiPart: true,
                nextId: raw.slice(1, nlIdx),
                rest: raw.slice(nlIdx + 1),
            };
        }
    }
    return {
        isMultiPart: false,
        nextId: '',
        rest: raw,
    };
}

/* ------------------------------- Chunking ------------------------------- */

async function chunkFits(index, name, chunk, isEncrypted = false) {
    const payload = serializeMultiPart(index, DUMMY_NEXT_ID, name, chunk, DUMMY_TS);
    const { length } = await estimateEncodedLength(payload, index, isEncrypted);
    return length <= CHUNK_TARGET_LENGTH;
}

function avoidSurrogateSplit(text, index) {
    if (index > 0 && index < text.length) {
        const prev = text.charCodeAt(index - 1);
        const curr = text.charCodeAt(index);
        if (prev >= 0xd800 && prev <= 0xdbff && curr >= 0xdc00 && curr <= 0xdfff) {
            return index - 1;
        }
    }
    return index;
}

/**
 * Splits `fullText` losslessly into chunks where each chunk's compressed
 * multi-part payload fits within MAX_VALUE_LENGTH.
 * Prefers splitting on line boundaries before falling back to character splits.
 */
async function splitTextIntoChunks(name, fullText, isEncrypted = elements.encryptCheckbox.checked) {
    const single = await estimateEncodedLength(serializePaste(name, fullText, DUMMY_TS), 0, isEncrypted);
    if (single.length <= MAX_VALUE_LENGTH) {
        return [fullText];
    }

    const lines = fullText.match(/[^\n]*\n|[^\n]+/g) || [fullText];
    const chunks = [];
    let partIndex = 0;
    let lineOffset = 0;

    while (lineOffset < lines.length) {
        // Check if all remaining lines fit in this part
        const remainingAll = lines.slice(lineOffset).join('');
        if (await chunkFits(partIndex, name, remainingAll, isEncrypted)) {
            chunks.push(remainingAll);
            break;
        }

        // Binary search the maximum number of complete lines that fit
        let low = 1;
        let high = lines.length - lineOffset;
        let bestLineCount = 0;

        while (low <= high) {
            const mid = Math.floor((low + high) / 2);
            const candidate = lines.slice(lineOffset, lineOffset + mid).join('');
            if (await chunkFits(partIndex, name, candidate, isEncrypted)) {
                bestLineCount = mid;
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }

        if (bestLineCount > 0) {
            chunks.push(lines.slice(lineOffset, lineOffset + bestLineCount).join(''));
            lineOffset += bestLineCount;
            partIndex++;
            continue;
        }

        // Single line is too big for one chunk: split by character index
        const hugeLine = lines[lineOffset];
        let charLow = 1;
        let charHigh = hugeLine.length;
        let bestCharCount = 1;

        while (charLow <= charHigh) {
            let mid = Math.floor((charLow + charHigh) / 2);
            mid = avoidSurrogateSplit(hugeLine, mid);
            if (mid < 1) mid = 1;
            const candidate = hugeLine.slice(0, mid);
            if (await chunkFits(partIndex, name, candidate, isEncrypted)) {
                bestCharCount = mid;
                charLow = mid + 1;
            } else {
                charHigh = mid - 1;
            }
        }

        chunks.push(hugeLine.slice(0, bestCharCount));
        const remainder = hugeLine.slice(bestCharCount);
        if (remainder) {
            lines[lineOffset] = remainder;
        } else {
            lineOffset++;
        }
        partIndex++;
    }

    return chunks.length > 0 ? chunks : [''];
}

/* ----------------------------- Editor Blocks ---------------------------- */

function getParts() {
    if (blockRefs.length === 0) return [''];
    return blockRefs.map((ref) => ref.textarea.value);
}

function getFullContent() {
    return getParts().join('');
}

function setPartSaveStatus(ref, state, message = '') {
    const badge = ref?.statusBadge;
    if (!badge) return;

    badge.className = 'part-status-badge';
    badge.removeAttribute('title');

    if (!state) {
        badge.hidden = true;
        badge.textContent = '';
        return;
    }

    badge.hidden = false;
    if (state === 'saving') {
        badge.classList.add('is-saving');
        badge.textContent = 'Saving...';
    } else if (state === 'saved') {
        badge.classList.add('is-saved');
        badge.textContent = '✓ Saved';
        if (message) badge.title = message;
    } else if (state === 'error') {
        badge.classList.add('is-error');
        badge.textContent = '✕ Failed';
        if (message) badge.title = message;
    }
}

function renderEditorBlocks(parts, { focusIndex = -1, caretPos = -1 } = {}) {
    const safeParts = parts.length > 0 ? parts : [''];
    elements.editorBlocks.innerHTML = '';
    elements.editorBlocks.setAttribute('data-count', String(safeParts.length));
    blockRefs = [];

    safeParts.forEach((value, idx) => {
        const block = document.createElement('div');
        block.className = 'editor-block';

        const header = document.createElement('div');
        header.className = 'editor-block-header';

        const title = document.createElement('span');
        title.className = 'editor-block-title';
        title.textContent = `Part ${idx + 1} / ${safeParts.length}`;

        const actions = document.createElement('div');
        actions.className = 'editor-block-actions';

        const statusBadge = document.createElement('span');
        statusBadge.className = 'part-status-badge';
        statusBadge.hidden = true;

        const sizeBadge = document.createElement('span');
        sizeBadge.className = 'part-size-badge';
        sizeBadge.textContent = `0 / ${MAX_VALUE_LENGTH}`;

        const copyPartBtn = document.createElement('button');
        copyPartBtn.type = 'button';
        copyPartBtn.className = 'btn-link';
        copyPartBtn.textContent = 'Copy';

        actions.appendChild(statusBadge);
        actions.appendChild(sizeBadge);
        actions.appendChild(copyPartBtn);

        if (safeParts.length > 1) {
            const removePartBtn = document.createElement('button');
            removePartBtn.type = 'button';
            removePartBtn.className = 'btn-link';
            removePartBtn.textContent = 'Clear';
            removePartBtn.title = `Remove Part ${idx + 1} block`;
            removePartBtn.addEventListener('click', () => {
                const nextParts = getParts().filter((_, i) => i !== idx);
                const nextFocus = Math.max(0, idx - 1);
                renderEditorBlocks(nextParts, { focusIndex: nextFocus });
                if (nextParts.length > 1) {
                    elements.editorModeLabel.textContent = `Split into ${nextParts.length} parts`;
                } else {
                    elements.editorModeLabel.textContent = 'New snippet';
                }
                updateSizeMeter();
            });
            actions.appendChild(removePartBtn);
        }

        header.appendChild(title);
        header.appendChild(actions);

        const container = document.createElement('div');
        container.className = 'code-container';

        const preEl = document.createElement('pre');
        preEl.className = 'code-highlight';
        preEl.setAttribute('aria-hidden', 'true');

        const codeEl = document.createElement('code');
        preEl.appendChild(codeEl);

        const textarea = document.createElement('textarea');
        textarea.className = 'code-editor';
        textarea.placeholder = idx === 0
            ? 'Paste your code or text here... (Ctrl/Cmd + S to save)'
            : `Continuation (Part ${idx + 1})...`;
        textarea.spellcheck = false;
        textarea.setAttribute('autocapitalize', 'off');
        textarea.setAttribute('autocomplete', 'off');
        textarea.setAttribute('autocorrect', 'off');
        textarea.value = value;

        container.appendChild(preEl);
        container.appendChild(textarea);

        block.appendChild(header);
        block.appendChild(container);
        elements.editorBlocks.appendChild(block);

        const ref = { block, preEl, codeEl, textarea, sizeBadge, statusBadge };
        blockRefs.push(ref);

        copyPartBtn.addEventListener('click', () => {
            copyToClipboard(textarea.value, `Part ${idx + 1} copied to clipboard.`);
        });

        textarea.addEventListener('input', () => {
            setPartSaveStatus(ref, '');
            updateAllHighlights();
            updateSizeMeter({ autoSplitSingle: blockRefs.length === 1 });
        });

        textarea.addEventListener('paste', () => {
            setTimeout(async () => {
                await resplitCurrentContent({ keepFocus: true });
            }, 0);
        });

        textarea.addEventListener('scroll', () => syncBlockScroll(ref));

        textarea.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                handleSave();
                return;
            }

            if (e.key === 'Tab') {
                e.preventDefault();
                const { selectionStart, selectionEnd, value: cur } = textarea;
                textarea.value = `${cur.slice(0, selectionStart)}  ${cur.slice(selectionEnd)}`;
                textarea.selectionStart = textarea.selectionEnd = selectionStart + 2;
                updateAllHighlights();
                updateSizeMeter({ autoSplitSingle: blockRefs.length === 1 });
            }
        });
    });

    elements.copyCodeBtn.textContent = safeParts.length > 1 ? 'Copy All' : 'Copy';
    updateAllHighlights();

    if (focusIndex >= 0 && blockRefs[focusIndex]) {
        const target = blockRefs[focusIndex].textarea;
        target.focus();
        if (caretPos >= 0) {
            const clamped = Math.min(caretPos, target.value.length);
            target.selectionStart = target.selectionEnd = clamped;
        }
    }
}

async function resplitCurrentContent({ keepFocus = false } = {}) {
    const name = elements.nameInput.value;
    const fullText = getFullContent();
    if (!fullText) return;

    const currentParts = getParts();
    const chunks = await splitTextIntoChunks(name, fullText);

    const changed =
        chunks.length !== currentParts.length ||
        chunks.some((c, i) => c !== currentParts[i]);

    if (!changed) {
        updateSizeMeter();
        return;
    }

    let focusIndex = -1;
    let caretPos = -1;
    if (keepFocus && document.activeElement && document.activeElement.classList.contains('code-editor')) {
        const activeIdx = blockRefs.findIndex((r) => r.textarea === document.activeElement);
        if (activeIdx !== -1) {
            const offsetBefore = currentParts.slice(0, activeIdx).join('').length;
            const globalCaret = offsetBefore + document.activeElement.selectionStart;
            let acc = 0;
            for (let i = 0; i < chunks.length; i++) {
                if (globalCaret <= acc + chunks[i].length || i === chunks.length - 1) {
                    focusIndex = i;
                    caretPos = globalCaret - acc;
                    break;
                }
                acc += chunks[i].length;
            }
        }
    }

    renderEditorBlocks(chunks, { focusIndex, caretPos });
    if (chunks.length > 1) {
        elements.editorModeLabel.textContent = `Split into ${chunks.length} parts`;
    } else if (elements.editorModeLabel.textContent.startsWith('Split into ')) {
        elements.editorModeLabel.textContent = 'New snippet';
    }
    await updateSizeMeter();
}

/* ------------------------------- Helpers -------------------------------- */

function generateId(length = ID_LENGTH) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    let id = '';
    for (let i = 0; i < length; i++) {
        id += ID_ALPHABET[bytes[i] % ID_ALPHABET.length];
    }
    return id;
}

function generateUniqueIds(count) {
    const set = new Set();
    while (set.size < count) {
        set.add(generateId());
    }
    return Array.from(set);
}

function buildPasteUrl(id) {
    return `${window.location.origin}/${id}`;
}

function getPasteIdFromUrl() {
    try {
        const redirectedId = sessionStorage.getItem(REDIRECT_ID_KEY);
        if (redirectedId) {
            sessionStorage.removeItem(REDIRECT_ID_KEY);
            return redirectedId.trim();
        }
    } catch {
        // Ignore sessionStorage errors
    }

    const fromPath = window.location.pathname.replace(/^\/+|\/+$/g, '');
    if (fromPath && fromPath !== 'index.html') {
        return fromPath;
    }

    return '';
}

function setUrlForPaste(id) {
    const nextPath = id ? `/${id}` : '/';
    if (window.location.pathname !== nextPath || window.location.search) {
        window.history.replaceState(null, '', nextPath);
    }
}

function showResultBar(id) {
    const url = buildPasteUrl(id);
    elements.resultLink.href = url;
    elements.resultLink.textContent = url;
    elements.resultBar.hidden = false;
}

function hideResultBar() {
    elements.resultBar.hidden = true;
}

async function copyToClipboard(text, successMsg) {
    try {
        await navigator.clipboard.writeText(text);
        showToast(successMsg, 'success');
    } catch {
        showToast('Failed to copy to clipboard.', 'error');
    }
}

const QR_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"></rect><rect x="14" y="3" width="7" height="7" rx="1"></rect><rect x="3" y="14" width="7" height="7" rx="1"></rect><rect x="14" y="14" width="3" height="3"></rect><line x1="21" y1="14" x2="21" y2="17"></line><line x1="14" y1="21" x2="17" y2="21"></line><line x1="21" y1="21" x2="21" y2="21"></line></svg>`;
const VIEW_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
const LOAD_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>`;
const TRASH_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>`;
const DB_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path></svg>`;

let activeQrUrl = '';
let activeViewPaste = null;
let activeDecodedText = '';
let savedSnapshot = '\x00';

function getEditorSnapshot() {
    return `${elements.nameInput.value}\x00${getFullContent()}`;
}

function markEditorSaved() {
    savedSnapshot = getEditorSnapshot();
}

function hasUnsavedChanges() {
    const current = getEditorSnapshot();
    return current !== '\x00' && current !== savedSnapshot;
}

function confirmDiscardUnsaved() {
    if (!hasUnsavedChanges()) return true;
    return window.confirm('You have unsaved changes. Discard them and continue?');
}

function openQrModal(url, label = '') {
    if (!url) return;
    if (typeof window.qrcode !== 'function') {
        showToast('QR generator is still loading, please try again.', 'error');
        return;
    }

    try {
        const qr = window.qrcode(0, 'M');
        qr.addData(url);
        qr.make();
        elements.qrCodeContainer.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
        elements.qrModalTitle.textContent = label ? `QR: ${label}` : 'QR Code';
        elements.qrModalUrl.textContent = url;
        activeQrUrl = url;
        elements.qrModal.hidden = false;
    } catch (err) {
        console.error('QR generation error:', err);
        showToast('Failed to generate QR code.', 'error');
    }
}

function openDecodeModal() {
    elements.decodeModal.hidden = false;
    elements.decodeInput.focus();
    updateDecodeOutput();
}

function closeDecodeModal() {
    elements.decodeModal.hidden = true;
}

async function updateDecodeOutput() {
    const rawInput = unwrapApiString(elements.decodeInput.value.trim());
    if (!rawInput) {
        elements.decodeMeta.hidden = true;
        elements.decodeMeta.textContent = '';
        elements.decodePasswordRow.hidden = true;
        elements.decodeOutput.textContent = '';
        elements.decodeCopyBtn.disabled = true;
        activeDecodedText = '';
        return;
    }

    const encrypted = rawInput[0] === ENC_PREFIX_HEAD;
    const encryptedCont = rawInput[0] === ENC_PREFIX_CONT;
    elements.decodePasswordRow.hidden = !encrypted;

    const mode = rawInput[0] === '1'
        ? 'deflate-raw'
        : rawInput[0] === '0'
            ? 'plain b64url'
            : encrypted
                ? 'AES-256-GCM (head)'
                : encryptedCont
                    ? 'AES-256-GCM (continuation)'
                    : 'legacy b64url';

    if (encryptedCont) {
        activeDecodedText = '';
        elements.decodeMeta.textContent = mode;
        elements.decodeMeta.hidden = false;
        elements.decodeOutput.textContent = 'Continuation parts require the head part (starts with "2") to derive the salt and IV.';
        elements.decodeCopyBtn.disabled = true;
        return;
    }

    let decoded;
    try {
        if (encrypted) {
            const password = elements.decodePasswordInput.value;
            if (!password) {
                activeDecodedText = '';
                elements.decodeMeta.textContent = `${mode} • password required`;
                elements.decodeMeta.hidden = false;
                elements.decodeOutput.textContent = 'Enter the password above to decrypt this value.';
                elements.decodeCopyBtn.disabled = true;
                return;
            }
            const res = await decryptHeadPart(rawInput, password);
            decoded = res.text;
        } else {
            decoded = await decodeText(rawInput);
        }
    } catch (err) {
        activeDecodedText = '';
        elements.decodeMeta.textContent = encrypted ? 'Decryption failed' : 'Invalid encoded value';
        elements.decodeMeta.hidden = false;
        elements.decodeOutput.textContent = `Decode error: ${err.message}`;
        elements.decodeCopyBtn.disabled = true;
        return;
    }

    try {
        const stored = parseStoredPayload(decoded);
        const meta = [mode, `${rawInput.length} -> ${decoded.length} chars`];
        let outputText = decoded;

        if (stored.isMultiPart) {
            meta.push(stored.nextId ? `multi-part (next: /${stored.nextId})` : 'multi-part (last)');
            outputText = stored.rest;
        }

        const firstLineIdx = outputText.indexOf('\n');
        const firstLine = firstLineIdx === -1 ? outputText : outputText.slice(0, firstLineIdx);
        if (firstLine.includes(TS_MARKER)) {
            const { name, ts } = parseNameHeader(firstLine);
            const formattedDate = formatTimestamp(ts);
            if (formattedDate) meta.push(formattedDate);
            const body = firstLineIdx === -1 ? '' : outputText.slice(firstLineIdx + 1);
            outputText = `Name: ${name || 'Untitled'}\nSaved: ${formattedDate || ts}\n---\n${body}`;
        } else if (decoded.includes('\t')) {
            const lines = decoded.split(/\r?\n/).filter(Boolean);
            const isTsvHistory = lines.every((l) => l.split('\t').length >= 2);
            if (isTsvHistory) {
                meta.push(`TSV history (${lines.length})`);
                outputText = lines
                    .map((line) => {
                        const [id = '', name = '', ts = ''] = line.split('\t');
                        const dt = formatTimestamp(ts);
                        return dt ? `${id}\t${name}\t${dt}` : `${id}\t${name}`;
                    })
                    .join('\n');
            }
        }

        activeDecodedText = outputText;
        elements.decodeMeta.textContent = meta.join(' • ');
        elements.decodeMeta.hidden = false;
        elements.decodeOutput.textContent = outputText;
        elements.decodeCopyBtn.disabled = false;
    } catch (err) {
        activeDecodedText = '';
        elements.decodeMeta.textContent = 'Invalid encoded value';
        elements.decodeMeta.hidden = false;
        elements.decodeOutput.textContent = `Decode error: ${err.message}`;
        elements.decodeCopyBtn.disabled = true;
    }
}

function closeQrModal() {
    elements.qrModal.hidden = true;
    activeQrUrl = '';
}

function closeViewModal() {
    elements.viewModal.hidden = true;
    elements.viewModalCode.textContent = '';
    elements.viewModalCode.className = '';
    elements.viewModalRawSection.hidden = true;
    elements.viewModalRaw.textContent = '';
    activeViewPaste = null;
}

async function openViewModal(id, fallbackName = '') {
    elements.viewModalTitle.textContent = fallbackName || id;
    elements.viewModalMeta.textContent = `/${id}`;
    elements.viewModalMeta.hidden = false;
    elements.viewModalCode.textContent = 'Loading...';
    elements.viewModalCode.className = '';
    elements.viewModalRawSection.hidden = true;
    elements.viewModalRaw.textContent = '';
    elements.viewModalCopy.disabled = true;
    elements.viewModalLoad.disabled = true;
    activeViewPaste = { id, content: '' };
    elements.viewModal.hidden = false;

    try {
        const paste = await fetchPasteById(id);
        if (!paste) {
            elements.viewModalCode.textContent = `Paste "${id}" was not found.`;
            return;
        }
        const fullContent = paste.parts.join('');
        activeViewPaste = { id, name: paste.name, content: fullContent, parts: paste.parts };
        elements.viewModalTitle.textContent = paste.name || fallbackName || id;
        const formattedDate = formatTimestamp(paste.ts);
        const metaParts = [`/${id}`];
        if (paste.parts.length > 1) metaParts.push(`${paste.parts.length} parts`);
        if (formattedDate) metaParts.push(formattedDate);
        elements.viewModalMeta.textContent = metaParts.join(' • ');

        if (paste.rawParts && paste.rawParts.length > 0) {
            elements.viewModalRawLabel.textContent = paste.rawParts.length > 1
                ? `Encoded Values (${paste.rawParts.length} parts)`
                : 'Encoded Value';
            elements.viewModalRaw.textContent = paste.rawParts.length > 1
                ? paste.rawParts.map((item, idx) => `Part ${idx + 1} (/${item.id}):\n${item.value}`).join('\n\n')
                : paste.rawParts[0].value;
            elements.viewModalRawSection.hidden = false;
        }

        const extLang = detectLanguageFromName(paste.name || fallbackName || '');
        if (typeof window.hljs !== 'undefined' && fullContent) {
            try {
                if (extLang && extLang !== 'plaintext' && window.hljs.getLanguage(extLang)) {
                    const res = window.hljs.highlight(fullContent, { language: extLang });
                    elements.viewModalCode.innerHTML = res.value;
                    elements.viewModalCode.className = `hljs language-${extLang}`;
                } else {
                    const res = window.hljs.highlightAuto(fullContent);
                    elements.viewModalCode.innerHTML = res.value;
                    elements.viewModalCode.className = 'hljs';
                }
            } catch {
                elements.viewModalCode.textContent = fullContent;
            }
        } else {
            elements.viewModalCode.textContent = fullContent;
        }

        elements.viewModalCopy.disabled = false;
        elements.viewModalLoad.disabled = false;
    } catch (err) {
        console.error('openViewModal error:', err);
        elements.viewModalCode.textContent = `Failed to load paste: ${err.message}`;
    }
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    elements.toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('closing');
        toast.addEventListener('animationend', () => toast.remove(), { once: true });
    }, 3500);
}

/* ------------------------------ Size Meter ------------------------------ */

async function updateSizeMeter({ autoSplitSingle = false } = {}) {
    const seq = ++meterSeq;
    const name = elements.nameInput.value;
    const parts = getParts();
    const fullText = parts.join('');

    if (!name && !fullText) {
        elements.meterFill.style.width = '0%';
        elements.meterFill.className = 'meter-fill';
        elements.sizeLabel.textContent = `0 / ${MAX_VALUE_LENGTH}`;
        elements.sizeLabel.parentElement.classList.remove('danger');
        elements.compressionLabel.hidden = true;
        elements.resplitBtn.hidden = true;
        elements.saveBtn.disabled = false;
        return;
    }

    try {
        const isEncrypted = elements.encryptCheckbox.checked;
        if (parts.length === 1) {
            const payload = serializePaste(name, fullText, DUMMY_TS);
            const { length: len, rawLength, compressed } = await estimateEncodedLength(payload, 0, isEncrypted);
            if (seq !== meterSeq) return;

            if (autoSplitSingle && len > MAX_VALUE_LENGTH) {
                await resplitCurrentContent({ keepFocus: true });
                return;
            }

            const pct = Math.min(100, (len / MAX_VALUE_LENGTH) * 100);
            elements.meterFill.style.width = `${pct}%`;
            elements.meterFill.className = 'meter-fill';
            elements.sizeLabel.parentElement.classList.remove('danger');
            elements.resplitBtn.hidden = true;

            if (len > MAX_VALUE_LENGTH) {
                elements.meterFill.classList.add('warning');
                elements.resplitBtn.hidden = false;
            } else if (len > MAX_VALUE_LENGTH * 0.85) {
                elements.meterFill.classList.add('warning');
            }

            elements.sizeLabel.textContent = `${len} / ${MAX_VALUE_LENGTH}`;
            elements.saveBtn.disabled = false;

            if (isEncrypted) {
                elements.compressionLabel.textContent = compressed ? 'AES + deflate' : 'AES';
                elements.compressionLabel.hidden = false;
            } else if (compressed && rawLength > 0) {
                const savedPct = Math.round((1 - len / rawLength) * 100);
                elements.compressionLabel.textContent = savedPct > 0 ? `-${savedPct}%` : 'deflate';
                elements.compressionLabel.hidden = false;
            } else {
                elements.compressionLabel.hidden = true;
            }
            return;
        }

        // Multi-part measurement
        let totalEncoded = 0;
        let totalRaw = 0;
        let anyOverflow = false;
        const maxCapacity = parts.length * MAX_VALUE_LENGTH;

        const results = await Promise.all(
            parts.map((chunk, idx) => {
                const nextId = idx < parts.length - 1 ? DUMMY_NEXT_ID : '';
                return estimateEncodedLength(serializeMultiPart(idx, nextId, name, chunk, DUMMY_TS), idx, isEncrypted);
            })
        );
        if (seq !== meterSeq) return;

        results.forEach(({ length: len, rawLength }, idx) => {
            totalEncoded += len;
            totalRaw += rawLength;

            const badge = blockRefs[idx]?.sizeBadge;
            if (badge) {
                badge.textContent = `${len} / ${MAX_VALUE_LENGTH}`;
                badge.className = 'part-size-badge';
                if (len > MAX_VALUE_LENGTH) {
                    badge.classList.add('danger');
                    anyOverflow = true;
                } else if (len > MAX_VALUE_LENGTH * 0.85) {
                    badge.classList.add('warning');
                }
            }
        });

        const pct = Math.min(100, (totalEncoded / maxCapacity) * 100);
        elements.meterFill.style.width = `${pct}%`;
        elements.meterFill.className = 'meter-fill';
        elements.sizeLabel.parentElement.classList.remove('danger');

        if (anyOverflow) {
            elements.meterFill.classList.add('warning');
        }

        elements.resplitBtn.hidden = !anyOverflow;
        elements.sizeLabel.textContent = `${parts.length} parts • ${totalEncoded} / ${maxCapacity}`;
        elements.saveBtn.disabled = false;

        if (totalRaw > 0) {
            const savedPct = Math.round((1 - totalEncoded / totalRaw) * 100);
            elements.compressionLabel.textContent = savedPct > 0 ? `-${savedPct}%` : 'deflate';
            elements.compressionLabel.hidden = false;
        } else {
            elements.compressionLabel.hidden = true;
        }
    } catch (err) {
        console.error('Size meter error:', err);
    }
}

/* ------------------------------- History -------------------------------- */

function normalizeHistoryEntry(entry) {
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        return {
            name: String(entry.name || 'Untitled'),
            ts: typeof entry.ts === 'string' ? entry.ts : '',
        };
    }
    return {
        name: String(entry || 'Untitled'),
        ts: '',
    };
}

function normalizeHistoryMap(rawMap) {
    const map = {};
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return map;
    for (const [id, value] of Object.entries(rawMap)) {
        if (id) {
            map[id] = normalizeHistoryEntry(value);
        }
    }
    return map;
}

function readLocalHistory() {
    try {
        const raw = localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY);
        if (!raw) return {};
        return normalizeHistoryMap(JSON.parse(raw));
    } catch {
        return {};
    }
}

function writeLocalHistory(map) {
    localHistory = map;
    try {
        localStorage.setItem(LOCAL_HISTORY_STORAGE_KEY, JSON.stringify(map));
    } catch (err) {
        console.error('Local history save error:', err);
    }
}

function addToLocalHistory(id, name, ts = '') {
    const nextMap = {
        ...localHistory,
        [id]: { name: name.trim() || 'Untitled', ts },
    };
    writeLocalHistory(nextMap);
}

function getCombinedHistory() {
    return { ...localHistory, ...remoteHistory };
}

function persistHistoryKey(key) {
    if (key) {
        localStorage.setItem(HISTORY_STORAGE_KEY, key);
    } else {
        localStorage.removeItem(HISTORY_STORAGE_KEY);
    }
}

function serializeHistoryMap(historyMap) {
    return Object.entries(historyMap)
        .map(([id, value]) => {
            const entry = normalizeHistoryEntry(value);
            const cleanId = String(id).replace(/[\t\r\n]+/g, '').trim();
            const cleanName = entry.name.replace(/[\t\r\n]+/g, ' ').trim() || 'Untitled';
            const cleanTs = entry.ts.replace(/[\t\r\n]+/g, '').trim();
            return cleanTs ? `${cleanId}\t${cleanName}\t${cleanTs}` : `${cleanId}\t${cleanName}`;
        })
        .join('\n');
}

function parseHistoryMap(rawText) {
    const trimmed = rawText.trim();
    if (!trimmed) return {};

    // Backward compatibility with existing JSON history entries
    if (trimmed.startsWith('{')) {
        return normalizeHistoryMap(JSON.parse(trimmed));
    }

    const map = {};
    for (const line of trimmed.split(/\r?\n/)) {
        if (!line) continue;
        const parts = line.split('\t');
        const id = (parts[0] || '').trim();
        const name = (parts[1] || '').trim();
        const ts = (parts[2] || '').trim();
        if (id) {
            map[id] = { name: name || 'Untitled', ts };
        }
    }
    return map;
}

async function fetchHistory(historyKey) {
    const raw = await getValue(historyKey);
    if (!raw || raw === "''") {
        return {};
    }
    const decoded = await decodeText(raw);
    return parseHistoryMap(decoded);
}

async function saveHistoryMap(historyKey, historyMap) {
    const serialized = serializeHistoryMap(historyMap);
    const { encoded } = await encodeText(serialized);
    const maxLen = getMaxValueLengthForKey(historyKey);
    if (encoded.length > maxLen) {
        throw new Error(`History is full (${encoded.length} / ${maxLen} chars).`);
    }
    await updateValue(historyKey, encoded);
}

async function loadHistory(historyKey, silent = false) {
    const key = historyKey.trim();
    persistHistoryKey(key);
    if (!key) {
        remoteHistory = {};
        renderHistory('');
        return;
    }

    elements.historyMeta.textContent = `loading: ${key}...`;

    try {
        remoteHistory = await fetchHistory(key);
        renderHistory(key);
        if (!silent) {
            const count = Object.keys(remoteHistory).length;
            showToast(`Loaded remote history (${count} items).`, 'success');
        }
    } catch (err) {
        console.error('History load error:', err);
        remoteHistory = {};
        renderHistory(key);
        if (!silent) {
            showToast(`Failed to load history: ${err.message}`, 'error');
        }
    }
}

async function addToHistory(historyKey, id, name, ts = '') {
    const key = historyKey.trim();
    if (!key) return;

    persistHistoryKey(key);
    const map = await fetchHistory(key).catch(() => ({}));
    map[id] = { name: name.trim() || 'Untitled', ts };
    await saveHistoryMap(key, map);
    remoteHistory = map;
    renderHistory(key);
}

async function removeFromHistory(id) {
    const key = elements.historyKeyInput.value.trim();

    if (Object.prototype.hasOwnProperty.call(localHistory, id)) {
        const nextLocal = { ...localHistory };
        delete nextLocal[id];
        writeLocalHistory(nextLocal);
    }

    if (key && Object.prototype.hasOwnProperty.call(remoteHistory, id)) {
        const nextRemote = { ...remoteHistory };
        delete nextRemote[id];
        try {
            await saveHistoryMap(key, nextRemote);
            remoteHistory = nextRemote;
            renderHistory(key);
            showToast('Removed from history.', 'info');
            return;
        } catch (err) {
            showToast(`Failed to update remote history: ${err.message}`, 'error');
            renderHistory(key);
            return;
        }
    }

    renderHistory(key);
    showToast('Removed from local history.', 'info');
}

async function collectPastePartIds(rootId) {
    const ids = [rootId];
    const seen = new Set([rootId]);
    let currentId = rootId;

    while (currentId) {
        const raw = await getValue(currentId);
        if (!raw || raw === "''") break;
        const decoded = await decodeText(raw);
        const parsed = parseStoredPayload(decoded);
        if (!parsed.isMultiPart || !parsed.nextId || seen.has(parsed.nextId)) break;
        seen.add(parsed.nextId);
        ids.push(parsed.nextId);
        currentId = parsed.nextId;
    }

    return ids;
}

async function deletePasteRemote(id, name = '') {
    const label = name ? `"${name}" (/${id})` : `/${id}`;
    const ok = window.confirm(`Permanently delete ${label} from remote storage and history?`);
    if (!ok) return;

    try {
        const partIds = await collectPastePartIds(id).catch(() => [id]);
        const results = await Promise.allSettled(
            partIds.map((partId) => updateValue(partId, "''"))
        );
        const failed = results.filter((r) => r.status === 'rejected').length;

        const key = elements.historyKeyInput.value.trim();
        if (Object.prototype.hasOwnProperty.call(localHistory, id)) {
            const nextLocal = { ...localHistory };
            delete nextLocal[id];
            writeLocalHistory(nextLocal);
        }
        if (key && Object.prototype.hasOwnProperty.call(remoteHistory, id)) {
            const nextRemote = { ...remoteHistory };
            delete nextRemote[id];
            await saveHistoryMap(key, nextRemote);
            remoteHistory = nextRemote;
        }
        renderHistory(key);

        if (failed > 0) {
            showToast(`Removed from history, but ${failed}/${partIds.length} remote parts failed to delete.`, 'error');
        } else {
            showToast(
                partIds.length > 1
                    ? `Deleted /${id} (${partIds.length} parts) from remote storage.`
                    : `Deleted /${id} from remote storage.`,
                'success'
            );
        }
    } catch (err) {
        console.error('deletePasteRemote error:', err);
        showToast(`Failed to delete from remote storage: ${err.message}`, 'error');
    }
}

function renderHistory(historyKey) {
    elements.historyList.innerHTML = '';

    const entries = Object.entries(getCombinedHistory()).reverse();
    elements.historyMeta.textContent = historyKey
        ? `local + ${historyKey} (${entries.length})`
        : `local (${entries.length})`;

    if (entries.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'history-empty';
        empty.textContent = 'No saved pastes yet.';
        elements.historyList.appendChild(empty);
        return;
    }

    for (const [id, rawEntry] of entries) {
        const entry = normalizeHistoryEntry(rawEntry);
        const name = entry.name;
        const formattedDate = formatTimestamp(entry.ts);
        const row = document.createElement('div');
        row.className = 'history-item';

        const link = document.createElement('a');
        link.className = 'history-item-link';
        link.href = `/${id}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        const idBadge = document.createElement('span');
        idBadge.className = 'history-item-id';
        idBadge.textContent = id;

        const nameEl = document.createElement('span');
        nameEl.className = 'history-item-name';
        nameEl.textContent = name || 'Untitled';

        link.appendChild(idBadge);
        link.appendChild(nameEl);

        if (formattedDate) {
            const dateEl = document.createElement('span');
            dateEl.className = 'history-item-date';
            dateEl.textContent = formattedDate;
            dateEl.title = `Saved ${formattedDate}`;
            link.appendChild(dateEl);
        }

        const inLocal = Object.prototype.hasOwnProperty.call(localHistory, id);
        const inRemote = Boolean(historyKey) && Object.prototype.hasOwnProperty.call(remoteHistory, id);
        const sourceBadge = document.createElement('span');
        sourceBadge.className = 'history-source-badge';
        if (inLocal && inRemote) {
            sourceBadge.classList.add('is-both');
            sourceBadge.textContent = `local + ${historyKey}`;
            sourceBadge.title = `Saved in localStorage and remote history "${historyKey}"`;
        } else if (inRemote) {
            sourceBadge.classList.add('is-remote');
            sourceBadge.textContent = historyKey;
            sourceBadge.title = `Remote history "${historyKey}"`;
        } else {
            sourceBadge.classList.add('is-local');
            sourceBadge.textContent = 'local';
            sourceBadge.title = 'Saved in localStorage';
        }

        const actionsWrap = document.createElement('div');
        actionsWrap.className = 'history-item-actions';

        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'history-item-qr';
        viewBtn.innerHTML = VIEW_ICON_SVG;
        viewBtn.title = `Preview /${id} in modal`;
        viewBtn.setAttribute('aria-label', `Preview /${id} in modal`);
        viewBtn.addEventListener('click', () => {
            openViewModal(id, name || '');
        });

        const loadBtn = document.createElement('button');
        loadBtn.type = 'button';
        loadBtn.className = 'history-item-qr';
        loadBtn.innerHTML = LOAD_ICON_SVG;
        loadBtn.title = `Load /${id} into editor`;
        loadBtn.setAttribute('aria-label', `Load /${id} into editor`);
        loadBtn.addEventListener('click', () => {
            if (!confirmDiscardUnsaved()) return;
            setUrlForPaste(id);
            loadPaste(id);
        });

        const qrBtn = document.createElement('button');
        qrBtn.type = 'button';
        qrBtn.className = 'history-item-qr';
        qrBtn.title = 'Show QR code';
        qrBtn.setAttribute('aria-label', `Show QR code for ${id}`);
        qrBtn.innerHTML = QR_ICON_SVG;
        qrBtn.addEventListener('click', () => {
            openQrModal(buildPasteUrl(id), name || id);
        });

        const apiUrlBtn = document.createElement('button');
        apiUrlBtn.type = 'button';
        apiUrlBtn.className = 'history-item-qr';
        apiUrlBtn.innerHTML = DB_ICON_SVG;
        apiUrlBtn.title = `Copy KeyValue API URL for /${id}`;
        apiUrlBtn.setAttribute('aria-label', `Copy KeyValue API URL for /${id}`);
        apiUrlBtn.addEventListener('click', () => {
            copyToClipboard(buildGetValueUrl(id), `KeyValue API URL copied for /${id}.`);
        });

        const deleteRemoteBtn = document.createElement('button');
        deleteRemoteBtn.type = 'button';
        deleteRemoteBtn.className = 'history-item-delete';
        deleteRemoteBtn.innerHTML = TRASH_ICON_SVG;
        deleteRemoteBtn.title = `Delete /${id} from remote storage`;
        deleteRemoteBtn.setAttribute('aria-label', `Delete /${id} from remote storage`);
        deleteRemoteBtn.addEventListener('click', () => deletePasteRemote(id, name || ''));

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'history-item-remove';
        removeBtn.title = 'Remove from history only';
        removeBtn.textContent = '✕';
        removeBtn.addEventListener('click', () => removeFromHistory(id));

        actionsWrap.appendChild(sourceBadge);
        actionsWrap.appendChild(viewBtn);
        actionsWrap.appendChild(loadBtn);
        actionsWrap.appendChild(qrBtn);
        actionsWrap.appendChild(apiUrlBtn);
        actionsWrap.appendChild(deleteRemoteBtn);
        actionsWrap.appendChild(removeBtn);

        row.appendChild(link);
        row.appendChild(actionsWrap);
        elements.historyList.appendChild(row);
    }
}

/* -------------------------------- Pastes -------------------------------- */

async function fetchPasteById(id, onProgress) {
    const firstRaw = await getValue(id);
    if (!firstRaw || firstRaw === "''") {
        return null;
    }

    let firstDecoded;
    let encContext = null;

    if (firstRaw[0] === ENC_PREFIX_HEAD) {
        const password = window.prompt(`Paste /${id} is encrypted. Enter password:`);
        if (password === null) {
            throw new Error('Decryption cancelled.');
        }
        const decrypted = await decryptHeadPart(firstRaw, password);
        firstDecoded = decrypted.text;
        encContext = { key: decrypted.key, ivBase: decrypted.ivBase };
    } else if (firstRaw[0] === ENC_PREFIX_CONT) {
        throw new Error('This is a continuation part of an encrypted paste. Open Part 1 instead.');
    } else {
        firstDecoded = await decodeText(firstRaw);
    }

    const firstPart = parseStoredPayload(firstDecoded);
    const rawParts = [{ id, value: firstRaw }];

    if (!firstPart.isMultiPart) {
        const { name, ts, content } = parsePaste(firstPart.rest);
        return { id, name, ts, parts: [content], rawParts, missingPartId: '', encrypted: Boolean(encContext) };
    }

    const { name, ts, content: firstChunk } = parsePaste(firstPart.rest);
    const parts = [firstChunk];
    const seen = new Set([id]);
    let nextId = firstPart.nextId;
    let missingPartId = '';

    while (nextId && !seen.has(nextId)) {
        seen.add(nextId);
        const partIdx = parts.length;
        if (onProgress) onProgress(partIdx + 1);
        const partRaw = await getValue(nextId);
        if (!partRaw || partRaw === "''") {
            missingPartId = nextId;
            break;
        }
        rawParts.push({ id: nextId, value: partRaw });
        const partDecoded = encContext
            ? await decryptContPart(partRaw, encContext.key, encContext.ivBase, partIdx)
            : await decodeText(partRaw);
        const parsed = parseStoredPayload(partDecoded);
        parts.push(parsed.rest);
        nextId = parsed.nextId;
    }

    return { id, name, ts, parts, rawParts, missingPartId, encrypted: Boolean(encContext) };
}

async function loadPaste(id) {
    elements.editorModeLabel.textContent = `Loading ${id}...`;
    try {
        const paste = await fetchPasteById(id, (partNum) => {
            elements.editorModeLabel.textContent = `Loading ${id} (part ${partNum})...`;
        });
        if (!paste) {
            showToast(`Paste "${id}" was not found.`, 'error');
            elements.editorModeLabel.textContent = 'New snippet';
            return;
        }
        if (paste.missingPartId) {
            showToast(`Missing part "${paste.missingPartId}" of paste "${id}".`, 'error');
        }

        elements.nameInput.value = paste.name;
        renderEditorBlocks(paste.parts);
        markEditorSaved();
        const formattedDate = formatTimestamp(paste.ts);
        const viewLabel = paste.parts.length > 1
            ? `Viewing /${id} (${paste.parts.length} parts)`
            : `Viewing /${id}`;
        elements.editorModeLabel.textContent = formattedDate
            ? `${viewLabel} • ${formattedDate}`
            : viewLabel;
        showResultBar(id);
        await updateSizeMeter();
    } catch (err) {
        console.error('loadPaste error:', err);
        showToast(`Failed to load paste: ${err.message}`, 'error');
        elements.editorModeLabel.textContent = 'New snippet';
    }
}

async function handleSave(e) {
    if (e) e.preventDefault();

    const name = elements.nameInput.value.trim();
    const content = getFullContent();
    const historyKey = elements.historyKeyInput.value.trim();
    const isEncrypted = elements.encryptCheckbox.checked;
    const encryptPassword = elements.encryptPasswordInput.value;

    if (!content.trim()) {
        showToast('Please enter some content before saving.', 'error');
        blockRefs[0]?.textarea.focus();
        return;
    }

    if (isEncrypted && !encryptPassword) {
        showToast('Please enter a password to encrypt this paste.', 'error');
        elements.encryptPasswordInput.focus();
        return;
    }

    elements.saveBtn.disabled = true;
    elements.saveBtn.textContent = 'Saving...';

    try {
        const ts = nowTs();
        let encSalt = null;
        let encIvBase = null;
        let encKey = null;

        if (isEncrypted) {
            encSalt = crypto.getRandomValues(new Uint8Array(ENC_SALT_BYTES));
            encIvBase = crypto.getRandomValues(new Uint8Array(ENC_IV_BYTES));
            encKey = await deriveAesKey(encryptPassword, encSalt);
        }

        const singlePayload = serializePaste(name, content, ts);
        const singleEncodedStr = isEncrypted
            ? await encryptPart(singlePayload, encKey, encSalt, encIvBase, 0)
            : (await encodeText(singlePayload)).encoded;

        let rootId;
        let savedParts;

        if (singleEncodedStr.length <= MAX_VALUE_LENGTH) {
            rootId = generateId();
            await updateValue(rootId, singleEncodedStr);
            savedParts = [content];
            renderEditorBlocks(savedParts);
        } else {
            savedParts = await splitTextIntoChunks(name, content, isEncrypted);
            const ids = generateUniqueIds(savedParts.length);
            rootId = ids[0];

            renderEditorBlocks(savedParts);
            blockRefs.forEach((ref) => setPartSaveStatus(ref, 'saving'));

            const encodedParts = await Promise.all(
                savedParts.map(async (chunk, idx) => {
                    const nextId = idx < savedParts.length - 1 ? ids[idx + 1] : '';
                    const payload = serializeMultiPart(idx, nextId, name, chunk, ts);
                    const encoded = isEncrypted
                        ? await encryptPart(payload, encKey, encSalt, encIvBase, idx)
                        : (await encodeText(payload)).encoded;
                    return { encoded };
                })
            );

            let failedCount = 0;
            const uploadTasks = encodedParts.map(async (item, idx) => {
                const ref = blockRefs[idx];
                if (item.encoded.length > MAX_VALUE_LENGTH) {
                    failedCount++;
                    setPartSaveStatus(ref, 'error', `Exceeds ${MAX_VALUE_LENGTH} chars (${item.encoded.length})`);
                    return;
                }
                try {
                    await updateValue(ids[idx], item.encoded);
                    setPartSaveStatus(ref, 'saved', `Saved as /${ids[idx]}`);
                } catch (err) {
                    failedCount++;
                    setPartSaveStatus(ref, 'error', err.message || 'Save failed');
                }
            });

            await Promise.all(uploadTasks);

            if (failedCount > 0) {
                elements.editorModeLabel.textContent = `Save incomplete (${savedParts.length - failedCount}/${savedParts.length} saved)`;
                showToast(`Failed to save ${failedCount} of ${savedParts.length} parts.`, 'error');
                return;
            }
        }

        markEditorSaved();
        setUrlForPaste(rootId);
        showResultBar(rootId);
        const formattedDate = formatTimestamp(ts);
        const savedLabel = savedParts.length > 1
            ? `Saved /${rootId} (${savedParts.length} parts)`
            : `Saved /${rootId}`;
        elements.editorModeLabel.textContent = formattedDate
            ? `${savedLabel} • ${formattedDate}`
            : savedLabel;

        const skipHistory = elements.skipHistoryCheckbox.checked;
        if (!skipHistory) {
            addToLocalHistory(rootId, name, ts);
            renderHistory(historyKey);
        }

        const baseMsg = savedParts.length > 1
            ? `Saved paste /${rootId} in ${savedParts.length} parts`
            : `Saved paste /${rootId}`;
        showToast(skipHistory ? `${baseMsg} (not saved to history)` : baseMsg, 'success');

        if (!skipHistory && historyKey) {
            try {
                await addToHistory(historyKey, rootId, name, ts);
            } catch (histErr) {
                showToast(`Paste saved, but remote history failed: ${histErr.message}`, 'error');
            }
        }
    } catch (err) {
        console.error('save error:', err);
        showToast(`Save failed: ${err.message}`, 'error');
    } finally {
        elements.saveBtn.textContent = 'Save Paste';
        updateSizeMeter();
    }
}

function resetEditor() {
    if (!confirmDiscardUnsaved()) return;
    elements.nameInput.value = '';
    elements.languageSelect.value = 'auto';
    elements.editorModeLabel.textContent = 'New snippet';
    hideResultBar();
    setUrlForPaste('');
    renderEditorBlocks([''], { focusIndex: 0 });
    markEditorSaved();
    updateSizeMeter();
}

/* ----------------------------- Event Wiring ----------------------------- */

elements.themeToggleBtn.addEventListener('click', toggleTheme);
elements.form.addEventListener('submit', handleSave);

elements.nameInput.addEventListener('input', () => {
    updateAllHighlights();
    updateSizeMeter();
});

elements.languageSelect.addEventListener('change', updateAllHighlights);

elements.resplitBtn.addEventListener('click', () => {
    resplitCurrentContent({ keepFocus: false });
});

elements.loadHistoryBtn.addEventListener('click', () => loadHistory(elements.historyKeyInput.value));
elements.copyHistoryUrlBtn.addEventListener('click', () => {
    const key = elements.historyKeyInput.value.trim();
    if (!key) {
        showToast('Please enter a history key first.', 'error');
        elements.historyKeyInput.focus();
        return;
    }
    copyToClipboard(buildGetValueUrl(key), 'KeyValue API URL copied to clipboard.');
});
elements.historyKeyInput.addEventListener('input', () => {
    persistHistoryKey(elements.historyKeyInput.value.trim());
});
elements.historyKeyInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        loadHistory(elements.historyKeyInput.value);
    }
});

elements.copyCodeBtn.addEventListener('click', () => {
    copyToClipboard(getFullContent(), 'Code copied to clipboard.');
});

elements.qrUrlBtn.addEventListener('click', () => {
    const label = elements.nameInput.value.trim() || getPasteIdFromUrl();
    openQrModal(elements.resultLink.href, label);
});

elements.copyUrlBtn.addEventListener('click', () => {
    copyToClipboard(elements.resultLink.href, 'Link copied to clipboard.');
});

elements.qrModalClose.addEventListener('click', closeQrModal);
elements.qrModalCopy.addEventListener('click', () => {
    if (activeQrUrl) {
        copyToClipboard(activeQrUrl, 'Link copied to clipboard.');
    }
});
elements.qrModal.addEventListener('click', (e) => {
    if (e.target === elements.qrModal) {
        closeQrModal();
    }
});
elements.viewModalClose.addEventListener('click', closeViewModal);
elements.viewModalCopy.addEventListener('click', () => {
    if (activeViewPaste && activeViewPaste.content) {
        copyToClipboard(activeViewPaste.content, 'Code copied to clipboard.');
    }
});
elements.viewModalRawCopy.addEventListener('click', () => {
    const rawText = elements.viewModalRaw.textContent;
    if (rawText) {
        copyToClipboard(rawText, 'Encoded value copied to clipboard.');
    }
});
elements.viewModalLoad.addEventListener('click', () => {
    if (activeViewPaste && activeViewPaste.id) {
        if (!confirmDiscardUnsaved()) return;
        const { id } = activeViewPaste;
        closeViewModal();
        setUrlForPaste(id);
        loadPaste(id);
    }
});
elements.viewModal.addEventListener('click', (e) => {
    if (e.target === elements.viewModal) {
        closeViewModal();
    }
});
elements.decodeModalBtn.addEventListener('click', openDecodeModal);
elements.decodeModalClose.addEventListener('click', closeDecodeModal);
elements.decodeInput.addEventListener('input', updateDecodeOutput);
elements.decodePasswordInput.addEventListener('input', updateDecodeOutput);
elements.decodeClearBtn.addEventListener('click', () => {
    elements.decodeInput.value = '';
    elements.decodePasswordInput.value = '';
    updateDecodeOutput();
    elements.decodeInput.focus();
});
elements.encryptCheckbox.addEventListener('change', () => {
    const enabled = elements.encryptCheckbox.checked;
    elements.encryptPasswordInput.hidden = !enabled;
    if (enabled) {
        elements.encryptPasswordInput.focus();
    }
    updateSizeMeter();
});
elements.decodeCopyBtn.addEventListener('click', () => {
    if (activeDecodedText) {
        copyToClipboard(activeDecodedText, 'Decoded output copied to clipboard.');
    }
});
elements.decodeModal.addEventListener('click', (e) => {
    if (e.target === elements.decodeModal) {
        closeDecodeModal();
    }
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        if (!elements.qrModal.hidden) closeQrModal();
        if (!elements.viewModal.hidden) closeViewModal();
        if (!elements.decodeModal.hidden) closeDecodeModal();
    }
});

elements.clearBtn.addEventListener('click', () => {
    if (!confirmDiscardUnsaved()) return;
    renderEditorBlocks([''], { focusIndex: 0 });
    elements.editorModeLabel.textContent = 'New snippet';
    markEditorSaved();
    updateSizeMeter();
});

elements.newPasteBtn.addEventListener('click', resetEditor);

document.getElementById('brand-link').addEventListener('click', (e) => {
    e.preventDefault();
    resetEditor();
});

// Warn before closing/reloading tab with unsaved changes
window.addEventListener('beforeunload', (e) => {
    if (!hasUnsavedChanges()) return;
    e.preventDefault();
    e.returnValue = '';
});

// Re-run highlight once deferred highlight.js finishes loading
window.addEventListener('load', updateAllHighlights);

/* --------------------------------- Init --------------------------------- */

(async function init() {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
    applyTheme(savedTheme);

    renderEditorBlocks(['']);
    renderHistory('');

    const savedHistoryKey = localStorage.getItem(HISTORY_STORAGE_KEY) || '';
    if (savedHistoryKey) {
        elements.historyKeyInput.value = savedHistoryKey;
        loadHistory(savedHistoryKey, true);
    }

    const pasteId = getPasteIdFromUrl();
    if (pasteId) {
        setUrlForPaste(pasteId);
        await loadPaste(pasteId);
    }
})();
