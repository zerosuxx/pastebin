const APP_KEY = 'emob4cwh';
const API_BASE = (typeof process !== 'undefined' && process.env && process.env.PB_API_BASE) || 'https://keyvalue.immanuel.co/api/KeyVal';
const UPDATE_PATH_PREFIX = `/api/KeyVal/UpdateValue/${APP_KEY}/`;
const MAX_PATH_LENGTH = 260;
const ID_LENGTH = 6;
const MAX_VALUE_LENGTH = MAX_PATH_LENGTH - UPDATE_PATH_PREFIX.length - ID_LENGTH - 1;
const CHUNK_TARGET_LENGTH = MAX_VALUE_LENGTH - 16;
const API_MAX_RETRIES = 5;
const API_RETRY_BASE_DELAY_MS = 300;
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

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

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
async function splitTextIntoChunks(name, fullText, isEncrypted = false) {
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


/* ------------------------------ ID Helpers ------------------------------ */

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

/* ---------------------------- History Helpers --------------------------- */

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

if (typeof module !== "undefined" && module.exports) {
    module.exports = {
        APP_KEY,
        API_BASE,
        UPDATE_PATH_PREFIX,
        MAX_PATH_LENGTH,
        ID_LENGTH,
        MAX_VALUE_LENGTH,
        CHUNK_TARGET_LENGTH,
        API_MAX_RETRIES,
        API_RETRY_BASE_DELAY_MS,
        ID_ALPHABET,
        DUMMY_NEXT_ID,
        DUMMY_TS,
        PART_MARKER,
        TS_MARKER,
        ENC_PREFIX_HEAD,
        ENC_PREFIX_CONT,
        ENC_SALT_BYTES,
        ENC_IV_BYTES,
        ENC_TAG_BYTES,
        ENC_PBKDF2_ITERATIONS,
        sleep,
        shouldRetryStatus,
        fetchWithRetry,
        buildGetValueUrl,
        getMaxValueLengthForKey,
        getValue,
        updateValue,
        unwrapApiString,
        bytesToBase64Url,
        base64UrlToBytes,
        pipeThroughStream,
        encodeText,
        decodeText,
        isEncryptedValue,
        packCompressBytes,
        unpackCompressBytes,
        deriveAesKey,
        derivePartIv,
        encryptPart,
        decryptHeadPart,
        decryptContPart,
        estimateEncodedLength,
        nowTs,
        formatTimestamp,
        cleanPasteName,
        formatNameHeader,
        parseNameHeader,
        serializePaste,
        parsePaste,
        serializeMultiPart,
        parseStoredPayload,
        chunkFits,
        avoidSurrogateSplit,
        splitTextIntoChunks,
        generateId,
        generateUniqueIds,
        normalizeHistoryEntry,
        normalizeHistoryMap,
        serializeHistoryMap,
        parseHistoryMap,
    };
}
