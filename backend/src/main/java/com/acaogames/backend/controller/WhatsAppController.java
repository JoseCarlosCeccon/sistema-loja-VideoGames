package com.acaogames.backend.controller;

import com.acaogames.backend.service.WhatsAppOutbox;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/whatsapp")
public class WhatsAppController {

    private final WhatsAppOutbox whatsAppOutbox;

    public WhatsAppController(WhatsAppOutbox whatsAppOutbox) {
        this.whatsAppOutbox = whatsAppOutbox;
    }

    @GetMapping("/status")
    public Map<String, Object> status() {
        return whatsAppOutbox.statusGeral();
    }

    @GetMapping("/mensagens")
    public List<Map<String, Object>> listarMensagens(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Long osId,
            @RequestParam(defaultValue = "50") int limit
    ) {
        return whatsAppOutbox.listarMensagens(status, osId, limit);
    }

    @PostMapping("/mensagens/{id}/tentar-novamente")
    public Map<String, Object> tentarNovamente(@PathVariable Long id) {
        return whatsAppOutbox.retentar(id);
    }

    @PostMapping("/mensagens/processar")
    public Map<String, Object> processarPendentes() {
        int processadas = whatsAppOutbox.processPending();
        Map<String, Object> response = new LinkedHashMap<String, Object>();
        response.put("processadas", Integer.valueOf(processadas));
        response.put("status", whatsAppOutbox.statusGeral());
        return response;
    }

    @PostMapping("/iniciar")
    public Map<String, Object> iniciarServicoLocal() {
        return whatsAppOutbox.iniciarServicoLocal();
    }
}
