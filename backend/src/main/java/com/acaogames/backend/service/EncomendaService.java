package com.acaogames.backend.service;

import com.acaogames.backend.dto.EncomendaRequest;
import com.acaogames.backend.exception.ResourceNotFoundException;
import com.acaogames.backend.model.Encomenda;
import com.acaogames.backend.repository.EncomendaRepository;
import java.util.List;
import org.springframework.stereotype.Service;

@Service
public class EncomendaService {

    private final EncomendaRepository repository;

    public EncomendaService(EncomendaRepository repository) {
        this.repository = repository;
    }

    public List<Encomenda> listar(String status) {
        if (status != null && !status.trim().isEmpty()) {
            return repository.listarPorStatus(status.trim().toUpperCase());
        }
        return repository.listarTodas();
    }

    public Encomenda buscarPorId(Long id) {
        return repository.buscarPorId(id)
                .orElseThrow(() -> new ResourceNotFoundException("Encomenda não encontrada: " + id));
    }

    public Encomenda criar(EncomendaRequest req) {
        Encomenda e = new Encomenda();
        e.setClienteNome(req.getClienteNome().trim());
        e.setTelefone(req.getTelefone().trim());
        e.setDescricaoPedido(req.getDescricaoPedido().trim());
        e.setValorSinal(req.getValorSinal());
        e.setCorPostit(req.getCorPostit() != null ? req.getCorPostit().trim().toLowerCase() : "amarelo");
        e.setStatus(req.getStatus() != null ? req.getStatus().trim().toUpperCase() : "PENDENTE");
        e.setObservacoes(req.getObservacoes() != null ? req.getObservacoes().trim() : null);
        return repository.salvar(e);
    }

    public Encomenda atualizar(Long id, EncomendaRequest req) {
        Encomenda existente = buscarPorId(id);
        existente.setClienteNome(req.getClienteNome().trim());
        existente.setTelefone(req.getTelefone().trim());
        existente.setDescricaoPedido(req.getDescricaoPedido().trim());
        existente.setValorSinal(req.getValorSinal());
        if (req.getCorPostit() != null) {
            existente.setCorPostit(req.getCorPostit().trim().toLowerCase());
        }
        if (req.getStatus() != null) {
            existente.setStatus(req.getStatus().trim().toUpperCase());
        }
        existente.setObservacoes(req.getObservacoes() != null ? req.getObservacoes().trim() : null);
        return repository.salvar(existente);
    }

    public Encomenda alterarStatus(Long id, String status) {
        buscarPorId(id);
        String novoStatus = status != null ? status.trim().toUpperCase() : "PENDENTE";
        repository.atualizarStatus(id, novoStatus);
        return buscarPorId(id);
    }

    public void deletar(Long id) {
        buscarPorId(id);
        repository.deletar(id);
    }
}
