package com.acaogames.backend.dto;

import java.math.BigDecimal;
import javax.validation.constraints.*;

public class TecnicoOrcamentoRequest {
    @NotBlank @Size(max=64) private String versao;
    @NotBlank @Size(max=5000) private String diagnostico;
    @NotBlank @Size(max=5000) private String servicoRealizado;
    @NotNull @DecimalMin("0.00") @Digits(integer=8,fraction=2) private BigDecimal valorServico;
    @DecimalMin("0.00") @Digits(integer=8,fraction=2) private BigDecimal valorServicoPrazo;
    @Min(1) @Max(24) private Integer parcelasPrazo;
    @Size(max=5000) private String observacoes;
    @Size(max=4000) private String mensagemPersonalizada;
    private Boolean notificarCliente;
    public String getVersao(){return versao;}
    public void setVersao(String v){versao=v;}
    public String getDiagnostico(){return diagnostico;}
    public void setDiagnostico(String v){diagnostico=v;}
    public String getServicoRealizado(){return servicoRealizado;}
    public void setServicoRealizado(String v){servicoRealizado=v;}
    public BigDecimal getValorServico(){return valorServico;}
    public void setValorServico(BigDecimal v){valorServico=v;}
    public BigDecimal getValorServicoPrazo(){return valorServicoPrazo;}
    public void setValorServicoPrazo(BigDecimal v){valorServicoPrazo=v;}
    public Integer getParcelasPrazo(){return parcelasPrazo;}
    public void setParcelasPrazo(Integer v){parcelasPrazo=v;}
    public String getObservacoes(){return observacoes;}
    public void setObservacoes(String v){observacoes=v;}
    public String getMensagemPersonalizada(){return mensagemPersonalizada;}
    public void setMensagemPersonalizada(String v){mensagemPersonalizada=v;}
    public Boolean getNotificarCliente(){return notificarCliente;}
    public void setNotificarCliente(Boolean v){notificarCliente=v;}
}
