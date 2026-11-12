package com.acaogames.backend.service.whatsapp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Canal oficial via WhatsApp Cloud API (Meta).
 * Ativado com WHATSAPP_PROVIDER=cloud_api e credenciais configuradas via variaveis de ambiente.
 */
@Component
public class MetaCloudWhatsAppSender implements WhatsAppSender {

    private final ObjectMapper json;
    private final String accessToken;
    private final String phoneNumberId;
    private final String apiVersion;
    private final String apiBaseUrl;
    private final String templateOrcamento;
    private final String templatePronto;
    private final String templateLang;

    public MetaCloudWhatsAppSender(
            ObjectMapper json,
            @Value("${WHATSAPP_CLOUD_ACCESS_TOKEN:}") String accessToken,
            @Value("${WHATSAPP_CLOUD_PHONE_NUMBER_ID:}") String phoneNumberId,
            @Value("${WHATSAPP_CLOUD_API_VERSION:v21.0}") String apiVersion,
            @Value("${WHATSAPP_CLOUD_API_BASE_URL:https://graph.facebook.com}") String apiBaseUrl,
            @Value("${WHATSAPP_CLOUD_TEMPLATE_ORCAMENTO:acao_games_orcamento}") String templateOrcamento,
            @Value("${WHATSAPP_CLOUD_TEMPLATE_PRONTO:acao_games_aparelho_pronto}") String templatePronto,
            @Value("${WHATSAPP_CLOUD_TEMPLATE_LANG:pt_BR}") String templateLang
    ) {
        this.json = json;
        this.accessToken = trim(accessToken);
        this.phoneNumberId = trim(phoneNumberId);
        this.apiVersion = trim(apiVersion).isEmpty() ? "v21.0" : trim(apiVersion);
        this.apiBaseUrl = stripTrailingSlash(trim(apiBaseUrl).isEmpty() ? "https://graph.facebook.com" : trim(apiBaseUrl));
        this.templateOrcamento = trim(templateOrcamento).isEmpty() ? "acao_games_orcamento" : trim(templateOrcamento);
        this.templatePronto = trim(templatePronto).isEmpty() ? "acao_games_aparelho_pronto" : trim(templatePronto);
        this.templateLang = trim(templateLang).isEmpty() ? "pt_BR" : trim(templateLang);
    }

    @Override
    public String providerCode() {
        return "CLOUD_API";
    }

    @Override
    public WhatsAppSendResult send(WhatsAppDispatchRequest request) {
        if (!isConfigured()) {
            return WhatsAppSendResult.permanentFailure(
                    "WhatsApp Cloud API não configurada. Informe WHATSAPP_CLOUD_ACCESS_TOKEN e WHATSAPP_CLOUD_PHONE_NUMBER_ID."
            );
        }

        URI endpoint = resolveEndpoint();
        if (endpoint == null) {
            return WhatsAppSendResult.permanentFailure(
                    "WHATSAPP_CLOUD_API_BASE_URL inválida; utilize HTTPS."
            );
        }

        HttpURLConnection conn = null;
        try {
            Map<String, Object> body = buildTemplatePayload(request);
            conn = (HttpURLConnection) endpoint.toURL().openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(15000);
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            conn.setRequestProperty("Authorization", "Bearer " + accessToken);

            byte[] bytes = json.writeValueAsBytes(body);
            try (OutputStream out = conn.getOutputStream()) {
                out.write(bytes);
            }

            int code = conn.getResponseCode();
            String raw = readBody(conn, code >= 400);
            JsonNode node = parseJsonQuietly(raw);

            if (code >= 200 && code < 300) {
                String messageId = node != null && node.has("messages") && node.get("messages").isArray()
                        && node.get("messages").size() > 0
                        ? node.get("messages").get(0).path("id").asText("")
                        : "";
                return WhatsAppSendResult.sent(messageId.isEmpty() ? null : messageId);
            }

            String metaError = node != null && node.has("error")
                    ? node.get("error").path("message").asText("")
                    : "";
            String errorText = metaError.isEmpty()
                    ? "Meta Cloud API retornou HTTP " + code + "."
                    : "Meta Cloud API (" + code + "): " + metaError;

            if (code == 429 || code >= 500) {
                return WhatsAppSendResult.retryableFailure(errorText);
            }
            return WhatsAppSendResult.permanentFailure(errorText);
        } catch (SocketTimeoutException ex) {
            return WhatsAppSendResult.uncertain(
                    "Tempo limite excedido ao comunicar com a API oficial do WhatsApp. Confira o painel antes de reenviar."
            );
        } catch (Exception ex) {
            return WhatsAppSendResult.retryableFailure(
                    "Falha de conexão com a API oficial do WhatsApp: " + safeMessage(ex)
            );
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    @Override
    public WhatsAppProviderStatus status() {
        boolean configured = isConfigured() && resolveEndpoint() != null;
        return new WhatsAppProviderStatus(
                providerCode(),
                configured,
                configured,
                configured,
                false,
                configured,
                configured,
                false,
                configured,
                configured ? phoneNumberId : null,
                configured ? null : "Configure WHATSAPP_CLOUD_ACCESS_TOKEN e WHATSAPP_CLOUD_PHONE_NUMBER_ID para ativar a API oficial."
        );
    }

    Map<String, Object> buildTemplatePayload(WhatsAppDispatchRequest request) {
        Map<String, Object> payload = request.getPayload();
        String type = request.getType();
        String templateName = "ORCAMENTO".equals(type) ? templateOrcamento : templatePronto;

        List<Map<String, Object>> parameters = new ArrayList<Map<String, Object>>();
        parameters.add(textParam(str(payload.get("cliente"))));
        parameters.add(textParam(str(payload.get("os"))));
        parameters.add(textParam(str(payload.get("equipamento"))));
        if ("ORCAMENTO".equals(type)) {
            parameters.add(textParam(str(payload.get("servico"))));
            parameters.add(textParam(str(payload.get("valor"))));
        }

        Map<String, Object> component = new LinkedHashMap<String, Object>();
        component.put("type", "body");
        component.put("parameters", parameters);

        Map<String, Object> language = new LinkedHashMap<String, Object>();
        language.put("code", templateLang);

        Map<String, Object> template = new LinkedHashMap<String, Object>();
        template.put("name", templateName);
        template.put("language", language);
        template.put("components", Collections.singletonList(component));

        Map<String, Object> root = new LinkedHashMap<String, Object>();
        root.put("messaging_product", "whatsapp");
        root.put("recipient_type", "individual");
        root.put("to", request.getNormalizedPhone());
        root.put("type", "template");
        root.put("template", template);
        return root;
    }

    private boolean isConfigured() {
        return !accessToken.isEmpty() && !phoneNumberId.isEmpty() && phoneNumberId.matches("^[A-Za-z0-9_-]+$");
    }

    private URI resolveEndpoint() {
        try {
            URI base = URI.create(apiBaseUrl);
            String scheme = base.getScheme();
            String host = base.getHost();
            boolean isLocalTest = "http".equalsIgnoreCase(scheme)
                    && ("127.0.0.1".equals(host) || "localhost".equalsIgnoreCase(host));
            if (!"https".equalsIgnoreCase(scheme) && !isLocalTest) {
                return null;
            }
            return URI.create(apiBaseUrl + "/" + apiVersion + "/" + phoneNumberId + "/messages");
        } catch (Exception ex) {
            return null;
        }
    }

    private static Map<String, Object> textParam(String text) {
        Map<String, Object> param = new LinkedHashMap<String, Object>();
        param.put("type", "text");
        param.put("text", text.isEmpty() ? "-" : text);
        return param;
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

    private static String str(Object value) {
        return value == null ? "" : value.toString();
    }

    private static String trim(String value) {
        return value == null ? "" : value.trim();
    }

    private static String stripTrailingSlash(String value) {
        String s = value;
        while (s.endsWith("/")) {
            s = s.substring(0, s.length() - 1);
        }
        return s;
    }

    private static String safeMessage(Exception ex) {
        String msg = ex.getMessage();
        return msg == null || msg.trim().isEmpty() ? ex.getClass().getSimpleName() : msg;
    }
}
