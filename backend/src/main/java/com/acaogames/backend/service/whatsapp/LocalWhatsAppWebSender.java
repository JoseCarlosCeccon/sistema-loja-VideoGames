package com.acaogames.backend.service.whatsapp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.ConnectException;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class LocalWhatsAppWebSender implements WhatsAppSender {

    private final ObjectMapper json;
    private final String secret;
    private final String baseUrl;

    public LocalWhatsAppWebSender(
            ObjectMapper json,
            @Value("${WHATSAPP_SECRET:}") String secret,
            @Value("${WHATSAPP_URL:http://127.0.0.1:3001}") String configuredUrl
    ) {
        this.json = json;
        this.secret = secret == null ? "" : secret.trim();
        this.baseUrl = normalizeBaseUrl(configuredUrl);
    }

    @Override
    public String providerCode() {
        return "LOCAL_WEB";
    }

    @Override
    public WhatsAppSendResult send(WhatsAppDispatchRequest request) {
        if (secret.length() < 32) {
            return WhatsAppSendResult.permanentFailure(
                    "WHATSAPP_SECRET não configurada ou menor que 32 caracteres."
            );
        }

        URI destination = resolveLocalEndpoint("/send");
        if (destination == null) {
            return WhatsAppSendResult.permanentFailure(
                    "WHATSAPP_URL inválida. Use apenas endereço local http://127.0.0.1:<porta>."
            );
        }

        HttpURLConnection conn = null;
        try {
            Map<String, Object> body = new LinkedHashMap<String, Object>(request.getPayload());
            body.put("key", request.getEventKey());
            body.put("phone", request.getNormalizedPhone());
            body.put("forceRetry", Boolean.valueOf(request.isForceRetry()));

            conn = (HttpURLConnection) destination.toURL().openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(2000);
            conn.setReadTimeout(25000);
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setRequestProperty("X-Integration-Key", secret);

            byte[] bytes = json.writeValueAsBytes(body);
            try (OutputStream out = conn.getOutputStream()) {
                out.write(bytes);
            }

            int code = conn.getResponseCode();
            String raw = readBody(conn, code >= 400);
            JsonNode responseNode = parseJsonQuietly(raw);
            String remoteStatus = text(responseNode, "status");
            String messageId = text(responseNode, "messageId");
            String remoteError = firstNonBlank(text(responseNode, "error"), text(responseNode, "message"));

            if (code >= 200 && code < 300) {
                if ("SIMULADO".equals(remoteStatus)) {
                    return WhatsAppSendResult.simulated();
                }
                if ("ENVIADO".equals(remoteStatus) || !messageId.isEmpty()) {
                    return WhatsAppSendResult.sent(messageId.isEmpty() ? null : messageId);
                }
                return WhatsAppSendResult.retryableFailure(
                        remoteError.isEmpty() ? "Resposta inesperada do serviço local de WhatsApp." : remoteError
                );
            }

            if (code == 401 || code == 403) {
                return WhatsAppSendResult.permanentFailure(
                        "Chave WHATSAPP_SECRET recusada pelo serviço local de WhatsApp."
                );
            }

            if ("INCERTO".equals(remoteStatus) || code == 504) {
                return WhatsAppSendResult.uncertain(
                        remoteError.isEmpty()
                                ? "Envio interrompido em estado incerto. Confira o WhatsApp Web antes de tentar novamente."
                                : remoteError
                );
            }

            if (code == 400 || code == 422 || "BLOQUEADO".equals(remoteStatus) || "FALHA_PERMANENTE".equals(remoteStatus)) {
                return WhatsAppSendResult.permanentFailure(
                        remoteError.isEmpty() ? "Envio bloqueado pela validação local de WhatsApp." : remoteError
                );
            }

            return WhatsAppSendResult.retryableFailure(
                    remoteError.isEmpty()
                            ? "Serviço local de WhatsApp retornou status HTTP " + code + "."
                            : remoteError
            );
        } catch (ConnectException ex) {
            return WhatsAppSendResult.retryableFailure(
                    "Serviço local de WhatsApp (127.0.0.1) não está respondendo. Execute scripts/start-whatsapp.ps1."
            );
        } catch (SocketTimeoutException ex) {
            return WhatsAppSendResult.uncertain(
                    "Tempo limite excedido ao aguardar o WhatsApp Web. Confira o aparelho/WhatsApp Web antes de reenviar."
            );
        } catch (Exception ex) {
            return WhatsAppSendResult.retryableFailure(
                    "Falha ao comunicar com o serviço local de WhatsApp: " + safeMessage(ex)
            );
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    @Override
    public WhatsAppProviderStatus status() {
        boolean configured = secret.length() >= 32;
        URI destination = resolveLocalEndpoint("/status");
        if (!configured || destination == null) {
            return new WhatsAppProviderStatus(
                    providerCode(),
                    false,
                    false,
                    false,
                    true,
                    false,
                    false,
                    false,
                    false,
                    null,
                    !configured
                            ? "Configure WHATSAPP_SECRET (mínimo 32 caracteres) no arquivo whatsapp-service/.env."
                            : "WHATSAPP_URL deve apontar para http://127.0.0.1:<porta>."
            );
        }

        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) destination.toURL().openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(1500);
            conn.setReadTimeout(2500);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("X-Integration-Key", secret);

            int code = conn.getResponseCode();
            String raw = readBody(conn, code >= 400);
            JsonNode node = parseJsonQuietly(raw);

            if (code == 401) {
                return new WhatsAppProviderStatus(
                        providerCode(), true, true, false, true, false, false, false, false, null,
                        "WHATSAPP_SECRET não coincide entre o backend Java e o whatsapp-service."
                );
            }
            if (code != 200 || node == null) {
                return new WhatsAppProviderStatus(
                        providerCode(), true, false, false, true, false, false, false, false, null,
                        "Serviço local retornou HTTP " + code + " em /status."
                );
            }

            boolean dryRun = node.path("dryRun").asBoolean(true);
            boolean connected = node.path("connected").asBoolean(false);
            boolean accountOk = node.path("accountOK").asBoolean(false);
            boolean qrPending = node.path("qrPending").asBoolean(false);
            boolean sendToCustomers = node.path("sendToCustomers").asBoolean(false);
            String senderPhone = text(node, "senderPhone");
            String lastError = text(node, "lastError");
            boolean ready = dryRun || (connected && accountOk);

            return new WhatsAppProviderStatus(
                    providerCode(),
                    true,
                    true,
                    ready,
                    dryRun,
                    connected,
                    accountOk,
                    qrPending,
                    sendToCustomers,
                    senderPhone.isEmpty() ? null : senderPhone,
                    lastError.isEmpty() ? null : lastError
            );
        } catch (Exception ex) {
            return new WhatsAppProviderStatus(
                    providerCode(),
                    true,
                    false,
                    false,
                    true,
                    false,
                    false,
                    false,
                    false,
                    null,
                    "Serviço local de WhatsApp offline. Inicie com scripts/start-whatsapp.ps1."
            );
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private URI resolveLocalEndpoint(String pathSuffix) {
        try {
            URI base = URI.create(baseUrl);
            if (!"http".equalsIgnoreCase(base.getScheme())) {
                return null;
            }
            String host = base.getHost();
            if (!"127.0.0.1".equals(host) && !"localhost".equalsIgnoreCase(host)) {
                return null;
            }
            return URI.create(baseUrl + pathSuffix);
        } catch (Exception ex) {
            return null;
        }
    }

    static String normalizeBaseUrl(String configuredUrl) {
        String value = configuredUrl == null ? "http://127.0.0.1:3001" : configuredUrl.trim();
        if (value.endsWith("/events")) {
            value = value.substring(0, value.length() - "/events".length());
        } else if (value.endsWith("/send")) {
            value = value.substring(0, value.length() - "/send".length());
        }
        while (value.endsWith("/")) {
            value = value.substring(0, value.length() - 1);
        }
        return value.isEmpty() ? "http://127.0.0.1:3001" : value;
    }

    private JsonNode parseJsonQuietly(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return null;
        }
        try {
            return json.readTree(raw);
        } catch (Exception ex) {
            return null;
        }
    }

    private static String readBody(HttpURLConnection conn, boolean errorStream) {
        try (InputStream stream = errorStream ? conn.getErrorStream() : conn.getInputStream()) {
            if (stream == null) {
                return "";
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[1024];
            int n;
            while ((n = stream.read(buffer)) != -1) {
                out.write(buffer, 0, n);
                if (out.size() > 65536) {
                    break;
                }
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception ex) {
            return "";
        }
    }

    private static String text(JsonNode node, String field) {
        if (node == null || !node.hasNonNull(field)) {
            return "";
        }
        return node.get(field).asText("");
    }

    private static String firstNonBlank(String a, String b) {
        return !a.isEmpty() ? a : b;
    }

    private static String safeMessage(Exception ex) {
        String msg = ex.getMessage();
        return msg == null || msg.trim().isEmpty() ? ex.getClass().getSimpleName() : msg;
    }
}
