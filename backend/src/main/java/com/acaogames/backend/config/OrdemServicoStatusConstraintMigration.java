package com.acaogames.backend.config;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import javax.annotation.PostConstruct;
import javax.sql.DataSource;
import org.springframework.stereotype.Component;

/**
 * Bancos criados antes do status NAO_AUTORIZADO possuem um CHECK (chk_os_status)
 * que rejeita esse valor, causando falha na requisicao. Esta migracao inclui o
 * status no CHECK sem recriar a tabela (tecnica de writable_schema do SQLite).
 */
@Component
public class OrdemServicoStatusConstraintMigration {

    private final DataSource dataSource;

    public OrdemServicoStatusConstraintMigration(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    @PostConstruct
    public void migrate() {
        try (Connection connection = dataSource.getConnection(); Statement st = connection.createStatement()) {
            String sql = null;
            try (ResultSet rs = st.executeQuery("SELECT sql FROM sqlite_master WHERE type='table' AND name='ordem_servico'")) {
                if (rs.next()) {
                    sql = rs.getString(1);
                }
            }
            if (sql == null || sql.contains("NAO_AUTORIZADO") || !sql.contains("chk_os_status")) {
                return;
            }
            String marker = "'AGUARDANDO_APROVACAO',";
            int idx = sql.indexOf(marker);
            if (idx < 0) {
                return;
            }
            String novo = sql.substring(0, idx + marker.length()) + " 'NAO_AUTORIZADO'," + sql.substring(idx + marker.length());
            // APROVADO ja vem depois de AGUARDANDO_APROVACAO; a ordem nao importa para o CHECK.
            int version;
            try (ResultSet rs = st.executeQuery("PRAGMA schema_version")) {
                rs.next();
                version = rs.getInt(1);
            }
            st.execute("PRAGMA writable_schema=ON");
            try (java.sql.PreparedStatement ps = connection.prepareStatement(
                    "UPDATE sqlite_master SET sql=? WHERE type='table' AND name='ordem_servico'")) {
                ps.setString(1, novo);
                ps.executeUpdate();
            }
            st.execute("PRAGMA schema_version=" + (version + 1));
            st.execute("PRAGMA writable_schema=OFF");
        } catch (SQLException ex) {
            throw new IllegalStateException("Falha ao atualizar a restricao de status da ordem de servico.", ex);
        }
    }
}
