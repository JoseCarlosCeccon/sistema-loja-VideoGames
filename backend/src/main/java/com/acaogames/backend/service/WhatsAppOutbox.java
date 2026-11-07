package com.acaogames.backend.service;

import com.acaogames.backend.model.OrdemServico;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.*;
import org.springframework.stereotype.Component;

@Component @EnableScheduling @Order(110)
public class WhatsAppOutbox implements CommandLineRunner {
    private final JdbcTemplate db; private final ObjectMapper json;
    @Value("${WHATSAPP_ENABLED:false}") private boolean enabled;
    @Value("${WHATSAPP_SECRET:}") private String secret;
    @Value("${WHATSAPP_URL:http://127.0.0.1:3001/events}") private String url;
    public WhatsAppOutbox(JdbcTemplate db,ObjectMapper json){this.db=db;this.json=json;}
    @Override public void run(String... args){db.execute("CREATE TABLE IF NOT EXISTS whatsapp_outbox(id INTEGER PRIMARY KEY,event_key TEXT UNIQUE NOT NULL,payload TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'PENDENTE',tentativas INTEGER NOT NULL DEFAULT 0,criado INTEGER NOT NULL)");}
    public void register(OrdemServico os){
        if(!enabled)return;String type="AGUARDANDO_APROVACAO".equals(os.getStatus())?"ORCAMENTO":"PRONTO".equals(os.getStatus())?"PRONTO":null;if(type==null)return;
        if("ORCAMENTO".equals(type)&&(os.getValorServico()==null||os.getDiagnostico()==null||os.getDiagnostico().trim().isEmpty()||os.getServicoRealizado()==null||os.getServicoRealizado().trim().isEmpty()))return;
        Map<String,Object> e=new LinkedHashMap<>();e.put("type",type);e.put("os",os.getIdOrdemServico());e.put("cliente",os.getCliente().getNome());e.put("phone",os.getCliente().getTelefone());e.put("equipamento",os.getEquipamento().getModelo());e.put("diagnostico",os.getDiagnostico());e.put("servico",os.getServicoRealizado());
        e.put("valor",os.getValorServico()==null?"":os.getValorServico().setScale(2,java.math.RoundingMode.HALF_UP).toPlainString().replace('.',','));
        try{String key=Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(json.writeValueAsBytes(e)));e.put("key",key);
        db.update("INSERT OR IGNORE INTO whatsapp_outbox(event_key,payload,criado) VALUES(?,?,?)",key,json.writeValueAsString(e),System.currentTimeMillis());}catch(Exception ex){throw new IllegalStateException("Falha ao registrar aviso de WhatsApp na fila.",ex);}
    }
    @Scheduled(fixedDelay=10000,initialDelay=15000)
    public void forward(){
        if(!enabled||secret.length()<32)return;
        try{URI dest=URI.create(url);if(!"http".equals(dest.getScheme())||!"127.0.0.1".equals(dest.getHost()))return;
        db.update("UPDATE whatsapp_outbox SET status='EXPIRADO' WHERE status='PENDENTE' AND criado<?",System.currentTimeMillis()-86400000);
        for(Map<String,Object> row:db.queryForList("SELECT id,payload FROM whatsapp_outbox WHERE status='PENDENTE' AND tentativas<5 ORDER BY id LIMIT 5")){
            HttpURLConnection c=null;try{c=(HttpURLConnection)dest.toURL().openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(2000);c.setReadTimeout(4000);c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Content-Type","application/json");c.setRequestProperty("X-Integration-Key",secret);
            try(java.io.OutputStream out=c.getOutputStream()){out.write(row.get("payload").toString().getBytes(StandardCharsets.UTF_8));}
            int status=c.getResponseCode();if(status==202)db.update("UPDATE whatsapp_outbox SET status='ENCAMINHADO' WHERE id=?",row.get("id"));else db.update("UPDATE whatsapp_outbox SET tentativas=tentativas+1 WHERE id=?",row.get("id"));
            }catch(Exception ex){db.update("UPDATE whatsapp_outbox SET tentativas=tentativas+1 WHERE id=?",row.get("id"));}finally{if(c!=null)c.disconnect();}
        }}catch(Exception ex){System.err.println("Fila WhatsApp indisponivel; verificar configuracao local.");}
    }
}
