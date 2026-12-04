import React from "react";
import "./whatsapp-status.css";

function AlertIcon() {
  return (
    <svg
      className="wa-alert-banner__icon"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function WhatsAppHeaderStatus({ health, loading, onClick, canOpenQueue = false }) {
  if (!health || !health.checked) {
    return null;
  }

  let variant = "wa-status-pill--ok";
  if (!health.isWorking) {
    variant = "wa-status-pill--down";
  } else if (canOpenQueue && health.alertCount > 0) {
    variant = "wa-status-pill--warn";
  }

  const label = canOpenQueue && health.alertCount > 0
    ? `${health.shortLabel} (${health.alertCount})`
    : health.shortLabel;

  return (
    <button
      type="button"
      className={`wa-status-pill ${variant}`}
      onClick={onClick}
      disabled={loading && !canOpenQueue}
      title={health.detail || health.title}
      aria-label={`${health.title}${health.detail ? `: ${health.detail}` : ""}`}
    >
      <span className="wa-status-pill__dot" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

export function WhatsAppStatusBanner({
  health,
  loading,
  starting = false,
  onStartApi,
  onRefresh,
  onOpenQueue
}) {
  if (!health || !health.checked || health.isWorking) {
    return null;
  }

  return (
    <div className="wa-alert-banner" role="alert">
      <div className="wa-alert-banner__body">
        <AlertIcon />
        <div className="wa-alert-banner__text">
          <strong>{health.title}</strong>
          <span>{health.detail}</span>
        </div>
      </div>
      <div className="wa-alert-banner__actions">
        {onStartApi && health.canStartLocal ? (
          <button
            type="button"
            className="wa-alert-banner__btn wa-alert-banner__btn--primary"
            onClick={onStartApi}
            disabled={starting || loading}
          >
            {starting ? "Iniciando API..." : health.startLabel || "Iniciar API WhatsApp"}
          </button>
        ) : null}
        {onRefresh ? (
          <button
            type="button"
            className="wa-alert-banner__btn"
            onClick={onRefresh}
            disabled={loading || starting}
          >
            {loading ? "Verificando..." : "Verificar agora"}
          </button>
        ) : null}
        {onOpenQueue ? (
          <button
            type="button"
            className={`wa-alert-banner__btn${!(onStartApi && health.canStartLocal) ? " wa-alert-banner__btn--primary" : ""}`}
            onClick={onOpenQueue}
          >
            Ver fila WhatsApp
          </button>
        ) : null}
      </div>
    </div>
  );
}
