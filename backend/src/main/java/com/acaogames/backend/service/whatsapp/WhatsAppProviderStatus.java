package com.acaogames.backend.service.whatsapp;

public class WhatsAppProviderStatus {

    private final String provider;
    private final boolean configured;
    private final boolean reachable;
    private final boolean ready;
    private final boolean dryRun;
    private final boolean connected;
    private final boolean accountOk;
    private final boolean qrPending;
    private final boolean sendToCustomers;
    private final String senderPhone;
    private final String lastError;

    public WhatsAppProviderStatus(
            String provider,
            boolean configured,
            boolean reachable,
            boolean ready,
            boolean dryRun,
            boolean connected,
            boolean accountOk,
            boolean qrPending,
            boolean sendToCustomers,
            String senderPhone,
            String lastError
    ) {
        this.provider = provider;
        this.configured = configured;
        this.reachable = reachable;
        this.ready = ready;
        this.dryRun = dryRun;
        this.connected = connected;
        this.accountOk = accountOk;
        this.qrPending = qrPending;
        this.sendToCustomers = sendToCustomers;
        this.senderPhone = senderPhone;
        this.lastError = lastError;
    }

    public String getProvider() {
        return provider;
    }

    public boolean isConfigured() {
        return configured;
    }

    public boolean isReachable() {
        return reachable;
    }

    public boolean isReady() {
        return ready;
    }

    public boolean isDryRun() {
        return dryRun;
    }

    public boolean isConnected() {
        return connected;
    }

    public boolean isAccountOk() {
        return accountOk;
    }

    public boolean isQrPending() {
        return qrPending;
    }

    public boolean isSendToCustomers() {
        return sendToCustomers;
    }

    public String getSenderPhone() {
        return senderPhone;
    }

    public String getLastError() {
        return lastError;
    }
}
