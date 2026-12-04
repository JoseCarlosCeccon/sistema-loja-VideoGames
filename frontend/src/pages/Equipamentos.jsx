import React, { useEffect, useMemo, useState } from "react";
import { api } from "../services/api";
import searchIcon from "../assets/icons/search.svg";
import EntityCell from "../components/EntityCell";
import RowActions from "../components/RowActions";
import ServiceOrderStatusBadge from "../components/ServiceOrderStatusBadge";
import SortableHeader from "../components/SortableHeader";
import WhatsAppModal from "../components/WhatsAppModal";
import WhatsAppOrderStatus from "../components/WhatsAppOrderStatus";
import WhatsAppBudgetPreview from "../components/WhatsAppBudgetPreview";
import ChecklistEntrada from "../components/ChecklistEntrada";
import { equipmentTypeIcon } from "../utils/entityIcons";
import { renderOrcamentoPreview } from "../utils/whatsapp";
import {
  canEditServiceOrder,
  canRegisterServiceOrderExit,
  isServiceOrderWorkflowClosed,
  serviceOrderStatusLabel
} from "../utils/serviceOrderStatus";
import { nextSort, sortRows } from "../utils/tableSorting";

const marcas = ["Sony", "Microsoft", "Nintendo"];
const tiposEquipamento = ["Console", "Controle"];

export function isControlEquipment(equipamento) {
  if (!equipamento) return false;
  if (typeof equipamento === "string") {
    const s = equipamento.toLowerCase();
    return s.includes("controle") || s.includes("dualsense") || s.includes("dualshock") || s.includes("joy-con") || s.includes("gamepad");
  }
  const tipo = String(equipamento.tipoEquipamento || "").toLowerCase();
  const modelo = String(equipamento.modelo || "").toLowerCase();
  const marca = String(equipamento.marca || "").toLowerCase();
  return tipo.includes("controle") || modelo.includes("controle") || modelo.includes("dualsense") || modelo.includes("dualshock") || modelo.includes("joy-con") || modelo.includes("gamepad");
}

const fallbackStatuses = [
  "RECEBIDO",
  "EM_ANALISE",
  "AGUARDANDO_APROVACAO",
  "APROVADO",
  "NAO_AUTORIZADO",
  "EM_MANUTENCAO",
  "PRONTO",
  "ENTREGUE",
  "CANCELADO"
];

const currencyFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
});

const orderSortColumns = {
  os: { type: "number", value: (ordem) => ordem.idOrdemServico },
  cliente: { type: "text", value: (ordem) => ordem.cliente?.nome },
  equipamento: { type: "text", value: (ordem) => equipmentLabel(ordem.equipamento) },
  status: { type: "status", value: (ordem) => statusRank(ordem.status) },
  entrada: { type: "date", value: (ordem) => ordem.dataEntrada },
  valor: { type: "number", value: (ordem) => parseMoney(ordem.valorServico) }
};

function createEmptyOrderForm() {
  return {
    idCliente: "",
    idEquipamento: "",
    numeroSerie: "",
    cor: "",
    dataEntrada: todayIsoDate(),
    problemaRelatado: "",
    status: "RECEBIDO",
    diagnostico: "",
    servicoRealizado: "",
    valorServico: "",
    valorServicoPrazo: "",
    parcelasPrazo: 5,
    dataSaida: "",
    observacoes: "",
    checklistEntrada: ""
  };
}

function createEmptyEquipmentForm() {
  return {
    marca: "Sony",
    tipoEquipamento: "Console",
    modelo: "",
    descricao: "",
    ativo: true
  };
}

function orderToForm(ordem) {
  return {
    idCliente: ordem?.cliente?.idCliente ? String(ordem.cliente.idCliente) : "",
    idEquipamento: ordem?.equipamento?.idEquipamento ? String(ordem.equipamento.idEquipamento) : "",
    numeroSerie: ordem?.numeroSerie || "",
    cor: ordem?.cor || "",
    dataEntrada: ordem?.dataEntrada || todayIsoDate(),
    problemaRelatado: ordem?.problemaRelatado || "",
    status: ordem?.status || "RECEBIDO",
    diagnostico: ordem?.diagnostico || "",
    servicoRealizado: ordem?.servicoRealizado || "",
    valorServico: ordem?.valorServico ?? "",
    valorServicoPrazo: ordem?.valorServicoPrazo ?? "",
    parcelasPrazo: ordem?.parcelasPrazo ?? 5,
    dataSaida: ordem?.dataSaida || "",
    observacoes: ordem?.observacoes || "",
    checklistEntrada: ordem?.checklistEntrada || ""
  };
}

function equipmentToForm(equipamento) {
  return {
    marca: equipamento?.marca || "Sony",
    tipoEquipamento: equipamento?.tipoEquipamento || "Console",
    modelo: equipamento?.modelo || "",
    descricao: equipamento?.descricao || "",
    ativo: equipamento?.ativo !== false
  };
}

function buildOrderPayload(form) {
  return {
    idCliente: Number(form.idCliente),
    idEquipamento: Number(form.idEquipamento),
    numeroSerie: optionalText(form.numeroSerie),
    cor: optionalText(form.cor),
    dataEntrada: form.dataEntrada || null,
    problemaRelatado: String(form.problemaRelatado || "").trim(),
    status: optionalText(form.status),
    diagnostico: optionalText(form.diagnostico),
    servicoRealizado: optionalText(form.servicoRealizado),
    valorServico: form.valorServico === "" ? null : parseMoney(form.valorServico),
    valorServicoPrazo: form.valorServicoPrazo === "" || form.valorServicoPrazo == null ? null : parseMoney(form.valorServicoPrazo),
    parcelasPrazo: form.parcelasPrazo ? Number(form.parcelasPrazo) : 5,
    dataSaida: form.dataSaida || null,
    observacoes: optionalText(form.observacoes),
    checklistEntrada: optionalText(form.checklistEntrada)
  };
}

function buildEquipmentPayload(form) {
  return {
    marca: String(form.marca || "").trim(),
    tipoEquipamento: String(form.tipoEquipamento || "").trim(),
    modelo: String(form.modelo || "").trim(),
    descricao: optionalText(form.descricao),
    ativo: form.ativo !== false
  };
}

function filterOrders(ordens, search) {
  const query = String(search || "").trim().toLowerCase();
  if (!query) {
    return ordens;
  }

  return ordens.filter((ordem) => {
    const fields = [
      ordem.idOrdemServico,
      ordem.cliente?.nome,
      ordem.cliente?.telefone,
      equipmentLabel(ordem.equipamento),
      ordem.numeroSerie,
      ordem.cor,
      ordem.problemaRelatado,
      ordem.status,
      ordem.diagnostico,
      ordem.servicoRealizado
    ];

    return fields.some((value) => String(value || "").toLowerCase().includes(query));
  });
}

function filterEquipments(equipamentos, search) {
  const query = String(search || "").trim().toLowerCase();
  if (!query) {
    return equipamentos;
  }

  return equipamentos.filter((equipamento) => {
    const fields = [
      equipamento.marca,
      equipamento.tipoEquipamento,
      equipamento.modelo,
      equipamento.descricao,
      equipamento.ativo ? "ativo" : "inativo"
    ];

    return fields.some((value) => String(value || "").toLowerCase().includes(query));
  });
}

export default function EquipamentosPage({
  clientes,
  equipamentos,
  ordens,
  onClientesChange,
  onEquipamentosChange,
  onOrdensChange,
  onFeedback,
  onOpenSaida
}) {
  const [search, setSearch] = useState("");
  const [equipmentSearch, setEquipmentSearch] = useState("");
  const [statuses, setStatuses] = useState(fallbackStatuses);
  const [loading, setLoading] = useState(false);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderModalMode, setOrderModalMode] = useState("create");
  const [orderDetailsOpen, setOrderDetailsOpen] = useState(false);
  const [equipmentManagerOpen, setEquipmentManagerOpen] = useState(false);
  const [equipmentFormOpen, setEquipmentFormOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [selectedEquipment, setSelectedEquipment] = useState(null);
  const [orderForm, setOrderForm] = useState(createEmptyOrderForm);
  const [equipmentForm, setEquipmentForm] = useState(createEmptyEquipmentForm);
  const [savingOrder, setSavingOrder] = useState(false);
  const [savingOrderAction, setSavingOrderAction] = useState("save");
  const [savingEquipment, setSavingEquipment] = useState(false);
  const [orderSort, setOrderSort] = useState({ sortBy: "entrada", sortOrder: "desc" });
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [whatsappAlertCount, setWhatsappAlertCount] = useState(0);
  const [whatsappOrcamentoTemplate, setWhatsappOrcamentoTemplate] = useState("");
  const [customBudgetMessage, setCustomBudgetMessage] = useState("");
  const [isBudgetMessageCustomized, setIsBudgetMessageCustomized] = useState(false);
  const [budgetMessageStale, setBudgetMessageStale] = useState(false);

  const filteredOrders = sortRows(
    filterOrders(ordens, search),
    orderSort,
    orderSortColumns,
    (left, right) => Number(right.idOrdemServico || 0) - Number(left.idOrdemServico || 0)
  );
  const filteredEquipments = filterEquipments(equipamentos, equipmentSearch);
  const openOrders = ordens.filter((ordem) => !["ENTREGUE", "CANCELADO"].includes(String(ordem.status || ""))).length;
  const readyOrders = ordens.filter((ordem) => String(ordem.status || "") === "PRONTO").length;
  const activeEquipments = equipamentos.filter((equipamento) => equipamento.ativo).length;

  useEffect(() => {
    refreshData({ silent: clientes.length > 0 || equipamentos.length > 0 || ordens.length > 0 });
  }, []);

  function notify(feedback) {
    if (onFeedback) {
      onFeedback(feedback);
    }
  }

  function updateOrderSort(sortBy) {
    setOrderSort((current) => nextSort(current, sortBy));
  }

  async function refreshData(options = {}) {
    const { silent = false } = options;

    if (!silent) {
      setLoading(true);
    }

    try {
      const [clientesData, equipamentosData, ordensData, statusesData] = await Promise.all([
        api.get("/clientes"),
        api.get("/equipamentos"),
        api.get("/ordens-servico"),
        api.get("/ordens-servico/status")
      ]);

      onClientesChange(Array.isArray(clientesData) ? clientesData : []);
      onEquipamentosChange(Array.isArray(equipamentosData) ? equipamentosData : []);
      onOrdensChange(Array.isArray(ordensData) ? ordensData : []);
      setStatuses(Array.isArray(statusesData) && statusesData.length ? statusesData : fallbackStatuses);
      refreshWhatsAppSummary();
    } catch (error) {
      notify({
        type: "error",
        message: error.message || "Nao foi possivel carregar equipamentos e ordens de servico."
      });
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }

  function openOrderCreateModal() {
    setSelectedOrder(null);
    setOrderForm(createEmptyOrderForm());
    setOrderModalMode("create");
    setOrderModalOpen(true);
    notify(null);
  }

  function openOrderEditModal(ordem) {
    setSelectedOrder(ordem);
    setOrderForm(orderToForm(ordem));
    setOrderModalMode("edit");
    setOrderDetailsOpen(false);
    setOrderModalOpen(true);
    notify(null);
  }

  function openOrderBudgetModal(ordem) {
    setSelectedOrder(ordem);
    setOrderForm({
      ...orderToForm(ordem),
      status: "AGUARDANDO_APROVACAO"
    });
    setCustomBudgetMessage("");
    setIsBudgetMessageCustomized(false);
    setBudgetMessageStale(false);
    setOrderModalMode("budget");
    setOrderDetailsOpen(false);
    setOrderModalOpen(true);
    notify(null);
  }

  function openOrderAuthorizationModal(ordem) {
    setSelectedOrder(ordem);
    setOrderForm({
      ...orderToForm(ordem),
      status: "APROVADO"
    });
    setOrderModalMode("authorization");
    setOrderDetailsOpen(false);
    setOrderModalOpen(true);
    notify(null);
  }

  async function openOrderDetails(ordem) {
    setSelectedOrder(ordem);
    setOrderDetailsOpen(true);
    notify(null);

    try {
      const ordemAtualizada = await api.get(`/ordens-servico/${ordem.idOrdemServico}`);
      setSelectedOrder(ordemAtualizada || ordem);
    } catch (error) {
      notify({
        type: "error",
        message: error.message || "Nao foi possivel carregar os detalhes da OS."
      });
    }
  }

  function closeOrderModal() {
    if (!savingOrder) {
      setOrderModalOpen(false);
    }
  }

  function updateOrderField(field, value) {
    setOrderForm((current) => ({
      ...current,
      [field]: value
    }));
    if (
      orderModalMode === "budget"
      && isBudgetMessageCustomized
      && ["diagnostico", "servicoRealizado", "valorServico", "valorServicoPrazo", "parcelasPrazo", "observacoes"].includes(field)
    ) {
      setBudgetMessageStale(true);
    }
  }

  async function handleOrderSubmit(event, notifyClient = false) {
    event.preventDefault();
    const formElement = event.currentTarget?.form || event.currentTarget;
    if (formElement?.reportValidity && !formElement.reportValidity()) {
      return;
    }

    const payload = buildOrderPayload(orderForm);
    const eq = selectedOrder?.equipamento || equipamentos?.find((e) => String(e.idEquipamento) === String(orderForm.idEquipamento));
    if (isControlEquipment(eq)) {
      payload.numeroSerie = null;
      payload.checklistEntrada = null;
    }
    if (orderModalMode === "create") {
      payload.status = "RECEBIDO";
      payload.dataSaida = null;
      payload.notificarCliente = false;
    } else if (orderModalMode === "budget") {
      payload.status = "AGUARDANDO_APROVACAO";
      payload.dataSaida = selectedOrder?.dataSaida || null;
      payload.notificarCliente = Boolean(notifyClient);
      const defaultMsg = renderOrcamentoPreview({
        osId: selectedOrder?.idOrdemServico,
        clienteNome: selectedOrder?.cliente?.nome,
        equipamento: eq,
        diagnostico: orderForm.diagnostico,
        servicoRealizado: orderForm.servicoRealizado,
        valorServico: orderForm.valorServico,
        valorServicoPrazo: orderForm.valorServicoPrazo,
        parcelasPrazo: orderForm.parcelasPrazo,
        observacoes: orderForm.observacoes,
        template: whatsappOrcamentoTemplate
      });
      const customTrimmed = isBudgetMessageCustomized ? customBudgetMessage.trim() : "";
      payload.mensagemPersonalizada = notifyClient && customTrimmed && customTrimmed !== defaultMsg.trim()
        ? customTrimmed
        : null;
    } else if (orderModalMode === "authorization") {
      payload.status = "APROVADO";
      payload.dataSaida = selectedOrder?.dataSaida || null;
      payload.notificarCliente = false;
    } else {
      if (payload.status === "ENTREGUE") {
        notify({ type: "error", message: "Use Registrar Saida para entregar o aparelho e movimentar o caixa." });
        return;
      }
      payload.dataSaida = selectedOrder?.dataSaida || null;
      payload.notificarCliente = false;
    }

    if (!payload.idCliente || !payload.idEquipamento || !payload.problemaRelatado) {
      notify({ type: "error", message: "Informe cliente, equipamento e problema relatado para salvar a OS." });
      return;
    }

    setSavingOrder(true);
    setSavingOrderAction(notifyClient ? "notify" : "save");
    notify(null);

    try {
      const isEditing = Boolean(selectedOrder?.idOrdemServico);
      const ordemSalva = isEditing
        ? await api.put(`/ordens-servico/${selectedOrder.idOrdemServico}`, payload)
        : await api.post("/ordens-servico", payload);

      notify({
        type: "success",
        message: orderSuccessMessage(orderModalMode, ordemSalva, selectedOrder, Boolean(notifyClient))
      });
      setOrderModalOpen(false);
      setOrderForm(createEmptyOrderForm());
      setSelectedOrder(null);
      setCustomBudgetMessage("");
      setIsBudgetMessageCustomized(false);
      setBudgetMessageStale(false);
      await refreshData({ silent: true });
    } catch (error) {
      notify({
        type: "error",
        message: error.message || "Nao foi possivel salvar a OS."
      });
    } finally {
      setSavingOrder(false);
      setSavingOrderAction("save");
    }
  }

  async function handleOrderDelete(ordem) {
    const confirmed = window.confirm(`Excluir a OS #${formatNumber(ordem.idOrdemServico)}? Essa acao nao pode ser desfeita.`);
    if (!confirmed) {
      return;
    }

    setLoading(true);
    notify(null);

    try {
      await api.delete(`/ordens-servico/${ordem.idOrdemServico}`);
      notify({ type: "success", message: `OS #${formatNumber(ordem.idOrdemServico)} excluida com sucesso.` });
      await refreshData({ silent: true });
    } catch (error) {
      notify({
        type: "error",
        message: error.message || "Nao foi possivel excluir a OS. Verifique se ela possui registros vinculados."
      });
    } finally {
      setLoading(false);
    }
  }

  function handleSendToSaida(ordem) {
    if (!onOpenSaida) {
      notify({ type: "error", message: "Abra Registrar Saida na tela principal para entregar o aparelho." });
      return;
    }

    setOrderDetailsOpen(false);
    onOpenSaida(ordem);
  }

  async function refreshWhatsAppSummary() {
    try {
      const status = await api.get("/whatsapp/status");
      const summary = status?.summary || {};
      setWhatsappAlertCount(Number(summary.FALHA || 0) + Number(summary.INCERTO || 0));
      setWhatsappOrcamentoTemplate(status?.templates?.ORCAMENTO || "");
    } catch {
      setWhatsappAlertCount(0);
    }
  }

  function openWhatsAppModal() {
    setWhatsappOpen(true);
    notify(null);
  }

  function openEquipmentManager() {
    setEquipmentManagerOpen(true);
    setEquipmentFormOpen(false);
    setSelectedEquipment(null);
    setEquipmentForm(createEmptyEquipmentForm());
    notify(null);
  }

  function openEquipmentCreateForm() {
    setSelectedEquipment(null);
    setEquipmentForm(createEmptyEquipmentForm());
    setEquipmentFormOpen(true);
    notify(null);
  }

  function openEquipmentEditForm(equipamento) {
    setSelectedEquipment(equipamento);
    setEquipmentForm(equipmentToForm(equipamento));
    setEquipmentFormOpen(true);
    notify(null);
  }

  function updateEquipmentField(field, value) {
    setEquipmentForm((current) => ({
      ...current,
      [field]: value
    }));
  }

  async function handleEquipmentSubmit(event) {
    event.preventDefault();
    const formElement = event.currentTarget?.form || event.currentTarget;
    if (formElement?.reportValidity && !formElement.reportValidity()) {
      return;
    }

    const payload = buildEquipmentPayload(equipmentForm);
    if (!payload.marca || !payload.tipoEquipamento || !payload.modelo) {
      notify({ type: "error", message: "Informe marca, tipo e modelo para salvar o equipamento." });
      return;
    }

    setSavingEquipment(true);
    notify(null);

    try {
      const isEditing = Boolean(selectedEquipment?.idEquipamento);
      const equipamentoSalvo = isEditing
        ? await api.put(`/equipamentos/${selectedEquipment.idEquipamento}`, payload)
        : await api.post("/equipamentos", payload);

      notify({
        type: "success",
        message: isEditing
          ? `Equipamento ${equipamentoSalvo?.modelo || payload.modelo} atualizado com sucesso.`
          : `Equipamento ${equipamentoSalvo?.modelo || payload.modelo} cadastrado com sucesso.`
      });
      setEquipmentFormOpen(false);
      setSelectedEquipment(null);
      setEquipmentForm(createEmptyEquipmentForm());
      await refreshData({ silent: true });
    } catch (error) {
      notify({
        type: "error",
        message: error.message || "Nao foi possivel salvar o equipamento."
      });
    } finally {
      setSavingEquipment(false);
    }
  }

  async function handleEquipmentDelete(equipamento) {
    const confirmed = window.confirm(`Excluir o equipamento "${equipmentLabel(equipamento)}"?`);
    if (!confirmed) {
      return;
    }

    setLoading(true);
    notify(null);

    try {
      await api.delete(`/equipamentos/${equipamento.idEquipamento}`);
      notify({ type: "success", message: `Equipamento ${equipamento.modelo} excluido com sucesso.` });
      await refreshData({ silent: true });
    } catch (error) {
      if (error.status === 409) {
        await handleEquipmentDeleteConflict(equipamento);
        return;
      }

      notify({
        type: "error",
        message: error.message || "Nao foi possivel excluir o equipamento."
      });
    } finally {
      setLoading(false);
    }
  }

  async function handleEquipmentDeleteConflict(equipamento) {
    if (!equipamento.ativo) {
      notify({
        type: "error",
        message: `Equipamento ${equipamento.modelo} ja esta inativo e possui OS vinculada.`
      });
      return;
    }

    const shouldInactivate = window.confirm(
      `O equipamento "${equipmentLabel(equipamento)}" possui OS vinculada e nao pode ser excluido sem apagar historico.\n\nDeseja inativar este equipamento?`
    );

    if (!shouldInactivate) {
      notify({ type: "error", message: "Exclusao cancelada. O equipamento possui historico vinculado." });
      return;
    }

    try {
      const payload = buildEquipmentPayload({
        ...equipmentToForm(equipamento),
        ativo: false
      });
      await api.put(`/equipamentos/${equipamento.idEquipamento}`, payload);
      notify({
        type: "success",
        message: `Equipamento ${equipamento.modelo} possui historico vinculado, entao foi inativado.`
      });
      await refreshData({ silent: true });
    } catch (error) {
      notify({
        type: "error",
        message: error.message || "Nao foi possivel inativar o equipamento."
      });
    }
  }

  return (
    <section className="management-page equipamentos-page" aria-labelledby="equipamentos-title">
      <div className="management-hero">
        <div>
          <span className="section-label">Manutencao tecnica</span>
          <h1 id="equipamentos-title">Equipamentos</h1>
          <p>Visualize, cadastre, edite e exclua ordens de servico da Acao Games.</p>
        </div>
        <div className="management-actions">
          <button type="button" className="ghost-button" onClick={openWhatsAppModal}>
            {whatsappAlertCount > 0 ? `WhatsApp (${whatsappAlertCount})` : "WhatsApp"}
          </button>
          <button type="button" className="ghost-button" onClick={openEquipmentManager}>
            Editar Equipamentos
          </button>
          <button type="button" className="primary-button management-hero__button" onClick={openOrderCreateModal}>
            Registrar entrada
          </button>
        </div>
      </div>

      <section className="client-toolbar" aria-label="Busca e resumo de ordens">
        <label className="search-room client-search">
          <SvgIcon src={searchIcon} size={15} />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar OS, cliente, equipamento, status ou serie..."
          />
        </label>
        <article className="client-summary-card">
          <span>Total OS</span>
          <strong>{ordens.length}</strong>
        </article>
        <article className="client-summary-card client-summary-card--active">
          <span>Abertas</span>
          <strong>{openOrders}</strong>
        </article>
        <article className="client-summary-card client-summary-card--gold">
          <span>Prontas</span>
          <strong>{readyOrders}</strong>
        </article>
        <article className="client-summary-card">
          <span>Modelos ativos</span>
          <strong>{activeEquipments}</strong>
        </article>
      </section>

      <Panel title="Ordens de servico">
        {loading ? (
          <div className="empty-state">Carregando ordens de servico...</div>
        ) : (
          <div className="table-wrap">
            <table className="compact-table clients-table data-table">
              <thead>
                <tr>
                  <SortableHeader label="OS" sortKey="os" sort={orderSort} onSort={updateOrderSort} />
                  <SortableHeader label="Cliente" sortKey="cliente" sort={orderSort} onSort={updateOrderSort} />
                  <SortableHeader label="Equipamento" sortKey="equipamento" sort={orderSort} onSort={updateOrderSort} />
                  <th>Problema</th>
                  <SortableHeader
                    label="Status"
                    sortKey="status"
                    sort={orderSort}
                    onSort={updateOrderSort}
                    className="service-order-status-column"
                  />
                  <SortableHeader label="Entrada" sortKey="entrada" sort={orderSort} onSort={updateOrderSort} />
                  <SortableHeader label="Valor" sortKey="valor" sort={orderSort} onSort={updateOrderSort} className="money-column" />
                  <th>Acoes</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.length ? filteredOrders.map((ordem) => (
                  <tr key={ordem.idOrdemServico}>
                    <td>#{formatNumber(ordem.idOrdemServico)}</td>
                    <td>{ordem.cliente?.nome || "Cliente nao informado"}</td>
                    <td><span className="table-cell-clamp" title={equipmentLabel(ordem.equipamento)}>{equipmentLabel(ordem.equipamento)}</span></td>
                    <td><span className="table-cell-clamp" title={ordem.problemaRelatado || "Nao informado"}>{ordem.problemaRelatado || "Nao informado"}</span></td>
                    <td className="service-order-status-column">
                      <ServiceOrderStatusBadge status={ordem.status} />
                    </td>
                    <td>{formatDate(ordem.dataEntrada)}</td>
                    <td className="money-column">{currencyFormatter.format(parseMoney(ordem.valorServico))}</td>
                    <td>
                      <RowActions
                        menuLabel={`Mais acoes da OS ${formatNumber(ordem.idOrdemServico)}`}
                        primary={[
                          { key: "view", label: "Ver", onClick: () => openOrderDetails(ordem) },
                          canRegisterExit(ordem) && { key: "exit", label: "Saida", className: "table-action--edit", onClick: () => handleSendToSaida(ordem) }
                        ]}
                        secondary={[
                          canEditOrder(ordem) && { key: "edit", label: "Editar", onClick: () => openOrderEditModal(ordem) },
                          canRegisterBudget(ordem) && { key: "budget", label: "Orcamento", onClick: () => openOrderBudgetModal(ordem) },
                          canAuthorizeOrder(ordem) && { key: "authorize", label: "Autorizar", onClick: () => openOrderAuthorizationModal(ordem) },
                          { key: "pdf", label: "PDF", onClick: () => openServiceOrderPdf(ordem) },
                          { key: "delete", label: "Excluir", danger: true, onClick: () => handleOrderDelete(ordem) }
                        ]}
                      />
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="8">
                      {search ? "Nenhuma OS encontrada para a busca informada." : "Nenhuma OS cadastrada ainda."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      {orderModalOpen ? (
        <OrderModal
          clientes={clientes}
          equipamentos={equipamentos}
          statuses={statuses}
          form={orderForm}
          mode={orderModalMode}
          selectedOrder={selectedOrder}
          saving={savingOrder}
          savingAction={savingOrderAction}
          onClose={closeOrderModal}
          onSubmit={handleOrderSubmit}
          onChange={updateOrderField}
          whatsappTemplate={whatsappOrcamentoTemplate}
          customMessage={customBudgetMessage}
          isMessageCustomized={isBudgetMessageCustomized}
          messageStale={budgetMessageStale}
          onStartCustomize={(preview) => {
            setCustomBudgetMessage(preview);
            setIsBudgetMessageCustomized(true);
            setBudgetMessageStale(false);
          }}
          onChangeCustomMessage={(val) => {
            setCustomBudgetMessage(val);
            setBudgetMessageStale(false);
          }}
          onResetDefaultMessage={() => {
            setCustomBudgetMessage("");
            setIsBudgetMessageCustomized(false);
            setBudgetMessageStale(false);
          }}
        />
      ) : null}

      {orderDetailsOpen && selectedOrder ? (
        <OrderDetailsModal
          ordem={selectedOrder}
          onClose={() => setOrderDetailsOpen(false)}
          onEdit={() => {
            setOrderDetailsOpen(false);
            openOrderEditModal(selectedOrder);
          }}
          onBudget={() => openOrderBudgetModal(selectedOrder)}
          onAuthorize={() => openOrderAuthorizationModal(selectedOrder)}
          onSendToSaida={() => handleSendToSaida(selectedOrder)}
        />
      ) : null}

      {equipmentManagerOpen ? (
        <EquipmentManagerModal
          equipamentos={filteredEquipments}
          search={equipmentSearch}
          formOpen={equipmentFormOpen}
          form={equipmentForm}
          selectedEquipment={selectedEquipment}
          saving={savingEquipment}
          onSearch={setEquipmentSearch}
          onClose={() => setEquipmentManagerOpen(false)}
          onNew={openEquipmentCreateForm}
          onCancelForm={() => {
            setEquipmentFormOpen(false);
            setSelectedEquipment(null);
            setEquipmentForm(createEmptyEquipmentForm());
          }}
          onEdit={openEquipmentEditForm}
          onDelete={handleEquipmentDelete}
          onSubmit={handleEquipmentSubmit}
          onChange={updateEquipmentField}
        />
      ) : null}

      <WhatsAppModal
        open={whatsappOpen}
        onClose={() => {
          setWhatsappOpen(false);
          refreshWhatsAppSummary();
        }}
      />
    </section>
  );
}

function Panel({ title, children }) {
  return (
    <article className="panel">
      <div className="panel-head">
        <h2>{title}</h2>
      </div>
      {children}
    </article>
  );
}

function OrderModal({
  clientes,
  equipamentos,
  statuses,
  form,
  mode,
  selectedOrder,
  saving,
  savingAction = "save",
  onClose,
  onSubmit,
  onChange,
  whatsappTemplate,
  customMessage,
  isMessageCustomized,
  messageStale,
  onStartCustomize,
  onChangeCustomMessage,
  onResetDefaultMessage
}) {
  const isCreate = mode === "create";
  const isBudget = mode === "budget";
  const isAuthorization = mode === "authorization";
  const isEditing = Boolean(selectedOrder?.idOrdemServico);
  const title = orderModalTitle(mode, selectedOrder);
  const subtitle = orderModalSubtitle(mode);
  const submitLabel = orderSubmitLabel(mode, isEditing);
  const statusOptions = statuses.filter((status) => !["ENTREGUE", "CANCELADO"].includes(status));
  const valueLabel = isBudget
    ? "Valor à vista (R$)"
    : isAuthorization
      ? "Valor autorizado"
      : "Valor do servico";
  const serviceLabel = isBudget
    ? "Serviço proposto"
    : isAuthorization
      ? "Servico autorizado"
      : "Servico realizado";

  const isControl = useMemo(() => {
    const eq = selectedOrder?.equipamento || equipamentos?.find((e) => String(e.idEquipamento) === String(form.idEquipamento));
    return isControlEquipment(eq);
  }, [selectedOrder, form.idEquipamento, equipamentos]);

  const budgetPreview = useMemo(() => {
    if (!isBudget) return "";
    const eq = selectedOrder?.equipamento || equipamentos?.find((e) => String(e.idEquipamento) === String(form.idEquipamento));
    return renderOrcamentoPreview({
      osId: selectedOrder?.idOrdemServico,
      clienteNome: selectedOrder?.cliente?.nome,
      equipamento: eq,
      diagnostico: form.diagnostico,
      servicoRealizado: form.servicoRealizado,
      valorServico: form.valorServico,
      valorServicoPrazo: form.valorServicoPrazo,
      parcelasPrazo: form.parcelasPrazo,
      observacoes: form.observacoes,
      template: whatsappTemplate
    });
  }, [
    isBudget,
    selectedOrder,
    equipamentos,
    form.idEquipamento,
    form.diagnostico,
    form.servicoRealizado,
    form.valorServico,
    form.valorServicoPrazo,
    form.parcelasPrazo,
    form.observacoes,
    whatsappTemplate
  ]);

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="entry-modal entry-modal--client-records" role="dialog" aria-modal="true" aria-labelledby="order-title">
        <header className="entry-modal__header">
          <div>
            <span className="eyebrow">{orderModalEyebrow(mode)}</span>
            <h2 id="order-title">{title}</h2>
            <p>{subtitle}</p>
          </div>
          <div className="entry-modal__actions">
            <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar">
              x
            </button>
          </div>
        </header>

        <form className="entry-form" onSubmit={(event) => onSubmit(event, false)}>
          <div className="entry-form__grid">
            <fieldset className="form-card">
              <legend>Cliente e equipamento</legend>
              {isCreate || mode === "edit" ? (
                <div className="form-grid-two">
                  <label className="field field--wide">
                    <span>Cliente</span>
                    <select required value={form.idCliente} onChange={(event) => onChange("idCliente", event.target.value)}>
                      <option value="">Selecione o cliente</option>
                      {clientes.map((cliente) => (
                        <option key={cliente.idCliente} value={cliente.idCliente}>
                          {cliente.nome} {cliente.telefone ? `- ${cliente.telefone}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field field--wide">
                    <span>Equipamento</span>
                    <select required value={form.idEquipamento} onChange={(event) => onChange("idEquipamento", event.target.value)}>
                      <option value="">Selecione o equipamento</option>
                      {equipamentos.map((equipamento) => (
                        <option key={equipamento.idEquipamento} value={equipamento.idEquipamento}>
                          {equipmentLabel(equipamento)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!isControl ? (
                    <label className="field">
                      <span>Numero de serie</span>
                      <input value={form.numeroSerie} onChange={(event) => onChange("numeroSerie", event.target.value)} />
                    </label>
                  ) : null}
                  <label className={`field ${isControl ? "field--wide" : ""}`}>
                    <span>Cor</span>
                    <input value={form.cor} onChange={(event) => onChange("cor", event.target.value)} />
                  </label>
                </div>
              ) : (
                <div className="selected-card selected-card--stacked">
                  <strong>{selectedOrder?.cliente?.nome || "Cliente nao informado"}</strong>
                  <span>{equipmentLabel(selectedOrder?.equipamento)}</span>
                  {!isControl && selectedOrder?.numeroSerie ? (
                    <span>Série: {selectedOrder.numeroSerie}</span>
                  ) : null}
                  <span>OS #{formatNumber(selectedOrder?.idOrdemServico)}</span>
                </div>
              )}
            </fieldset>

            <fieldset className="form-card">
              <legend>Situacao</legend>
              <div className="form-grid-two">
                <label className="field">
                  <span>Data de entrada</span>
                  <input
                    type="date"
                    required
                    readOnly={isBudget || isAuthorization}
                    value={form.dataEntrada}
                    onChange={(event) => onChange("dataEntrada", event.target.value)}
                  />
                </label>
                {isCreate ? (
                  <div className="selected-card selected-card--stacked order-status-card">
                    <strong>Recebido</strong>
                    <span>Status inicial da entrada para manutencao.</span>
                  </div>
                ) : mode === "edit" ? (
                  <label className="field">
                    <span>Status</span>
                    <select value={form.status} onChange={(event) => onChange("status", event.target.value)}>
                      {statusOptions.map((status) => (
                        <option key={status} value={status}>{humanizeStatus(status)}</option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <div className="selected-card selected-card--stacked order-status-card">
                    <strong>{humanizeStatus(form.status)}</strong>
                    <span>Essa atualizacao nao movimenta o caixa.</span>
                  </div>
                )}
                {!isCreate ? (
                  <label className="field">
                    <span>{valueLabel}</span>
                    <input type="number" min="0" step="0.01" required={isBudget} value={form.valorServico} onChange={(event) => onChange("valorServico", event.target.value)} />
                  </label>
                ) : null}
                {!isCreate && (isBudget || mode === "edit") ? (
                  <>
                    <label className="field">
                      <span>Valor a prazo (R$)</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder={form.valorServico || "0.00"}
                        value={form.valorServicoPrazo}
                        onChange={(event) => onChange("valorServicoPrazo", event.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>Parcelas a prazo</span>
                      <select
                        value={form.parcelasPrazo || 5}
                        onChange={(event) => onChange("parcelasPrazo", Number(event.target.value))}
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                          <option key={n} value={n}>em até {n}x</option>
                        ))}
                      </select>
                    </label>
                  </>
                ) : null}
                {!isCreate ? (
                  <label className="field">
                    <span>Data da atualizacao</span>
                    <input type="date" value={todayIsoDate()} readOnly />
                  </label>
                ) : null}
              </div>
            </fieldset>

            {!isControl ? (
              isCreate || mode === "edit" ? (
                <ChecklistEntrada
                  value={form.checklistEntrada}
                  onChange={(val) => onChange("checklistEntrada", val)}
                />
              ) : selectedOrder?.checklistEntrada ? (
                <ChecklistEntrada value={selectedOrder.checklistEntrada} readOnly />
              ) : null
            ) : null}

            <fieldset className="form-card form-card--wide">
              <legend>Descricao tecnica</legend>
              <div className="form-grid-two">
                <label className="field field--wide">
                  <span>Problema relatado</span>
                  <textarea required rows="3" value={form.problemaRelatado} onChange={(event) => onChange("problemaRelatado", event.target.value)} />
                </label>
                <label className="field">
                  <span>Diagnostico</span>
                  <textarea rows="3" required={isBudget} value={form.diagnostico} onChange={(event) => onChange("diagnostico", event.target.value)} />
                </label>
                <label className="field">
                  <span>{serviceLabel}</span>
                  <textarea rows="3" required={isBudget} value={form.servicoRealizado} onChange={(event) => onChange("servicoRealizado", event.target.value)} />
                </label>
                <label className="field field--wide">
                  <span>Observacoes</span>
                  <textarea rows="3" value={form.observacoes} onChange={(event) => onChange("observacoes", event.target.value)} />
                </label>
              </div>
            </fieldset>

            {isBudget ? (
              <div className="form-card--wide">
                <WhatsAppBudgetPreview
                  previewText={budgetPreview}
                  customMessage={customMessage}
                  isCustomized={isMessageCustomized}
                  staleWarning={messageStale}
                  disabled={saving}
                  onStartCustomize={() => onStartCustomize(budgetPreview)}
                  onChangeCustomMessage={onChangeCustomMessage}
                  onResetDefault={onResetDefaultMessage}
                />
              </div>
            ) : null}
          </div>

          <footer className="entry-modal__footer">
            <button type="button" className="ghost-button" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            {isBudget ? (
              <>
                <button type="submit" className="secondary-button" disabled={saving}>
                  {saving && savingAction === "save" ? "Salvando..." : "Salvar orcamento"}
                </button>
                <button
                  type="button"
                  className="primary-button"
                  disabled={saving}
                  onClick={(event) => onSubmit(event, true)}
                >
                  {saving && savingAction === "notify" ? "Salvando e avisando..." : "Salvar e avisar cliente"}
                </button>
              </>
            ) : (
              <button type="submit" className="primary-button" disabled={saving}>
                {saving ? "Salvando..." : submitLabel}
              </button>
            )}
          </footer>
        </form>
      </section>
    </div>
  );
}

function OrderDetailsModal({ ordem, onClose, onEdit, onBudget, onAuthorize, onSendToSaida }) {
  const finalized = isFinalizedOrder(ordem);
  const editable = canEditOrder(ordem);
  const exitAvailable = canRegisterExit(ordem);
  const isControl = isControlEquipment(ordem?.equipamento);

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="entry-modal entry-modal--client" role="dialog" aria-modal="true" aria-labelledby="order-detail-title">
        <header className="entry-modal__header">
          <div>
            <span className="eyebrow">Detalhes da OS</span>
            <h2 id="order-detail-title">OS #{formatNumber(ordem.idOrdemServico)}</h2>
            <p>{ordem.cliente?.nome || "Cliente nao informado"} - {equipmentLabel(ordem.equipamento)}</p>
          </div>
          <div className="entry-modal__actions">
            <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar">
              x
            </button>
          </div>
        </header>

        <div className="entry-form client-details">
          <div className="client-details__grid">
            <DetailItem label="Cliente" value={ordem.cliente?.nome} />
            <DetailItem label="Telefone" value={ordem.cliente?.telefone} />
            <DetailItem label="Equipamento" value={equipmentLabel(ordem.equipamento)} wide />
            {!isControl ? <DetailItem label="Serie" value={ordem.numeroSerie} /> : null}
            <DetailItem label="Cor" value={ordem.cor} />
            <DetailItem label="Status" value={humanizeStatus(ordem.status)} />
            <DetailItem label="Entrada" value={formatDate(ordem.dataEntrada)} />
            <DetailItem label="Atualizacao" value={formatDateTime(ordem.dataAtualizacao)} />
            {ordem.dataSaida ? (
              <DetailItem label="Saida" value={formatDate(ordem.dataSaida)} />
            ) : null}
            <DetailItem label="Valor à vista" value={currencyFormatter.format(parseMoney(ordem.valorServico))} />
            {ordem.valorServicoPrazo ? (
              <DetailItem
                label="Valor a prazo"
                value={`${currencyFormatter.format(parseMoney(ordem.valorServicoPrazo))} (em até ${ordem.parcelasPrazo || 5}x)`}
              />
            ) : null}
            <DetailItem label="Problema relatado" value={ordem.problemaRelatado} wide />
            <DetailItem label="Diagnostico" value={ordem.diagnostico} wide />
            <DetailItem label="Servico proposto" value={ordem.servicoRealizado} wide />
            <DetailItem label="Observacoes" value={ordem.observacoes} wide />
          </div>

          {!isControl && ordem.checklistEntrada ? (
            <ChecklistEntrada value={ordem.checklistEntrada} readOnly />
          ) : null}

          <WhatsAppOrderStatus orderId={ordem.idOrdemServico} />

          <footer className="entry-modal__footer">
            <button type="button" className="ghost-button" onClick={onClose}>
              Fechar
            </button>
            {!finalized ? (
              <>
                {canRegisterBudget(ordem) ? (
                  <button type="button" className="secondary-button" onClick={onBudget}>
                    Registrar orçamento
                  </button>
                ) : null}
                {canAuthorizeOrder(ordem) ? (
                  <button type="button" className="secondary-button" onClick={onAuthorize}>
                    Autorizar serviço
                  </button>
                ) : null}
              </>
            ) : null}
            {exitAvailable ? (
              <button type="button" className="gold-button" onClick={onSendToSaida}>
                Enviar para saída
              </button>
            ) : null}
            <button type="button" className="secondary-button" onClick={() => openServiceOrderPdf(ordem)}>
              Abrir PDF
            </button>
            {editable ? (
              <button type="button" className="primary-button" onClick={onEdit}>
                Editar dados
              </button>
            ) : null}
          </footer>
        </div>
      </section>
    </div>
  );
}

function EquipmentManagerModal({
  equipamentos,
  search,
  formOpen,
  form,
  selectedEquipment,
  saving,
  onSearch,
  onClose,
  onNew,
  onCancelForm,
  onEdit,
  onDelete,
  onSubmit,
  onChange
}) {
  return (
    <div className="modal-backdrop" role="presentation">
      <section className="entry-modal entry-modal--client-records" role="dialog" aria-modal="true" aria-labelledby="equipment-manager-title">
        <header className="entry-modal__header">
          <div>
            <span className="eyebrow">Modelos cadastrados</span>
            <h2 id="equipment-manager-title">Editar Equipamentos</h2>
            <p>Cadastre, altere, exclua ou inative modelos usados nas ordens de servico.</p>
          </div>
          <div className="entry-modal__actions">
            <button type="button" className="modal-close" onClick={onClose} aria-label="Fechar">
              x
            </button>
          </div>
        </header>

        <div className="entry-form equipment-manager">
          <div className="equipment-manager__toolbar">
            <label className="search-room client-search">
              <SvgIcon src={searchIcon} size={15} />
              <input
                type="search"
                value={search}
                onChange={(event) => onSearch(event.target.value)}
                placeholder="Buscar marca, tipo, modelo ou descricao..."
              />
            </label>
            <button type="button" className="primary-button" onClick={onNew}>
              Novo equipamento
            </button>
          </div>

          {formOpen ? (
            <form className="equipment-edit-form" onSubmit={onSubmit}>
              <fieldset className="form-card form-card--wide">
                <legend>{selectedEquipment ? "Editar equipamento" : "Novo equipamento"}</legend>
                <div className="form-grid-two">
                  <label className="field">
                    <span>Marca</span>
                    <select required value={form.marca} onChange={(event) => onChange("marca", event.target.value)}>
                      {marcas.map((marca) => <option key={marca} value={marca}>{marca}</option>)}
                    </select>
                  </label>
                  <label className="field">
                    <span>Tipo</span>
                    <select required value={form.tipoEquipamento} onChange={(event) => onChange("tipoEquipamento", event.target.value)}>
                      {tiposEquipamento.map((tipo) => <option key={tipo} value={tipo}>{tipo}</option>)}
                    </select>
                  </label>
                  <label className="field field--wide">
                    <span>Modelo</span>
                    <input required value={form.modelo} onChange={(event) => onChange("modelo", event.target.value)} />
                  </label>
                  <label className="field field--wide">
                    <span>Descricao</span>
                    <textarea rows="3" value={form.descricao} onChange={(event) => onChange("descricao", event.target.value)} />
                  </label>
                  <label className="checkbox-filter client-active-toggle">
                    <input
                      type="checkbox"
                      checked={form.ativo}
                      onChange={(event) => onChange("ativo", event.target.checked)}
                    />
                    <span className="checkbox-control" />
                    <span>Equipamento ativo</span>
                  </label>
                </div>
                <div className="equipment-form-actions">
                  <button type="button" className="ghost-button" onClick={onCancelForm} disabled={saving}>
                    Cancelar
                  </button>
                  <button type="submit" className="primary-button" disabled={saving}>
                    {saving ? "Salvando..." : selectedEquipment ? "Salvar alteracoes" : "Cadastrar equipamento"}
                  </button>
                </div>
              </fieldset>
            </form>
          ) : null}

          <div className="table-wrap equipment-manager__table">
            <table className="compact-table clients-table data-table">
              <thead>
                <tr>
                  <th>Equipamento</th>
                  <th>Marca</th>
                  <th>Tipo</th>
                  <th>Status</th>
                  <th>Cadastro</th>
                  <th>Acoes</th>
                </tr>
              </thead>
              <tbody>
                {equipamentos.length ? equipamentos.map((equipamento) => (
                  <tr key={equipamento.idEquipamento}>
                    <td>
                      <EntityCell
                        title={equipamento.modelo}
                        subtitle={equipamento.descricao || "Sem descricao"}
                        iconSrc={equipmentTypeIcon(equipamento.tipoEquipamento)}
                        tone="equipment"
                      />
                    </td>
                    <td>{equipamento.marca}</td>
                    <td>{equipamento.tipoEquipamento}</td>
                    <td>
                      <span className={`status-badge status-badge--${equipamento.ativo ? "green" : "red"}`}>
                        {equipamento.ativo ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td>{formatDateTime(equipamento.dataCadastro)}</td>
                    <td>
                      <RowActions
                        menuLabel={`Mais acoes de ${equipamento.modelo}`}
                        primary={[
                          { key: "edit", label: "Editar", className: "table-action--edit", onClick: () => onEdit(equipamento) }
                        ]}
                        secondary={[
                          { key: "delete", label: "Excluir", danger: true, onClick: () => onDelete(equipamento) }
                        ]}
                      />
                    </td>
                  </tr>
                )) : (
                  <tr>
                    <td colSpan="6">
                      {search ? "Nenhum equipamento encontrado para a busca informada." : "Nenhum equipamento cadastrado ainda."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <footer className="entry-modal__footer">
            <button type="button" className="ghost-button" onClick={onClose}>
              Fechar
            </button>
          </footer>
        </div>
      </section>
    </div>
  );
}

function DetailItem({ label, value, wide = false }) {
  return (
    <article className={`detail-item ${wide ? "detail-item--wide" : ""}`}>
      <span>{label}</span>
      <strong>{displayValue(value)}</strong>
    </article>
  );
}

function SvgIcon({ src, size = 18 }) {
  return (
    <span
      className="svg-icon"
      style={{
        "--icon-url": `url("${src}")`,
        "--icon-size": `${size}px`
      }}
      aria-hidden="true"
    />
  );
}

function openServiceOrderPdf(ordem) {
  const idOrdemServico = typeof ordem === "object" ? ordem?.idOrdemServico : ordem;
  if (!idOrdemServico) {
    return;
  }

  window.open(api.fileUrl(`/ordens-servico/${idOrdemServico}/pdf`), "_blank", "noopener,noreferrer");
}

function equipmentLabel(equipamento) {
  if (!equipamento) {
    return "Equipamento nao informado";
  }

  return [equipamento.marca, equipamento.tipoEquipamento, equipamento.modelo]
    .filter(Boolean)
    .join(" - ");
}

function isFinalizedOrder(ordem) {
  return isServiceOrderWorkflowClosed(ordem?.status);
}

function canEditOrder(ordem) {
  return canEditServiceOrder(ordem?.status);
}

function canRegisterExit(ordem) {
  return canRegisterServiceOrderExit(ordem?.status);
}

function canRegisterBudget(ordem) {
  const status = String(ordem?.status || "");
  return !isFinalizedOrder(ordem) && !["APROVADO", "EM_MANUTENCAO", "PRONTO"].includes(status);
}

function canAuthorizeOrder(ordem) {
  const status = String(ordem?.status || "");
  return !isFinalizedOrder(ordem) && !["APROVADO", "EM_MANUTENCAO", "PRONTO"].includes(status);
}

function orderModalEyebrow(mode) {
  if (mode === "budget") {
    return "Orcamento";
  }

  if (mode === "authorization") {
    return "Autorizacao";
  }

  return mode === "edit" ? "Editar dados tecnicos" : "Entrada para manutencao";
}

function orderModalTitle(mode, selectedOrder) {
  const orderNumber = selectedOrder?.idOrdemServico ? ` #${formatNumber(selectedOrder.idOrdemServico)}` : "";

  if (mode === "budget") {
    return `Registrar Orcamento${orderNumber}`;
  }

  if (mode === "authorization") {
    return `Servico Autorizado${orderNumber}`;
  }

  if (mode === "edit") {
    return `Editar OS${orderNumber}`;
  }

  return "Registrar Entrada";
}

function orderModalSubtitle(mode) {
  if (mode === "budget") {
    return "Salve o diagnostico e o valor previsto sem movimentar o caixa.";
  }

  if (mode === "authorization") {
    return "Marque a autorizacao do cliente e confirme o valor tecnico sem lancar pagamento.";
  }

  if (mode === "edit") {
    return "Atualize dados tecnicos e status intermediarios da manutencao.";
  }

  return "Cadastre o aparelho recebido e abra a ordem de servico.";
}

function orderSubmitLabel(mode, isEditing) {
  if (mode === "budget") {
    return "Salvar orcamento";
  }

  if (mode === "authorization") {
    return "Salvar autorizacao";
  }

  return isEditing ? "Salvar alteracoes" : "Registrar entrada";
}

function orderSuccessMessage(mode, ordemSalva, selectedOrder, notifyClient = false) {
  const idOrdemServico = ordemSalva?.idOrdemServico || selectedOrder?.idOrdemServico;
  const number = formatNumber(idOrdemServico);

  if (mode === "budget") {
    return notifyClient
      ? `Orcamento salvo na OS #${number} e envio automatico pelo WhatsApp agendado.`
      : `Orcamento salvo na OS #${number} sem aviso no WhatsApp.`;
  }

  if (mode === "authorization") {
    return `Autorizacao registrada na OS #${number}. O caixa nao foi alterado.`;
  }

  if (mode === "edit") {
    return `OS #${number} atualizada com sucesso.`;
  }

  return `Entrada registrada. OS #${number} criada com sucesso.`;
}

function statusRank(status) {
  const index = fallbackStatuses.indexOf(String(status || "").toUpperCase());
  return index >= 0 ? index : fallbackStatuses.length;
}

function humanizeStatus(status) {
  return serviceOrderStatusLabel(status);
}

function formatDate(value) {
  if (!value) {
    return "Sem data";
  }

  return new Date(`${value}T00:00:00`).toLocaleDateString("pt-BR");
}

function formatDateTime(value) {
  if (!value) {
    return "Sem data";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "Sem data";
  }

  return date.toLocaleDateString("pt-BR");
}

function formatNumber(value) {
  return String(value || 0).padStart(6, "0");
}

function parseMoney(value) {
  const normalized = String(value || "0").replace(",", ".");
  const number = Number(normalized);
  return Number.isFinite(number) ? number : 0;
}

function displayValue(value) {
  const text = String(value || "").trim();
  return text || "Nao informado";
}

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function optionalText(value) {
  const text = String(value || "").trim();
  return text.length ? text : null;
}
