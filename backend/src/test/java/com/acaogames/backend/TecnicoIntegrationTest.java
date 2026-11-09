package com.acaogames.backend;

import com.acaogames.backend.model.UsuarioSistema;
import com.acaogames.backend.security.AuthTokenService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import java.util.LinkedHashMap;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={"spring.datasource.url=jdbc:sqlite:target/tecnico-test.db?busy_timeout=5000&foreign_keys=on&journal_mode=WAL"})
@AutoConfigureMockMvc
class TecnicoIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired AuthTokenService tokens;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate db;

    private String token(String perfil) {
        UsuarioSistema u = new UsuarioSistema(); u.setIdUsuario(3L); u.setNome("Tecnico teste");
        u.setPerfil(perfil); u.setAtivo(true); return "Bearer " + tokens.issueToken(u);
    }
    private JsonNode getJson(String path, String auth) throws Exception {
        return json.readTree(mvc.perform(get(path).header("Authorization",auth)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
    }
    @Test void exigeLoginERestringeTecnicoMesmoPorAcessoDireto() throws Exception {
        mvc.perform(get("/api/tecnico/ordens-servico")).andExpect(status().isUnauthorized());
        String auth=token("TECNICO");
        for(String path:new String[]{"/api/dashboard","/api/clientes","/api/vendas","/api/movimentos-caixa","/api/relatorios/caixa","/api/produtos","/api/ordens-servico"})
            mvc.perform(get(path).header("Authorization",auth)).andExpect(status().isForbidden());
        mvc.perform(put("/api/produtos/1").header("Authorization",auth).contentType("application/json").content("{}" )).andExpect(status().isForbidden());
        mvc.perform(delete("/api/ordens-servico/1").header("Authorization",auth)).andExpect(status().isForbidden());
        getJson("/api/dashboard",token("ADMINISTRADOR"));
        mvc.perform(get("/api/tecnico/ordens-servico").header("Authorization",token("ATENDENTE"))).andExpect(status().isForbidden());
    }
    @Test void estoqueSomenteLeituraSemCustoDeCompraOuDadosPessoais() throws Exception {
        String auth=token("TECNICO"); JsonNode products=getJson("/api/tecnico/estoque",auth);
        assertTrue(products.size()>0); assertTrue(products.get(0).has("quantidadeEstoque"));
        assertFalse(products.get(0).has("valorCompra"));
        JsonNode os=getJson("/api/tecnico/ordens-servico",auth); assertTrue(os.size()>0);
        assertFalse(os.get(0).has("cliente")); assertFalse(os.get(0).has("cpf"));
        mvc.perform(post("/api/tecnico/estoque").header("Authorization",auth).contentType("application/json").content("{}" )).andExpect(status().isMethodNotAllowed());
    }
    @Test void listaTecnicaInformaDataDaEntregaParaAparelhosEntregues() throws Exception {
        JsonNode ordens = getJson("/api/tecnico/ordens-servico", token("TECNICO"));
        JsonNode entregue = null;
        for (JsonNode ordem : ordens) {
            if ("ENTREGUE".equals(ordem.get("status").asText())) {
                entregue = ordem;
                break;
            }
        }
        assertNotNull(entregue);
        assertEquals(
            db.queryForObject("SELECT data_saida FROM ordem_servico WHERE id_ordem_servico=?", String.class, entregue.get("idOrdemServico").asLong()),
            entregue.get("dataSaida").asText()
        );
    }
    @Test void orcamentoPreservaCadastroNaoMovimentaCaixaERegistraEvento() throws Exception {
        db.update("UPDATE ordem_servico SET status='EM_ANALISE', diagnostico=NULL, servico_realizado=NULL, valor_servico=NULL WHERE id_ordem_servico=1");
        String auth=token("TECNICO");
        JsonNode before=getJson("/api/tecnico/ordens-servico/1",auth);
        Integer caixa=db.queryForObject("SELECT COUNT(*) FROM movimento_caixa",Integer.class);
        Integer cliente=db.queryForObject("SELECT id_cliente FROM ordem_servico WHERE id_ordem_servico=1",Integer.class);
        Map<String,Object> req=new LinkedHashMap<>(); req.put("versao",before.get("versao").asText());
        req.put("diagnostico","Conector HDMI danificado"); req.put("servicoRealizado","Troca do conector HDMI");
        req.put("valorServico",250); req.put("observacoes","Testar imagem ao concluir"); req.put("idCliente",999);
        String body=json.writeValueAsString(req);
        mvc.perform(post("/api/tecnico/ordens-servico/1/orcamento").header("Authorization",auth).contentType("application/json").content(body)).andExpect(status().isOk());
        JsonNode after=getJson("/api/tecnico/ordens-servico/1",auth);
        assertEquals("AGUARDANDO_APROVACAO",after.get("status").asText()); assertEquals(250,after.get("valorServico").asInt());
        assertEquals(cliente,db.queryForObject("SELECT id_cliente FROM ordem_servico WHERE id_ordem_servico=1",Integer.class));
        assertEquals(caixa,db.queryForObject("SELECT COUNT(*) FROM movimento_caixa",Integer.class));
        assertEquals("ORCAMENTO_REGISTRADO",getJson("/api/tecnico/ordens-servico/1/historico",auth).get(0).get("tipo").asText());
        mvc.perform(post("/api/tecnico/ordens-servico/1/orcamento").header("Authorization",auth).contentType("application/json").content(body)).andExpect(status().isConflict());
    }
    @Test void prontoAceitaStatusAtivosEPreservaCaixaESaida() throws Exception {
        String auth=token("TECNICO");
        db.update("UPDATE ordem_servico SET status='AGUARDANDO_APROVACAO' WHERE id_ordem_servico=4");
        JsonNode os=getJson("/api/tecnico/ordens-servico/4",auth);
        String body="{\"versao\":\""+os.get("versao").asText()+"\"}";
        mvc.perform(post("/api/tecnico/ordens-servico/4/pronto").header("Authorization",auth).contentType("application/json").content(body)).andExpect(status().isOk());
        assertEquals("PRONTO",getJson("/api/tecnico/ordens-servico/4",auth).get("status").asText());
        db.update("UPDATE ordem_servico SET status='APROVADO',data_saida=NULL WHERE id_ordem_servico=4");
        os=getJson("/api/tecnico/ordens-servico/4",auth);
        Integer caixa=db.queryForObject("SELECT COUNT(*) FROM movimento_caixa",Integer.class);
        body="{\"versao\":\""+os.get("versao").asText()+"\"}";
        mvc.perform(post("/api/tecnico/ordens-servico/4/pronto").header("Authorization",auth).contentType("application/json").content(body)).andExpect(status().isOk());
        assertEquals("PRONTO",getJson("/api/tecnico/ordens-servico/4",auth).get("status").asText());
        assertNull(db.queryForObject("SELECT data_saida FROM ordem_servico WHERE id_ordem_servico=4",String.class));
        assertEquals(caixa,db.queryForObject("SELECT COUNT(*) FROM movimento_caixa",Integer.class));
        db.update("UPDATE ordem_servico SET status='ENTREGUE' WHERE id_ordem_servico=4");
        os=getJson("/api/tecnico/ordens-servico/4",auth);
        body="{\"versao\":\""+os.get("versao").asText()+"\"}";
        mvc.perform(post("/api/tecnico/ordens-servico/4/pronto").header("Authorization",auth).contentType("application/json").content(body)).andExpect(status().isBadRequest());
    }
    @Test void tecnicoAlteraStatusMasNaoRegistraEntregaNemReabreEntregue() throws Exception {
        String auth=token("TECNICO");
        db.update("UPDATE ordem_servico SET status='RECEBIDO',data_saida=NULL WHERE id_ordem_servico=4");
        JsonNode os=getJson("/api/tecnico/ordens-servico/4",auth);
        String versao=os.get("versao").asText();
        Integer caixa=db.queryForObject("SELECT COUNT(*) FROM movimento_caixa",Integer.class);
        mvc.perform(post("/api/tecnico/ordens-servico/4/status").header("Authorization",auth).contentType("application/json").content("{\"versao\":\""+versao+"\",\"status\":\"EM_ANALISE\"}")).andExpect(status().isOk());
        assertEquals("EM_ANALISE",getJson("/api/tecnico/ordens-servico/4",auth).get("status").asText());
        assertEquals("STATUS_ALTERADO",getJson("/api/tecnico/ordens-servico/4/historico",auth).get(0).get("tipo").asText());
        mvc.perform(post("/api/tecnico/ordens-servico/4/status").header("Authorization",auth).contentType("application/json").content("{\"versao\":\""+versao+"\",\"status\":\"APROVADO\"}")).andExpect(status().isConflict());
        versao=getJson("/api/tecnico/ordens-servico/4",auth).get("versao").asText();
        mvc.perform(post("/api/tecnico/ordens-servico/4/status").header("Authorization",auth).contentType("application/json").content("{\"versao\":\""+versao+"\",\"status\":\"ENTREGUE\"}")).andExpect(status().isBadRequest());
        assertNull(db.queryForObject("SELECT data_saida FROM ordem_servico WHERE id_ordem_servico=4",String.class));
        assertEquals(caixa,db.queryForObject("SELECT COUNT(*) FROM movimento_caixa",Integer.class));
        db.update("UPDATE ordem_servico SET status='ENTREGUE' WHERE id_ordem_servico=4");
        versao=getJson("/api/tecnico/ordens-servico/4",auth).get("versao").asText();
        mvc.perform(post("/api/tecnico/ordens-servico/4/status").header("Authorization",auth).contentType("application/json").content("{\"versao\":\""+versao+"\",\"status\":\"RECEBIDO\"}")).andExpect(status().isBadRequest());
    }
    @Test void validaOrcamentoEImpedeAlterarAparelhoEntregue() throws Exception {
        String auth=token("TECNICO");
        mvc.perform(post("/api/tecnico/ordens-servico/2/orcamento").header("Authorization",auth).contentType("application/json").content("{\"valorServico\":-1}" )).andExpect(status().isBadRequest());
        db.update("UPDATE ordem_servico SET status='ENTREGUE' WHERE id_ordem_servico=2");
        JsonNode os=getJson("/api/tecnico/ordens-servico/2",auth);
        Map<String,Object> req=new LinkedHashMap<>(); req.put("versao",os.get("versao").asText()); req.put("diagnostico","Teste"); req.put("servicoRealizado","Teste"); req.put("valorServico",10);
        mvc.perform(post("/api/tecnico/ordens-servico/2/orcamento").header("Authorization",auth).contentType("application/json").content(json.writeValueAsBytes(req))).andExpect(status().isBadRequest());
    }
}
