package com.acaogames.backend.repository;

import com.acaogames.backend.model.Encomenda;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

@Repository
public class EncomendaRepository {

    private final JdbcTemplate db;

    public EncomendaRepository(JdbcTemplate db) {
        this.db = db;
    }

    private final RowMapper<Encomenda> mapper = new RowMapper<Encomenda>() {
        @Override
        public Encomenda mapRow(ResultSet rs, int rowNum) throws SQLException {
            Encomenda e = new Encomenda();
            e.setIdEncomenda(rs.getLong("id_encomenda"));
            e.setClienteNome(rs.getString("cliente_nome"));
            e.setTelefone(rs.getString("telefone"));
            e.setDescricaoPedido(rs.getString("descricao_pedido"));
            e.setValorSinal(rs.getBigDecimal("valor_sinal"));
            e.setCorPostit(rs.getString("cor_postit"));
            e.setStatus(rs.getString("status"));
            String dtCad = rs.getString("data_cadastro");
            if (dtCad != null) {
                try {
                    e.setDataCadastro(LocalDateTime.parse(dtCad.replace(' ', 'T')));
                } catch (Exception ignored) {}
            }
            String dtConc = rs.getString("data_conclusao");
            if (dtConc != null) {
                try {
                    e.setDataConclusao(LocalDateTime.parse(dtConc.replace(' ', 'T')));
                } catch (Exception ignored) {}
            }
            e.setObservacoes(rs.getString("observacoes"));
            return e;
        }
    };

    public List<Encomenda> listarTodas() {
        return db.query("SELECT * FROM encomenda ORDER BY CASE WHEN status='PENDENTE' THEN 0 ELSE 1 END, id_encomenda DESC", mapper);
    }

    public List<Encomenda> listarPorStatus(String status) {
        return db.query("SELECT * FROM encomenda WHERE status=? ORDER BY id_encomenda DESC", mapper, status);
    }

    public Optional<Encomenda> buscarPorId(Long id) {
        List<Encomenda> list = db.query("SELECT * FROM encomenda WHERE id_encomenda=?", mapper, id);
        return list.isEmpty() ? Optional.empty() : Optional.of(list.get(0));
    }

    public Encomenda salvar(Encomenda e) {
        if (e.getIdEncomenda() == null) {
            db.update("INSERT INTO encomenda (cliente_nome, telefone, descricao_pedido, valor_sinal, cor_postit, status, observacoes) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    e.getClienteNome(),
                    e.getTelefone(),
                    e.getDescricaoPedido(),
                    e.getValorSinal(),
                    e.getCorPostit() == null ? "amarelo" : e.getCorPostit(),
                    e.getStatus() == null ? "PENDENTE" : e.getStatus(),
                    e.getObservacoes()
            );
            Long id = db.queryForObject("SELECT last_insert_rowid()", Long.class);
            e.setIdEncomenda(id);
            return buscarPorId(id).orElse(e);
        } else {
            db.update("UPDATE encomenda SET cliente_nome=?, telefone=?, descricao_pedido=?, valor_sinal=?, cor_postit=?, status=?, observacoes=? WHERE id_encomenda=?",
                    e.getClienteNome(),
                    e.getTelefone(),
                    e.getDescricaoPedido(),
                    e.getValorSinal(),
                    e.getCorPostit(),
                    e.getStatus(),
                    e.getObservacoes(),
                    e.getIdEncomenda()
            );
            return buscarPorId(e.getIdEncomenda()).orElse(e);
        }
    }

    public void atualizarStatus(Long id, String status) {
        if ("CONCLUIDO".equalsIgnoreCase(status) || "CANCELADO".equalsIgnoreCase(status)) {
            db.update("UPDATE encomenda SET status=?, data_conclusao=STRFTIME('%Y-%m-%d %H:%M:%S', 'NOW', 'LOCALTIME') WHERE id_encomenda=?", status, id);
        } else {
            db.update("UPDATE encomenda SET status=?, data_conclusao=NULL WHERE id_encomenda=?", status, id);
        }
    }

    public void deletar(Long id) {
        db.update("DELETE FROM encomenda WHERE id_encomenda=?", id);
    }
}
