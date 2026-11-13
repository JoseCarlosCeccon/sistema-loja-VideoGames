package com.acaogames.backend.config;

import java.util.List;
import java.util.Map;
import javax.annotation.PostConstruct;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class OrdemServicoPrazoSchemaMigration {

    private final JdbcTemplate jdbcTemplate;

    public OrdemServicoPrazoSchemaMigration(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @PostConstruct
    public void migrate() {
        if (!tableExists("ordem_servico")) {
            return;
        }

        addColumnIfMissing(
                "valor_servico_prazo",
                "ALTER TABLE ordem_servico ADD COLUMN valor_servico_prazo NUMERIC(10,2)"
        );
        addColumnIfMissing(
                "parcelas_prazo",
                "ALTER TABLE ordem_servico ADD COLUMN parcelas_prazo INTEGER DEFAULT 5"
        );
        addColumnIfMissing(
                "checklist_entrada",
                "ALTER TABLE ordem_servico ADD COLUMN checklist_entrada TEXT"
        );
    }

    private boolean addColumnIfMissing(String column, String sql) {
        if (!columnExists("ordem_servico", column)) {
            jdbcTemplate.execute(sql);
            return true;
        }
        return false;
    }

    private boolean tableExists(String table) {
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?",
                Integer.class,
                table
        );
        return count != null && count > 0;
    }

    private boolean columnExists(String table, String column) {
        List<Map<String, Object>> columns = jdbcTemplate.queryForList("PRAGMA table_info(" + table + ")");
        for (Map<String, Object> col : columns) {
            Object name = col.get("name");
            if (name != null && column.equalsIgnoreCase(name.toString())) {
                return true;
            }
        }
        return false;
    }
}
