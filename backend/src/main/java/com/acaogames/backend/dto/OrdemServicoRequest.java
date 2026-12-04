package com.acaogames.backend.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import javax.validation.constraints.NotBlank;
import javax.validation.constraints.NotNull;
import javax.validation.constraints.Size;

public class OrdemServicoRequest {

    @NotNull(message = "Cliente e obrigatorio.")
    private Long idCliente;

    @NotNull(message = "Equipamento e obrigatorio.")
    private Long idEquipamento;

    private Long idUsuario;
    private String numeroSerie;
    private String cor;
    private LocalDate dataEntrada;

    @NotBlank(message = "Problema relatado e obrigatorio.")
    private String problemaRelatado;

    private String status;
    private String diagnostico;
    private String servicoRealizado;
    private BigDecimal valorServico;
    private BigDecimal valorServicoPrazo;
    private Integer parcelasPrazo;
    private LocalDate dataSaida;
    private String observacoes;
    private String checklistEntrada;
    private Boolean notificarCliente;
    @Size(max = 4000)
    private String mensagemPersonalizada;

    public Long getIdCliente() {
        return idCliente;
    }

    public void setIdCliente(Long idCliente) {
        this.idCliente = idCliente;
    }

    public Long getIdEquipamento() {
        return idEquipamento;
    }

    public void setIdEquipamento(Long idEquipamento) {
        this.idEquipamento = idEquipamento;
    }

    public Long getIdUsuario() {
        return idUsuario;
    }

    public void setIdUsuario(Long idUsuario) {
        this.idUsuario = idUsuario;
    }

    public String getNumeroSerie() {
        return numeroSerie;
    }

    public void setNumeroSerie(String numeroSerie) {
        this.numeroSerie = numeroSerie;
    }

    public String getCor() {
        return cor;
    }

    public void setCor(String cor) {
        this.cor = cor;
    }

    public LocalDate getDataEntrada() {
        return dataEntrada;
    }

    public void setDataEntrada(LocalDate dataEntrada) {
        this.dataEntrada = dataEntrada;
    }

    public String getProblemaRelatado() {
        return problemaRelatado;
    }

    public void setProblemaRelatado(String problemaRelatado) {
        this.problemaRelatado = problemaRelatado;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getDiagnostico() {
        return diagnostico;
    }

    public void setDiagnostico(String diagnostico) {
        this.diagnostico = diagnostico;
    }

    public String getServicoRealizado() {
        return servicoRealizado;
    }

    public void setServicoRealizado(String servicoRealizado) {
        this.servicoRealizado = servicoRealizado;
    }

    public BigDecimal getValorServico() {
        return valorServico;
    }

    public void setValorServico(BigDecimal valorServico) {
        this.valorServico = valorServico;
    }

    public BigDecimal getValorServicoPrazo() {
        return valorServicoPrazo;
    }

    public void setValorServicoPrazo(BigDecimal valorServicoPrazo) {
        this.valorServicoPrazo = valorServicoPrazo;
    }

    public Integer getParcelasPrazo() {
        return parcelasPrazo;
    }

    public void setParcelasPrazo(Integer parcelasPrazo) {
        this.parcelasPrazo = parcelasPrazo;
    }

    public LocalDate getDataSaida() {
        return dataSaida;
    }

    public void setDataSaida(LocalDate dataSaida) {
        this.dataSaida = dataSaida;
    }

    public String getObservacoes() {
        return observacoes;
    }

    public void setObservacoes(String observacoes) {
        this.observacoes = observacoes;
    }

    public String getChecklistEntrada() {
        return checklistEntrada;
    }

    public void setChecklistEntrada(String checklistEntrada) {
        this.checklistEntrada = checklistEntrada;
    }

    public Boolean getNotificarCliente() {
        return notificarCliente;
    }

    public void setNotificarCliente(Boolean notificarCliente) {
        this.notificarCliente = notificarCliente;
    }

    public String getMensagemPersonalizada() {
        return mensagemPersonalizada;
    }

    public void setMensagemPersonalizada(String mensagemPersonalizada) {
        this.mensagemPersonalizada = mensagemPersonalizada;
    }
}
