const APP_KEY = 'emob4cwh';
const API_BASE = 'https://keyvalue.immanuel.co/api/KeyVal';
const MAX_VALUE_LENGTH = 1024;
const API_MAX_RETRIES = 5;
const API_RETRY_BASE_DELAY_MS = 300;
const HISTORY_STORAGE_KEY = 'pb_history_key';
const LOCAL_HISTORY_STORAGE_KEY = 'pb_local_history';
const THEME_STORAGE_KEY = 'pb_theme';
const REDIRECT_ID_KEY = 'pb_redirect_id';
const ID_LENGTH = 6;
const ID_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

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
    contentInput: document.getElementById('paste-content'),
    codeHighlight: document.getElementById('code-highlight'),
    codeHighlightInner: document.getElementById('code-highlight-inner'),
    languageSelect: document.getElementById('language-select'),
    detectedLangBadge: document.getElementById('detected-lang-badge'),
    editorModeLabel: document.getElementById('editor-mode-label'),
    copyCodeBtn: document.getElementById('copy-code-btn'),
    clearBtn: document.getElementById('clear-btn'),
    newPasteBtn: document.getElementById('new-paste-btn'),
    saveBtn: document.getElementById('save-btn'),
    meterFill: document.getElementById('meter-fill'),
    sizeLabel: document.getElementById('size-label'),
    compressionLabel: document.getElementById('compression-label'),
    resultBar: document.getElementById('result-bar'),
    resultLink: document.getElementById('result-link'),
    copyUrlBtn: document.getElementById('copy-url-btn'),
    historyMeta: document.getElementById('history-meta'),
    historyList: document.getElementById('history-list'),
    toastContainer: document.getElementById('toast-container'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    themeIconSun: document.getElementById('theme-icon-sun'),
    themeIconMoon: document.getElementById('theme-icon-moon'),
};

let remoteHistory = {};
let localHistory = readLocalHistory();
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

function updateHighlight() {
    const code = elements.contentInput.value;
    const selectedLang = elements.languageSelect.value;

    // Ensure trailing newline renders with the same height as the textarea
    const renderSource = code.endsWith('\n') ? `${code} ` : code;

    if (!code) {
        elements.codeHighlightInner.textContent = '';
        elements.codeHighlightInner.className = '';
        elements.detectedLangBadge.hidden = true;
        return;
    }

    if (typeof window.hljs === 'undefined') {
        elements.codeHighlightInner.textContent = renderSource;
        elements.codeHighlightInner.className = '';
        elements.detectedLangBadge.hidden = true;
        return;
    }

    const fromExt = selectedLang === 'auto' ? detectLanguageFromName(elements.nameInput.value) : '';
    const targetLang = selectedLang !== 'auto' ? selectedLang : fromExt;

    if (targetLang === 'plaintext') {
        elements.codeHighlightInner.textContent = renderSource;
        elements.codeHighlightInner.className = 'hljs language-plaintext';
        elements.detectedLangBadge.hidden = true;
        return;
    }

    try {
        if (targetLang && window.hljs.getLanguage(targetLang)) {
            const result = window.hljs.highlight(renderSource, { language: targetLang });
            elements.codeHighlightInner.innerHTML = result.value;
            elements.codeHighlightInner.className = `hljs language-${targetLang}`;
            elements.detectedLangBadge.textContent = selectedLang === 'auto' ? targetLang : '';
            elements.detectedLangBadge.hidden = selectedLang !== 'auto';
        } else {
            const result = window.hljs.highlightAuto(renderSource);
            elements.codeHighlightInner.innerHTML = result.value;
            elements.codeHighlightInner.className = 'hljs';
            const detected = result.language || '';
            elements.detectedLangBadge.textContent = detected;
            elements.detectedLangBadge.hidden = !detected;
        }
    } catch {
        elements.codeHighlightInner.textContent = renderSource;
        elements.codeHighlightInner.className = '';
        elements.detectedLangBadge.hidden = true;
    }

    syncHighlightScroll();
}

function syncHighlightScroll() {
    elements.codeHighlight.scrollTop = elements.contentInput.scrollTop;
    elements.codeHighlight.scrollLeft = elements.contentInput.scrollLeft;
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

async function getValue(itemKey) {
    const res = await fetchWithRetry(
        `${API_BASE}/GetValue/${encodeURIComponent(APP_KEY)}/${encodeURIComponent(itemKey)}`
    );
    if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
    }
    const raw = await res.text();
    return unwrapApiString(raw);
}

async function updateValue(itemKey, itemVal) {
    if (itemVal.length > MAX_VALUE_LENGTH) {
        throw new Error(`Value exceeds limit (${itemVal.length} / ${MAX_VALUE_LENGTH})`);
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

function serializePaste(name, content) {
    const cleanName = name.replace(/[\r\n]+/g, ' ').trim();
    return `${cleanName}\n${content}`;
}

function parsePaste(raw) {
    const idx = raw.indexOf('\n');
    if (idx === -1) {
        return { name: '', content: raw };
    }
    return {
        name: raw.slice(0, idx),
        content: raw.slice(idx + 1),
    };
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

async function updateSizeMeter() {
    const seq = ++meterSeq;
    const name = elements.nameInput.value;
    const content = elements.contentInput.value;

    if (!name && !content) {
        elements.meterFill.style.width = '0%';
        elements.meterFill.className = 'meter-fill';
        elements.sizeLabel.textContent = `0 / ${MAX_VALUE_LENGTH}`;
        elements.sizeLabel.parentElement.classList.remove('danger');
        elements.compressionLabel.hidden = true;
        elements.saveBtn.disabled = false;
        return;
    }

    try {
        const payload = serializePaste(name, content);
        const { encoded, rawLength, compressed } = await encodeText(payload);
        if (seq !== meterSeq) return;

        const len = encoded.length;
        const pct = Math.min(100, (len / MAX_VALUE_LENGTH) * 100);

        elements.meterFill.style.width = `${pct}%`;
        elements.meterFill.className = 'meter-fill';
        elements.sizeLabel.parentElement.classList.remove('danger');

        if (len > MAX_VALUE_LENGTH) {
            elements.meterFill.classList.add('danger');
            elements.sizeLabel.parentElement.classList.add('danger');
            elements.saveBtn.disabled = true;
        } else {
            if (len > MAX_VALUE_LENGTH * 0.85) {
                elements.meterFill.classList.add('warning');
            }
            elements.saveBtn.disabled = false;
        }

        elements.sizeLabel.textContent = `${len} / ${MAX_VALUE_LENGTH}`;

        if (compressed && rawLength > 0) {
            const savedPct = Math.round((1 - len / rawLength) * 100);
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

function readLocalHistory() {
    try {
        const raw = localStorage.getItem(LOCAL_HISTORY_STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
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

function addToLocalHistory(id, name) {
    const nextMap = { ...localHistory, [id]: name.trim() || 'Untitled' };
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
        .map(([id, name]) => {
            const cleanId = String(id).replace(/[\t\r\n]+/g, '').trim();
            const cleanName = String(name || 'Untitled').replace(/[\t\r\n]+/g, ' ').trim();
            return `${cleanId}\t${cleanName}`;
        })
        .join('\n');
}

function parseHistoryMap(rawText) {
    const trimmed = rawText.trim();
    if (!trimmed) return {};

    // Backward compatibility with existing JSON history entries
    if (trimmed.startsWith('{')) {
        const parsed = JSON.parse(trimmed);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    }

    const map = {};
    for (const line of trimmed.split(/\r?\n/)) {
        if (!line) continue;
        const tabIdx = line.indexOf('\t');
        if (tabIdx === -1) continue;
        const id = line.slice(0, tabIdx).trim();
        const name = line.slice(tabIdx + 1).trim();
        if (id) {
            map[id] = name || 'Untitled';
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
    if (encoded.length > MAX_VALUE_LENGTH) {
        throw new Error(`History is full (${encoded.length} / ${MAX_VALUE_LENGTH} chars).`);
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

async function addToHistory(historyKey, id, name) {
    const key = historyKey.trim();
    if (!key) return;

    persistHistoryKey(key);
    const map = await fetchHistory(key).catch(() => ({}));
    map[id] = name.trim() || 'Untitled';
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

    for (const [id, name] of entries) {
        const row = document.createElement('div');
        row.className = 'history-item';

        const link = document.createElement('a');
        link.className = 'history-item-link';
        link.href = `/${id}`;
        link.addEventListener('click', (e) => {
            e.preventDefault();
            setUrlForPaste(id);
            loadPaste(id);
        });

        const idBadge = document.createElement('span');
        idBadge.className = 'history-item-id';
        idBadge.textContent = id;

        const nameEl = document.createElement('span');
        nameEl.className = 'history-item-name';
        nameEl.textContent = name || 'Untitled';

        link.appendChild(idBadge);
        link.appendChild(nameEl);

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'history-item-remove';
        removeBtn.title = 'Remove from history';
        removeBtn.textContent = '✕';
        removeBtn.addEventListener('click', () => removeFromHistory(id));

        row.appendChild(link);
        row.appendChild(removeBtn);
        elements.historyList.appendChild(row);
    }
}

/* -------------------------------- Pastes -------------------------------- */

async function loadPaste(id) {
    elements.editorModeLabel.textContent = `Loading ${id}...`;
    try {
        const raw = await getValue(id);
        if (!raw || raw === "''") {
            showToast(`Paste "${id}" was not found.`, 'error');
            elements.editorModeLabel.textContent = 'New snippet';
            return;
        }
        const decoded = await decodeText(raw);
        const { name, content } = parsePaste(decoded);
        elements.nameInput.value = name;
        elements.contentInput.value = content;
        elements.editorModeLabel.textContent = `Viewing /${id}`;
        showResultBar(id);
        updateHighlight();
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
    const content = elements.contentInput.value;
    const historyKey = elements.historyKeyInput.value.trim();

    if (!content.trim()) {
        showToast('Please enter some content before saving.', 'error');
        elements.contentInput.focus();
        return;
    }

    elements.saveBtn.disabled = true;
    elements.saveBtn.textContent = 'Saving...';

    try {
        const payload = serializePaste(name, content);
        const { encoded } = await encodeText(payload);

        if (encoded.length > MAX_VALUE_LENGTH) {
            throw new Error(`Compressed content exceeds limit (${encoded.length} / ${MAX_VALUE_LENGTH}).`);
        }

        const id = generateId();
        await updateValue(id, encoded);

        setUrlForPaste(id);
        showResultBar(id);
        elements.editorModeLabel.textContent = `Saved /${id}`;
        addToLocalHistory(id, name);
        renderHistory(historyKey);
        showToast(`Saved paste /${id}`, 'success');

        if (historyKey) {
            try {
                await addToHistory(historyKey, id, name);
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
    elements.nameInput.value = '';
    elements.contentInput.value = '';
    elements.languageSelect.value = 'auto';
    elements.editorModeLabel.textContent = 'New snippet';
    hideResultBar();
    setUrlForPaste('');
    updateHighlight();
    updateSizeMeter();
    elements.contentInput.focus();
}

/* ----------------------------- Event Wiring ----------------------------- */

elements.themeToggleBtn.addEventListener('click', toggleTheme);
elements.form.addEventListener('submit', handleSave);

elements.nameInput.addEventListener('input', () => {
    updateHighlight();
    updateSizeMeter();
});

elements.contentInput.addEventListener('input', () => {
    updateHighlight();
    updateSizeMeter();
});

elements.contentInput.addEventListener('scroll', syncHighlightScroll);
elements.languageSelect.addEventListener('change', updateHighlight);

elements.contentInput.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        handleSave();
        return;
    }

    if (e.key === 'Tab') {
        e.preventDefault();
        const { selectionStart, selectionEnd, value } = elements.contentInput;
        elements.contentInput.value = `${value.slice(0, selectionStart)}  ${value.slice(selectionEnd)}`;
        elements.contentInput.selectionStart = elements.contentInput.selectionEnd = selectionStart + 2;
        updateHighlight();
        updateSizeMeter();
    }
});

elements.loadHistoryBtn.addEventListener('click', () => loadHistory(elements.historyKeyInput.value));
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
    copyToClipboard(elements.contentInput.value, 'Code copied to clipboard.');
});

elements.copyUrlBtn.addEventListener('click', () => {
    copyToClipboard(elements.resultLink.href, 'Link copied to clipboard.');
});

elements.clearBtn.addEventListener('click', () => {
    elements.contentInput.value = '';
    updateHighlight();
    updateSizeMeter();
    elements.contentInput.focus();
});

elements.newPasteBtn.addEventListener('click', resetEditor);

document.getElementById('brand-link').addEventListener('click', (e) => {
    e.preventDefault();
    resetEditor();
});

// Re-run highlight once deferred highlight.js finishes loading
window.addEventListener('load', updateHighlight);

/* --------------------------------- Init --------------------------------- */

(async function init() {
    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
    applyTheme(savedTheme);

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
