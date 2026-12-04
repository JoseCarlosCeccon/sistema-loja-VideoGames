import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
    brazilianPhoneCandidates,
    createQueue,
    normalizePhone,
    renderMessage,
    sameBrazilianPhone
} from '../src/base.mjs';
import { createWhatsAppApp } from '../src/server.mjs';

function httpJson(port, method, urlPath, headers = {}, body = null) {
    return new Promise((resolve, reject) => {
        const req = http.request({
            hostname: '127.0.0.1',
            port,
            path: urlPath,
            method,
            headers: {
                ...(body ? { 'Content-Type': 'application/json' } : {}),
                ...headers
            }
        }, res => {
            let raw = '';
            res.on('data', chunk => { raw += chunk; });
            res.on('end', () => {
                resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : null });
            });
        });
        req.on('error', reject);
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

test('telefones brasileiros e rejeicao de numeros invalidos', () => {
    assert.equal(normalizePhone('(28) 99999-1234'), '5528999991234');
    assert.equal(normalizePhone('+55 (28) 99999-1234'), '5528999991234');
    assert.equal(normalizePhone('028999991234'), '5528999991234');
    assert.equal(normalizePhone('005528999991234'), '5528999991234');
    assert.equal(normalizePhone('(28) 3521-1234'), '552835211234');
    assert.throws(() => normalizePhone('123'));
    assert.throws(() => normalizePhone('00999991234'));
});

test('candidatos e comparacao de nono digito brasileiro', () => {
    assert.deepEqual(brazilianPhoneCandidates('5528999991234'), ['5528999991234', '552899991234']);
    assert.equal(sameBrazilianPhone('5528999991234', '552899991234'), true);
    assert.equal(sameBrazilianPhone('5528999991234', '5528999999999'), false);
});

test('dois modelos configuraveis e sem interpolacao de codigo', () => {
    const orcamento = renderMessage({
        type: 'ORCAMENTO',
        os: 4,
        cliente: 'Ana',
        equipamento: 'Sony PlayStation 5',
        valor: '180,00',
        valor_vista: '180,00',
        valor_prazo: '200,00',
        parcelas: '5',
        diagnostico: 'HDMI',
        servico: 'Troca do conector HDMI'
    }, {});
    assert.match(orcamento, /Ana/);
    assert.match(orcamento, /OS #4/);
    assert.match(orcamento, /Sony PlayStation 5/);
    assert.match(orcamento, /Troca do conector HDMI/);
    assert.match(orcamento, /180,00 à vista/);
    assert.match(orcamento, /200,00 à prazo em até 5x/);
    assert.match(orcamento, /Aguardamos seu retorno e estamos a disposição para qualquer dúvida🤜🤛!/);
    assert.doesNotMatch(orcamento, /Observações:/);

    const orcamentoComObs = renderMessage({
        type: 'ORCAMENTO',
        os: 4,
        cliente: 'Ana',
        equipamento: 'Sony PlayStation 5',
        valor: '180,00',
        valor_vista: '180,00',
        valor_prazo: '200,00',
        parcelas: '5',
        diagnostico: 'HDMI',
        servico: 'Troca do conector HDMI',
        observacoes: 'Aparelho veio sem os cabos originais.'
    }, {});
    assert.match(orcamentoComObs, /Observações: Aparelho veio sem os cabos originais\./);

    const pronto = renderMessage({
        type: 'PRONTO',
        os: 4,
        cliente: 'Ana',
        equipamento: 'Sony PlayStation 5'
    }, {});
    assert.match(pronto, /Ana/);
    assert.match(pronto, /OS #4/);
    assert.match(pronto, /está pronto/i);
    assert.throws(() => renderMessage({ type: 'OUTRO' }, {}));
});

test('fila persistente impede duplicacao e nao reenvia resultado incerto automaticamente', () => {
    const q = createQueue(':memory:');
    const event = { key: 'os4-v1', type: 'PRONTO', phone: '5528999991234', os: 4, cliente: 'Ana', equipamento: 'PS5' };
    q.add(event);
    q.add(event);
    assert.equal(q.count(), 1);
    const job = q.claim();
    assert.equal(q.claim(), null);
    q.finish(job.id, 'INCERTO', null, 'timeout');
    assert.equal(q.claim(), null);

    const blocked = q.beginSend(event, { dryRun: false, forceRetry: false });
    assert.equal(blocked.action, 'BLOCKED_UNCERTAIN');

    const retried = q.beginSend(event, { dryRun: false, forceRetry: true });
    assert.equal(retried.action, 'PROCEED');
    q.completeSend('os4-v1', 'ENVIADO', 'msg-123');
    const duplicate = q.beginSend(event, { dryRun: false, forceRetry: true });
    assert.equal(duplicate.action, 'ALREADY_SENT');
    assert.equal(duplicate.messageId, 'msg-123');
    q.close();
});

test('simulacao e orcamento com confirmacao opcional funcionam corretamente', () => {
    const q = createQueue(':memory:');
    const base = { phone: '5528999991234', os: 10, cliente: 'Teste', equipamento: 'PS5' };
    q.add({ ...base, key: 'simulado', type: 'PRONTO' }, { dryRun: true });
    q.add({ ...base, key: 'orcamento-conf', type: 'ORCAMENTO' }, { requireConfirmation: true });
    q.add({ ...base, key: 'orcamento-auto', type: 'ORCAMENTO' });
    assert.equal(q.claim().key, 'orcamento-auto');
    assert.equal(q.claim(), null);
    assert.deepEqual(q.summary().map(x => x.status).sort(), ['AGUARDANDO_CONFIRMACAO', 'PROCESSANDO', 'SIMULADO']);
    q.close();
});

test('saudacao respeita os limites no horario de Brasilia', () => {
    const event = { type: 'PRONTO' };
    const template = { PRONTO: '{saudacao}' };
    for (const [instant, expected] of [
        ['2026-11-09T15:00:00Z', 'Bom dia'],
        ['2026-11-09T15:01:00Z', 'Boa tarde'],
        ['2026-11-09T21:30:00Z', 'Boa tarde'],
        ['2026-11-09T21:31:00Z', 'Boa noite']
    ]) {
        assert.equal(renderMessage(event, template, new Date(instant)), expected);
    }
});

test('confirmacao libera uma vez e cancelamento impede processamento', () => {
    const q = createQueue(':memory:');
    const event = { type: 'ORCAMENTO', phone: '5528999991234', os: 10, cliente: 'Teste', equipamento: 'PS5' };
    q.add({ ...event, key: 'primeiro' }, { requireConfirmation: true });
    q.add({ ...event, key: 'segundo' }, { requireConfirmation: true });
    assert.equal(q.preview('primeiro').event.os, 10);
    assert.equal(q.decide('primeiro', 'confirmar'), true);
    assert.equal(q.decide('primeiro', 'confirmar'), false);
    assert.equal(q.decide('segundo', 'cancelar'), true);
    assert.equal(q.decide('segundo', 'confirmar'), false);
    assert.equal(q.claim().event.key, 'primeiro');
    assert.equal(q.claim(), null);
    q.close();
});

test('servidor HTTP exige chave, suporta dry-run e evita duplicacao no /send', async () => {
    const secret = 'chave-de-teste-super-segura-com-mais-de-32-chars';
    const sentMessages = [];
    const app = createWhatsAppApp({
        env: {
            WHATSAPP_SECRET: secret,
            DRY_RUN: 'false',
            EXPECTED_SENDER: '5528999990000',
            TEST_RECIPIENT: '5528999991234, 5528999997777',
            SEND_TO_CUSTOMERS: 'false'
        },
        queueFile: ':memory:',
        clientFactory: async (state) => {
            state.connected = true;
            state.accountOK = true;
            state.senderPhone = '5528999990000';
            return {
                async getNumberId(phone) {
                    if (phone.endsWith('99991234')) return { _serialized: '552899991234@c.us' };
                    if (phone.endsWith('99997777')) return { _serialized: '552899997777@c.us' };
                    return null;
                },
                async sendMessage(jid, text) {
                    sentMessages.push({ jid, text });
                    return { id: { _serialized: `msg-${sentMessages.length}` } };
                }
            };
        }
    });

    await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
    const port = app.server.address().port;

    try {
        await app.initClient();

        const unauth = await httpJson(port, 'GET', '/status');
        assert.equal(unauth.status, 401);

        const status = await httpJson(port, 'GET', '/status', { 'X-Integration-Key': secret });
        assert.equal(status.status, 200);
        assert.equal(status.body.connected, true);
        assert.equal(status.body.accountOK, true);

        const event = {
            key: 'os-77-orcamento',
            type: 'ORCAMENTO',
            os: 77,
            cliente: 'Maria',
            phone: '(28) 99999-1234',
            equipamento: 'Sony PS5',
            diagnostico: 'HDMI quebrado',
            servico: 'Troca HDMI',
            valor: '250,00'
        };

        const firstSend = await httpJson(port, 'POST', '/send', { 'X-Integration-Key': secret }, event);
        assert.equal(firstSend.status, 200);
        assert.equal(firstSend.body.status, 'ENVIADO');
        assert.equal(sentMessages.length, 1);
        assert.equal(sentMessages[0].jid, '552899991234@c.us');

        const secondSend = await httpJson(port, 'POST', '/send', { 'X-Integration-Key': secret }, event);
        assert.equal(secondSend.status, 200);
        assert.equal(secondSend.body.deduplicated, true);
        assert.equal(sentMessages.length, 1);

        const secondAllowed = await httpJson(port, 'POST', '/send', { 'X-Integration-Key': secret }, {
            ...event,
            key: 'os-77-segundo-teste',
            phone: '(28) 99999-7777'
        });
        assert.equal(secondAllowed.status, 200);
        assert.equal(secondAllowed.body.status, 'ENVIADO');
        assert.equal(sentMessages.length, 2);

        const blockedSend = await httpJson(port, 'POST', '/send', { 'X-Integration-Key': secret }, {
            ...event,
            key: 'os-78-outro',
            phone: '(28) 99999-5555'
        });
        assert.equal(blockedSend.status, 422);
        assert.equal(blockedSend.body.status, 'BLOQUEADO');
    } finally {
        await app.close();
    }
});

test('reconecta automaticamente quando aba do WhatsApp Web perde o frame (detached Frame)', async () => {
    const secret = 'chave-de-teste-super-segura-com-mais-de-32-chars';
    let initCount = 0;
    let destroyCount = 0;
    const sentMessages = [];

    const app = createWhatsAppApp({
        env: {
            WHATSAPP_SECRET: secret,
            DRY_RUN: 'false',
            EXPECTED_SENDER: '5528999797227',
            SEND_TO_CUSTOMERS: 'true'
        },
        queueFile: ':memory:',
        reconnectWaitMs: 2000,
        clientFactory: async (state) => {
            initCount += 1;
            const currentInstance = initCount;
            state.connected = true;
            state.accountOK = true;
            state.senderPhone = '5528999797227';
            return {
                async getState() {
                    if (currentInstance === 2) {
                        throw new Error("Attempted to use detached Frame 'FRAME_SLEEP'");
                    }
                    return 'CONNECTED';
                },
                async getNumberId(phone) {
                    if (currentInstance === 1) {
                        throw new Error("Attempted to use detached Frame 'EC1952D7D4883D073E70C882906C6E30'.");
                    }
                    return { _serialized: `${phone}@c.us` };
                },
                async sendMessage(jid, text) {
                    sentMessages.push({ jid, text, instance: currentInstance });
                    return { id: { _serialized: `msg-${sentMessages.length}` } };
                },
                async destroy() {
                    destroyCount += 1;
                }
            };
        }
    });

    await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
    const port = app.server.address().port;

    try {
        await app.initClient();
        assert.equal(initCount, 1);

        const sendRes = await httpJson(port, 'POST', '/send', { 'X-Integration-Key': secret }, {
            key: 'os-250-orcamento',
            type: 'ORCAMENTO',
            os: 250,
            cliente: 'Michele Barbosa Leitão',
            phone: '(28) 99919-6921',
            equipamento: 'Sony PlayStation 3 Super Slim',
            diagnostico: 'Botão Quebrado',
            servico: 'Troca do botão Power',
            valor: '279,00'
        });

        assert.equal(sendRes.status, 200);
        assert.equal(sendRes.body.status, 'ENVIADO');
        assert.equal(initCount, 2);
        assert.equal(destroyCount, 1);
        assert.equal(sentMessages.length, 1);
        assert.equal(sentMessages[0].instance, 2);

        // Healthcheck proativo tambem detecta frame desconectado apos suspensao
        await app.checkClientHealth({ forceProbe: true });
        assert.equal(initCount, 3);
        assert.equal(destroyCount, 2);
        assert.equal(app.state.connected, true);
    } finally {
        await app.close();
    }
});

test('renderMessage respeita mensagemPersonalizada quando informada', () => {
    const custom = 'Olá João! Mensagem personalizada do orçamento OS #55.';
    assert.equal(
        renderMessage({ type: 'ORCAMENTO', os: 55, cliente: 'João', mensagemPersonalizada: custom }, {}),
        custom
    );
    const fallback = renderMessage(
        {
            type: 'ORCAMENTO',
            os: 55,
            cliente: 'João',
            equipamento: 'PS5',
            diagnostico: 'HDMI',
            servico: 'Troca HDMI',
            valor: '200,00',
            mensagemPersonalizada: '   '
        },
        {},
        new Date('2026-04-15T14:00:00Z')
    );
    assert.match(fallback, /OS #55/);
    assert.match(fallback, /Troca HDMI/);
});

test('endpoint /send envia exatamente o texto de mensagemPersonalizada ao cliente WhatsApp', async () => {
    const secret = 'chave-de-teste-super-segura-com-mais-de-32-chars';
    const sentMessages = [];
    const customText = 'Olá Jose! Mensagem editada pelo técnico para a OS #268.';

    const app = createWhatsAppApp({
        env: {
            WHATSAPP_SECRET: secret,
            DRY_RUN: 'false',
            EXPECTED_SENDER: '5528999797227',
            SEND_TO_CUSTOMERS: 'true'
        },
        queueFile: ':memory:',
        clientFactory: async (state) => {
            state.connected = true;
            state.accountOK = true;
            state.senderPhone = '5528999797227';
            return {
                async getNumberId(phone) {
                    return { _serialized: `${phone}@c.us` };
                },
                async sendMessage(jid, text) {
                    sentMessages.push({ jid, text });
                    return { id: { _serialized: 'msg-custom-1' } };
                },
                async destroy() {}
            };
        }
    });

    await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
    const port = app.server.address().port;

    try {
        await app.initClient();
        const res = await httpJson(port, 'POST', '/send', { 'X-Integration-Key': secret }, {
            key: 'os-268-custom',
            type: 'ORCAMENTO',
            os: 268,
            cliente: 'Jose Carlos',
            phone: '(28) 99902-7087',
            equipamento: 'Sony PlayStation 5',
            diagnostico: 'Poeira',
            servico: 'Limpeza',
            valor: '0,00',
            mensagemPersonalizada: customText
        });
        assert.equal(res.status, 200);
        assert.equal(res.body.status, 'ENVIADO');
        assert.equal(sentMessages.length, 1);
        assert.equal(sentMessages[0].text, customText);
    } finally {
        await app.close();
    }
});
