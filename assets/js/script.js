const HISTORY_STORAGE_KEY = 'pb_history_key';
const LOCAL_HISTORY_STORAGE_KEY = 'pb_local_history';
const THEME_STORAGE_KEY = 'pb_theme';
const REDIRECT_ID_KEY = 'pb_redirect_id';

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


const elements = {
    form: document.getElementById('paste-form'),
    nameInput: document.getElementById('paste-name'),
    historyKeyInput: document.getElementById('history-key'),
    loadHistoryBtn: document.getElementById('load-history-btn'),
    editorBlocks: document.getElementById('editor-blocks'),
    editorPartStatus: document.getElementById('editor-part-status'),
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
    copyIdBtn: document.getElementById('copy-id-btn'),
    copyUrlBtn: document.getElementById('copy-url-btn'),
    skipHistoryCheckbox: document.getElementById('skip-history-checkbox'),
    encryptCheckbox: document.getElementById('encrypt-checkbox'),
    encryptPasswordInput: document.getElementById('encrypt-password'),
    qrModal: document.getElementById('qr-modal'),
    qrModalTitle: document.getElementById('qr-modal-title'),
    qrCodeContainer: document.getElementById('qr-code-container'),
    qrModalUrl: document.getElementById('qr-modal-url'),
    qrModalClose: document.getElementById('qr-modal-close'),
    qrModalCopyId: document.getElementById('qr-modal-copy-id'),
    qrModalCopy: document.getElementById('qr-modal-copy'),
    viewModal: document.getElementById('view-modal'),
    viewModalTitle: document.getElementById('view-modal-title'),
    viewModalMeta: document.getElementById('view-modal-meta'),
    viewModalCode: document.getElementById('view-modal-code'),
    viewModalRawSection: document.getElementById('view-modal-raw-section'),
    viewModalRawLabel: document.getElementById('view-modal-raw-label'),
    viewModalRaw: document.getElementById('view-modal-raw'),
    viewModalRawCopy: document.getElementById('view-modal-raw-copy'),
    viewModalCopyId: document.getElementById('view-modal-copy-id'),
    viewModalClose: document.getElementById('view-modal-close'),
    viewModalCopy: document.getElementById('view-modal-copy'),
    viewModalLoad: document.getElementById('view-modal-load'),
    viewModalPasteCommand: document.getElementById('view-modal-paste-command'),
    viewModalPasteCopy: document.getElementById('view-modal-paste-copy'),
    cliPasteCommand: document.getElementById('cli-paste-command'),
    cliPasteCopy: document.getElementById('cli-paste-copy'),
    cliPastePasswordCommand: document.getElementById('cli-paste-password-command'),
    cliPastePasswordCopy: document.getElementById('cli-paste-password-copy'),
    cliCopyHistoryCommand: document.getElementById('cli-copy-history-command'),
    cliCopyHistoryCopy: document.getElementById('cli-copy-history-copy'),
    cliCopyCommand: document.getElementById('cli-copy-command'),
    cliCopyCopy: document.getElementById('cli-copy-copy'),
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

function renderPartSaveStatuses(count) {
    const items = [];
    elements.editorPartStatus.replaceChildren();
    elements.editorPartStatus.hidden = count < 2;
    if (count < 2) return items;

    for (let idx = 0; idx < count; idx++) {
        const item = document.createElement('span');
        item.className = 'editor-part-status-item is-saving';
        item.dataset.part = String(idx + 1);
        item.textContent = `Part ${idx + 1}: Saving...`;
        elements.editorPartStatus.appendChild(item);
        items.push(item);
    }
    return items;
}

function setPartProgress(item, state, message = '') {
    if (!item) return;
    item.className = `editor-part-status-item is-${state}`;
    item.textContent = state === 'saved'
        ? `Part ${item.dataset.part}: Saved`
        : state === 'error'
            ? `Part ${item.dataset.part}: Failed`
            : `Part ${item.dataset.part}: Saving...`;
    if (message) item.title = message;
}

function renderEditorBlocks(parts, { focusIndex = -1, caretPos = -1 } = {}) {
    const safeParts = [parts.join('')];
    elements.editorPartStatus.replaceChildren();
    elements.editorPartStatus.hidden = true;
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

async function resplitCurrentContent() {
    await updateSizeMeter();
}

/* ------------------------------- Helpers -------------------------------- */


function buildPasteUrl(id) {
    return `${window.location.origin}/${id}`;
}

function getCurrentPathId() {
    const fromPath = window.location.pathname.replace(/^\/+|\/+$/g, '');
    return fromPath && fromPath !== 'index.html' ? fromPath : '';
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

    return getCurrentPathId();
}

function updateCliCommands() {
    const id = activeResultId || getCurrentPathId();
    const idArg = id || '<id>';
    const historyKey = elements.historyKeyInput.value.trim() || 'my-history-key';

    if (elements.cliCopyHistoryCommand) {
        elements.cliCopyHistoryCommand.textContent = `sh -c "$(curl -fsSL https://pb.zer0.hu/copy)" -- ${historyKey} notes.txt < notes.txt`;
    }
    if (elements.cliPasteCommand) {
        elements.cliPasteCommand.textContent = `curl -fsSL https://pb.zer0.hu/paste | sh -s -- ${idArg}`;
    }
    if (elements.cliPastePasswordCommand) {
        elements.cliPastePasswordCommand.textContent = `curl -fsSL https://pb.zer0.hu/paste | sh -s -- ${idArg} <password>`;
    }
}

function setUrlForPaste(id) {
    const nextPath = id ? `/${id}` : '/';
    if (window.location.pathname !== nextPath || window.location.search) {
        window.history.replaceState(null, '', nextPath);
    }
    updateCliCommands();
}

function showResultBar(id) {
    activeResultId = id;
    const url = buildPasteUrl(id);
    elements.resultLink.href = url;
    elements.resultLink.textContent = url;
    elements.resultBar.hidden = false;
    updateCliCommands();
}

function hideResultBar() {
    activeResultId = '';
    elements.resultBar.hidden = true;
    updateCliCommands();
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
const HASH_ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="4" y1="9" x2="20" y2="9"></line><line x1="4" y1="15" x2="20" y2="15"></line><line x1="10" y1="3" x2="8" y2="21"></line><line x1="16" y1="3" x2="14" y2="21"></line></svg>`;

let activeQrUrl = '';
let activeQrId = '';
let activeResultId = '';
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

function openQrModal(url, label = '', id = '') {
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
        activeQrId = id;
        elements.qrModalCopyId.hidden = !id;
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
    const rawValues = elements.decodeInput.value.trim().split(/\r?\n/).map((value) => unwrapApiString(value.trim())).filter(Boolean);
    const rawInput = rawValues[0] || '';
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

    if (encryptedCont && rawValues.length === 1) {
        activeDecodedText = '';
        elements.decodeMeta.textContent = mode;
        elements.decodeMeta.hidden = false;
        elements.decodeOutput.textContent = 'Continuation parts require the head part (starts with "2") to derive the salt and IV.';
        elements.decodeCopyBtn.disabled = true;
        return;
    }

    let decoded;
    let multipartOutputText = '';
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
            if (rawValues.length > 1) {
                const firstStored = parseStoredPayload(decoded);
                if (!firstStored.isMultiPart) throw new Error('The first value is not a multipart head.');
                const decodedParts = [firstStored.rest];
                for (let idx = 1; idx < rawValues.length; idx++) {
                    const part = await decryptContPart(rawValues[idx], res.key, res.ivBase, idx);
                    decodedParts.push(parseStoredPayload(part).rest);
                }
                multipartOutputText = decodedParts.join('');
            }
        } else {
            decoded = await decodeText(rawInput);
            if (rawValues.length > 1) {
                const firstStored = parseStoredPayload(decoded);
                if (!firstStored.isMultiPart) throw new Error('The first value is not a multipart head.');
                const decodedParts = [firstStored.rest];
                for (const rawPart of rawValues.slice(1)) {
                    decodedParts.push(parseStoredPayload(await decodeText(rawPart)).rest);
                }
                multipartOutputText = decodedParts.join('');
            }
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
        const meta = [mode, rawValues.length > 1 ? `${rawValues.length} encoded parts` : `${rawInput.length} -> ${decoded.length} chars`];
        let outputText = rawValues.length > 1 ? multipartOutputText : decoded;

        if (rawValues.length === 1 && stored.isMultiPart) {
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
    activeQrId = '';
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
    elements.viewModalPasteCommand.textContent = `curl -fsSL https://pb.zer0.hu/paste | sh -s -- ${id}`;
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
        if (paste.encrypted) {
            metaParts.push('Encrypted');
            elements.viewModalPasteCommand.textContent = `curl -fsSL https://pb.zer0.hu/paste | sh -s -- ${id} <password>`;
        }
        if (formattedDate) metaParts.push(formattedDate);
        elements.viewModalMeta.textContent = metaParts.join(' • ');

        if (paste.rawParts && paste.rawParts.length > 0) {
            elements.viewModalRawLabel.textContent = paste.rawParts.length > 1
                ? `Encoded Values (${paste.rawParts.length} parts)`
                : 'Encoded Value';
            elements.viewModalRaw.textContent = paste.rawParts.length > 1
                ? paste.rawParts.map((item) => item.value).join('\n')
                : paste.rawParts[0].value;
            if (paste.rawParts.length > 1) {
                elements.viewModalRawLabel.textContent = `Encoded Values (${paste.rawParts.length} parts, one per line)`;
            }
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

            elements.resplitBtn.hidden = true;
            if (len > MAX_VALUE_LENGTH) {
                const chunks = await splitTextIntoChunks(name, fullText, isEncrypted);
                const results = await Promise.all(chunks.map((chunk, idx) => {
                    const nextId = idx < chunks.length - 1 ? DUMMY_NEXT_ID : '';
                    const payload = serializeMultiPart(idx, nextId, name, chunk, DUMMY_TS);
                    return estimateEncodedLength(payload, idx, isEncrypted);
                }));
                if (seq !== meterSeq) return;

                const totalEncoded = results.reduce((sum, item) => sum + item.length, 0);
                const totalRaw = results.reduce((sum, item) => sum + item.rawLength, 0);
                const maxCapacity = chunks.length * MAX_VALUE_LENGTH;
                elements.meterFill.style.width = `${Math.min(100, (totalEncoded / maxCapacity) * 100)}%`;
                elements.meterFill.className = 'meter-fill warning';
                elements.sizeLabel.textContent = `${chunks.length} parts • ${totalEncoded} / ${maxCapacity}`;
                elements.saveBtn.disabled = false;
                if (totalRaw > 0) {
                    const savedPct = Math.round((1 - totalEncoded / totalRaw) * 100);
                    elements.compressionLabel.textContent = savedPct > 0 ? `-${savedPct}%` : 'deflate';
                    elements.compressionLabel.hidden = false;
                } else {
                    elements.compressionLabel.hidden = true;
                }
                return;
            }

            const pct = Math.min(100, (len / MAX_VALUE_LENGTH) * 100);
            elements.meterFill.style.width = `${pct}%`;
            elements.meterFill.className = 'meter-fill';
            elements.sizeLabel.parentElement.classList.remove('danger');
            elements.resplitBtn.hidden = true;
            if (len > MAX_VALUE_LENGTH) {
                elements.meterFill.classList.add('warning');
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
    updateCliCommands();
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

    const entries = Object.entries(getCombinedHistory()).sort((a, b) => {
        const tsA = parseInt(normalizeHistoryEntry(a[1]).ts, 36) || 0;
        const tsB = parseInt(normalizeHistoryEntry(b[1]).ts, 36) || 0;
        return tsB - tsA;
    });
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

        const copyIdItemBtn = document.createElement('button');
        copyIdItemBtn.type = 'button';
        copyIdItemBtn.className = 'history-item-qr';
        copyIdItemBtn.innerHTML = HASH_ICON_SVG;
        copyIdItemBtn.title = `Copy ID (${id})`;
        copyIdItemBtn.setAttribute('aria-label', `Copy ID ${id}`);
        copyIdItemBtn.addEventListener('click', () => {
            copyToClipboard(id, `ID copied: ${id}`);
        });

        const qrBtn = document.createElement('button');
        qrBtn.type = 'button';
        qrBtn.className = 'history-item-qr';
        qrBtn.title = 'Show QR code';
        qrBtn.setAttribute('aria-label', `Show QR code for ${id}`);
        qrBtn.innerHTML = QR_ICON_SVG;
        qrBtn.addEventListener('click', () => {
            openQrModal(buildPasteUrl(id), name || id, id);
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
        actionsWrap.appendChild(copyIdItemBtn);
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
            elements.editorPartStatus.replaceChildren();
            elements.editorPartStatus.hidden = true;
            renderEditorBlocks(savedParts);
        } else {
            savedParts = await splitTextIntoChunks(name, content, isEncrypted);
            const ids = generateUniqueIds(savedParts.length);
            rootId = ids[0];

            renderEditorBlocks(savedParts);
            const partStatusItems = renderPartSaveStatuses(savedParts.length);
            elements.editorModeLabel.textContent = `Saving 0/${savedParts.length} parts...`;

            const encodedParts = await Promise.all(
                savedParts.map(async (chunk, idx) => {
                    try {
                        const nextId = idx < savedParts.length - 1 ? ids[idx + 1] : '';
                        const payload = serializeMultiPart(idx, nextId, name, chunk, ts);
                        const encoded = isEncrypted
                            ? await encryptPart(payload, encKey, encSalt, encIvBase, idx)
                            : (await encodeText(payload)).encoded;
                        return { encoded };
                    } catch (err) {
                        return { error: err.message || 'Encoding failed' };
                    }
                })
            );

            let failedCount = 0;
            let savedCount = 0;
            const uploadTasks = encodedParts.map(async (item, idx) => {
                const statusItem = partStatusItems[idx];
                if (item.error) {
                    failedCount++;
                    setPartProgress(statusItem, 'error', item.error);
                    elements.editorModeLabel.textContent = `Saving ${savedCount}/${savedParts.length} parts...`;
                    return;
                }
                if (item.encoded.length > MAX_VALUE_LENGTH) {
                    failedCount++;
                    setPartProgress(statusItem, 'error', `Exceeds ${MAX_VALUE_LENGTH} chars (${item.encoded.length})`);
                    return;
                }
                try {
                    await updateValue(ids[idx], item.encoded);
                    savedCount++;
                    setPartProgress(statusItem, 'saved', `Saved as /${ids[idx]}`);
                } catch (err) {
                    failedCount++;
                    setPartProgress(statusItem, 'error', err.message || 'Save failed');
                }
                elements.editorModeLabel.textContent = `Saving ${savedCount}/${savedParts.length} parts...`;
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
elements.historyKeyInput.addEventListener('input', () => {
    persistHistoryKey(elements.historyKeyInput.value.trim());
    updateCliCommands();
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
    const id = activeResultId || getPasteIdFromUrl();
    const label = elements.nameInput.value.trim() || id;
    openQrModal(elements.resultLink.href, label, id);
});

elements.copyIdBtn.addEventListener('click', () => {
    const id = activeResultId || getPasteIdFromUrl();
    if (id) copyToClipboard(id, `ID copied: ${id}`);
});

elements.copyUrlBtn.addEventListener('click', () => {
    copyToClipboard(elements.resultLink.href, 'Link copied to clipboard.');
});

elements.qrModalClose.addEventListener('click', closeQrModal);
elements.qrModalCopyId.addEventListener('click', () => {
    if (activeQrId) {
        copyToClipboard(activeQrId, `ID copied: ${activeQrId}`);
    }
});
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
elements.viewModalCopyId.addEventListener('click', () => {
    if (activeViewPaste && activeViewPaste.id) {
        copyToClipboard(activeViewPaste.id, `ID copied: ${activeViewPaste.id}`);
    }
});
elements.viewModalCopy.addEventListener('click', () => {
    if (activeViewPaste && activeViewPaste.content) {
        copyToClipboard(activeViewPaste.content, 'Code copied to clipboard.');
    }
});
elements.viewModalPasteCopy.addEventListener('click', () => {
    copyToClipboard(elements.viewModalPasteCommand.textContent, 'Paste command copied to clipboard.');
});
elements.cliPasteCopy.addEventListener('click', () => {
    copyToClipboard(elements.cliPasteCommand.textContent, 'Paste command copied to clipboard.');
});
elements.cliPastePasswordCopy.addEventListener('click', () => {
    copyToClipboard(elements.cliPastePasswordCommand.textContent, 'Password-protected paste command copied to clipboard.');
});
elements.cliCopyHistoryCopy.addEventListener('click', () => {
    copyToClipboard(elements.cliCopyHistoryCommand.textContent, 'History Key copy command copied to clipboard.');
});
elements.cliCopyCopy.addEventListener('click', () => {
    copyToClipboard(elements.cliCopyCommand.textContent, 'Save command copied to clipboard.');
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
    } else {
        updateCliCommands();
    }
})();
