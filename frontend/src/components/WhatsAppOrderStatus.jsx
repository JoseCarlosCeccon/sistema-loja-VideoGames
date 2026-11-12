import React, { useEffect, useState } from "react";
import { api } from "../services/api";
import {
  canRetryWhatsAppMessage,
  formatWhatsAppTimestamp,
  whatsappEventLabel,
  whatsappStatusInfo
} from "../utils/whatsapp";

export default function WhatsAppOrderStatus({
  orderId,
  refreshKey = 0,
  readOnly = false,
  compact = false
}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [retryingId, setRetryingId] = useState(null);
  const [error, setError] = useState("");

  async function loadNotifications() {
    if (!orderId) {
      setItems([]);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const path = readOnly
        ? `/tecnico/ordens-servico/${orderId}/whatsapp`
        : `/whatsapp/mensagens?osId=${orderId}&limit=10`;
      const data = await api.get(path);
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setItems([]);
      if (!readOnly) {
        setError(err.message || "Não foi possível carregar avisos WhatsApp.");
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, [orderId, refreshKey, readOnly]);

  async function handleRetry(id) {
    if (readOnly) return;
    setRetryingId(id);
    setError("");
    try {
      await api.post(`/whatsapp/mensagens/${id}/tentar-novamente`, {});
      await loadNotifications();
    } catch (err) {
      setError(err.message || "Falha ao tentar reenviar aviso.");
    } finally {
      setRetryingId(null);
    }
  }

  if (!orderId) return null;

  return (
    <div
      className={compact ? "tm-whatsapp-status" : "detail-panel"}
      style={compact ? { marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--tm-border)" } : undefined}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
        <strong style={{ fontSize: compact ? 12 : "0.95rem" }}>Avisos WhatsApp</strong>
        {loading ? <small style={{ opacity: 0.7 }}>Verificando...</small> : null}
      </div>

      {error ? <p className="inline-error">{error}</p> : null}

      {items.length === 0 ? (
        <p style={{ margin: 0, fontSize: compact ? 12 : "0.88rem", opacity: 0.78 }}>
          {loading ? "Carregando..." : "Nenhum aviso WhatsApp registrado para esta OS ainda."}
        </p>
      ) : (
        <div style={{ display: "grid", gap: 8 }}>
          {items.map((item) => {
            const info = whatsappStatusInfo(item.status);
            return (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: compact ? 12 : "0.88rem"
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                  <span>{whatsappEventLabel(item.tipoEvento)}</span>
                  <span className={`status-badge ${info.badgeClass}`}>{info.label}</span>
                  <span style={{ opacity: 0.75 }}>
                    {formatWhatsAppTimestamp(item.enviadoEm || item.atualizadoEm)}
                  </span>
                  {item.ultimoErro ? (
                    <span style={{ color: "#e57373" }}>{item.ultimoErro}</span>
                  ) : null}
                </div>

                {!readOnly && canRetryWhatsAppMessage(item.status) ? (
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={() => handleRetry(item.id)}
                    disabled={retryingId === item.id}
                  >
                    {retryingId === item.id ? "Reenviando..." : "Tentar novamente"}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
