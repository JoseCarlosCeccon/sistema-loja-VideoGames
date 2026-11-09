package com.acaogames.backend;

import com.acaogames.backend.model.UsuarioSistema;
import com.acaogames.backend.security.AuthTokenService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties={"spring.datasource.url=jdbc:sqlite:target/cliente-telefone-test.db?busy_timeout=5000&foreign_keys=on&journal_mode=WAL"})
@AutoConfigureMockMvc
@Transactional
class ClienteTelefoneIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired AuthTokenService tokens;
    @Autowired JdbcTemplate db;

    @Test void cadastroEEdicaoRejeitamTelefoneDuplicadoMesmoComOutraMascara() throws Exception {
        UsuarioSistema u=new UsuarioSistema();u.setIdUsuario(1L);u.setNome("Admin");u.setPerfil("ADMINISTRADOR");u.setAtivo(true);
        String auth="Bearer "+tokens.issueToken(u);
        db.update("INSERT INTO cliente(nome,telefone,ativo) VALUES('Cliente teste','28999998888',0)");
        Long id=db.queryForObject("SELECT id_cliente FROM cliente WHERE telefone='28999998888'",Long.class);
        Integer antes=db.queryForObject("SELECT COUNT(*) FROM cliente",Integer.class);
        String duplicate="{\"nome\":\"Outra pessoa\",\"telefone\":\"(28) 99999-8888\"}";
        mvc.perform(post("/api/clientes").header("Authorization",auth).contentType("application/json").content(duplicate))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Este número de telefone já está vinculado a outro cliente."));
        assertEquals(antes,db.queryForObject("SELECT COUNT(*) FROM cliente",Integer.class));
        mvc.perform(put("/api/clientes/1").header("Authorization",auth).contentType("application/json").content(duplicate))
            .andExpect(status().isBadRequest());
        mvc.perform(put("/api/clientes/"+id).header("Authorization",auth).contentType("application/json").content(duplicate))
            .andExpect(status().isOk());
        mvc.perform(post("/api/clientes").header("Authorization",auth).contentType("application/json").content("{\"nome\":\"Novo\",\"telefone\":\"(28) 99999-7777\"}"))
            .andExpect(status().isCreated());
    }
}
