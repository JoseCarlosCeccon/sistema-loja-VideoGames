package com.acaogames.backend.controller;

import com.acaogames.backend.dto.*;
import com.acaogames.backend.model.UsuarioSistema;
import com.acaogames.backend.service.TecnicoService;
import java.time.LocalDate;
import java.util.*;
import javax.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/tecnico")
public class TecnicoController {
    private final TecnicoService service;
    public TecnicoController(TecnicoService service){this.service=service;}
    @GetMapping("/ordens-servico") public List<Map<String,Object>> listar(){return service.listar();}
    @GetMapping("/ordens-servico/{id}") public Map<String,Object> buscar(@PathVariable Long id){return service.buscar(id);}
    @GetMapping("/estoque") public List<Map<String,Object>> estoque(){return service.estoque();}
    @GetMapping(value = "/estoque/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> relatorioEstoquePdf(
            @RequestParam(required = false) String busca,
            @AuthenticationPrincipal UsuarioSistema usuario
    ) {
        String responsavel = usuario != null && usuario.getNome() != null ? usuario.getNome() : "Técnico";
        byte[] pdf = service.relatorioEstoquePdf(busca, responsavel);
        String data = LocalDate.now().toString();
        String filename = "Conferencia-Estoque-" + data + ".pdf";

        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + filename + "\"")
                .body(pdf);
    }
    @GetMapping("/ordens-servico/{id}/historico") public List<Map<String,Object>> historico(@PathVariable Long id){return service.historico(id);}
    @GetMapping("/ordens-servico/{id}/whatsapp") public List<Map<String,Object>> whatsapp(@PathVariable Long id){return service.whatsappResumo(id);}
    @GetMapping("/whatsapp/status") public Map<String,Object> whatsappStatus(){return service.whatsappStatus();}
    @PostMapping("/whatsapp/iniciar") public Map<String,Object> iniciarWhatsApp(){return service.iniciarWhatsAppLocal();}
    @PostMapping("/ordens-servico/{id}/orcamento") public Map<String,Object> orcamento(@PathVariable Long id,@Valid @RequestBody TecnicoOrcamentoRequest req,@AuthenticationPrincipal UsuarioSistema tecnico){return service.orcamento(id,req,tecnico);}
    @PostMapping("/ordens-servico/{id}/pronto") public Map<String,Object> pronto(@PathVariable Long id,@Valid @RequestBody TecnicoProntoRequest req,@AuthenticationPrincipal UsuarioSistema tecnico){return service.pronto(id,req.getVersao(),tecnico);}
    @PostMapping("/ordens-servico/{id}/status") public Map<String,Object> status(@PathVariable Long id,@Valid @RequestBody TecnicoStatusRequest req,@AuthenticationPrincipal UsuarioSistema tecnico){return service.alterarStatus(id,req.getStatus(),req.getVersao(),tecnico);}
}
