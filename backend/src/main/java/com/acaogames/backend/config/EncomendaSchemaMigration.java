package com.acaogames.backend.config;

import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
@Order(105)
public class EncomendaSchemaMigration implements CommandLineRunner {

    private final JdbcTemplate db;

    public EncomendaSchemaMigration(JdbcTemplate db) {
        this.db = db;
    }

    @Override
    public void run(String... args) {
        db.execute("CREATE TABLE IF NOT EXISTS encomenda ("
                + "id_encomenda INTEGER PRIMARY KEY AUTOINCREMENT, "
                + "cliente_nome VARCHAR(120) NOT NULL, "
                + "telefone VARCHAR(20) NOT NULL, "
                + "descricao_pedido TEXT NOT NULL, "
                + "valor_sinal DECIMAL(10,2), "
                + "cor_postit VARCHAR(20) DEFAULT 'amarelo', "
                + "status VARCHAR(20) NOT NULL DEFAULT 'PENDENTE', "
                + "data_cadastro TIMESTAMP NOT NULL DEFAULT (STRFTIME('%Y-%m-%d %H:%M:%S', 'NOW', 'LOCALTIME')), "
                + "data_conclusao TIMESTAMP, "
                + "observacoes TEXT"
                + ")");
        db.execute("CREATE INDEX IF NOT EXISTS idx_encomenda_status ON encomenda(status, id_encomenda DESC)");
    }
}
