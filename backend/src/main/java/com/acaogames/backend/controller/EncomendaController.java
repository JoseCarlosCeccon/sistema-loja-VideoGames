package com.acaogames.backend.controller;

import com.acaogames.backend.dto.EncomendaRequest;
import com.acaogames.backend.model.Encomenda;
import com.acaogames.backend.service.EncomendaService;
import java.util.List;
import java.util.Map;
import javax.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/encomendas")
public class EncomendaController {

    private final EncomendaService service;

    public EncomendaController(EncomendaService service) {
        this.service = service;
    }

    @GetMapping
    public List<Encomenda> listar(@RequestParam(required = false) String status) {
        return service.listar(status);
    }

    @GetMapping("/{id}")
    public Encomenda buscarPorId(@PathVariable Long id) {
        return service.buscarPorId(id);
    }

    @PostMapping
    public ResponseEntity<Encomenda> criar(@Valid @RequestBody EncomendaRequest req) {
        Encomenda criada = service.criar(req);
        return ResponseEntity.status(HttpStatus.CREATED).body(criada);
    }

    @PutMapping("/{id}")
    public Encomenda atualizar(@PathVariable Long id, @Valid @RequestBody EncomendaRequest req) {
        return service.atualizar(id, req);
    }

    @PatchMapping("/{id}/status")
    public Encomenda alterarStatus(@PathVariable Long id, @RequestBody Map<String, String> body) {
        String status = body != null ? body.get("status") : "PENDENTE";
        return service.alterarStatus(id, status);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deletar(@PathVariable Long id) {
        service.deletar(id);
        return ResponseEntity.noContent().build();
    }
}
