package com.acaogames.backend.service;

import java.io.InputStream;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import net.sf.jasperreports.engine.JasperCompileManager;
import net.sf.jasperreports.engine.JasperExportManager;
import net.sf.jasperreports.engine.JasperFillManager;
import net.sf.jasperreports.engine.JasperPrint;
import net.sf.jasperreports.engine.JasperReport;
import net.sf.jasperreports.engine.data.JRMapCollectionDataSource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

@Service
public class EstoquePdfService {

    private static final DateTimeFormatter DATE_TIME_FORMATTER = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private volatile JasperReport compiledReport;

    public byte[] gerarPdf(List<Map<String, Object>> produtos, String filtro, String responsavel) {
        try {
            JasperReport report = compiledReport();
            Map<String, Object> params = parametros(produtos, filtro, responsavel);
            List<Map<String, ?>> rows = rows(produtos);

            JasperPrint print = JasperFillManager.fillReport(
                    report,
                    params,
                    new JRMapCollectionDataSource(rows)
            );
            return JasperExportManager.exportReportToPdf(print);
        } catch (Exception exception) {
            throw new IllegalStateException("Nao foi possivel gerar o PDF de conferencia de estoque.", exception);
        }
    }

    private JasperReport compiledReport() throws Exception {
        JasperReport report = compiledReport;
        if (report == null) {
            synchronized (this) {
                report = compiledReport;
                if (report == null) {
                    try (InputStream template = new ClassPathResource("reports/conferencia-estoque.jrxml").getInputStream()) {
                        report = JasperCompileManager.compileReport(template);
                        compiledReport = report;
                    }
                }
            }
        }
        return report;
    }

    private Map<String, Object> parametros(List<Map<String, Object>> produtos, String filtro, String responsavel) {
        Map<String, Object> params = new HashMap<String, Object>();
        params.put("TITULO", "Conferência de Estoque");
        params.put("DATA_EMISSAO", LocalDateTime.now().format(DATE_TIME_FORMATTER));
        params.put("FILTRO", filtro != null && !filtro.trim().isEmpty() ? filtro.trim() : "Todos os produtos");
        params.put("EMISSOR", responsavel != null && !responsavel.trim().isEmpty() ? responsavel.trim() : "Técnico");
        params.put("TOTAL_ITENS", String.valueOf(produtos != null ? produtos.size() : 0));

        long totalUnidades = 0;
        if (produtos != null) {
            for (Map<String, Object> p : produtos) {
                Object qtd = p.get("quantidadeEstoque");
                if (qtd instanceof Number) {
                    totalUnidades += ((Number) qtd).longValue();
                } else if (qtd != null) {
                    try {
                        totalUnidades += Long.parseLong(qtd.toString());
                    } catch (NumberFormatException ignored) {
                    }
                }
            }
        }
        params.put("TOTAL_UNIDADES", String.valueOf(totalUnidades));
        return params;
    }

    private List<Map<String, ?>> rows(List<Map<String, Object>> produtos) {
        List<Map<String, ?>> result = new ArrayList<Map<String, ?>>();
        if (produtos == null) {
            return result;
        }

        for (Map<String, Object> p : produtos) {
            Map<String, Object> row = new HashMap<String, Object>();
            row.put("ID_PRODUTO", p.get("idProduto") != null ? String.valueOf(p.get("idProduto")) : "");
            row.put("NOME", p.get("nome") != null ? String.valueOf(p.get("nome")) : "");
            row.put("CATEGORIA", p.get("categoria") != null ? String.valueOf(p.get("categoria")) : "");
            row.put("QTD_ESTOQUE", p.get("quantidadeEstoque") != null ? String.valueOf(p.get("quantidadeEstoque")) : "0");
            row.put("ESTOQUE_MINIMO", p.get("estoqueMinimo") != null ? String.valueOf(p.get("estoqueMinimo")) : "0");
            result.add(row);
        }
        return result;
    }
}
