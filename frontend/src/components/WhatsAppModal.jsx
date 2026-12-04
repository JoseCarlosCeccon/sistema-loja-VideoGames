import React, { useEffect, useState } from "react";
import { api } from "../services/api";
import {
  canRetryWhatsAppMessage,
  formatWhatsAppTimestamp,
  whatsappEventLabel,
  whatsappStatusInfo
} from "../utils/whatsapp";

const FILTER_OPTIONS = [
  { value: "", label: "Todas" },
  { value: "FALHA", label: "Falhas" },
  { value: "INCERTO", label: "Incertas" },
  { value: "PENDENTE", label: "Pendentes" },
  { value: "ENVIADO", label: "Enviadas" },
  { value: "SIMULADO", label: "Simuladas" }
];

function buildStatusSummaryText(statusData) {
  if (!statusData) return "Verificando integração WhatsApp...";
  if (!statusData.enabled) {
    return "Integração desativada (WHATSAPP_ENABLED=false em whatsapp-service/.env). As OS são salvas normalmente, mas os avisos não são enfileirados.";
  }

  const provider = statusData.provider === "CLOUD_API" ? "API Oficial (Meta Cloud)" : "WhatsApp Web local";
  const ps = statusData.providerStatus || {};

  if (statusData.provider === "CLOUD_API") {
    return ps.configured
      ? `${provider} configurada e pronta para envio.`
      : ps.lastError || `${provider} aguardando credenciais.`;
  }
  if (!ps.reachable) {
    return ps.lastError || `${provider} offline. Execute scripts/start-whatsapp.ps1 no computador servidor.`;
  }
  if (ps.dryRun) {
    return `${provider} conectado em modo simulação (DRY_RUN=true). Nenhuma mensagem real sai para clientes.`;
  }
  if (ps.qrPending) {
    return `${provider} aguardando leitura do QR Code no console de scripts/start-whatsapp.ps1.`;
  }
  if (ps.connected && ps.accountOk) {
    return `${provider} conectado (${ps.senderPhone || "sessão ativa"})${ps.sendToCustomers ? " — envio real para clientes ativo." : " — envio restrito a TEST_RECIPIENT."}`;
  }
  return ps.lastError || `${provider} indisponível no momento.`;
}

export default function WhatsAppModal({ open, onClose }) {
  const [statusData, setStatusData] = useState(null);
  const [messages, setMessages] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [retryingId, setRetryingId] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [startingApi, setStartingApi] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  async function loadAll(filterValue = statusFilter) {
    setLoading(true);
    setError("");
    try {
      const query = filterValue ? `?status=${encodeURIComponent(filterValue)}&limit=80` : "?limit=80";
      const [statusResp, msgsResp] = await Promise.all([
        api.get("/whatsapp/status"),
        api.get(`/whatsapp/mensagens${query}`)
      ]);
      setStatusData(statusResp || null);
      setMessages(Array.isArray(msgsResp) ? msgsResp : []);
    } catch (err) {
      setError(err.message || "Não foi possível consultar o status da integração WhatsApp.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (open) {
      setFeedback("");
      loadAll(statusFilter);
    }
  }, [open, statusFilter]);

  if (!open) return null;

  async function handleRetry(messageId) {
    setRetryingId(messageId);
    setError("");
    setFeedback("");
    try {
      const updated = await api.post(`/whatsapp/mensagens/${messageId}/tentar-novamente`, {});
      const info = whatsappStatusInfo(updated?.status);
      setFeedback(`Mensagem #${messageId} atualizada: ${info.label}.`);
      await loadAll(statusFilter);
    } catch (err) {
      setError(err.message || "Falha ao tentar reenviar a mensagem.");
    } finally {
      setRetryingId(null);
    }
  }

  async function handleProcessPending() {
    setProcessing(true);
    setError("");
    setFeedback("");
    try {
      const result = await api.post("/whatsapp/mensagens/processar", {});
      setFeedback(`Fila verificada (${result?.processadas ?? 0} item(ns) processado(s)).`);
      await loadAll(statusFilter);
    } catch (err) {
      setError(err.message || "Falha ao processar fila pendente.");
    } finally {
      setProcessing(false);
    }
  }

  async function handleStartApi() {
    setStartingApi(true);
    setError("");
    setFeedback("");
    try {
      const result = await api.post("/whatsapp/iniciar", {});
      setFeedback(result?.message || "Serviço local de WhatsApp iniciado. Aguarde alguns segundos pela conexão.");
      if (result?.status) {
        setStatusData(result.status);
      }
      await loadAll(statusFilter);
      window.setTimeout(() => loadAll(statusFilter), 4000);
      window.setTimeout(() => loadAll(statusFilter), 9000);
    } catch (err) {
      setError(err.message || "Não foi possível iniciar o serviço local de WhatsApp.");
    } finally {
      setStartingApi(false);
    }
  }

  const summary = statusData?.summary || {};
  const ps = statusData?.providerStatus || {};
  const canStartLocalApi = Boolean(
    statusData?.enabled && statusData?.provider !== "CLOUD_API" && !ps.ready && !ps.qrPending
  );

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="entry-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="whatsapp-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="entry-modal__header">
          <div>
            <span className="eyebrow">Notificações WhatsApp</span>
            <h2 id="whatsapp-modal-title">Fila e falhas de envio</h2>
            <p>{buildStatusSummaryText(statusData)}</p>
          </div>
          <button type="button" className="modal-close" aria-label="Fechar" onClick={onClose}>
            ×
          </button>
        </div>

        <div className="entry-form" style={{ overflowY: "auto", padding: "20px 24px", flex: 1 }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <span className={`status-badge ${statusData?.enabled && ps.ready ? "status-badge--green" : "status-badge--amber"}`}>
                {statusData?.enabled ? (ps.ready ? "Pronto para envio" : "Aguardando conexão") : "Desativado"}
              </span>
              <span className="status-badge status-badge--amber">Pendentes: {summary.PENDENTE ?? 0}</span>
              <span className="status-badge status-badge--red">Falhas: {summary.FALHA ?? 0}</span>
              <span className="status-badge status-badge--amber">Incertas: {summary.INCERTO ?? 0}</span>
              <span className="status-badge status-badge--green">Enviadas: {summary.ENVIADO ?? 0}</span>
              <span className="status-badge status-badge--blue">Simuladas: {summary.SIMULADO ?? 0}</span>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                aria-label="Filtrar mensagens por status"
                style={{ minHeight: 38, borderRadius: 8, padding: "0 10px" }}
              >
                {FILTER_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <button type="button" className="ghost-button" onClick={() => loadAll(statusFilter)} disabled={loading}>
                {loading ? "Atualizando..." : "Atualizar"}
              </button>
              {canStartLocalApi ? (
                <button
                  type="button"
                  className="primary-button"
                  onClick={handleStartApi}
                  disabled={startingApi || loading}
                >
                  {startingApi ? "Iniciando API..." : ps.reachable ? "Reiniciar API WhatsApp" : "Iniciar API WhatsApp"}
                </button>
              ) : null}
              <button
                type="button"
                className="secondary-button"
                onClick={handleProcessPending}
                disabled={processing || !statusData?.enabled}
              >
                {processing ? "Processando..." : "Processar pendentes"}
              </button>
            </div>
          </div>

          {error ? <p className="inline-error">{error}</p> : null}
          {feedback ? (
            <p className="status-badge status-badge--green" style={{ display: "inline-flex", marginBottom: 12 }}>
              {feedback}
            </p>
          ) : null}

          {messages.length === 0 ? (
            <p style={{ padding: "24px 0", textAlign: "center", opacity: 0.78 }}>
              {loading ? "Carregando mensagens..." : "Nenhuma notificação encontrada para este filtro."}
            </p>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {messages.map((item) => {
                const info = whatsappStatusInfo(item.status);
                const retryAllowed = canRetryWhatsAppMessage(item.status);
                return (
                  <article
                    key={item.id}
                    style={{
                      border: "1px solid rgba(148, 163, 184, 0.24)",
                      borderRadius: 12,
                      padding: 14,
                      display: "grid",
                      gap: 8
                    }}
                  >
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                        <strong>OS #{item.idOrdemServico}</strong>
                        <span>{whatsappEventLabel(item.tipoEvento)}</span>
                        <span className={`status-badge ${info.badgeClass}`}>{info.label}</span>
                        <small>Tentativas: {item.tentativas ?? 0}</small>
                        <small>{item.provider || "LOCAL_WEB"}</small>
                      </div>
                      {retryAllowed ? (
                        <button
                          type="button"
                          className="primary-button"
                          onClick={() => handleRetry(item.id)}
                          disabled={retryingId === item.id || !statusData?.enabled}
                        >
                          {retryingId === item.id ? "Reenviando..." : "Tentar novamente"}
                        </button>
                      ) : null}
                    </div>

                    <div style={{ fontSize: "0.9rem", opacity: 0.9 }}>
                      <strong>{item.clienteNome || "Cliente"}</strong> · {item.destinatario || "Sem telefone válido"} ·{" "}
                      <span>{item.enviadoEm ? `Enviado em ${formatWhatsAppTimestamp(item.enviadoEm)}` : `Atualizado em ${formatWhatsAppTimestamp(item.atualizadoEm || item.criado)}`}</span>
                    </div>

                    {item.ultimoErro ? (
                      <p className="inline-error" style={{ margin: 0 }}>
                        {item.ultimoErro}
                      </p>
                    ) : null}

                    {item.mensagemPreview ? (
                      <pre
                        style={{
                          margin: 0,
                          whiteSpace: "pre-wrap",
                          fontFamily: "inherit",
                          fontSize: "0.85rem",
                          padding: 10,
                          borderRadius: 8,
                          background: "rgba(148, 163, 184, 0.1)"
                        }}
                      >
                        {item.mensagemPreview}
                      </pre>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <div className="entry-modal__footer" style={{ padding: "14px 24px", justifyContent: "flex-end" }}>
          <button type="button" className="ghost-button" onClick={onClose}>
            Fechar
          </button>
        </div>
      </section>
    </div>
  );
}
