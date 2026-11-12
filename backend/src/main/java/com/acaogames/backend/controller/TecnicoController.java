package com.acaogames.backend.controller;

import com.acaogames.backend.dto.*;
import com.acaogames.backend.model.UsuarioSistema;
import com.acaogames.backend.service.TecnicoService;
import java.util.*;
import javax.validation.Valid;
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
    @GetMapping("/ordens-servico/{id}/historico") public List<Map<String,Object>> historico(@PathVariable Long id){return service.historico(id);}
    @GetMapping("/ordens-servico/{id}/whatsapp") public List<Map<String,Object>> whatsapp(@PathVariable Long id){return service.whatsappResumo(id);}
    @PostMapping("/ordens-servico/{id}/orcamento") public Map<String,Object> orcamento(@PathVariable Long id,@Valid @RequestBody TecnicoOrcamentoRequest req,@AuthenticationPrincipal UsuarioSistema tecnico){return service.orcamento(id,req,tecnico);}
    @PostMapping("/ordens-servico/{id}/pronto") public Map<String,Object> pronto(@PathVariable Long id,@Valid @RequestBody TecnicoProntoRequest req,@AuthenticationPrincipal UsuarioSistema tecnico){return service.pronto(id,req.getVersao(),tecnico);}
    @PostMapping("/ordens-servico/{id}/status") public Map<String,Object> status(@PathVariable Long id,@Valid @RequestBody TecnicoStatusRequest req,@AuthenticationPrincipal UsuarioSistema tecnico){return service.alterarStatus(id,req.getStatus(),req.getVersao(),tecnico);}
}
