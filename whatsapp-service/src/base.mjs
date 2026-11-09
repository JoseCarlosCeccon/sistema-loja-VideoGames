
import { DatabaseSync } from 'node:sqlite';

export function normalizePhone(value) {
    let p = String(value || '').replace(/\D/g, '');
    if (p.length === 10 || p.length === 11) p = '55' + p;
    if (!/^55\d{10,11}$/.test(p)) throw Error('Telefone brasileiro invalido');
    return p;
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
        ORCAMENTO: '{saudacao}, {cliente}! Passando aqui para te informar o orçamento da OS #{os} — {equipamento}\nDiagnóstico: {diagnostico}\nServiço: {servico}\nValor: R$ {valor}',

        PRONTO: '{saudacao}, {cliente}! Seu aparelho {equipamento}, OS #{os}, está pronto.'
    };

    if (!defaults[e.type]) throw Error('Tipo de aviso invalido');

    return (t?.[e.type] || defaults[e.type]).replace(
        /\{(saudacao|cliente|os|equipamento|diagnostico|servico|valor)\}/g,
        (_, key) => key === 'saudacao'
            ? saudacao
            : String(e[key] ?? '')
    );
}

export function createQueue(file) {
    const db = new DatabaseSync(file);

    db.exec("PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS queue(id INTEGER PRIMARY KEY, event_key TEXT UNIQUE NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'PENDENTE',message_id TEXT,created INTEGER NOT NULL); UPDATE queue SET status='INCERTO' WHERE status='PROCESSANDO'");

    return {
        add(e, { dryRun = false } = {}) {
            if (typeof e.key !== 'string' || e.key.length > 200) throw Error('Chave invalida');
            const phone = normalizePhone(e.phone);
            renderMessage(e, {});
            const status = dryRun ? 'SIMULADO' : e.type === 'ORCAMENTO' ? 'AGUARDANDO_CONFIRMACAO' : 'PENDENTE';
            db.prepare('INSERT OR IGNORE INTO queue(event_key,payload,created,status) VALUES(?,?,?,?)').run(e.key, JSON.stringify({ ...e, phone }), Date.now(), status);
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
            return db.prepare("UPDATE queue SET status=? WHERE event_key=? AND status='AGUARDANDO_CONFIRMACAO'").run(status, key).changes === 1;
        },

        claim() {
            db.prepare("UPDATE queue SET status='EXPIRADO' WHERE status='PENDENTE' AND created<?").run(Date.now() - 86400000);
            const j = db.prepare("SELECT * FROM queue WHERE status='PENDENTE' ORDER BY id LIMIT 1").get();
            if (!j) return null;
            const r = db.prepare("UPDATE queue SET status='PROCESSANDO' WHERE id=? AND status='PENDENTE'").run(j.id);
            return r.changes ? { id: j.id, event: JSON.parse(j.payload) } : null;
        },

        finish(id, status, messageId) {
            if (!['ENVIADO', 'INCERTO', 'BLOQUEADO'].includes(status)) throw Error('Status invalido');
            db.prepare("UPDATE queue SET status=?,message_id=? WHERE id=? AND status='PROCESSANDO'").run(status, messageId, id);
        },

        close() {
            db.close();
        }
    };
}
