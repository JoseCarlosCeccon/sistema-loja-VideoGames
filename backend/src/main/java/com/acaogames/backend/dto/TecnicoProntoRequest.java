package com.acaogames.backend.dto;

import javax.validation.constraints.*;

public class TecnicoProntoRequest {
    @NotBlank @Size(max=64) private String versao;
    public String getVersao(){return versao;}
    public void setVersao(String v){versao=v;}
}
