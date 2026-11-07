package com.acaogames.backend.config;

import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Histórico técnico. Não é uma fila de mensagens; o WhatsApp será uma etapa separada. */
@Component
@Order(100)
public class TecnicoSchemaMigration implements CommandLineRunner {
    private final JdbcTemplate db;
    public TecnicoSchemaMigration(JdbcTemplate db){this.db=db;}
    @Override public void run(String... args) {
        db.execute("CREATE TABLE IF NOT EXISTS evento_tecnico ("
            + "id_evento INTEGER PRIMARY KEY AUTOINCREMENT, id_ordem_servico INTEGER NOT NULL, "
            + "id_usuario INTEGER NOT NULL, tipo TEXT NOT NULL, dados TEXT NOT NULL, "
            + "data_evento TEXT NOT NULL DEFAULT (STRFTIME('%Y-%m-%d %H:%M:%S','NOW','LOCALTIME')), "
            + "FOREIGN KEY(id_ordem_servico) REFERENCES ordem_servico(id_ordem_servico) ON DELETE CASCADE, "
            + "FOREIGN KEY(id_usuario) REFERENCES usuario_sistema(id_usuario))");
        db.execute("CREATE INDEX IF NOT EXISTS idx_evento_tecnico_os ON evento_tecnico(id_ordem_servico, id_evento)");
    }
}
