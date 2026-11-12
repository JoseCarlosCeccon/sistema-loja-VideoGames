package com.acaogames.backend.service.whatsapp;

import java.util.Map;

public class WhatsAppDispatchRequest {

    private final long outboxId;
    private final String eventKey;
    private final String type;
    private final String normalizedPhone;
    private final String renderedMessage;
    private final Map<String, Object> payload;
    private final boolean forceRetry;

    public WhatsAppDispatchRequest(
            long outboxId,
            String eventKey,
            String type,
            String normalizedPhone,
            String renderedMessage,
            Map<String, Object> payload,
            boolean forceRetry
    ) {
        this.outboxId = outboxId;
        this.eventKey = eventKey;
        this.type = type;
        this.normalizedPhone = normalizedPhone;
        this.renderedMessage = renderedMessage;
        this.payload = payload;
        this.forceRetry = forceRetry;
    }

    public long getOutboxId() {
        return outboxId;
    }

    public String getEventKey() {
        return eventKey;
    }

    public String getType() {
        return type;
    }

    public String getNormalizedPhone() {
        return normalizedPhone;
    }

    public String getRenderedMessage() {
        return renderedMessage;
    }

    public Map<String, Object> getPayload() {
        return payload;
    }

    public boolean isForceRetry() {
        return forceRetry;
    }
}
