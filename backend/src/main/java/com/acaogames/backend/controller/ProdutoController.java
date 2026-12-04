package com.acaogames.backend.controller;

import com.acaogames.backend.dto.ProdutoRequest;
import com.acaogames.backend.model.Produto;
import com.acaogames.backend.model.ProdutoFoto;
import com.acaogames.backend.model.UsuarioSistema;
import com.acaogames.backend.service.EstoquePdfService;
import com.acaogames.backend.service.ProdutoService;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import javax.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/produtos")
public class ProdutoController {

    private final ProdutoService produtoService;
    private final EstoquePdfService estoquePdfService;

    public ProdutoController(ProdutoService produtoService, EstoquePdfService estoquePdfService) {
        this.produtoService = produtoService;
        this.estoquePdfService = estoquePdfService;
    }

    @GetMapping
    public List<Produto> listar() {
        return produtoService.listar();
    }

    @GetMapping(value = "/conferencia/pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> gerarPdfConferencia(
            @RequestParam(required = false) String busca,
            @AuthenticationPrincipal UsuarioSistema usuario
    ) {
        List<Produto> produtos = produtoService.listar();
        if (busca != null && !busca.trim().isEmpty()) {
            String termo = busca.trim().toLowerCase();
            produtos = produtos.stream().filter(p -> {
                String nome = p.getNome() != null ? p.getNome().toLowerCase() : "";
                String cat = p.getCategoria() != null ? p.getCategoria().toLowerCase() : "";
                String desc = p.getDescricao() != null ? p.getDescricao().toLowerCase() : "";
                return nome.contains(termo) || cat.contains(termo) || desc.contains(termo);
            }).collect(Collectors.toList());
        }
        List<Map<String, Object>> itens = new ArrayList<>();
        for (Produto p : produtos) {
            Map<String, Object> m = new HashMap<>();
            m.put("idProduto", p.getIdProduto());
            m.put("nome", p.getNome());
            m.put("categoria", p.getCategoria());
            m.put("quantidadeEstoque", p.getQuantidadeEstoque());
            m.put("estoqueMinimo", p.getEstoqueMinimo());
            itens.add(m);
        }
        String responsavel = usuario != null && usuario.getNome() != null ? usuario.getNome() : "Técnico";
        byte[] pdf = estoquePdfService.gerarPdf(itens, busca, responsavel);
        String data = LocalDate.now().toString();
        String filename = "Conferencia-Estoque-" + data + ".pdf";

        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + filename + "\"")
                .body(pdf);
    }

    @GetMapping("/{idProduto}")
    public Produto buscar(@PathVariable Long idProduto) {
        return produtoService.buscar(idProduto);
    }

    @GetMapping("/{idProduto}/foto")
    public ResponseEntity<byte[]> buscarFoto(@PathVariable Long idProduto) {
        ProdutoFoto foto = produtoService.buscarFoto(idProduto);
        String contentType = foto.getTipo() == null ? MediaType.APPLICATION_OCTET_STREAM_VALUE : foto.getTipo();

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .header(HttpHeaders.CONTENT_LENGTH, String.valueOf(foto.getTamanho()))
                .body(foto.getConteudo());
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Produto criar(@Valid @RequestBody ProdutoRequest request) {
        return produtoService.criar(request);
    }

    @PutMapping("/{idProduto}")
    public Produto atualizar(@PathVariable Long idProduto, @Valid @RequestBody ProdutoRequest request) {
        return produtoService.atualizar(idProduto, request);
    }

    @PostMapping(value = "/{idProduto}/foto", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Produto salvarFoto(@PathVariable Long idProduto, @RequestParam("foto") MultipartFile foto) {
        return produtoService.salvarFoto(idProduto, foto);
    }

    @DeleteMapping("/{idProduto}/foto")
    public Produto removerFoto(@PathVariable Long idProduto) {
        return produtoService.removerFoto(idProduto);
    }

    @DeleteMapping("/{idProduto}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remover(@PathVariable Long idProduto) {
        produtoService.remover(idProduto);
    }
}
