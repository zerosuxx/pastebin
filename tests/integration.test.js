const assert = require('assert');
const { spawn, spawnSync } = require('child_process');
const crypto = require('crypto');
if (!globalThis.crypto) globalThis.crypto = crypto.webcrypto;
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');
const COPY_SCRIPT = path.join(ROOT_DIR, 'copy');
const PASTE_SCRIPT = path.join(ROOT_DIR, 'paste');
const CORE_PATH = path.join(ROOT_DIR, 'assets', 'js', 'core.js');
const MAX_PATH_LENGTH = 260;

function createMockServer() {
    const store = new Map();

    const server = http.createServer((req, res) => {
        const reqPath = (req.url || '').split('?')[0];

        if (req.method === 'GET' && reqPath === '/assets/js/core.js') {
            res.writeHead(200, { 'Content-Type': 'application/javascript' });
            res.end(fs.readFileSync(CORE_PATH));
            return;
        }

        if (req.method === 'GET' && reqPath === '/assets/js/script.js') {
            res.writeHead(200, { 'Content-Type': 'application/javascript' });
            res.end(fs.readFileSync(path.join(ROOT_DIR, 'assets', 'js', 'script.js')));
            return;
        }

        if (reqPath.length > MAX_PATH_LENGTH) {
            res.writeHead(400, { 'Content-Type': 'text/html' });
            res.end('<title>The length of the URL for this request exceeds the configured maxUrlLength value.</title>');
            return;
        }

        const getMatch = reqPath.match(/^\/api\/KeyVal\/GetValue\/([^/]+)\/([^/]+)$/);
        if (req.method === 'GET' && getMatch) {
            const key = `${decodeURIComponent(getMatch[1])}:${decodeURIComponent(getMatch[2])}`;
            const val = store.has(key) ? store.get(key) : '';
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify(val));
            return;
        }

        const updateMatch = reqPath.match(/^\/api\/KeyVal\/UpdateValue\/([^/]+)\/([^/]+)\/(.*)$/);
        if (req.method === 'POST' && updateMatch) {
            const key = `${decodeURIComponent(updateMatch[1])}:${decodeURIComponent(updateMatch[2])}`;
            const val = updateMatch[3];
            store.set(key, val);
            res.writeHead(200, { 'Content-Type': 'text/plain' });
            res.end('true');
            return;
        }

        res.writeHead(404);
        res.end('Not Found');
    });

    return { server, store };
}

function findBinary(name) {
    const res = spawnSync('sh', ['-c', `command -v ${name}`], { encoding: 'utf8' });
    return res.status === 0 ? res.stdout.trim() : '';
}

function createRestrictedBin(excludeNames) {
    const binDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-test-bin-'));
    const needed = [
        'sh', 'curl', 'python3', 'node', 'base64', 'tr', 'sed', 'head', 'cat',
        'cp', 'rm', 'mktemp', 'wc', 'dd', 'cut', 'date', 'grep', 'sleep', 'env', 'printf', 'stty', 'od', 'tail', 'mv',
    ];
    for (const name of needed) {
        if (excludeNames.includes(name)) continue;
        const binPath = findBinary(name);
        if (!binPath) continue;
        const linkPath = path.join(binDir, name);
        if (!fs.existsSync(linkPath)) {
            fs.symlinkSync(binPath, linkPath);
        }
    }
    return binDir;
}

function runScript(scriptPath, args, { input = '', env = {} } = {}) {
    return new Promise((resolve, reject) => {
        const child = spawn('sh', [scriptPath, ...args], {
            env: { ...process.env, ...env },
            stdio: ['pipe', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        const timer = setTimeout(() => {
            child.kill('SIGKILL');
            reject(new Error(`Timed out running ${path.basename(scriptPath)} ${args.join(' ')}`));
        }, 20000);

        child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
        child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
        child.on('error', (err) => {
            clearTimeout(timer);
            reject(err);
        });
        child.on('close', (status) => {
            clearTimeout(timer);
            resolve({ status, stdout, stderr });
        });

        if (input) {
            child.stdin.write(input);
        }
        child.stdin.end();
    });
}

function runPipedCopyWithTty(scriptPath, env, ttyInput = 'interactive paste input\n\x04') {
    const pythonPath = findBinary('python3');
    const helper = String.raw`
import os, pty, select, signal, sys, time
script_path = sys.argv[1]
tty_input = __import__('base64').b64decode(sys.argv[2])
read_fd, write_fd = os.pipe()
pid, tty_fd = pty.fork()
if pid == 0:
    os.close(write_fd)
    os.dup2(read_fd, 0)
    if read_fd != 0:
        os.close(read_fd)
    os.execvpe('sh', ['sh'], os.environ)
os.close(read_fd)
with open(script_path, 'rb') as script:
    os.write(write_fd, script.read())
os.close(write_fd)
output = bytearray()
deadline = time.time() + 15
status = None
sent_input = False
while time.time() < deadline:
    ready, _, _ = select.select([tty_fd], [], [], 0.1)
    if ready:
        try:
            chunk = os.read(tty_fd, 65536)
            if chunk:
                output.extend(chunk)
                if not sent_input and b'Enter content (' in output:
                    time.sleep(0.05)
                    os.write(tty_fd, tty_input)
                    sent_input = True
        except OSError:
            pass
    waited, child_status = os.waitpid(pid, os.WNOHANG)
    if waited:
        status = child_status
        break
if status is None:
    os.kill(pid, signal.SIGKILL)
    _, status = os.waitpid(pid, 0)
    print(output.decode(errors='replace'))
    sys.exit(124)
try:
    while True:
        chunk = os.read(tty_fd, 65536)
        if not chunk:
            break
        output.extend(chunk)
except OSError:
    pass
print(output.decode(errors='replace'))
sys.exit(os.waitstatus_to_exitcode(status))
`;
    return new Promise((resolve, reject) => {
        const encodedInput = Buffer.from(ttyInput, 'utf8').toString('base64');
        const child = spawn(pythonPath, ['-c', helper, scriptPath, encodedInput], {
            env: { ...process.env, ...env },
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (chunk) => { stdout += chunk.toString(); });
        child.stderr.on('data', (chunk) => { stderr += chunk.toString(); });
        child.on('error', reject);
        child.on('close', (status) => resolve({ status, stdout, stderr }));
    });
}

function hasPythonCryptography() {
    const res = spawnSync('python3', ['-c', 'import cryptography'], { encoding: 'utf8' });
    return res.status === 0;
}

async function seedEncryptedPaste(core, apiBase, name, content, password) {
    const ts = core.nowTs();
    const salt = crypto.randomBytes(core.ENC_SALT_BYTES);
    const ivBase = crypto.randomBytes(core.ENC_IV_BYTES);
    const key = await core.deriveAesKey(password, salt);

    const chunks = await core.splitTextIntoChunks(name, content, true);
    const ids = core.generateUniqueIds(chunks.length);
    for (let i = 0; i < chunks.length; i++) {
        const payload = chunks.length === 1
            ? core.serializePaste(name, chunks[i], ts)
            : core.serializeMultiPart(i, i < chunks.length - 1 ? ids[i + 1] : '', name, chunks[i], ts);
        const enc = await core.encryptPart(payload, key, salt, ivBase, i);
        const res = await fetch(`${apiBase}/UpdateValue/${core.APP_KEY}/${ids[i]}/${enc}`, { method: 'POST' });
        assert.strictEqual(res.status, 200, `seedEncryptedPaste part ${i + 1} failed: HTTP ${res.status}`);
    }
    return { id: ids[0], parts: chunks.length };
}

async function runTests() {
    const { server, store } = createMockServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;
    const apiBase = `${baseUrl}/api/KeyVal`;

    process.env.PB_API_BASE = apiBase;
    const core = require(CORE_PATH);

    const nodeOnlyBin = createRestrictedBin(['python3']);
    const pythonOnlyBin = createRestrictedBin(['node']);
    const shOnlyBin = createRestrictedBin(['python3', 'node']);

    const envs = {
        python3: { PB_BASE_URL: baseUrl, PB_API_BASE: apiBase, PATH: pythonOnlyBin },
        node: { PB_BASE_URL: baseUrl, PB_API_BASE: apiBase, PATH: nodeOnlyBin },
        sh: { PB_BASE_URL: baseUrl, PB_API_BASE: apiBase, PATH: shOnlyBin },
    };

    const shortText = 'hello world\nline 2\n';
    const largeLines = Array.from({ length: 45 }, (_, i) => `row-${i}-${crypto.randomBytes(12).toString('hex')}`).join('\n') + '\n';
    const shMultiText = Array.from({ length: 12 }, (_, i) => `item-${i}-${crypto.randomBytes(16).toString('hex')}`).join('\n') + '\n';
    const pyHasCrypto = hasPythonCryptography();

    const passed = [];
    const pass = (name) => {
        passed.push(name);
        console.log(`PASS: ${name}`);
    };

    try {
        // Seed encrypted pastes (single + multi-part) for decryption tests
        const encSingle = await seedEncryptedPaste(core, apiBase, 'secret.txt', 'top secret single paste\n', 'pw123');
        const encMulti = await seedEncryptedPaste(core, apiBase, 'secret.log', largeLines, 'pw456');
        assert.ok(encMulti.parts > 1, 'Expected encrypted multi-part fixture');

        // 1. python3 fallback
        {
            const c1 = await runScript(COPY_SCRIPT, ['hist-py', 'hello.txt'], { input: shortText, env: envs.python3 });
            assert.strictEqual(c1.status, 0, `python3 copy failed: ${c1.stderr}`);
            const j1 = JSON.parse(c1.stdout);
            assert.strictEqual(j1.url, `${baseUrl}/${j1.id}`);
            const p1 = await runScript(PASTE_SCRIPT, [j1.id], { env: envs.python3 });
            assert.strictEqual(p1.status, 0, `python3 paste failed: ${p1.stderr}`);
            assert.strictEqual(p1.stdout, shortText);
            pass('python3: single copy/paste');

            const pythonTtyInput = `${pyHasCrypto ? '\x10tty-password\n' : ''}\x0btty-python-history\n\x0etty-python.txt\ninteractive paste input\n\x04`;
            const ttyCopy = await runPipedCopyWithTty(COPY_SCRIPT, envs.python3, pythonTtyInput);
            assert.strictEqual(ttyCopy.status, 0, `python3 curl-pipe interactive input failed: ${ttyCopy.stderr} ${ttyCopy.stdout}`);
            const ttyId = ttyCopy.stdout.match(/"id":\s*"([a-z0-9]{6})"/)?.[1];
            assert.ok(ttyId, `python3 curl-pipe output missing paste ID: ${ttyCopy.stdout}`);
            const ttyRaw = store.get(`${core.APP_KEY}:${ttyId}`);
            assert.ok(ttyRaw, 'python3 curl-pipe paste was not stored');
            const ttyDecoded = ttyRaw.startsWith('2')
                ? (await core.decryptHeadPart(ttyRaw, 'tty-password')).text
                : await core.decodeText(ttyRaw);
            assert.ok(ttyDecoded.includes('interactive paste input'));
            assert.ok(ttyDecoded.includes('tty-python.txt'));
            assert.ok(!ttyRaw.includes('PB_APP_KEY'));
            const ttyHistory = core.parseHistoryMap(await core.decodeText(store.get(`${core.APP_KEY}:tty-python-history`)));
            assert.strictEqual(ttyHistory[ttyId]?.name, 'tty-python.txt');
            pass(`python3: interactive Ctrl+K/Ctrl+N${pyHasCrypto ? '/Ctrl+P' : ''}`);

            const c2 = await runScript(COPY_SCRIPT, ['hist-py', 'big.log'], { input: largeLines, env: envs.python3 });
            assert.strictEqual(c2.status, 0, `python3 multi copy failed: ${c2.stderr}`);
            const j2 = JSON.parse(c2.stdout);
            assert.ok(j2.parts > 1, `expected parts > 1, got ${j2.parts}`);
            const p2 = await runScript(PASTE_SCRIPT, [j2.id], { env: envs.python3 });
            assert.strictEqual(p2.status, 0, `python3 multi paste failed: ${p2.stderr}`);
            assert.strictEqual(p2.stdout, largeLines);
            pass(`python3: multi-part copy/paste (${j2.parts} parts)`);

            const histRaw = store.get(`${core.APP_KEY}:hist-py`);
            assert.ok(histRaw, 'python3 history key should exist in mock store');
            const histDecoded = await core.decodeText(histRaw);
            const histMap = core.parseHistoryMap(histDecoded);
            assert.strictEqual(histMap[j1.id]?.name, 'hello.txt');
            assert.strictEqual(histMap[j2.id]?.name, 'big.log');
            assert.ok(histMap[j1.id]?.ts, 'history entry should contain timestamp');
            pass('python3: history TSV sync');

            // Cross-read by node
            const pn = await runScript(PASTE_SCRIPT, [j2.id], { env: envs.node });
            assert.strictEqual(pn.status, 0, `cross-read python3->node failed: ${pn.stderr}`);
            assert.strictEqual(pn.stdout, largeLines);
            pass('cross: python3 -> node multi-part');

            if (pyHasCrypto) {
                const pe1 = await runScript(PASTE_SCRIPT, [encSingle.id, 'pw123'], { env: envs.python3 });
                assert.strictEqual(pe1.status, 0, `python3 decrypt single failed: ${pe1.stderr}`);
                assert.strictEqual(pe1.stdout, 'top secret single paste\n');

                const pe2 = await runScript(PASTE_SCRIPT, [encMulti.id, 'pw456'], { env: envs.python3 });
                assert.strictEqual(pe2.status, 0, `python3 decrypt multi failed: ${pe2.stderr}`);
                assert.strictEqual(pe2.stdout, largeLines);

                const bad = await runScript(PASTE_SCRIPT, [encSingle.id, 'wrong'], { env: envs.python3 });
                assert.notStrictEqual(bad.status, 0, 'python3 decrypt should fail with wrong password');
                pass('python3: encrypted single/multi + wrong password');
            } else {
                console.log('SKIP: python3 cryptography package not installed');
            }
        }

        // 2. node fallback (uses shared core.js)
        {
            const c1 = await runScript(COPY_SCRIPT, ['hist-node', 'node.txt'], { input: shortText, env: envs.node });
            assert.strictEqual(c1.status, 0, `node copy failed: ${c1.stderr}`);
            const j1 = JSON.parse(c1.stdout);
            assert.strictEqual(j1.url, `${baseUrl}/${j1.id}`);
            const p1 = await runScript(PASTE_SCRIPT, [j1.id], { env: envs.node });
            assert.strictEqual(p1.status, 0, `node paste failed: ${p1.stderr}`);
            assert.strictEqual(p1.stdout, shortText);
            pass('node: single copy/paste');

            const ttyCopy = await runPipedCopyWithTty(COPY_SCRIPT, envs.node, '\x10tty-password\n\x0btty-node-history\n\x0etty-node.txt\ninteractive paste input\n\x04');
            assert.strictEqual(ttyCopy.status, 0, `node curl-pipe interactive input failed: ${ttyCopy.stderr} ${ttyCopy.stdout}`);
            const ttyId = ttyCopy.stdout.match(/"id":\s*"([a-z0-9]{6})"/)?.[1];
            assert.ok(ttyId, `node curl-pipe output missing paste ID: ${ttyCopy.stdout}`);
            const ttyRaw = store.get(`${core.APP_KEY}:${ttyId}`);
            assert.ok(ttyRaw, 'node curl-pipe paste was not stored');
            assert.ok(ttyRaw.startsWith('2'), 'node Ctrl+P should encrypt the paste');
            const ttyDecoded = (await core.decryptHeadPart(ttyRaw, 'tty-password')).text;
            assert.ok(ttyDecoded.includes('interactive paste input'));
            assert.ok(ttyDecoded.includes('tty-node.txt'));
            assert.ok(!ttyRaw.includes('PB_APP_KEY'));
            const ttyHistory = core.parseHistoryMap(await core.decodeText(store.get(`${core.APP_KEY}:tty-node-history`)));
            assert.strictEqual(ttyHistory[ttyId]?.name, 'tty-node.txt');
            pass('node: interactive Ctrl+P/Ctrl+K/Ctrl+N');

            const c2 = await runScript(COPY_SCRIPT, ['hist-node', 'big-node.log'], { input: largeLines, env: envs.node });
            assert.strictEqual(c2.status, 0, `node multi copy failed: ${c2.stderr}`);
            const j2 = JSON.parse(c2.stdout);
            assert.ok(j2.parts > 1, `expected parts > 1, got ${j2.parts}`);
            const p2 = await runScript(PASTE_SCRIPT, [j2.id], { env: envs.node });
            assert.strictEqual(p2.status, 0, `node multi paste failed: ${p2.stderr}`);
            assert.strictEqual(p2.stdout, largeLines);
            pass(`node: multi-part copy/paste (${j2.parts} parts)`);

            const histRaw = store.get(`${core.APP_KEY}:hist-node`);
            assert.ok(histRaw, 'node history key should exist in mock store');
            const histMap = core.parseHistoryMap(await core.decodeText(histRaw));
            assert.strictEqual(histMap[j1.id]?.name, 'node.txt');
            assert.strictEqual(histMap[j2.id]?.name, 'big-node.log');
            pass('node: history TSV sync');

            const pe1 = await runScript(PASTE_SCRIPT, [encSingle.id, 'pw123'], { env: envs.node });
            assert.strictEqual(pe1.status, 0, `node decrypt single failed: ${pe1.stderr}`);
            assert.strictEqual(pe1.stdout, 'top secret single paste\n');

            const pe2 = await runScript(PASTE_SCRIPT, [encMulti.id, 'pw456'], { env: envs.node });
            assert.strictEqual(pe2.status, 0, `node decrypt multi failed: ${pe2.stderr}`);
            assert.strictEqual(pe2.stdout, largeLines);

            const bad = await runScript(PASTE_SCRIPT, [encSingle.id, 'wrong'], { env: envs.node });
            assert.notStrictEqual(bad.status, 0, 'node decrypt should fail with wrong password');
            pass('node: encrypted single/multi + wrong password');

            // Cross-read by python3
            const pp = await runScript(PASTE_SCRIPT, [j2.id], { env: envs.python3 });
            assert.strictEqual(pp.status, 0, `cross-read node->python3 failed: ${pp.stderr}`);
            assert.strictEqual(pp.stdout, largeLines);
            pass('cross: node -> python3 multi-part');
        }

        // 3. pure sh + curl + base64 fallback
        {
            const c1 = await runScript(COPY_SCRIPT, ['', 'sh.txt'], { input: shortText, env: envs.sh });
            assert.strictEqual(c1.status, 0, `sh copy failed: ${c1.stderr}`);
            const j1 = JSON.parse(c1.stdout);
            assert.strictEqual(j1.url, `${baseUrl}/${j1.id}`);
            const p1 = await runScript(PASTE_SCRIPT, [j1.id], { env: envs.sh });
            assert.strictEqual(p1.status, 0, `sh paste failed: ${p1.stderr}`);
            assert.strictEqual(p1.stdout, shortText);
            pass('sh: single copy/paste');

            const ttyCopy = await runPipedCopyWithTty(COPY_SCRIPT, envs.sh, '\x0btty-sh-history\n\x0etty-sh.txt\ninteractive paste input\n\x04');
            assert.strictEqual(ttyCopy.status, 0, `sh curl-pipe interactive input failed: ${ttyCopy.stderr} ${ttyCopy.stdout}`);
            const ttyId = ttyCopy.stdout.match(/"id":\s*"([a-z0-9]{6})"/)?.[1];
            assert.ok(ttyId, `sh curl-pipe output missing paste ID: ${ttyCopy.stdout}`);
            const ttyRaw = store.get(`${core.APP_KEY}:${ttyId}`);
            assert.ok(ttyRaw, 'sh curl-pipe paste was not stored');
            const ttyDecoded = await core.decodeText(ttyRaw);
            assert.ok(ttyDecoded.includes('interactive paste input'));
            assert.ok(ttyDecoded.includes('tty-sh.txt'));
            assert.ok(!ttyRaw.includes('PB_APP_KEY'));
            assert.match(ttyCopy.stdout, /History key:/);
            assert.match(ttyCopy.stdout, /Name:/);
            pass('sh: interactive Ctrl+K/Ctrl+N');

            const c2 = await runScript(COPY_SCRIPT, ['', 'big-sh.txt'], { input: shMultiText, env: envs.sh });
            assert.strictEqual(c2.status, 0, `sh multi copy failed: ${c2.stderr}`);
            const j2 = JSON.parse(c2.stdout);
            assert.ok(j2.parts > 1, `expected sh parts > 1, got ${j2.parts}`);
            const p2 = await runScript(PASTE_SCRIPT, [j2.id], { env: envs.sh });
            assert.strictEqual(p2.status, 0, `sh multi paste failed: ${p2.stderr}`);
            assert.strictEqual(p2.stdout, shMultiText);
            pass(`sh: multi-part copy/paste (${j2.parts} parts)`);

            // Cross-read sh plain base64url paste by node and python3
            const pn = await runScript(PASTE_SCRIPT, [j2.id], { env: envs.node });
            assert.strictEqual(pn.status, 0, `cross-read sh->node failed: ${pn.stderr}`);
            assert.strictEqual(pn.stdout, shMultiText);
            const pp = await runScript(PASTE_SCRIPT, [j2.id], { env: envs.python3 });
            assert.strictEqual(pp.status, 0, `cross-read sh->python3 failed: ${pp.stderr}`);
            assert.strictEqual(pp.stdout, shMultiText);
            pass('cross: sh -> node & python3 multi-part');

            // sh paste rejects encrypted paste with clear message
            const pe = await runScript(PASTE_SCRIPT, [encSingle.id, 'pw123'], { env: envs.sh });
            assert.notStrictEqual(pe.status, 0, 'sh paste should reject encrypted pastes');
            assert.match(pe.stderr, /encrypted/i);
            pass('sh: rejects encrypted paste cleanly');
        }

        // 4. Runtime stderr logging and PASTEBIN_RUNTIME override
        {
            const rcNode = await runScript(COPY_SCRIPT, ['', 'rt-node.txt'], { input: 'rt test\n', env: { ...envs.node, PASTEBIN_RUNTIME: 'node' } });
            assert.strictEqual(rcNode.status, 0, `PASTEBIN_RUNTIME=node copy failed: ${rcNode.stderr}`);
            assert.match(rcNode.stderr, /Using runtime: node/);
            const rtNodeId = JSON.parse(rcNode.stdout).id;

            const rpNode = await runScript(PASTE_SCRIPT, [rtNodeId], { env: { ...envs.node, PASTEBIN_RUNTIME: 'node' } });
            assert.strictEqual(rpNode.status, 0, `PASTEBIN_RUNTIME=node paste failed: ${rpNode.stderr}`);
            assert.match(rpNode.stderr, /Using runtime: node/);

            const rpPy = await runScript(PASTE_SCRIPT, [rtNodeId], { env: { ...envs.python3, PASTEBIN_RUNTIME: 'python' } });
            assert.strictEqual(rpPy.status, 0, `PASTEBIN_RUNTIME=python paste failed: ${rpPy.stderr}`);
            assert.match(rpPy.stderr, /Using runtime: python/);

            const rpSh = await runScript(PASTE_SCRIPT, [rtNodeId], { env: { ...envs.sh, PASTEBIN_RUNTIME: 'sh' } });
            assert.strictEqual(rpSh.status, 0, `PASTEBIN_RUNTIME=sh paste failed: ${rpSh.stderr}`);
            assert.match(rpSh.stderr, /Using runtime: sh/);

            const badRt = await runScript(PASTE_SCRIPT, [rtNodeId], { env: { ...envs.node, PASTEBIN_RUNTIME: 'ruby' } });
            assert.notStrictEqual(badRt.status, 0, 'invalid PASTEBIN_RUNTIME should fail');
            assert.match(badRt.stderr, /invalid PASTEBIN_RUNTIME/i);

            const missingRt = await runScript(PASTE_SCRIPT, [rtNodeId], { env: { ...envs.sh, PASTEBIN_RUNTIME: 'node' } });
            assert.notStrictEqual(missingRt.status, 0, 'unavailable PASTEBIN_RUNTIME should fail');
            assert.match(missingRt.stderr, /not available/i);
            pass('runtime: stderr logging & PASTEBIN_RUNTIME override');
        }

        // 5. configure script (defaults, existing config, chmod 600)
        {
            const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'pb-test-home-'));
            const configPath = path.join(tmpHome, '.config', 'pastebin', 'config.json');
            const configurePath = path.join(ROOT_DIR, 'configure');
            try {
                const run1 = spawnSync('bash', [configurePath], {
                    env: { ...process.env, HOME: tmpHome },
                    input: '\n',
                    encoding: 'utf8',
                });
                assert.strictEqual(run1.status, 0, `configure defaults failed: ${run1.stderr}`);
                const cfg1 = JSON.parse(fs.readFileSync(configPath, 'utf8'));
                assert.deepStrictEqual(cfg1, { provider: 'keyvalue', auth_type: 'gh-auth', token: '' });
                const mode = fs.statSync(configPath).mode & 0o777;
                assert.strictEqual(mode, 0o600, `expected config.json mode 0600, got ${mode.toString(8)}`);

                const run2 = spawnSync('bash', [configurePath], {
                    env: { ...process.env, HOME: tmpHome },
                    input: 'github\ngh-token\nghp_testtoken123\n',
                    encoding: 'utf8',
                });
                assert.strictEqual(run2.status, 0, `configure github failed: ${run2.stderr}`);
                const cfg2 = JSON.parse(fs.readFileSync(configPath, 'utf8'));
                assert.deepStrictEqual(cfg2, { provider: 'github', auth_type: 'gh-token', token: 'ghp_testtoken123' });

                const run3 = spawnSync('bash', [configurePath], {
                    env: { ...process.env, HOME: tmpHome },
                    input: '\n\n\n',
                    encoding: 'utf8',
                });
                assert.strictEqual(run3.status, 0, `configure preserve defaults failed: ${run3.stderr}`);
                const cfg3 = JSON.parse(fs.readFileSync(configPath, 'utf8'));
                assert.deepStrictEqual(cfg3, cfg2);
                pass('configure: creates, updates, preserves defaults (0600)');
            } finally {
                fs.rmSync(tmpHome, { recursive: true, force: true });
            }
        }

        console.log(`\nAll ${passed.length} integration checks passed!`);
    } finally {
        server.close();
        fs.rmSync(nodeOnlyBin, { recursive: true, force: true });
        fs.rmSync(shOnlyBin, { recursive: true, force: true });
    }
}

runTests().catch((err) => {
    console.error('\nIntegration tests FAILED:', err);
    process.exit(1);
});
