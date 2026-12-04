import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { timingSafeEqual } from 'node:crypto';
import {
    brazilianPhoneCandidates,
    createQueue,
    normalizePhone,
    renderMessage,
    sameBrazilianPhone
} from './base.mjs';

const DEFAULT_USER_AGENT =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function isDetachedBrowserError(err) {
    const msg = String(err?.message || err || '');
    return /detached Frame|Execution context was destroyed|Target closed|Session closed|Protocol error|Browser has been closed|Connection closed|page has been closed/i.test(msg);
}

async function safeDestroyClient(client) {
    if (!client) return;
    try {
        if (typeof client.removeAllListeners === 'function') {
            client.removeAllListeners();
        }
    } catch {}
    try {
        if (typeof client.destroy === 'function') {
            await Promise.race([
                client.destroy(),
                new Promise(resolve => setTimeout(resolve, 4000))
            ]);
        }
    } catch {}
    try {
        const proc = client.pupBrowser?.process?.();
        if (proc && !proc.killed) {
            proc.kill();
        }
    } catch {}
}

export function detectBrowserExecutable(explicitPath = '') {
    const candidates = [explicitPath].filter(Boolean);

    const cacheRoot = path.join(os.homedir(), '.cache', 'puppeteer');
    for (const sub of ['chrome', 'chrome-headless-shell']) {
        const dir = path.join(cacheRoot, sub);
        if (fs.existsSync(dir)) {
            try {
                for (const entry of fs.readdirSync(dir)) {
                    const winChrome = path.join(dir, entry, 'chrome-win64', 'chrome.exe');
                    const winShell = path.join(dir, entry, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
                    candidates.push(winChrome, winShell);
                }
            } catch {
                // Ignora diretorio inacessivel.
            }
        }
    }

    candidates.push(
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser'
    );

    for (const candidate of candidates) {
        if (candidate && fs.existsSync(candidate)) {
            return candidate;
        }
    }
    return undefined;
}

export function loadTemplates(templatesFilePath, fallback = {}) {
    try {
        const raw = fs.readFileSync(templatesFilePath, 'utf8');
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch {
        return fallback;
    }
}

export async function resolveRecipientWid(client, normalizedPhone) {
    const candidates = brazilianPhoneCandidates(normalizedPhone);
    for (const candidate of candidates) {
        if (typeof client.getNumberId === 'function') {
            const wid = await client.getNumberId(candidate);
            if (wid && wid._serialized) {
                return wid._serialized;
            }
            if (typeof wid === 'string' && wid) {
                return wid;
            }
        } else if (typeof client.isRegisteredUser === 'function') {
            const jid = `${candidate}@c.us`;
            if (await client.isRegisteredUser(jid)) {
                return jid;
            }
        }
    }
    return null;
}

export function createWhatsAppApp({
    env = process.env,
    queueFile = path.resolve('data', 'queue.db'),
    templatesFile = new URL('../templates.json', import.meta.url),
    clientFactory = null,
    reconnectWaitMs = 12000
} = {}) {
    const secret = env.WHATSAPP_SECRET || '';
    if (secret.length < 32) {
        throw Error('Configure WHATSAPP_SECRET com pelo menos 32 caracteres no .env.');
    }

    const dryRun = env.DRY_RUN !== 'false';
    const sendToCustomers = env.SEND_TO_CUSTOMERS === 'true';
    const requireConfirmation = env.REQUIRE_BUDGET_CONFIRMATION === 'true';

    let expectedSender = '';
    let expectedSenderError = '';
    if (env.EXPECTED_SENDER && String(env.EXPECTED_SENDER).trim()) {
        try {
            expectedSender = normalizePhone(env.EXPECTED_SENDER);
        } catch {
            expectedSenderError = 'EXPECTED_SENDER no .env não é um telefone brasileiro válido.';
        }
    }

    const testRecipients = [];
    let testRecipientError = '';
    if (env.TEST_RECIPIENT && String(env.TEST_RECIPIENT).trim()) {
        const entries = String(env.TEST_RECIPIENT)
            .split(/[,;]+/)
            .map(item => item.trim())
            .filter(Boolean);
        for (const entry of entries) {
            try {
                testRecipients.push(normalizePhone(entry));
            } catch {
                testRecipientError = 'TEST_RECIPIENT no .env não é um telefone brasileiro válido.';
                break;
            }
        }
    }

    if (queueFile !== ':memory:') {
        fs.mkdirSync(path.dirname(queueFile), { recursive: true });
    }
    const queue = createQueue(queueFile);
    let cachedTemplates = loadTemplates(templatesFile, {});

    const state = {
        dryRun,
        connected: false,
        accountOK: false,
        qrPending: false,
        restarting: false,
        sendToCustomers,
        senderPhone: null,
        lastError: expectedSenderError || testRecipientError || null,
        client: null,
        busy: false
    };

    let closed = false;
    let restartPromise = null;
    let readyWaiters = [];
    let lastHealthTickAt = Date.now();
    let lastProbeAt = 0;

    function notifyStateWaiters() {
        const waiters = readyWaiters;
        readyWaiters = [];
        for (const resolve of waiters) {
            try {
                resolve(Boolean(state.connected && state.accountOK));
            } catch {}
        }
    }

    function waitForReady(timeoutMs = reconnectWaitMs) {
        if (state.connected && state.accountOK && state.client) {
            return Promise.resolve(true);
        }
        if (timeoutMs <= 0 || state.qrPending || closed) {
            return Promise.resolve(false);
        }
        return new Promise(resolve => {
            const timer = setTimeout(() => {
                readyWaiters = readyWaiters.filter(fn => fn !== done);
                resolve(Boolean(state.connected && state.accountOK));
            }, timeoutMs);
            function done() {
                clearTimeout(timer);
                resolve(Boolean(state.connected && state.accountOK));
            }
            readyWaiters.push(done);
        });
    }

    function restartClient(reason = '') {
        if (dryRun || closed) {
            return Promise.resolve(false);
        }
        if (restartPromise) {
            return restartPromise;
        }
        restartPromise = (async () => {
            state.restarting = true;
            state.connected = false;
            state.accountOK = false;
            state.qrPending = false;
            state.lastError = reason
                ? `Reconectando sessão do WhatsApp Web (${reason})...`
                : 'Reconectando sessão do WhatsApp Web...';
            console.log(state.lastError);

            const previous = state.client;
            state.client = null;
            await safeDestroyClient(previous);
            if (!clientFactory) {
                await new Promise(resolve => setTimeout(resolve, 400));
            }
            if (!closed) {
                await initClient();
            }
            return Boolean(state.connected && state.accountOK);
        })().finally(() => {
            state.restarting = false;
            restartPromise = null;
            notifyStateWaiters();
        });
        return restartPromise;
    }

    async function checkClientHealth({ forceProbe = false } = {}) {
        const now = Date.now();
        const elapsed = now - lastHealthTickAt;
        lastHealthTickAt = now;
        const wokeFromSleep = elapsed > 30000;

        if (dryRun || closed || state.busy || state.restarting || state.qrPending || !state.client || !state.connected) {
            return;
        }

        if (state.client.pupBrowser?.isConnected?.() === false || state.client.pupPage?.isClosed?.() === true) {
            await restartClient('navegador desconectado');
            return;
        }

        if (!forceProbe && !wokeFromSleep && (now - lastProbeAt) < 45000) {
            return;
        }

        const probeFn = typeof state.client.getState === 'function'
            ? () => state.client.getState()
            : (typeof state.client.getWWebVersion === 'function' ? () => state.client.getWWebVersion() : null);
        if (!probeFn) {
            return;
        }

        lastProbeAt = now;
        try {
            await Promise.race([
                probeFn(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Healthcheck timeout')), 6000))
            ]);
        } catch (err) {
            if (isDetachedBrowserError(err) || wokeFromSleep) {
                await restartClient(wokeFromSleep ? 'retorno de suspensão do sistema' : 'aba do WhatsApp Web desconectada');
            }
        }
    }

    function getTemplates() {
        cachedTemplates = loadTemplates(templatesFile, cachedTemplates);
        return cachedTemplates;
    }

    function checkRecipientPolicy(phone) {
        if (sendToCustomers) {
            return { allowed: true };
        }
        if (!testRecipients.length) {
            return {
                allowed: false,
                reason: 'Envio bloqueado no modo seguro: configure TEST_RECIPIENT ou habilite SEND_TO_CUSTOMERS=true no .env.'
            };
        }
        if (!testRecipients.some(allowedPhone => sameBrazilianPhone(phone, allowedPhone))) {
            return {
                allowed: false,
                reason: 'Envio bloqueado porque SEND_TO_CUSTOMERS=false e o telefone difere de TEST_RECIPIENT.'
            };
        }
        return { allowed: true };
    }

    async function dispatchEvent(event, { forceRetry = false } = {}) {
        const templates = getTemplates();
        const text = renderMessage(event, templates);

        const begin = queue.beginSend(event, { dryRun, forceRetry });
        if (begin.action === 'ALREADY_SENT') {
            return {
                httpStatus: 200,
                body: { accepted: true, status: 'ENVIADO', messageId: begin.messageId, deduplicated: true, key: event.key }
            };
        }
        if (begin.action === 'SIMULATED') {
            return {
                httpStatus: 200,
                body: { accepted: true, status: 'SIMULADO', messageId: null, key: event.key }
            };
        }
        if (begin.action === 'BUSY') {
            return {
                httpStatus: 409,
                body: { status: 'PROCESSANDO', error: 'Mensagem já está sendo enviada neste momento.' }
            };
        }
        if (begin.action === 'BLOCKED_UNCERTAIN') {
            return {
                httpStatus: 504,
                body: { status: 'INCERTO', error: begin.error }
            };
        }

        const phone = begin.phone;
        const policy = checkRecipientPolicy(phone);
        if (!policy.allowed) {
            queue.completeSend(event.key, 'BLOQUEADO', null, policy.reason);
            return { httpStatus: 422, body: { status: 'BLOQUEADO', error: policy.reason } };
        }

        if (state.restarting) {
            await waitForReady(reconnectWaitMs);
        }

        if (!state.client || !state.connected) {
            const errMsg = state.lastError || 'WhatsApp Web não está conectado no serviço local.';
            queue.completeSend(event.key, 'FALHA', null, errMsg);
            return { httpStatus: 503, body: { status: 'FALHA', error: errMsg } };
        }

        if (!state.accountOK) {
            const errMsg = state.lastError || 'Número conectado difere de EXPECTED_SENDER configurado no .env.';
            queue.completeSend(event.key, 'BLOQUEADO', null, errMsg);
            return { httpStatus: 422, body: { status: 'BLOQUEADO', error: errMsg } };
        }

        let resolvedWid;
        try {
            resolvedWid = await resolveRecipientWid(state.client, phone);
        } catch (err) {
            if (isDetachedBrowserError(err)) {
                void restartClient('aba do WhatsApp Web desconectada');
                const recovered = await waitForReady(reconnectWaitMs);
                if (recovered && state.client && state.connected && state.accountOK) {
                    try {
                        resolvedWid = await resolveRecipientWid(state.client, phone);
                    } catch (retryErr) {
                        const errMsg = `Falha ao validar número no WhatsApp Web após reconexão: ${retryErr?.message || 'erro desconhecido'}`;
                        queue.completeSend(event.key, 'FALHA', null, errMsg);
                        return { httpStatus: 503, body: { status: 'FALHA', error: errMsg } };
                    }
                } else {
                    const errMsg = state.lastError || 'Sessão do WhatsApp Web estava travada e está reconectando automaticamente.';
                    queue.completeSend(event.key, 'FALHA', null, errMsg);
                    return { httpStatus: 503, body: { status: 'FALHA', error: errMsg } };
                }
            } else {
                const errMsg = `Falha ao validar número no WhatsApp Web: ${err?.message || 'erro desconhecido'}`;
                queue.completeSend(event.key, 'FALHA', null, errMsg);
                return { httpStatus: 503, body: { status: 'FALHA', error: errMsg } };
            }
        }

        if (!resolvedWid) {
            const errMsg = 'Número informado não possui conta ativa no WhatsApp.';
            queue.completeSend(event.key, 'BLOQUEADO', null, errMsg);
            return { httpStatus: 422, body: { status: 'BLOQUEADO', error: errMsg } };
        }

        try {
            const sent = await state.client.sendMessage(resolvedWid, text, { sendSeen: false });
            const messageId = sent?.id?._serialized || null;
            queue.completeSend(event.key, 'ENVIADO', messageId, null);
            return {
                httpStatus: 200,
                body: { accepted: true, status: 'ENVIADO', messageId, key: event.key }
            };
        } catch (err) {
            if (isDetachedBrowserError(err)) {
                void restartClient('conexão do navegador perdida durante envio');
            }
            const errMsg = `Envio interrompido durante a transmissão (${err?.message || 'erro'}). Confira o WhatsApp Web antes de reenviar.`;
            queue.completeSend(event.key, 'INCERTO', null, errMsg);
            return { httpStatus: 504, body: { status: 'INCERTO', error: errMsg } };
        }
    }

    async function processAsyncQueueTick() {
        await checkClientHealth();
        if (dryRun || state.busy || state.restarting || !state.connected || !state.accountOK) return;
        state.busy = true;
        let job;
        try {
            job = queue.claim();
            if (!job) return;
            const policy = checkRecipientPolicy(job.event.phone);
            if (!policy.allowed) {
                queue.finish(job.id, 'BLOQUEADO', null, policy.reason);
                return;
            }
            let resolvedWid;
            try {
                resolvedWid = await resolveRecipientWid(state.client, job.event.phone);
            } catch (err) {
                if (isDetachedBrowserError(err)) {
                    queue.completeSend(job.key, 'PENDENTE', null, 'Reconectando sessão do WhatsApp Web...');
                    void restartClient('aba do WhatsApp Web desconectada');
                    return;
                }
                queue.finish(job.id, 'FALHA', null, err?.message || 'Falha ao validar número');
                return;
            }
            if (!resolvedWid) {
                queue.finish(job.id, 'BLOQUEADO', null, 'Número não possui conta ativa no WhatsApp.');
                return;
            }
            const sent = await state.client.sendMessage(resolvedWid, renderMessage(job.event, getTemplates()), { sendSeen: false });
            queue.finish(job.id, 'ENVIADO', sent?.id?._serialized || null, null);
        } catch (err) {
            if (isDetachedBrowserError(err)) {
                void restartClient('conexão do navegador perdida durante envio');
            }
            if (job) {
                queue.finish(job.id, 'INCERTO', null, err?.message || 'Envio interrompido');
            }
        } finally {
            state.busy = false;
        }
    }

    const server = http.createServer(async (req, res) => {
        const respond = (status, data) => {
            res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify(data));
        };

        const key = Buffer.from(req.headers['x-integration-key'] || '');
        const expected = Buffer.from(secret);
        if (key.length !== expected.length || !timingSafeEqual(key, expected)) {
            return respond(401, { error: 'Nao autorizado' });
        }

        const reqPath = (req.url || '/').split('?')[0];

        if (req.method === 'GET' && reqPath === '/status') {
            return respond(200, {
                dryRun: state.dryRun,
                connected: state.connected,
                accountOK: state.accountOK,
                qrPending: state.qrPending,
                qrCode: state.qrCode || null,
                sendToCustomers: state.sendToCustomers,
                senderPhone: state.senderPhone,
                lastError: state.lastError,
                queue: queue.summary()
            });
        }

        if (req.method === 'GET' && reqPath.startsWith('/messages/')) {
            const eventKey = decodeURIComponent(reqPath.slice('/messages/'.length));
            const item = queue.get(eventKey);
            if (!item) return respond(404, { error: 'Mensagem nao encontrada' });
            return respond(200, item);
        }

        if (req.method === 'POST' && reqPath.startsWith('/messages/')) {
            const rest = reqPath.slice('/messages/'.length);
            if (rest.endsWith('/confirm') || rest.endsWith('/cancel')) {
                const isConfirm = rest.endsWith('/confirm');
                const eventKey = decodeURIComponent(rest.slice(0, rest.lastIndexOf('/')));
                const changed = queue.decide(eventKey, isConfirm ? 'confirmar' : 'cancelar');
                return changed
                    ? respond(200, { ok: true, status: isConfirm ? 'PENDENTE' : 'CANCELADO' })
                    : respond(404, { error: 'Mensagem pendente de confirmacao nao encontrada' });
            }
        }

        if (req.method !== 'POST' || (reqPath !== '/events' && reqPath !== '/send')) {
            return respond(404, { error: 'Rota inexistente' });
        }

        let bodyRaw = '';
        try {
            for await (const part of req) {
                bodyRaw += part;
                if (Buffer.byteLength(bodyRaw) > 32768) {
                    respond(413, { error: 'Mensagem muito grande' });
                    req.destroy();
                    return;
                }
            }
        } catch {
            return respond(400, { error: 'Falha ao ler corpo da requisicao' });
        }

        let event;
        try {
            event = JSON.parse(bodyRaw);
        } catch {
            return respond(400, { error: 'JSON invalido' });
        }

        if (reqPath === '/events') {
            try {
                queue.add(event, { dryRun, requireConfirmation });
                return respond(202, { accepted: true, key: event.key });
            } catch {
                return respond(400, { error: 'Evento invalido; confira tipo, campos e telefone' });
            }
        }

        try {
            const result = await dispatchEvent(event, { forceRetry: Boolean(event.forceRetry) });
            return respond(result.httpStatus, result.body);
        } catch {
            return respond(400, { error: 'Evento invalido; confira tipo, campos e telefone' });
        }
    });

    async function initClient() {
        if (dryRun || closed) {
            return;
        }
        if (clientFactory) {
            state.client = await clientFactory(state, { expectedSender, sameBrazilianPhone });
            notifyStateWaiters();
            return;
        }

        const root = path.resolve('data');
        fs.mkdirSync(root, { recursive: true });
        const { default: wweb } = await import('whatsapp-web.js');
        const { default: qr } = await import('qrcode-terminal');
        const executablePath = detectBrowserExecutable(env.PUPPETEER_EXECUTABLE_PATH);

        const client = new wweb.Client({
            authStrategy: new wweb.LocalAuth({ dataPath: path.join(root, 'session') }),
            webVersionCache: { type: 'none' },
            userAgent: DEFAULT_USER_AGENT,
            puppeteer: {
                headless: true,
                ...(executablePath ? { executablePath } : {}),
                args: ['--no-sandbox', '--disable-setuid-sandbox']
            }
        });

        client.on('qr', value => {
            state.connected = false;
            state.accountOK = false;
            state.qrPending = true;
            state.qrCode = value;
            state.lastError = 'Aguardando leitura do QR Code no terminal do serviço WhatsApp.';
            try {
                fs.writeFileSync(path.join(root, 'last_qr.txt'), value, 'utf8');
            } catch {}
            console.log('Escaneie este QR no WhatsApp Business da loja (Aparelhos conectados):');
            qr.generate(value, { small: true });
            notifyStateWaiters();
        });

        client.on('ready', () => {
            state.connected = true;
            state.qrPending = false;
            state.qrCode = null;
            try {
                if (fs.existsSync(path.join(root, 'last_qr.txt'))) {
                    fs.unlinkSync(path.join(root, 'last_qr.txt'));
                }
            } catch {}
            state.senderPhone = client.info?.wid?.user || null;

            if (expectedSenderError) {
                state.accountOK = false;
                state.lastError = expectedSenderError;
                console.log(expectedSenderError);
                notifyStateWaiters();
                return;
            }

            if (!expectedSender) {
                state.accountOK = false;
                state.lastError = `WhatsApp conectado (${state.senderPhone || 'numero desconhecido'}), mas EXPECTED_SENDER não está configurado no .env.`;
                console.log(state.lastError);
                notifyStateWaiters();
                return;
            }

            state.accountOK = sameBrazilianPhone(state.senderPhone, expectedSender);
            if (state.accountOK) {
                state.lastError = testRecipientError || null;
                console.log(`Número da loja confirmado (${state.senderPhone}).`);
            } else {
                state.lastError = `Envio bloqueado: número conectado (${state.senderPhone}) difere de EXPECTED_SENDER (${expectedSender}).`;
                console.log(state.lastError);
            }
            notifyStateWaiters();
        });

        client.on('disconnected', reason => {
            state.connected = false;
            state.accountOK = false;
            state.qrPending = false;
            state.lastError = `WhatsApp desconectado (${reason || 'sessão encerrada'}). Envios pausados.`;
            console.log(state.lastError);
            notifyStateWaiters();
        });

        client.on('auth_failure', msg => {
            state.connected = false;
            state.accountOK = false;
            state.qrPending = false;
            state.lastError = `Falha de autenticação (${msg || 'sessão inválida'}); reconecte a sessão.`;
            console.log(state.lastError);
            notifyStateWaiters();
        });

        state.client = client;
        try {
            await client.initialize();
        } catch (err) {
            state.connected = false;
            state.accountOK = false;
            state.lastError = `Falha ao iniciar WhatsApp Web local: ${err?.message || err}`;
            console.error(state.lastError);
            notifyStateWaiters();
        }
    }

    return {
        server,
        queue,
        state,
        initClient,
        restartClient,
        checkClientHealth,
        dispatchEvent,
        processAsyncQueueTick,
        async close() {
            closed = true;
            notifyStateWaiters();
            server.close();
            await safeDestroyClient(state.client);
            state.client = null;
            queue.close();
        }
    };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) {
    const app = createWhatsAppApp();
    const port = Number(process.env.PORT || 3001);
    app.server.listen(port, '127.0.0.1', () => {
        console.log(`WhatsApp local: porta ${port}; simulacao=${app.state.dryRun}.`);
    });
    const timer = setInterval(() => app.processAsyncQueueTick(), 5000);
    await app.initClient();

    async function shutdown() {
        clearInterval(timer);
        await app.close();
        process.exit(0);
    }
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
}
