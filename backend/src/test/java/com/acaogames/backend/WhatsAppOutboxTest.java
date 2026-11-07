package com.acaogames.backend;
import com.acaogames.backend.service.WhatsAppOutbox;
import com.acaogames.backend.repository.OrdemServicoRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
@SpringBootTest(properties={"spring.datasource.url=jdbc:sqlite:target/whatsapp-test.db?busy_timeout=5000&foreign_keys=on&journal_mode=WAL","WHATSAPP_ENABLED=true"})
class WhatsAppOutboxTest {
 @Autowired WhatsAppOutbox outbox; @Autowired OrdemServicoRepository ordens; @Autowired JdbcTemplate db;
 @Test void filaDeduplicaOrcamentoEProntoSemEnviar(){
 db.update("DELETE FROM whatsapp_outbox");
 com.acaogames.backend.model.OrdemServico os=ordens.findById(1L).get();
 os.setStatus("AGUARDANDO_APROVACAO");os.setDiagnostico("Conector HDMI");os.setServicoRealizado("Troca HDMI");os.setValorServico(new java.math.BigDecimal("200.00"));
 os.setDiagnostico("  ");outbox.register(os);assertEquals(0,db.queryForObject("SELECT COUNT(*) FROM whatsapp_outbox",Integer.class).intValue());os.setDiagnostico("Conector HDMI");outbox.register(os);outbox.register(os);assertEquals(1,db.queryForObject("SELECT COUNT(*) FROM whatsapp_outbox",Integer.class).intValue());
 os.setStatus("PRONTO");outbox.register(os);assertEquals(2,db.queryForObject("SELECT COUNT(*) FROM whatsapp_outbox",Integer.class).intValue());
 assertEquals(2,db.queryForObject("SELECT COUNT(*) FROM whatsapp_outbox WHERE status='PENDENTE'",Integer.class).intValue());
 }
}
