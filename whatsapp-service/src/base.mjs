import { DatabaseSync } from 'node:sqlite';

export function normalizePhone(value) {
    let p = String(value || '').replace(/\D/g, '');
    if (p.startsWith('00') && p.length > 12) {
        p = p.slice(2);
    }
    if (p.startsWith('0') && (p.length === 11 || p.length === 12)) {
        p = p.slice(1);
    }
    if (p.length === 10 || p.length === 11) {
        p = '55' + p;
    }
    if (!/^55[1-9][0-9]\d{8,9}$/.test(p)) {
        throw Error('Telefone brasileiro invalido');
    }
    return p;
}

export function brazilianPhoneCandidates(normalizedPhone) {
    const p = normalizePhone(normalizedPhone);
    if (p.length === 13 && p[4] === '9') {
        return [p, p.slice(0, 4) + p.slice(5)];
    }
    return [p];
}

export function sameBrazilianPhone(left, right) {
    try {
        const a = normalizePhone(left);
        const b = normalizePhone(right);
        if (a === b) return true;
        if (a.slice(0, 4) !== b.slice(0, 4)) return false;
        return a.slice(-8) === b.slice(-8);
    } catch {
        return false;
    }
}

export function renderMessage(e, t, agora = new Date()) {
    const horario = new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    }).format(agora);

    const [hora, minuto] = horario.split(':').map(Number);
    const minutos = hora * 60 + minuto;

    const saudacao =
        minutos <= 720
            ? 'Bom dia'
            : minutos <= 1110
                ? 'Boa tarde'
                : 'Boa noite';

    const defaults = {
        ORCAMENTO: '{saudacao}, {cliente}! Aqui é da Ação Games🎮👾.\nO orçamento da OS #{os} ({equipamento}) está pronto:\n\nServiço proposto: {servico}\n\nValor do orçamento:\nR$ {valor_prazo} à prazo em até {parcelas}x\nR$ {valor_vista} à vista\n\n{bloco_observacoes}Diagnóstico: {diagnostico}\nAguardamos seu retorno e estamos a disposição para qualquer dúvida🤜🤛!',
        PRONTO: '{saudacao}, {cliente}! Seu aparelho {equipamento} (OS #{os})!\n está pronto.🎮👾'
    };

    if (!defaults[e.type]) throw Error('Tipo de aviso invalido');

    const customMessage = String(e.mensagemPersonalizada ?? '').trim();
    if (customMessage) {
        return customMessage;
    }

    const obsRaw = String(e.observacoes ?? e.Observações ?? e.observacao ?? '').trim();
    const blocoObservacoes = obsRaw ? `Observações: ${obsRaw}\n\n` : '';

    const mapped = {
        ...e,
        valor_vista: e.valor_vista ?? e.valor ?? '',
        valor_prazo: e.valor_prazo ?? e.valor ?? '',
        parcelas: e.parcelas ?? '5',
        bloco_observacoes: blocoObservacoes,
        observacoes: obsRaw,
        Observações: obsRaw,
        observacao: obsRaw
    };

    return (t?.[e.type] || defaults[e.type]).replace(
        /\{(saudacao|cliente|os|equipamento|diagnostico|servico|valor|valor_vista|valor_prazo|parcelas|bloco_observacoes|observacoes|Observações|observacao)\}/g,
        (_, key) => key === 'saudacao'
            ? saudacao
            : String(mapped[key] ?? '')
    );
}

export function createQueue(file) {
    const db = new DatabaseSync(file);

    db.exec("PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS queue(id INTEGER PRIMARY KEY, event_key TEXT UNIQUE NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'PENDENTE',message_id TEXT,created INTEGER NOT NULL); UPDATE queue SET status='INCERTO' WHERE status='PROCESSANDO'");

    const columns = new Set(db.prepare('PRAGMA table_info(queue)').all().map(col => col.name));
    if (!columns.has('last_error')) {
        db.exec('ALTER TABLE queue ADD COLUMN last_error TEXT');
    }
    if (!columns.has('updated')) {
        db.exec('ALTER TABLE queue ADD COLUMN updated INTEGER');
    }

    return {
        add(e, { dryRun = false, requireConfirmation = false } = {}) {
            if (typeof e.key !== 'string' || !e.key || e.key.length > 200) throw Error('Chave invalida');
            const phone = normalizePhone(e.phone);
            renderMessage(e, {});
            const status = dryRun
                ? 'SIMULADO'
                : (requireConfirmation && e.type === 'ORCAMENTO')
                    ? 'AGUARDANDO_CONFIRMACAO'
                    : 'PENDENTE';
            const now = Date.now();
            db.prepare('INSERT OR IGNORE INTO queue(event_key,payload,created,status,updated) VALUES(?,?,?,?,?)')
                .run(e.key, JSON.stringify({ ...e, phone }), now, status, now);
        },

        beginSend(e, { dryRun = false, forceRetry = false } = {}) {
            if (typeof e.key !== 'string' || !e.key || e.key.length > 200) throw Error('Chave invalida');
            const phone = normalizePhone(e.phone);
            renderMessage(e, {});
            const now = Date.now();
            const existing = db.prepare('SELECT id,status,message_id,last_error FROM queue WHERE event_key=?').get(e.key);

            if (existing) {
                if (existing.status === 'ENVIADO') {
                    return { action: 'ALREADY_SENT', status: 'ENVIADO', messageId: existing.message_id || null };
                }
                if (existing.status === 'PROCESSANDO') {
                    return { action: 'BUSY', status: 'PROCESSANDO' };
                }
                if (existing.status === 'INCERTO' && !forceRetry) {
                    return {
                        action: 'BLOCKED_UNCERTAIN',
                        status: 'INCERTO',
                        error: existing.last_error || 'Envio anterior em estado incerto. Confira o WhatsApp antes de reenviar.'
                    };
                }
                if (dryRun) {
                    db.prepare('UPDATE queue SET payload=?,status=?,last_error=NULL,updated=? WHERE id=?')
                        .run(JSON.stringify({ ...e, phone }), 'SIMULADO', now, existing.id);
                    return { action: 'SIMULATED', status: 'SIMULADO', phone };
                }
                const updated = db.prepare("UPDATE queue SET payload=?,status='PROCESSANDO',last_error=NULL,updated=? WHERE id=? AND status!='PROCESSANDO'")
                    .run(JSON.stringify({ ...e, phone }), now, existing.id);
                if (updated.changes === 0) {
                    return { action: 'BUSY', status: 'PROCESSANDO' };
                }
                return { action: 'PROCEED', phone };
            }

            if (dryRun) {
                db.prepare('INSERT OR IGNORE INTO queue(event_key,payload,created,status,updated) VALUES(?,?,?,?,?)')
                    .run(e.key, JSON.stringify({ ...e, phone }), now, 'SIMULADO', now);
                return { action: 'SIMULATED', status: 'SIMULADO', phone };
            }

            db.prepare('INSERT INTO queue(event_key,payload,created,status,updated) VALUES(?,?,?,?,?)')
                .run(e.key, JSON.stringify({ ...e, phone }), now, 'PROCESSANDO', now);
            return { action: 'PROCEED', phone };
        },

        completeSend(key, status, messageId = null, lastError = null) {
            if (!['ENVIADO', 'INCERTO', 'BLOQUEADO', 'FALHA', 'PENDENTE'].includes(status)) {
                throw Error('Status invalido');
            }
            db.prepare("UPDATE queue SET status=?,message_id=COALESCE(?,message_id),last_error=?,updated=? WHERE event_key=?")
                .run(status, messageId, lastError, Date.now(), key);
        },

        get(key) {
            const row = db.prepare('SELECT id,event_key,payload,status,message_id,last_error,created,updated FROM queue WHERE event_key=?').get(key);
            if (!row) return null;
            return {
                id: row.id,
                key: row.event_key,
                event: JSON.parse(row.payload),
                status: row.status,
                messageId: row.message_id || null,
                lastError: row.last_error || null,
                created: row.created,
                updated: row.updated || null
            };
        },

        count() {
            return db.prepare('SELECT COUNT(*) AS n FROM queue').get().n;
        },

        summary() {
            return db.prepare('SELECT status,COUNT(*) AS quantidade FROM queue GROUP BY status').all();
        },

        preview(key) {
            const row = db.prepare("SELECT event_key,payload,status FROM queue WHERE event_key=? AND status='AGUARDANDO_CONFIRMACAO'").get(key);
            return row ? { key: row.event_key, event: JSON.parse(row.payload), status: row.status } : null;
        },

        decide(key, decision) {
            if (!['confirmar', 'cancelar'].includes(decision)) throw Error('Decisão inválida');
            const status = decision === 'confirmar' ? 'PENDENTE' : 'CANCELADO';
            return db.prepare("UPDATE queue SET status=?,updated=? WHERE event_key=? AND status='AGUARDANDO_CONFIRMACAO'").run(status, Date.now(), key).changes === 1;
        },

        claim() {
            db.prepare("UPDATE queue SET status='EXPIRADO',updated=? WHERE status='PENDENTE' AND created<?").run(Date.now(), Date.now() - 86400000);
            const j = db.prepare("SELECT * FROM queue WHERE status='PENDENTE' ORDER BY id LIMIT 1").get();
            if (!j) return null;
            const r = db.prepare("UPDATE queue SET status='PROCESSANDO',updated=? WHERE id=? AND status='PENDENTE'").run(Date.now(), j.id);
            return r.changes ? { id: j.id, key: j.event_key, event: JSON.parse(j.payload) } : null;
        },

        finish(id, status, messageId, lastError = null) {
            if (!['ENVIADO', 'INCERTO', 'BLOQUEADO', 'FALHA'].includes(status)) throw Error('Status invalido');
            db.prepare("UPDATE queue SET status=?,message_id=?,last_error=?,updated=? WHERE id=? AND status='PROCESSANDO'")
                .run(status, messageId, lastError, Date.now(), id);
        },

        close() {
            db.close();
        }
    };
}
