import React from "react";
import "./whatsapp-status.css";

export default function WhatsAppBudgetPreview({
  previewText,
  customMessage,
  isCustomized,
  staleWarning = false,
  disabled = false,
  onStartCustomize,
  onChangeCustomMessage,
  onResetDefault
}) {
  const effectiveLength = isCustomized ? String(customMessage || "").length : String(previewText || "").length;

  return (
    <div className="wa-budget-preview">
      <div className="wa-budget-preview__head">
        <div className="wa-budget-preview__title">
          <strong>Prévia da mensagem do WhatsApp</strong>
          <span className={`wa-budget-preview__badge${isCustomized ? " wa-budget-preview__badge--custom" : ""}`}>
            {isCustomized ? "Mensagem personalizada" : "Padrão automático"}
          </span>
        </div>

        {!isCustomized ? (
          <button
            type="button"
            className="wa-budget-preview__btn"
            onClick={onStartCustomize}
            disabled={disabled}
          >
            Personalizar mensagem
          </button>
        ) : (
          <button
            type="button"
            className="wa-budget-preview__btn"
            onClick={onResetDefault}
            disabled={disabled}
          >
            Restaurar padrão
          </button>
        )}
      </div>

      {isCustomized && staleWarning ? (
        <p className="wa-budget-preview__warn" role="status">
          Você alterou os dados do orçamento após personalizar o texto. Confira se os valores e o serviço na mensagem abaixo continuam corretos ou clique em &ldquo;Restaurar padrão&rdquo;.
        </p>
      ) : null}

      {isCustomized ? (
        <textarea
          className="wa-budget-preview__editor"
          rows={8}
          maxLength={4000}
          disabled={disabled}
          value={customMessage}
          onChange={(event) => onChangeCustomMessage(event.target.value)}
          aria-label="Mensagem personalizada do WhatsApp"
        />
      ) : (
        <pre className="wa-budget-preview__bubble">{previewText}</pre>
      )}

      <div className="wa-budget-preview__meta">
        <span>
          {isCustomized
            ? "Esse texto exato será enviado ao clicar em \"Salvar e avisar cliente\". Deixar em branco volta para o padrão."
            : "Atualizada automaticamente com os campos acima ao clicar em \"Salvar e avisar cliente\"."}
        </span>
        <span>{effectiveLength} / 4000</span>
      </div>
    </div>
  );
}
