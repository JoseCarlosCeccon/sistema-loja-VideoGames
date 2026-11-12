package com.acaogames.backend.service.whatsapp;

public class WhatsAppSendResult {

    public enum Outcome {
        SENT,
        SIMULATED,
        RETRYABLE_FAILURE,
        PERMANENT_FAILURE,
        UNCERTAIN
    }

    private final Outcome outcome;
    private final String externalMessageId;
    private final String errorMessage;

    private WhatsAppSendResult(Outcome outcome, String externalMessageId, String errorMessage) {
        this.outcome = outcome;
        this.externalMessageId = externalMessageId;
        this.errorMessage = errorMessage;
    }

    public static WhatsAppSendResult sent(String externalMessageId) {
        return new WhatsAppSendResult(Outcome.SENT, externalMessageId, null);
    }

    public static WhatsAppSendResult simulated() {
        return new WhatsAppSendResult(Outcome.SIMULATED, null, null);
    }

    public static WhatsAppSendResult retryableFailure(String errorMessage) {
        return new WhatsAppSendResult(Outcome.RETRYABLE_FAILURE, null, errorMessage);
    }

    public static WhatsAppSendResult permanentFailure(String errorMessage) {
        return new WhatsAppSendResult(Outcome.PERMANENT_FAILURE, null, errorMessage);
    }

    public static WhatsAppSendResult uncertain(String errorMessage) {
        return new WhatsAppSendResult(Outcome.UNCERTAIN, null, errorMessage);
    }

    public Outcome getOutcome() {
        return outcome;
    }

    public String getExternalMessageId() {
        return externalMessageId;
    }

    public String getErrorMessage() {
        return errorMessage;
    }
}
