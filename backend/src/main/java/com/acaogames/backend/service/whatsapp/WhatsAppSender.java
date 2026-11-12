package com.acaogames.backend.service.whatsapp;

public interface WhatsAppSender {

    String providerCode();

    WhatsAppSendResult send(WhatsAppDispatchRequest request);

    WhatsAppProviderStatus status();
}
