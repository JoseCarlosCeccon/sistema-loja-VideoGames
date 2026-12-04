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

export const DEFAULT_ORCAMENTO_TEMPLATE =
  "{saudacao}, {cliente}! Aqui é da Ação Games🎮👾.\n" +
  "O orçamento da OS #{os} ({equipamento}) está pronto:\n\n" +
  "Serviço proposto: {servico}\n\n" +
  "Valor do orçamento:\n" +
  "R$ {valor_prazo} à prazo em até {parcelas}x\n" +
  "R$ {valor_vista} à vista\n\n" +
  "{bloco_observacoes}" +
  "Diagnóstico: {diagnostico}\n" +
  "Aguardamos seu retorno e estamos a disposição para qualquer dúvida🤜🤛!";

export function getBrasiliaGreeting(date = new Date()) {
  try {
    const formatted = new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).format(date);
    const [h, m] = formatted.split(":").map(Number);
    const minutos = h * 60 + m;
    if (minutos <= 720) return "Bom dia";
    if (minutos <= 1110) return "Boa tarde";
    return "Boa noite";
  } catch {
    const h = date.getHours();
    if (h < 12) return "Bom dia";
    if (h < 19) return "Boa tarde";
    return "Boa noite";
  }
}

export function formatWhatsAppEquipamento(equipamento) {
  if (!equipamento) return "Aparelho";
  if (typeof equipamento === "string") {
    const parts = equipamento.split("·").map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const [marca, ...rest] = parts;
      const modelo = rest.join(" ");
      if (!modelo) return marca || "Aparelho";
      if (!marca || modelo.toLowerCase().startsWith(marca.toLowerCase())) {
        return modelo;
      }
      return `${marca} ${modelo}`;
    }
    return equipamento.trim() || "Aparelho";
  }
  const marca = String(equipamento.marca || "").trim();
  const modelo = String(equipamento.modelo || "").trim();
  if (!modelo) return marca || "Aparelho";
  if (!marca || modelo.toLowerCase().startsWith(marca.toLowerCase())) {
    return modelo;
  }
  return `${marca} ${modelo}`;
}

export function formatWhatsAppCurrency(value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return "0,00";
  }
  const normalized = String(value).trim().replace(",", ".");
  const numeric = Number(normalized);
  if (Number.isNaN(numeric)) {
    return "0,00";
  }
  return numeric.toFixed(2).replace(".", ",");
}

export function renderOrcamentoPreview({
  osId,
  clienteNome,
  equipamento,
  diagnostico,
  servicoRealizado,
  valorServico,
  valorServicoPrazo,
  parcelasPrazo,
  observacoes,
  template
}) {
  const activeTemplate = template && String(template).trim()
    ? String(template)
    : DEFAULT_ORCAMENTO_TEMPLATE;
  const saudacao = getBrasiliaGreeting();
  const hasPrazo = valorServicoPrazo !== null && valorServicoPrazo !== undefined && String(valorServicoPrazo).trim() !== "";
  const valorVista = formatWhatsAppCurrency(valorServico);
  const valorPrazo = formatWhatsAppCurrency(hasPrazo ? valorServicoPrazo : valorServico);
  const parcelas = Number(parcelasPrazo) > 0 ? String(Number(parcelasPrazo)) : "5";
  const obsRaw = String(observacoes || "").trim();
  const blocoObservacoes = obsRaw ? `Observações: ${obsRaw}\n\n` : "";

  const values = {
    saudacao,
    cliente: String(clienteNome || "").trim() || "Cliente",
    os: osId != null ? String(osId) : "",
    equipamento: formatWhatsAppEquipamento(equipamento),
    diagnostico: String(diagnostico || "").trim(),
    servico: String(servicoRealizado || "").trim(),
    valor: valorVista,
    valor_vista: valorVista,
    valor_prazo: valorPrazo,
    parcelas,
    bloco_observacoes: blocoObservacoes,
    observacoes: obsRaw,
    "Observações": obsRaw,
    observacao: obsRaw
  };

  return activeTemplate.replace(
    /\{(saudacao|cliente|os|equipamento|diagnostico|servico|valor|valor_vista|valor_prazo|parcelas|bloco_observacoes|observacoes|Observações|observacao)\}/g,
    (_, key) => values[key] ?? ""
  );
}
