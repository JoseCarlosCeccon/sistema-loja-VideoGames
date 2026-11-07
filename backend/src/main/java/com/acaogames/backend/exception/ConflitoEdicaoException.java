package com.acaogames.backend.exception;

public class ConflitoEdicaoException extends RuntimeException {
    public ConflitoEdicaoException(){super("Esta OS foi atualizada por outra pessoa. Recarregue os dados antes de salvar novamente.");}
}
