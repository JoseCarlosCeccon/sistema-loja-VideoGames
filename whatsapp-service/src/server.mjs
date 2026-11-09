import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { createQueue, normalizePhone, renderMessage } from './base.mjs';
const env = process.env, secret = env.WHATSAPP_SECRET || '', dryRun = env.DRY_RUN !== 'false';
if (secret.length < 32) throw Error('Configure WHATSAPP_SECRET com pelo menos 32 caracteres no .env.');
const root = path.resolve('data'); fs.mkdirSync(root, { recursive: true }); const queue = createQueue(path.join(root, 'queue.db'));
const templates = JSON.parse(fs.readFileSync(new URL('../templates.json', import.meta.url), 'utf8'));
let client, connected = false, accountOK = false, busy = false;
const server = http.createServer(async (req, res) => {
    const respond = (status, data) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(data)) };
    const key = Buffer.from(req.headers['x-integration-key'] || ''), expected = Buffer.from(secret);
    if (key.length !== expected.length || !timingSafeEqual(key, expected)) return respond(401, { error: 'Nao autorizado' });
    if (req.method === 'GET' && req.url === '/status') return respond(200, { dryRun, connected, accountOK, queue: queue.summary() });
    if (req.method !== 'POST' || req.url !== '/events') return respond(404, { error: 'Rota inexistente' });
    try { let data = ''; for await (const part of req) { data += part; if (Buffer.byteLength(data) > 32768) { respond(413, { error: 'Mensagem muito grande' }); req.destroy(); return } } const event = JSON.parse(data); queue.add(event, { dryRun }); respond(202, { accepted: true, key: event.key }); } catch { return respond(400, { error: 'Evento invalido; confira tipo, campos e telefone' }) }
});
server.listen(Number(env.PORT || 3001), '127.0.0.1', () => console.log(`WhatsApp local: porta ${env.PORT || 3001}; simulacao=${dryRun}. Nenhum envio em simulacao.`));
if (!dryRun) {
    const expected = normalizePhone(env.EXPECTED_SENDER);
    const { default: wweb } = await import('whatsapp-web.js'); const { default: qr } = await import('qrcode-terminal');
    client = new wweb.Client({ authStrategy: new wweb.LocalAuth({ dataPath: path.join(root, 'session') }), puppeteer: { headless: true } });
    client.on('qr', value => { connected = false; accountOK = false; console.log('Escaneie este QR no WhatsApp Business da loja:'); qr.generate(value, { small: true }) });
    client.on('ready', () => { connected = true; accountOK = client.info?.wid?.user === expected; console.log(accountOK ? 'Numero da loja confirmado.' : 'Envio bloqueado: numero conectado difere de EXPECTED_SENDER.') });
    client.on('disconnected', () => { connected = false; accountOK = false; console.log('WhatsApp desconectado. Envios pausados.') });
    client.on('auth_failure', () => { connected = false; accountOK = false; console.log('Falha de autenticacao; reconecte a sessao.') });
    await client.initialize();
}
const timer = setInterval(async () => {
    if (dryRun || busy || !connected || !accountOK) return;
    const toCustomers = env.SEND_TO_CUSTOMERS === 'true'; if (!toCustomers && !env.TEST_RECIPIENT) return;
    busy = true; let job; try {
        job = queue.claim(); if (!job) return;
        if (!toCustomers && job.event.phone !== normalizePhone(env.TEST_RECIPIENT)) { queue.finish(job.id, 'BLOQUEADO', null); return; }
        const destination = job.event.phone + '@c.us'; const registered = await client.isRegisteredUser(destination);
        if (!registered) { queue.finish(job.id, 'BLOQUEADO', null); return; }
        const sent = await client.sendMessage(destination, renderMessage(job.event, templates)); queue.finish(job.id, 'ENVIADO', sent.id._serialized);
    } catch { if (job) queue.finish(job.id, 'INCERTO', null); console.error('Envio interrompido. Confira o historico antes de reenviar.'); } finally { busy = false }
}, 5000);
async function close() { clearInterval(timer); server.close(); if (client) await client.destroy(); queue.close(); process.exit(0) }
process.on('SIGINT', close); process.on('SIGTERM', close);
