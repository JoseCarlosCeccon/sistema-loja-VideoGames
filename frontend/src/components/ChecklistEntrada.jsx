import React, { useMemo } from "react";

const ACESSORIOS_OPCOES = [
  "Cabo de força / Fonte",
  "Cabo HDMI",
  "Cabo USB / Carga",
  "Controle adicional",
  "Mídia física no leitor"
];

const ESTADO_OPCOES = [
  { id: "Marcas de uso / Riscos", label: "Marcas de uso / Riscos", icon: "🔍", alert: false },
  { id: "Lacre de fábrica intacto", label: "Lacre de fábrica intacto", icon: "🔒", safe: true },
  { id: "Lacre já violado / aberto", label: "Lacre violado / aberto por terceiros", icon: "⚠️", alert: true },
  { id: "Carcaça trincada / quebrada", label: "Carcaça trincada / quebrada", icon: "⚡", alert: true },
  { id: "Conector HDMI/USB danificado", label: "Conector HDMI/USB com folga ou dano", icon: "🔌", alert: true },
  { id: "Parafusos faltando", label: "Parafusos faltando ou soltos", icon: "🔩", alert: true }
];

export function parseChecklist(val) {
  if (!val) return null;
  if (typeof val === "object") return val;
  try {
    const parsed = JSON.parse(val);
    if (parsed && typeof parsed === "object") return parsed;
  } catch {}
  return null;
}

export default function ChecklistEntrada({ value, onChange, readOnly = false }) {
  const data = useMemo(() => {
    const parsed = parseChecklist(value);
    return {
      acessorios: Array.isArray(parsed?.acessorios) ? parsed.acessorios : [],
      jogoNoLeitor: parsed?.jogoNoLeitor || "",
      apenasAparelho: Boolean(parsed?.apenasAparelho),
      estado: Array.isArray(parsed?.estado) ? parsed.estado : [],
      aparelhoLiga: parsed?.aparelhoLiga || "NAO_TESTADO",
      daVideo: parsed?.daVideo || "NAO_TESTADO",
      observacoesChecklist: parsed?.observacoesChecklist || ""
    };
  }, [value]);

  const update = (patch) => {
    if (!onChange || readOnly) return;
    const next = { ...data, ...patch };
    onChange(JSON.stringify(next));
  };

  const toggleAcessorio = (item) => {
    let nextAcessorios = [...data.acessorios];
    if (nextAcessorios.includes(item)) {
      nextAcessorios = nextAcessorios.filter((i) => i !== item);
    } else {
      nextAcessorios.push(item);
    }
    update({ acessorios: nextAcessorios, apenasAparelho: false });
  };

  const toggleApenasAparelho = () => {
    if (data.apenasAparelho) {
      update({ apenasAparelho: false });
    } else {
      update({ apenasAparelho: true, acessorios: [], jogoNoLeitor: "" });
    }
  };

  const toggleEstado = (item) => {
    let nextEstado = [...data.estado];
    // Se selecionou "Lacre intacto", remove "Lacre violado" e vice-versa
    if (item === "Lacre de fábrica intacto") {
      nextEstado = nextEstado.filter((i) => i !== "Lacre já violado / aberto");
    } else if (item === "Lacre já violado / aberto") {
      nextEstado = nextEstado.filter((i) => i !== "Lacre de fábrica intacto");
    }

    if (nextEstado.includes(item)) {
      nextEstado = nextEstado.filter((i) => i !== item);
    } else {
      nextEstado.push(item);
    }
    update({ estado: nextEstado });
  };

  // Modo de Leitura (Exibição de detalhes da OS)
  if (readOnly) {
    const hasData =
      data.acessorios.length > 0 ||
      data.apenasAparelho ||
      data.estado.length > 0 ||
      data.aparelhoLiga !== "NAO_TESTADO" ||
      data.daVideo !== "NAO_TESTADO" ||
      data.observacoesChecklist;

    if (!hasData) {
      return (
        <div className="checklist-card checklist-card--empty">
          <p>Nenhum checklist de recepção registrado para este aparelho.</p>
        </div>
      );
    }

    return (
      <div className="checklist-card">
        <div className="checklist-card__header">
          <span className="checklist-card__title">🛡️ Checklist de Recepção do Aparelho</span>
        </div>

        <div className="checklist-card__grid">
          <div className="checklist-group">
            <strong className="checklist-group__label">Acessórios entregues:</strong>
            <div className="checklist-chips-wrap">
              {data.apenasAparelho ? (
                <span className="checklist-badge checklist-badge--neutral">Apenas o aparelho (sem cabos)</span>
              ) : data.acessorios.length > 0 ? (
                <>
                  {data.acessorios.map((item) => (
                    <span key={item} className="checklist-badge checklist-badge--accessory">
                      ✓ {item}
                    </span>
                  ))}
                  {data.acessorios.includes("Mídia física no leitor") && data.jogoNoLeitor ? (
                    <span className="checklist-badge checklist-badge--disc">
                      💿 Jogo: <strong>{data.jogoNoLeitor}</strong>
                    </span>
                  ) : null}
                </>
              ) : (
                <span className="checklist-text-muted">Nenhum acessório adicional informado.</span>
              )}
            </div>
          </div>

          <div className="checklist-group">
            <strong className="checklist-group__label">Estado físico / Carcaça:</strong>
            <div className="checklist-chips-wrap">
              {data.estado.length > 0 ? (
                data.estado.map((item) => {
                  const cfg = ESTADO_OPCOES.find((e) => e.id === item);
                  const isAlert = cfg?.alert;
                  const isSafe = cfg?.safe;
                  return (
                    <span
                      key={item}
                      className={`checklist-badge ${
                        isAlert
                          ? "checklist-badge--alert"
                          : isSafe
                          ? "checklist-badge--safe"
                          : "checklist-badge--neutral"
                      }`}
                    >
                      {cfg?.icon} {item}
                    </span>
                  );
                })
              ) : (
                <span className="checklist-text-muted">Sem avarias externas relatadas.</span>
              )}
            </div>
          </div>

          <div className="checklist-group">
            <strong className="checklist-group__label">Teste de bancada na entrada:</strong>
            <div className="checklist-test-results">
              <span className="checklist-test-item">
                Liga:{" "}
                <strong
                  className={
                    data.aparelhoLiga === "SIM"
                      ? "text-success"
                      : data.aparelhoLiga === "NAO"
                      ? "text-danger"
                      : "text-muted"
                  }
                >
                  {data.aparelhoLiga === "SIM"
                    ? "✓ Sim"
                    : data.aparelhoLiga === "NAO"
                    ? "✗ Não"
                    : "Não testado"}
                </strong>
              </span>
              <span className="checklist-test-item">
                Dá vídeo:{" "}
                <strong
                  className={
                    data.daVideo === "SIM"
                      ? "text-success"
                      : data.daVideo === "NAO"
                      ? "text-danger"
                      : "text-muted"
                  }
                >
                  {data.daVideo === "SIM"
                    ? "✓ Sim"
                    : data.daVideo === "NAO"
                    ? "✗ Não"
                    : "Não testado"}
                </strong>
              </span>
            </div>
          </div>

          {data.observacoesChecklist ? (
            <div className="checklist-group checklist-group--full">
              <strong className="checklist-group__label">Obs. da inspeção:</strong>
              <p className="checklist-obs-text">{data.observacoesChecklist}</p>
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // Modo de Edição / Formulário (Chips interativos)
  return (
    <fieldset className="form-card form-card--wide checklist-form-fieldset">
      <legend>
        <span className="checklist-legend-title">🛡️ Checklist de Entrada (Inspeção de Recepção)</span>
      </legend>

      <div className="checklist-form-body">
        {/* GRUPO 1: ACESSÓRIOS */}
        <div className="checklist-section">
          <label className="checklist-section-title">
            <span>Acessórios entregues com o aparelho:</span>
          </label>
          <div className="checklist-chips">
            <button
              type="button"
              className={`checklist-chip ${data.apenasAparelho ? "checklist-chip--active" : ""}`}
              onClick={toggleApenasApenasAparelho(data, toggleApenasAparelho)}
            >
              📦 Apenas o aparelho (sem cabos)
            </button>
            {ACESSORIOS_OPCOES.map((item) => {
              const active = data.acessorios.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  className={`checklist-chip ${active ? "checklist-chip--active" : ""}`}
                  onClick={() => toggleAcessorio(item)}
                >
                  {active ? "✓ " : "+ "}
                  {item}
                </button>
              );
            })}
          </div>

          {data.acessorios.includes("Mídia física no leitor") && (
            <div className="checklist-disc-input">
              <label>
                <span>Qual jogo está dentro do console?</span>
                <input
                  type="text"
                  placeholder="Ex: GTA V mídia física PS4"
                  value={data.jogoNoLeitor}
                  onChange={(e) => update({ jogoNoLeitor: e.target.value })}
                />
              </label>
            </div>
          )}
        </div>

        {/* GRUPO 2: ESTADO FÍSICO */}
        <div className="checklist-section">
          <label className="checklist-section-title">
            <span>Condição estética e física (Blindagem contra avarias):</span>
          </label>
          <div className="checklist-chips">
            {ESTADO_OPCOES.map((item) => {
              const active = data.estado.includes(item.id);
              let toneClass = "";
              if (active) {
                if (item.alert) toneClass = "checklist-chip--alert-active";
                else if (item.safe) toneClass = "checklist-chip--safe-active";
                else toneClass = "checklist-chip--active";
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`checklist-chip ${toneClass}`}
                  onClick={() => toggleEstado(item.id)}
                >
                  {item.icon} {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* GRUPO 3: TESTE RÁPIDO DE BALCÃO */}
        <div className="checklist-section">
          <label className="checklist-section-title">
            <span>Teste rápido de bancada no balcão:</span>
          </label>
          <div className="checklist-tests-grid">
            <div className="checklist-test-selector">
              <span>Aparelho liga?</span>
              <div className="checklist-radio-group">
                {[
                  { id: "SIM", label: "Sim" },
                  { id: "NAO", label: "Não" },
                  { id: "NAO_TESTADO", label: "Não testado" }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`checklist-toggle-btn ${
                      data.aparelhoLiga === opt.id ? "checklist-toggle-btn--active" : ""
                    }`}
                    onClick={() => update({ aparelhoLiga: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="checklist-test-selector">
              <span>Dá vídeo / imagem?</span>
              <div className="checklist-radio-group">
                {[
                  { id: "SIM", label: "Sim" },
                  { id: "NAO", label: "Não" },
                  { id: "NAO_TESTADO", label: "Não testado" }
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`checklist-toggle-btn ${
                      data.daVideo === opt.id ? "checklist-toggle-btn--active" : ""
                    }`}
                    onClick={() => update({ daVideo: opt.id })}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* OBSERVAÇÃO LIVRE DO CHECKLIST */}
        <div className="checklist-section">
          <label className="checklist-section-title">
            <span>Observação da inspeção (opcional):</span>
            <input
              type="text"
              placeholder="Ex: Pequena mancha no acabamento brilhoso, sem borracha no analógico, etc."
              value={data.observacoesChecklist}
              onChange={(e) => update({ observacoesChecklist: e.target.value })}
              className="checklist-inline-input"
            />
          </label>
        </div>
      </div>
    </fieldset>
  );
}

function toggleApenasApenasAparelho(data, toggleApenasAparelho) {
  return () => toggleApenasAparelho();
}
