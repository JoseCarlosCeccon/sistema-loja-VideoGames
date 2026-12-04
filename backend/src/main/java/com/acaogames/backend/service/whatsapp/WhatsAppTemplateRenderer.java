package com.acaogames.backend.service.whatsapp;

import com.acaogames.backend.model.Equipamento;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.File;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

@Component
public class WhatsAppTemplateRenderer {

    private static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");

    private static final String DEFAULT_ORCAMENTO_TEMPLATE =
            "{saudacao}, {cliente}! Aqui é da Ação Games🎮👾.\n"
                    + "O orçamento da OS #{os} ({equipamento}) está pronto:\n\n"
                    + "Serviço proposto: {servico}\n\n"
                    + "Valor do orçamento:\n"
                    + "R$ {valor_prazo} à prazo em até {parcelas}x\n"
                    + "R$ {valor_vista} à vista\n\n"
                    + "{bloco_observacoes}"
                    + "Diagnóstico: {diagnostico}\n"
                    + "Aguardamos seu retorno e estamos a disposição para qualquer dúvida🤜🤛!";

    private static final String DEFAULT_PRONTO_TEMPLATE =
            "{saudacao}, {cliente}! Seu aparelho {equipamento} (OS #{os})!\n"
                    + " está pronto.🎮👾";

    private final ObjectMapper objectMapper;
    private final String templatesPath;

    public WhatsAppTemplateRenderer(
            ObjectMapper objectMapper,
            @Value("${WHATSAPP_TEMPLATES_PATH:../whatsapp-service/templates.json}") String templatesPath
    ) {
        this.objectMapper = objectMapper;
        this.templatesPath = templatesPath;
    }

    public static String formatEquipamento(Equipamento equipamento) {
        if (equipamento == null) {
            return "Aparelho";
        }
        String marca = trim(equipamento.getMarca());
        String modelo = trim(equipamento.getModelo());
        if (modelo.isEmpty()) {
            return marca.isEmpty() ? "Aparelho" : marca;
        }
        if (marca.isEmpty() || modelo.toLowerCase().startsWith(marca.toLowerCase())) {
            return modelo;
        }
        return marca + " " + modelo;
    }

    public Map<String, String> templates() {
        return loadTemplates();
    }

    public String render(Map<String, Object> event) {
        return render(event, ZonedDateTime.now(BRASILIA));
    }

    public String render(Map<String, Object> event, ZonedDateTime agora) {
        String type = stringValue(event.get("type"));
        Map<String, String> templates = loadTemplates();
        String template;
        if ("ORCAMENTO".equals(type)) {
            template = templates.getOrDefault("ORCAMENTO", DEFAULT_ORCAMENTO_TEMPLATE);
        } else if ("PRONTO".equals(type)) {
            template = templates.getOrDefault("PRONTO", DEFAULT_PRONTO_TEMPLATE);
        } else {
            throw new IllegalArgumentException("Tipo de aviso WhatsApp invalido: " + type);
        }

        String customMessage = trim(stringValue(event.get("mensagemPersonalizada")));
        if (!customMessage.isEmpty()) {
            return customMessage;
        }

        String saudacao = greetingFor(agora);
        String obsRaw = trim(stringValue(event.getOrDefault("observacoes", event.get("observacao"))));
        String blocoObservacoes = obsRaw.isEmpty() ? "" : "Observações: " + obsRaw + "\n\n";

        return template
                .replace("{saudacao}", saudacao)
                .replace("{cliente}", stringValue(event.get("cliente")))
                .replace("{os}", stringValue(event.get("os")))
                .replace("{equipamento}", stringValue(event.get("equipamento")))
                .replace("{diagnostico}", stringValue(event.get("diagnostico")))
                .replace("{servico}", stringValue(event.get("servico")))
                .replace("{valor_prazo}", stringValue(event.getOrDefault("valor_prazo", event.get("valor"))))
                .replace("{parcelas}", stringValue(event.getOrDefault("parcelas", "5")))
                .replace("{valor_vista}", stringValue(event.getOrDefault("valor_vista", event.get("valor"))))
                .replace("{valor}", stringValue(event.get("valor")))
                .replace("{bloco_observacoes}", blocoObservacoes)
                .replace("{observacoes}", obsRaw)
                .replace("{Observações}", obsRaw)
                .replace("{observacao}", obsRaw);
    }

    static String greetingFor(ZonedDateTime agora) {
        int minutos = agora.getHour() * 60 + agora.getMinute();
        if (minutos <= 720) {
            return "Bom dia";
        }
        if (minutos <= 1110) {
            return "Boa tarde";
        }
        return "Boa noite";
    }

    private Map<String, String> loadTemplates() {
        Map<String, String> result = new LinkedHashMap<String, String>();
        result.put("ORCAMENTO", DEFAULT_ORCAMENTO_TEMPLATE);
        result.put("PRONTO", DEFAULT_PRONTO_TEMPLATE);

        if (templatesPath == null || templatesPath.trim().isEmpty()) {
            return result;
        }

        File[] candidates = new File[] {
                new File(templatesPath),
                new File("whatsapp-service/templates.json")
        };

        for (File file : candidates) {
            if (file.isFile()) {
                try {
                    JsonNode root = objectMapper.readTree(file);
                    if (root.hasNonNull("ORCAMENTO") && !root.get("ORCAMENTO").asText().trim().isEmpty()) {
                        result.put("ORCAMENTO", root.get("ORCAMENTO").asText());
                    }
                    if (root.hasNonNull("PRONTO") && !root.get("PRONTO").asText().trim().isEmpty()) {
                        result.put("PRONTO", root.get("PRONTO").asText());
                    }
                } catch (Exception ignored) {
                    // Mantem modelos padrao caso templates.json esteja temporariamente invalido durante edicao.
                }
                break;
            }
        }
        return result;
    }

    private static String stringValue(Object value) {
        return value == null ? "" : value.toString();
    }

    private static String trim(String value) {
        return value == null ? "" : value.trim();
    }
}
