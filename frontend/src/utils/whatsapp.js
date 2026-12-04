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

export function getWhatsAppHealth(statusData, fetchError = "") {
  if (fetchError) {
    return {
      checked: true,
      isWorking: false,
      shortLabel: "WhatsApp: erro",
      title: "Não foi possível verificar o WhatsApp",
      detail: fetchError,
      alertCount: 0
    };
  }

  if (!statusData) {
    return {
      checked: false,
      isWorking: true,
      shortLabel: "WhatsApp...",
      title: "Verificando integração WhatsApp...",
      detail: "",
      alertCount: 0
    };
  }

  const summary = statusData.summary || {};
  const alertCount = Number(summary.FALHA || 0) + Number(summary.INCERTO || 0);
  const ps = statusData.providerStatus || {};
  const provider = String(statusData.provider || "LOCAL_WEB").toUpperCase();

  if (!statusData.enabled) {
    return {
      checked: true,
      isWorking: false,
      shortLabel: "WhatsApp desativado",
      title: "WhatsApp não está funcionando (desativado)",
      detail: "A integração está desativada (WHATSAPP_ENABLED=false em whatsapp-service/.env). Os avisos não serão enviados.",
      alertCount
    };
  }

  if (provider === "CLOUD_API") {
    const ok = Boolean(ps.configured && ps.ready !== false);
    return {
      checked: true,
      isWorking: ok,
      shortLabel: ok ? "WhatsApp ativo" : "WhatsApp sem conexão",
      title: ok ? "WhatsApp ativo (API Oficial)" : "WhatsApp não está funcionando",
      detail: ok
        ? "API Oficial (Meta Cloud) configurada e pronta para envio."
        : ps.lastError || "API Oficial (Meta Cloud) aguardando configuração ou indisponível.",
      alertCount
    };
  }

  if (!ps.reachable) {
    return {
      checked: true,
      isWorking: false,
      canStartLocal: true,
      startLabel: "Iniciar API WhatsApp",
      shortLabel: "WhatsApp fora do ar",
      title: "WhatsApp não está funcionando",
      detail: ps.lastError || "Serviço local de WhatsApp offline. Execute scripts/start-whatsapp.ps1 no computador servidor.",
      alertCount
    };
  }

  if (ps.qrPending) {
    return {
      checked: true,
      isWorking: false,
      canStartLocal: false,
      shortLabel: "WhatsApp: ler QR Code",
      title: "WhatsApp não está funcionando (aguardando QR Code)",
      detail: "Abra a janela 'WhatsApp Acao Games' (scripts/start-whatsapp.ps1) e escaneie o QR Code no celular da loja.",
      alertCount
    };
  }

  if (!ps.ready) {
    return {
      checked: true,
      isWorking: false,
      canStartLocal: true,
      startLabel: "Reiniciar API WhatsApp",
      shortLabel: "WhatsApp desconectado",
      title: "WhatsApp não está funcionando",
      detail: ps.lastError || "Sessão do WhatsApp Web desconectada ou bloqueada. Verifique a janela de scripts/start-whatsapp.ps1.",
      alertCount
    };
  }

  if (ps.dryRun) {
    return {
      checked: true,
      isWorking: true,
      shortLabel: "WhatsApp (simulação)",
      title: "WhatsApp em modo simulação",
      detail: "Serviço local conectado em modo simulação (DRY_RUN=true). Nenhuma mensagem real sai para clientes.",
      alertCount
    };
  }

  return {
    checked: true,
    isWorking: true,
    shortLabel: "WhatsApp ativo",
    title: "WhatsApp conectado",
    detail: `Conectado (${ps.senderPhone || "sessão ativa"})${ps.sendToCustomers ? " — envio real para clientes ativo." : " — envio restrito a TEST_RECIPIENT."}`,
    alertCount
  };
}
