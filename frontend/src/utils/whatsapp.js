export const WHATSAPP_STATUS_META = {
  PENDENTE: { label: "Pendente", badgeClass: "status-badge--amber" },
  PROCESSANDO: { label: "Processando", badgeClass: "status-badge--blue" },
  ENVIADO: { label: "Enviado", badgeClass: "status-badge--green" },
  FALHA: { label: "Falhou", badgeClass: "status-badge--red" },
  INCERTO: { label: "Incerto", badgeClass: "status-badge--amber" },
  SIMULADO: { label: "Simulado", badgeClass: "status-badge--blue" }
};

export function whatsappStatusInfo(status) {
  const key = String(status || "").trim().toUpperCase();
  return WHATSAPP_STATUS_META[key] || { label: key || "Desconhecido", badgeClass: "status-badge--blue" };
}

export function whatsappEventLabel(tipoEvento) {
  const key = String(tipoEvento || "").trim().toUpperCase();
  if (key === "ORCAMENTO") return "Orçamento";
  if (key === "PRONTO") return "Aparelho pronto";
  return key || "Aviso";
}

export function canRetryWhatsAppMessage(status) {
  const key = String(status || "").trim().toUpperCase();
  return key === "FALHA" || key === "INCERTO" || key === "SIMULADO";
}

export function formatWhatsAppTimestamp(epochMs) {
  if (!epochMs) return "—";
  const date = new Date(Number(epochMs));
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR");
}
