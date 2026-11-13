package com.acaogames.backend.dto;

import java.math.BigDecimal;
import javax.validation.constraints.NotBlank;
import javax.validation.constraints.Size;

public class EncomendaRequest {

    @NotBlank(message = "O nome do cliente é obrigatório")
    @Size(max = 120, message = "O nome deve ter no máximo 120 caracteres")
    private String clienteNome;

    @NotBlank(message = "O telefone é obrigatório")
    @Size(max = 20, message = "O telefone deve ter no máximo 20 caracteres")
    private String telefone;

    @NotBlank(message = "A descrição do pedido é obrigatória")
    @Size(max = 2000, message = "A descrição deve ter no máximo 2000 caracteres")
    private String descricaoPedido;

    private BigDecimal valorSinal;

    @Size(max = 20, message = "A cor deve ter no máximo 20 caracteres")
    private String corPostit;

    @Size(max = 20, message = "O status deve ter no máximo 20 caracteres")
    private String status;

    @Size(max = 1000, message = "As observações devem ter no máximo 1000 caracteres")
    private String observacoes;

    public String getClienteNome() {
        return clienteNome;
    }

    public void setClienteNome(String clienteNome) {
        this.clienteNome = clienteNome;
    }

    public String getTelefone() {
        return telefone;
    }

    public void setTelefone(String telefone) {
        this.telefone = telefone;
    }

    public String getDescricaoPedido() {
        return descricaoPedido;
    }

    public void setDescricaoPedido(String descricaoPedido) {
        this.descricaoPedido = descricaoPedido;
    }

    public BigDecimal getValorSinal() {
        return valorSinal;
    }

    public void setValorSinal(BigDecimal valorSinal) {
        this.valorSinal = valorSinal;
    }

    public String getCorPostit() {
        return corPostit;
    }

    public void setCorPostit(String corPostit) {
        this.corPostit = corPostit;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getObservacoes() {
        return observacoes;
    }

    public void setObservacoes(String observacoes) {
        this.observacoes = observacoes;
    }
}
