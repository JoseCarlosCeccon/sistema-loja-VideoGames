import React, { useEffect, useState } from "react";
import { api } from "../services/api";
import { formatPhone } from "../utils/masks";
import "./encomendas.css";

const CORES = [
  { id: "amarelo", label: "Amarelo", hex: "#fff59d" },
  { id: "azul", label: "Azul", hex: "#b3e5fc" },
  { id: "verde", label: "Verde", hex: "#c8e6c9" },
  { id: "rosa", label: "Rosa", hex: "#f8bbd0" },
  { id: "laranja", label: "Laranja", hex: "#ffe0b2" }
];

export default function EncomendasPage() {
  const [encomendas, setEncomendas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("PENDENTE");
  const [query, setQuery] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  // Form State
  const [clienteNome, setClienteNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [descricaoPedido, setDescricaoPedido] = useState("");
  const [valorSinal, setValorSinal] = useState("");
  const [corPostit, setCorPostit] = useState("amarelo");
  const [observacoes, setObservacoes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function carregarEncomendas() {
    setLoading(true);
    try {
      const data = await api.get("/encomendas");
      setEncomendas(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    carregarEncomendas();
  }, []);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape" && showModal) {
        setShowModal(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showModal]);

  function abrirModal(item = null) {
    if (item) {
      setEditingItem(item);
      setClienteNome(item.clienteNome || "");
      setTelefone(item.telefone || "");
      setDescricaoPedido(item.descricaoPedido || "");
      setValorSinal(item.valorSinal ?? "");
      setCorPostit(item.corPostit || "amarelo");
      setObservacoes(item.observacoes || "");
    } else {
      setEditingItem(null);
      setClienteNome("");
      setTelefone("");
      setDescricaoPedido("");
      setValorSinal("");
      setCorPostit("amarelo");
      setObservacoes("");
    }
    setError("");
    setShowModal(true);
  }

  async function salvar(e) {
    e.preventDefault();
    if (!clienteNome.trim() || !telefone.trim() || !descricaoPedido.trim()) {
      setError("Preencha o nome do cliente, telefone e a descrição do pedido.");
      return;
    }

    setSaving(true);
    setError("");

    const payload = {
      clienteNome: clienteNome.trim(),
      telefone: telefone.trim(),
      descricaoPedido: descricaoPedido.trim(),
      valorSinal: valorSinal ? Number(valorSinal) : null,
      corPostit,
      observacoes: observacoes.trim() || null
    };

    try {
      if (editingItem) {
        await api.put(`/encomendas/${editingItem.idEncomenda}`, payload);
      } else {
        await api.post("/encomendas", payload);
      }
      setShowModal(false);
      await carregarEncomendas();
    } catch (err) {
      setError(err.message || "Erro ao salvar anotação.");
    } finally {
      setSaving(false);
    }
  }

  async function alterarStatus(id, novoStatus) {
    try {
      await api.patch(`/encomendas/${id}/status`, { status: novoStatus });
      await carregarEncomendas();
    } catch (err) {
      alert("Erro ao alterar status: " + err.message);
    }
  }

  async function deletar(id) {
    if (!window.confirm("Tem certeza que deseja excluir esta anotação?")) return;
    try {
      await api.delete(`/encomendas/${id}`);
      await carregarEncomendas();
    } catch (err) {
      alert("Erro ao excluir: " + err.message);
    }
  }

  function avisarWhatsApp(item) {
    const rawPhone = String(item.telefone || "").replace(/\D/g, "");
    if (!rawPhone) {
      alert("Telefone inválido.");
      return;
    }
    const phone = rawPhone.length === 10 || rawPhone.length === 11 ? "55" + rawPhone : rawPhone;
    const msg = encodeURIComponent(
      `Olá, ${item.clienteNome}! Aqui é da Ação Games🎮👾.\n` +
      `Aquele pedido que você encomendou conosco (*${item.descricaoPedido}*) já chegou na loja!\n\n` +
      `Já pode passar para retirar. Aguardamos você!`
    );
    window.open(`https://api.whatsapp.com/send?phone=${phone}&text=${msg}`, "_blank");
  }

  const filtrados = encomendas.filter((item) => {
    const matchesTab =
      tab === "TODOS"
        ? true
        : tab === "PENDENTE"
        ? item.status === "PENDENTE"
        : item.status === "CONCLUIDO" || item.status === "CANCELADO";

    if (!matchesTab) return false;

    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      (item.clienteNome || "").toLowerCase().includes(q) ||
      (item.telefone || "").includes(q) ||
      (item.descricaoPedido || "").toLowerCase().includes(q) ||
      (item.observacoes || "").toLowerCase().includes(q)
    );
  });

  const pendentesCount = encomendas.filter((e) => e.status === "PENDENTE").length;

  return (
    <div className="postits-container">
      {/* Top Header */}
      <div className="postits-header">
        <div>
          <h1>
            📌 Mural de Pedidos & Encomendas
            {pendentesCount > 0 && (
              <span style={{ fontSize: "0.85rem", background: "#f59e0b", color: "#000", padding: "2px 8px", borderRadius: 12, fontWeight: 700 }}>
                {pendentesCount} {pendentesCount === 1 ? "pendente" : "pendentes"}
              </span>
            )}
          </h1>
          <p style={{ margin: "4px 0 0 0", color: "var(--text-muted)", fontSize: "0.9rem" }}>
            Post-its digitais para controle de jogos, peças e acessórios encomendados por clientes.
          </p>
        </div>

        <button className="primary-button" onClick={() => abrirModal()} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span>+</span> Nova Encomenda / Post-it
        </button>
      </div>

      {/* Filtros e Busca */}
      <div className="postits-filters" style={{ justifyContent: "space-between" }}>
        <div className="postits-tabs">
          <button
            className={`postits-tab-btn ${tab === "PENDENTE" ? "active" : ""}`}
            onClick={() => setTab("PENDENTE")}
          >
            🟡 Pendentes ({pendentesCount})
          </button>
          <button
            className={`postits-tab-btn ${tab === "CONCLUIDO" ? "active" : ""}`}
            onClick={() => setTab("CONCLUIDO")}
          >
            🟢 Concluídos / Histórico
          </button>
          <button
            className={`postits-tab-btn ${tab === "TODOS" ? "active" : ""}`}
            onClick={() => setTab("TODOS")}
          >
            📋 Todos ({encomendas.length})
          </button>
        </div>

        <div style={{ minWidth: 260, maxWidth: 380, flex: 1 }}>
          <input
            type="text"
            className="postit-search-input"
            placeholder="🔍 Buscar por cliente, telefone ou pedido..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {/* Grid de Post-its */}
      {loading ? (
        <p style={{ textAlign: "center", padding: 40, opacity: 0.7 }}>Carregando anotações...</p>
      ) : filtrados.length === 0 ? (
        <div className="postit-empty">
          <h3>Nenhum post-it encontrado</h3>
          <p>
            {tab === "PENDENTE"
              ? "Não há nenhum pedido pendente na parede no momento!"
              : "Nenhum registro corresponde ao filtro ou busca."}
          </p>
          <button className="primary-button" onClick={() => abrirModal()} style={{ marginTop: 12 }}>
            + Adicionar Nova Anotação
          </button>
        </div>
      ) : (
        <div className="postits-grid">
          {filtrados.map((item) => (
            <div key={item.idEncomenda} className={`postit-card ${item.corPostit || "amarelo"}`}>
              <span className="postit-pin">📌</span>

              <div>
                <div className="postit-header">
                  <h3 className="postit-title">{item.clienteNome}</h3>
                  <div className="postit-phone">
                    <span>📞</span> {formatPhone(item.telefone)}
                  </div>
                </div>

                <div className="postit-body">
                  <strong>Pedido:</strong>
                  <div>{item.descricaoPedido}</div>
                  {item.observacoes && (
                    <div style={{ marginTop: 6, fontSize: "0.85rem", opacity: 0.85 }}>
                      <em>Obs: {item.observacoes}</em>
                    </div>
                  )}
                </div>

                {item.valorSinal != null && item.valorSinal > 0 && (
                  <div className="postit-sinal">
                    💰 Sinal / Entrada: R$ {Number(item.valorSinal).toFixed(2).replace(".", ",")}
                  </div>
                )}

                <div className="postit-date">
                  Criado em: {item.dataCadastro ? new Date(item.dataCadastro).toLocaleDateString("pt-BR") : "Hoje"}
                  {item.status === "CONCLUIDO" && " · 🟢 Concluído"}
                </div>
              </div>

              {/* Botões de Ação do Post-it */}
              <div className="postit-actions">
                <button
                  type="button"
                  className="postit-btn postit-btn-whatsapp"
                  onClick={() => avisarWhatsApp(item)}
                  title="Avisar cliente pelo WhatsApp que o pedido chegou"
                >
                  💬 Avisar WhatsApp
                </button>

                {item.status === "PENDENTE" ? (
                  <button
                    type="button"
                    className="postit-btn postit-btn-done"
                    onClick={() => alterarStatus(item.idEncomenda, "CONCLUIDO")}
                    title="Marcar como atendido / entregue"
                  >
                    ✓ Concluir
                  </button>
                ) : (
                  <button
                    type="button"
                    className="postit-btn postit-btn-reopen"
                    onClick={() => alterarStatus(item.idEncomenda, "PENDENTE")}
                    title="Reabrir pedido para a parede"
                  >
                    ↺ Reabrir
                  </button>
                )}

                <button
                  type="button"
                  className="postit-btn"
                  style={{ background: "rgba(0,0,0,0.06)", color: "#222" }}
                  onClick={() => abrirModal(item)}
                  title="Editar anotação"
                >
                  ✎
                </button>

                <button
                  type="button"
                  className="postit-btn postit-btn-delete"
                  onClick={() => deletar(item.idEncomenda)}
                  title="Excluir post-it"
                >
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal de Criação / Edição */}
      {showModal && (
        <div className="postit-modal-backdrop" onClick={() => setShowModal(false)}>
          <div
            className="postit-modal-card"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            {/* Header */}
            <div className="postit-modal-header">
              <div className="postit-modal-header-titles">
                <span className="postit-modal-eyebrow">Mural de Pedidos</span>
                <h2>{editingItem ? "Editar Post-it / Pedido" : "Novo Post-it de Pedido"}</h2>
                <p>
                  {editingItem
                    ? "Atualize as informações do pedido na parede."
                    : "Preencha os dados do cliente para gerar o post-it na parede."}
                </p>
              </div>
              <button
                type="button"
                className="postit-modal-close"
                onClick={() => setShowModal(false)}
                title="Fechar (Esc)"
              >
                ✕
              </button>
            </div>

            {error && (
              <div className="postit-modal-error">
                <span>⚠️</span>
                <span>{error}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={salvar} className="postit-modal-form">
              <div className="postit-modal-body">
                <div className="postit-form-row">
                  <div className="postit-form-field">
                    <label>
                      Nome do Cliente <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="postit-input"
                      required
                      placeholder="Ex: João da Silva"
                      value={clienteNome}
                      onChange={(e) => setClienteNome(e.target.value)}
                      autoFocus
                    />
                  </div>

                  <div className="postit-form-field">
                    <label>
                      Telefone / WhatsApp <span className="req">*</span>
                    </label>
                    <input
                      type="text"
                      className="postit-input"
                      required
                      placeholder="(28) 99999-9999"
                      value={telefone}
                      onChange={(e) => setTelefone(formatPhone(e.target.value))}
                    />
                  </div>
                </div>

                <div className="postit-form-field">
                  <label>
                    O que o cliente encomendou / Pedido <span className="req">*</span>
                  </label>
                  <textarea
                    className="postit-input postit-textarea"
                    required
                    rows={3}
                    placeholder="Ex: Jogo GTA VI PS5 mídia física ou Controle Xbox Series Branco..."
                    value={descricaoPedido}
                    onChange={(e) => setDescricaoPedido(e.target.value)}
                  />
                </div>

                <div className="postit-form-row">
                  <div className="postit-form-field">
                    <label>Sinal / Entrada paga (R$)</label>
                    <div className="postit-input-currency">
                      <span className="postit-currency-prefix">R$</span>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="postit-input postit-input-with-prefix"
                        placeholder="0,00"
                        value={valorSinal}
                        onChange={(e) => setValorSinal(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="postit-form-field">
                    <label>Cor do Post-it</label>
                    <div className="postit-color-picker">
                      {CORES.map((c) => {
                        const isSelected = corPostit === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setCorPostit(c.id)}
                            className={`postit-color-btn ${isSelected ? "selected" : ""}`}
                            style={{ backgroundColor: c.hex }}
                            title={`Cor: ${c.label}`}
                          >
                            {isSelected && <span className="postit-color-check">✓</span>}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="postit-form-field">
                  <label>Observações adicionais (opcional)</label>
                  <input
                    type="text"
                    className="postit-input"
                    placeholder="Ex: Disse que prefere vir buscar aos sábados..."
                    value={observacoes}
                    onChange={(e) => setObservacoes(e.target.value)}
                  />
                </div>
              </div>

              {/* Footer */}
              <div className="postit-modal-footer">
                <button
                  type="button"
                  className="postit-btn-cancel"
                  onClick={() => setShowModal(false)}
                  disabled={saving}
                >
                  Cancelar
                </button>
                <button type="submit" className="postit-btn-submit" disabled={saving}>
                  {saving ? (
                    "Salvando..."
                  ) : editingItem ? (
                    "Salvar Alterações"
                  ) : (
                    <>
                      <span>Colar Post-it na Parede</span>
                      <span>📌</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
