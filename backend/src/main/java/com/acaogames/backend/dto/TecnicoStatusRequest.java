package com.acaogames.backend.dto;

import javax.validation.constraints.NotBlank;
import javax.validation.constraints.Size;

public class TecnicoStatusRequest {
    @NotBlank @Size(max=64) private String versao;
    @NotBlank @Size(max=40) private String status;
    public String getVersao(){return versao;}
    public void setVersao(String value){versao=value;}
    public String getStatus(){return status;}
    public void setStatus(String value){status=value;}
}
