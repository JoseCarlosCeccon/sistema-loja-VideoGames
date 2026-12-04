package com.acaogames.backend;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.acaogames.backend.dto.ClienteRequest;
import com.acaogames.backend.dto.OrdemServicoRequest;
import com.acaogames.backend.dto.TecnicoOrcamentoRequest;
import com.acaogames.backend.model.Cliente;
import com.acaogames.backend.model.OrdemServico;
import com.acaogames.backend.model.UsuarioSistema;
import com.acaogames.backend.repository.OrdemServicoRepository;
import com.acaogames.backend.repository.UsuarioSistemaRepository;
import com.acaogames.backend.security.AuthTokenService;
import com.acaogames.backend.service.ClienteService;
import com.acaogames.backend.service.OrdemServicoService;
import com.acaogames.backend.service.TecnicoService;
import com.acaogames.backend.service.WhatsAppOutbox;
import com.acaogames.backend.service.whatsapp.LocalWhatsAppWebSender;
import com.acaogames.backend.service.whatsapp.MetaCloudWhatsAppSender;
import com.acaogames.backend.service.whatsapp.WhatsAppPhoneFormatter;
import com.acaogames.backend.service.whatsapp.WhatsAppTemplateRenderer;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:sqlite:target/whatsapp-integration-test.db?busy_timeout=5000&foreign_keys=on&journal_mode=WAL",
        "WHATSAPP_ENABLED=true",
        "WHATSAPP_PROVIDER=local_web",
        "WHATSAPP_MAX_ATTEMPTS=2",
        "WHATSAPP_SECRET=0123456789abcdef0123456789abcdef0123456789"
})
@AutoConfigureMockMvc
class WhatsAppIntegrationTest {

    private static final Path DATABASE = Paths.get("target", "whatsapp-integration-test.db");
    private static final String TEST_SECRET = "0123456789abcdef0123456789abcdef0123456789";

    private enum MockMode {
        SENT,
        SERVICE_UNAVAILABLE,
        UNCERTAIN_504,
        SIMULATED
    }

    private static final AtomicReference<MockMode> MOCK_MODE = new AtomicReference<MockMode>(MockMode.SENT);
    private static final List<String> RECEIVED_LOCAL_BODIES = new CopyOnWriteArrayList<String>();
    private static final List<String> RECEIVED_META_BODIES = new CopyOnWriteArrayList<String>();
    private static final AtomicReference<String> LAST_META_AUTH = new AtomicReference<String>("");
    private static final AtomicInteger SEQUENCE = new AtomicInteger(100);
    private static HttpServer MOCK_SERVER;
    private static int MOCK_PORT;

    static {
        deleteDatabaseFiles();
        startMockServer();
    }

    private static void deleteDatabaseFiles() {
        try {
            Files.deleteIfExists(DATABASE);
            Files.deleteIfExists(Paths.get(DATABASE.toString() + "-wal"));
            Files.deleteIfExists(Paths.get(DATABASE.toString() + "-shm"));
        } catch (IOException ex) {
            throw new IllegalStateException("Nao foi possivel limpar o banco de teste WhatsApp.", ex);
        }
    }

    private static synchronized void startMockServer() {
        if (MOCK_SERVER != null) {
            return;
        }
        try {
            MOCK_SERVER = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            MOCK_PORT = MOCK_SERVER.getAddress().getPort();

            MOCK_SERVER.createContext("/status", new HttpHandler() {
                @Override
                public void handle(HttpExchange exchange) throws IOException {
                    String key = exchange.getRequestHeaders().getFirst("X-Integration-Key");
                    if (!TEST_SECRET.equals(key)) {
                        writeJson(exchange, 401, "{\"error\":\"unauthorized\"}");
                        return;
                    }
                    MockMode mode = MOCK_MODE.get();
                    if (mode == MockMode.SERVICE_UNAVAILABLE) {
                        writeJson(exchange, 503, "{\"error\":\"WhatsApp Web desconectado\"}");
                        return;
                    }
                    writeJson(
                            exchange,
                            200,
                            "{\"connected\":true,\"accountOK\":true,\"dryRun\":"
                                    + (mode == MockMode.SIMULATED)
                                    + ",\"qrPending\":false,\"sendToCustomers\":true,\"senderPhone\":\"5528999990000\"}"
                    );
                }
            });

            MOCK_SERVER.createContext("/send", new HttpHandler() {
                @Override
                public void handle(HttpExchange exchange) throws IOException {
                    String key = exchange.getRequestHeaders().getFirst("X-Integration-Key");
                    if (!TEST_SECRET.equals(key)) {
                        writeJson(exchange, 401, "{\"error\":\"unauthorized\"}");
                        return;
                    }
                    String body = readUtf8(exchange.getRequestBody());
                    RECEIVED_LOCAL_BODIES.add(body);
                    MockMode mode = MOCK_MODE.get();
                    if (mode == MockMode.SERVICE_UNAVAILABLE) {
                        writeJson(exchange, 503, "{\"status\":\"FALHA\",\"error\":\"Sessão do WhatsApp Web offline\"}");
                        return;
                    }
                    if (mode == MockMode.UNCERTAIN_504) {
                        writeJson(exchange, 504, "{\"status\":\"INCERTO\",\"error\":\"Timeout ao aguardar confirmação\"}");
                        return;
                    }
                    if (mode == MockMode.SIMULATED) {
                        writeJson(exchange, 200, "{\"status\":\"SIMULADO\"}");
                        return;
                    }
                    writeJson(exchange, 200, "{\"status\":\"ENVIADO\",\"messageId\":\"local-msg-" + SEQUENCE.incrementAndGet() + "\"}");
                }
            });

            MOCK_SERVER.createContext("/v21.0/99887766/messages", new HttpHandler() {
                @Override
                public void handle(HttpExchange exchange) throws IOException {
                    LAST_META_AUTH.set(exchange.getRequestHeaders().getFirst("Authorization"));
                    String body = readUtf8(exchange.getRequestBody());
                    RECEIVED_META_BODIES.add(body);
                    writeJson(
                            exchange,
                            200,
                            "{\"messaging_product\":\"whatsapp\",\"messages\":[{\"id\":\"wamid.meta."
                                    + SEQUENCE.incrementAndGet()
                                    + "\"}]}"
                    );
                }
            });

            MOCK_SERVER.start();
        } catch (IOException ex) {
            throw new IllegalStateException("Nao foi possivel iniciar servidor HTTP simulado para testes WhatsApp.", ex);
        }
    }

    @DynamicPropertySource
    static void registerProperties(DynamicPropertyRegistry registry) {
        registry.add("WHATSAPP_URL", () -> "http://127.0.0.1:" + MOCK_PORT);
    }

    @AfterAll
    static void tearDownServer() {
        if (MOCK_SERVER != null) {
            MOCK_SERVER.stop(0);
            MOCK_SERVER = null;
        }
    }

    @Autowired private WhatsAppOutbox outbox;
    @Autowired private TecnicoService tecnicoService;
    @Autowired private OrdemServicoService ordemServicoService;
    @Autowired private ClienteService clienteService;
    @Autowired private OrdemServicoRepository ordens;
    @Autowired private UsuarioSistemaRepository usuarios;
    @Autowired private AuthTokenService tokenService;
    @Autowired private WhatsAppTemplateRenderer renderer;
    @Autowired private LocalWhatsAppWebSender localSender;
    @Autowired private JdbcTemplate db;
    @Autowired private ObjectMapper json;
    @Autowired private MockMvc mockMvc;

    @BeforeEach
    void resetOutboxAndMock() {
        db.update("DELETE FROM whatsapp_outbox");
        RECEIVED_LOCAL_BODIES.clear();
        RECEIVED_META_BODIES.clear();
        LAST_META_AUTH.set("");
        MOCK_MODE.set(MockMode.SENT);
    }

    @Test
    void deveFormatarTelefonesBrasileirosERejeitarInvalidos() {
        assertEquals(Optional.of("5528999887766"), WhatsAppPhoneFormatter.normalizeBrazilianPhone("(28) 99988-7766"));
        assertEquals(Optional.of("5511987654321"), WhatsAppPhoneFormatter.normalizeBrazilianPhone("+55 (11) 98765-4321"));
        assertEquals(Optional.of("5528999887766"), WhatsAppPhoneFormatter.normalizeBrazilianPhone("028999887766"));
        assertEquals(Optional.of("552835221234"), WhatsAppPhoneFormatter.normalizeBrazilianPhone("00552835221234"));
        assertFalse(WhatsAppPhoneFormatter.normalizeBrazilianPhone("123").isPresent());
        assertFalse(WhatsAppPhoneFormatter.normalizeBrazilianPhone("").isPresent());
        assertFalse(WhatsAppPhoneFormatter.normalizeBrazilianPhone(null).isPresent());
    }

    @Test
    void deveGerarMensagensDeOrcamentoEProntoComTodosCamposEDeduplicar() throws Exception {
        UsuarioSistema tecnico = garantirUsuario("TECNICO");
        Cliente cliente = criarCliente("Carlos Eduardo", "(28) 99123-0001");
        OrdemServico os = criarOs(cliente.getIdCliente(), "Sem imagem HDMI");

        String versaoInicial = tecnicoService.buscar(os.getIdOrdemServico()).get("versao").toString();
        TecnicoOrcamentoRequest req = new TecnicoOrcamentoRequest();
        req.setVersao(versaoInicial);
        req.setDiagnostico("Porta HDMI oxidada");
        req.setServicoRealizado("Substituição da porta HDMI");
        req.setValorServico(new BigDecimal("280.00"));
        req.setObservacoes("Garantia de 90 dias");
        req.setNotificarCliente(Boolean.FALSE);

        // Salvar orçamento sem notificar não pode enfileirar mensagem
        Map<String, Object> posSemAviso = tecnicoService.orcamento(os.getIdOrdemServico(), req, tecnico);
        assertEquals("AGUARDANDO_APROVACAO", posSemAviso.get("status"));
        assertTrue(outbox.listarMensagens(null, os.getIdOrdemServico(), 20).isEmpty());

        // Via atendimento (OrdemServicoService.atualizar) sem notificarCliente=true também não envia orçamento
        OrdemServico osParaOrcamento = ordens.findById(os.getIdOrdemServico()).get();
        OrdemServicoRequest osSemAviso = new OrdemServicoRequest();
        osSemAviso.setIdCliente(osParaOrcamento.getCliente().getIdCliente());
        osSemAviso.setIdEquipamento(osParaOrcamento.getEquipamento().getIdEquipamento());
        osSemAviso.setProblemaRelatado(osParaOrcamento.getProblemaRelatado());
        osSemAviso.setDiagnostico("Porta HDMI oxidada");
        osSemAviso.setServicoRealizado("Substituição da porta HDMI");
        osSemAviso.setValorServico(new BigDecimal("280.00"));
        osSemAviso.setObservacoes("Garantia de 90 dias");
        osSemAviso.setStatus("AGUARDANDO_APROVACAO");
        osSemAviso.setNotificarCliente(Boolean.FALSE);
        ordemServicoService.atualizar(os.getIdOrdemServico(), osSemAviso);
        assertTrue(outbox.listarMensagens(null, os.getIdOrdemServico(), 20).isEmpty());

        // Agora sim: salvar orçamento e avisar cliente enfileira a mensagem de ORCAMENTO
        req.setVersao(tecnicoService.buscar(os.getIdOrdemServico()).get("versao").toString());
        req.setNotificarCliente(Boolean.TRUE);
        Map<String, Object> posOrcamento = tecnicoService.orcamento(os.getIdOrdemServico(), req, tecnico);
        assertEquals("AGUARDANDO_APROVACAO", posOrcamento.get("status"));

        // Re-registrar o mesmo orçamento ou salvar novamente não deve duplicar
        outbox.register(ordens.findById(os.getIdOrdemServico()).get());
        List<Map<String, Object>> msgsOrc = outbox.listarMensagens(null, os.getIdOrdemServico(), 20);
        assertEquals(1, msgsOrc.size());

        Map<String, Object> orcMsg = msgsOrc.get(0);
        assertEquals("ORCAMENTO", orcMsg.get("tipoEvento"));
        assertEquals("PENDENTE", orcMsg.get("status"));
        assertEquals("5528991230001", orcMsg.get("destinatario"));
        String previewOrc = orcMsg.get("mensagemPreview").toString();
        assertTrue(previewOrc.contains("Carlos Eduardo"));
        assertTrue(previewOrc.contains("#" + os.getIdOrdemServico()));
        assertTrue(previewOrc.contains("Substituição da porta HDMI"));
        assertTrue(previewOrc.contains("280,00 à vista"));

        // Alterar valor do orçamento gera uma nova notificação distinta
        String versaoNovoValor = posOrcamento.get("versao").toString();
        req.setVersao(versaoNovoValor);
        req.setValorServico(new BigDecimal("310.00"));
        Map<String, Object> posNovoValor = tecnicoService.orcamento(os.getIdOrdemServico(), req, tecnico);
        assertEquals(2, outbox.listarMensagens(null, os.getIdOrdemServico(), 20).size());

        // Marcar como PRONTO gera aviso específico com nome, OS, aparelho e retirada
        tecnicoService.pronto(os.getIdOrdemServico(), posNovoValor.get("versao").toString(), tecnico);
        // Editar observações depois de PRONTO e salvar via atendimento não pode duplicar PRONTO
        OrdemServico osAtualizada = ordens.findById(os.getIdOrdemServico()).get();
        OrdemServicoRequest editReq = new OrdemServicoRequest();
        editReq.setIdCliente(osAtualizada.getCliente().getIdCliente());
        editReq.setIdEquipamento(osAtualizada.getEquipamento().getIdEquipamento());
        editReq.setProblemaRelatado(osAtualizada.getProblemaRelatado());
        editReq.setDiagnostico("Porta HDMI oxidada + limpeza interna");
        editReq.setServicoRealizado(osAtualizada.getServicoRealizado());
        editReq.setValorServico(osAtualizada.getValorServico());
        editReq.setObservacoes("Conferido em bancada");
        editReq.setStatus("PRONTO");
        ordemServicoService.atualizar(os.getIdOrdemServico(), editReq);

        List<Map<String, Object>> msgsComPronto = outbox.listarMensagens(null, os.getIdOrdemServico(), 20);
        assertEquals(3, msgsComPronto.size());
        Map<String, Object> prontoMsg = msgsComPronto.get(0);
        assertEquals("PRONTO", prontoMsg.get("tipoEvento"));
        String previewPronto = prontoMsg.get("mensagemPreview").toString();
        assertTrue(previewPronto.contains("Carlos Eduardo"));
        assertTrue(previewPronto.contains("#" + os.getIdOrdemServico()));
        assertTrue(previewPronto.toLowerCase().contains("pronto"));

        // Processa pendentes contra o servidor local simulado e verifica envio
        int processadas = outbox.processPending();
        assertEquals(3, processadas);
        assertEquals(3, RECEIVED_LOCAL_BODIES.size());
        for (Map<String, Object> row : outbox.listarMensagens(null, os.getIdOrdemServico(), 20)) {
            assertEquals("ENVIADO", row.get("status"));
            assertNotNull(row.get("externalMessageId"));
        }

        JsonNode sentProntoPayload = json.readTree(RECEIVED_LOCAL_BODIES.get(2));
        assertEquals("PRONTO", sentProntoPayload.path("type").asText());
        assertEquals("5528991230001", sentProntoPayload.path("phone").asText());
        assertEquals(os.getIdOrdemServico().longValue(), sentProntoPayload.path("os").asLong());
    }

    @Test
    void deveEnviarMensagemPersonalizadaDeOrcamentoQuandoInformada() throws Exception {
        UsuarioSistema tecnico = garantirUsuario("TECNICO");
        Cliente cliente = criarCliente("Jose Teste Custom", "(28) 99123-0099");
        OrdemServico os = criarOs(cliente.getIdCliente(), "Limpeza geral");

        String textoPersonalizado = "Olá Jose! Seu orçamento da OS #" + os.getIdOrdemServico()
                + " ficou personalizado: limpeza completa + troca de pasta térmica por R$ 199,00 à vista.";

        TecnicoOrcamentoRequest req = new TecnicoOrcamentoRequest();
        req.setVersao(tecnicoService.buscar(os.getIdOrdemServico()).get("versao").toString());
        req.setDiagnostico("Poeira interna");
        req.setServicoRealizado("Limpeza preventiva");
        req.setValorServico(new BigDecimal("199.00"));
        req.setNotificarCliente(Boolean.TRUE);
        req.setMensagemPersonalizada(textoPersonalizado);

        tecnicoService.orcamento(os.getIdOrdemServico(), req, tecnico);

        List<Map<String, Object>> msgs = outbox.listarMensagens(null, os.getIdOrdemServico(), 10);
        assertEquals(1, msgs.size());
        assertEquals(textoPersonalizado, msgs.get(0).get("mensagemPreview"));

        int processadas = outbox.processPending();
        assertEquals(1, processadas);
        assertEquals(1, RECEIVED_LOCAL_BODIES.size());
        JsonNode sentJson = json.readTree(RECEIVED_LOCAL_BODIES.get(0));
        assertEquals(textoPersonalizado, sentJson.path("mensagemPersonalizada").asText());
        assertEquals("ENVIADO", outbox.listarMensagens(null, os.getIdOrdemServico(), 10).get(0).get("status"));
    }

    @Test
    void naoDeveBloquearFluxoQuandoWhatsAppFalharERegistraETentaNovamente() throws Exception {
        UsuarioSistema tecnico = garantirUsuario("TECNICO");
        UsuarioSistema admin = garantirUsuario("ADMINISTRADOR");
        String adminToken = tokenService.issueToken(admin);

        // 1) Indisponibilidade do WhatsApp não impede registrar orçamento nem marcar PRONTO
        Cliente cliente = criarCliente("Marina Costa", "(28) 99123-0002");
        OrdemServico os = criarOs(cliente.getIdCliente(), "Fonte queimada");
        MOCK_MODE.set(MockMode.SERVICE_UNAVAILABLE);

        TecnicoOrcamentoRequest req = new TecnicoOrcamentoRequest();
        req.setVersao(tecnicoService.buscar(os.getIdOrdemServico()).get("versao").toString());
        req.setDiagnostico("Curto no primário");
        req.setServicoRealizado("Troca da fonte interna");
        req.setValorServico(new BigDecimal("350.00"));
        req.setNotificarCliente(Boolean.TRUE);
        Map<String, Object> orc = tecnicoService.orcamento(os.getIdOrdemServico(), req, tecnico);
        assertEquals("AGUARDANDO_APROVACAO", orc.get("status"));

        // maxAttempts=2 -> tentativa 1 mantém PENDENTE; tentativa 2 marca FALHA
        assertEquals(1, outbox.processPending());
        List<Map<String, Object>> apos1 = outbox.listarMensagens(null, os.getIdOrdemServico(), 10);
        assertEquals("PENDENTE", apos1.get(0).get("status"));
        assertEquals(1, ((Number) apos1.get(0).get("tentativas")).intValue());

        assertEquals(1, outbox.processPending());
        List<Map<String, Object>> apos2 = outbox.listarMensagens(null, os.getIdOrdemServico(), 10);
        Map<String, Object> falhaRow = apos2.get(0);
        assertEquals("FALHA", falhaRow.get("status"));
        assertEquals(2, ((Number) falhaRow.get("tentativas")).intValue());
        assertTrue(falhaRow.get("ultimoErro").toString().contains("offline"));

        // 2) Telefone inválido no cadastro não impede marcar como PRONTO e registra FALHA imediata
        Cliente clienteInvalido = criarCliente("Joao SemDDD", "(28) 99123-0003");
        OrdemServico osInvalida = criarOs(clienteInvalido.getIdCliente(), "Leitor travado");
        db.update("UPDATE cliente SET telefone='123' WHERE id_cliente=?", clienteInvalido.getIdCliente());
        String versaoOsInv = tecnicoService.buscar(osInvalida.getIdOrdemServico()).get("versao").toString();
        tecnicoService.pronto(osInvalida.getIdOrdemServico(), versaoOsInv, tecnico);
        assertEquals("PRONTO", ordens.findById(osInvalida.getIdOrdemServico()).get().getStatus());
        List<Map<String, Object>> falhaTel = outbox.listarMensagens(null, osInvalida.getIdOrdemServico(), 10);
        assertEquals("FALHA", falhaTel.get(0).get("status"));
        assertTrue(falhaTel.get(0).get("ultimoErro").toString().contains("Telefone"));

        // Corrige telefone no cadastro e recupera serviço -> reenvio manual via API deve enviar e bloquear duplicata depois
        db.update("UPDATE cliente SET telefone='(28) 99123-0099' WHERE id_cliente=?", clienteInvalido.getIdCliente());
        MOCK_MODE.set(MockMode.SENT);

        Long idFalha = ((Number) falhaRow.get("id")).longValue();
        mockMvc.perform(post("/api/whatsapp/mensagens/" + idFalha + "/tentar-novamente")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ENVIADO"));

        // Reenviar item já ENVIADO precisa ser bloqueado (evitar duplicidade)
        mockMvc.perform(post("/api/whatsapp/mensagens/" + idFalha + "/tentar-novamente")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("duplicidade")));

        Long idFalhaTel = ((Number) falhaTel.get(0).get("id")).longValue();
        mockMvc.perform(post("/api/whatsapp/mensagens/" + idFalhaTel + "/tentar-novamente")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ENVIADO"))
                .andExpect(jsonPath("$.destinatario").value("5528991230099"));
    }

    @Test
    void deveMarcarEstadoIncertoESoReenviarPorAcaoManual() throws Exception {
        UsuarioSistema tecnico = garantirUsuario("TECNICO");
        UsuarioSistema admin = garantirUsuario("ADMINISTRADOR");
        String adminToken = tokenService.issueToken(admin);

        Cliente cliente = criarCliente("Paulo Henrique", "(28) 99123-0004");
        OrdemServico os = criarOs(cliente.getIdCliente(), "Botão com mau contato");
        MOCK_MODE.set(MockMode.UNCERTAIN_504);

        String versao = tecnicoService.buscar(os.getIdOrdemServico()).get("versao").toString();
        tecnicoService.pronto(os.getIdOrdemServico(), versao, tecnico);

        assertEquals(1, outbox.processPending());
        List<Map<String, Object>> msgs = outbox.listarMensagens(null, os.getIdOrdemServico(), 10);
        assertEquals("INCERTO", msgs.get(0).get("status"));

        // Nova execução automática NÃO deve reenviar mensagem em INCERTO
        RECEIVED_LOCAL_BODIES.clear();
        assertEquals(0, outbox.processPending());
        assertTrue(RECEIVED_LOCAL_BODIES.isEmpty());

        // Reenvio manual autorizado envia com forceRetry=true
        MOCK_MODE.set(MockMode.SENT);
        Long idIncerto = ((Number) msgs.get(0).get("id")).longValue();
        mockMvc.perform(post("/api/whatsapp/mensagens/" + idIncerto + "/tentar-novamente")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ENVIADO"));

        JsonNode body = json.readTree(RECEIVED_LOCAL_BODIES.get(0));
        assertTrue(body.path("forceRetry").asBoolean(false));
    }

    @Test
    void deveEnviarViaEstruturaOficialMetaCloudApiQuandoConfigurada() throws Exception {
        UsuarioSistema tecnico = garantirUsuario("TECNICO");
        Cliente cliente = criarCliente("Fernanda Lima", "(28) 99123-0005");
        OrdemServico os = criarOs(cliente.getIdCliente(), "Superaquecimento");

        MetaCloudWhatsAppSender cloudSender = new MetaCloudWhatsAppSender(
                json,
                "meta-test-token",
                "99887766",
                "v21.0",
                "http://127.0.0.1:" + MOCK_PORT,
                "acao_games_orcamento",
                "acao_games_aparelho_pronto",
                "pt_BR"
        );
        WhatsAppOutbox cloudOutbox = new WhatsAppOutbox(
                db, json, renderer, localSender, cloudSender, ordens, true, "cloud_api", 3
        );

        Map<String, Object> statusCloud = cloudOutbox.statusGeral();
        assertEquals("CLOUD_API", statusCloud.get("provider"));

        String versao = tecnicoService.buscar(os.getIdOrdemServico()).get("versao").toString();
        TecnicoOrcamentoRequest req = new TecnicoOrcamentoRequest();
        req.setVersao(versao);
        req.setDiagnostico("Pasta térmica seca");
        req.setServicoRealizado("Troca de pasta e limpeza");
        req.setValorServico(new BigDecimal("180.00"));
        tecnicoService.orcamento(os.getIdOrdemServico(), req, tecnico);
        // Altera OS para PRONTO para ter ambos os modelos na fila
        db.update("DELETE FROM whatsapp_outbox");
        cloudOutbox.register(ordens.findById(os.getIdOrdemServico()).get());
        String versaoPronto = tecnicoService.buscar(os.getIdOrdemServico()).get("versao").toString();
        tecnicoService.pronto(os.getIdOrdemServico(), versaoPronto, tecnico);
        cloudOutbox.register(ordens.findById(os.getIdOrdemServico()).get());

        int enviadas = cloudOutbox.processPending();
        assertEquals(2, enviadas);
        assertEquals("Bearer meta-test-token", LAST_META_AUTH.get());
        assertEquals(2, RECEIVED_META_BODIES.size());

        JsonNode orcMeta = json.readTree(RECEIVED_META_BODIES.get(0));
        assertEquals("whatsapp", orcMeta.path("messaging_product").asText());
        assertEquals("5528991230005", orcMeta.path("to").asText());
        assertEquals("acao_games_orcamento", orcMeta.path("template").path("name").asText());
        assertEquals("pt_BR", orcMeta.path("template").path("language").path("code").asText());
        assertEquals(5, orcMeta.path("template").path("components").get(0).path("parameters").size());

        JsonNode prontoMeta = json.readTree(RECEIVED_META_BODIES.get(1));
        assertEquals("acao_games_aparelho_pronto", prontoMeta.path("template").path("name").asText());
        assertEquals(3, prontoMeta.path("template").path("components").get(0).path("parameters").size());

        List<Map<String, Object>> rows = cloudOutbox.listarMensagens(null, os.getIdOrdemServico(), 10);
        for (Map<String, Object> row : rows) {
            assertEquals("ENVIADO", row.get("status"));
            assertEquals("CLOUD_API", row.get("provider"));
            assertTrue(row.get("externalMessageId").toString().startsWith("wamid.meta."));
        }
    }

    @Test
    void devePreservarPermissoesDoTecnicoNoWhatsAppENaEntrega() throws Exception {
        UsuarioSistema tecnico = garantirUsuario("TECNICO");
        UsuarioSistema admin = garantirUsuario("ADMINISTRADOR");
        String tecnicoToken = tokenService.issueToken(tecnico);
        String adminToken = tokenService.issueToken(admin);

        Cliente cliente = criarCliente("Rafael Souza", "(28) 99123-0006");
        OrdemServico os = criarOs(cliente.getIdCliente(), "Sem som");
        String versao = tecnicoService.buscar(os.getIdOrdemServico()).get("versao").toString();
        tecnicoService.pronto(os.getIdOrdemServico(), versao, tecnico);

        // Técnico não acessa painel geral de WhatsApp nem registra saída/pagamento
        mockMvc.perform(get("/api/whatsapp/status").header("Authorization", "Bearer " + tecnicoToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/whatsapp/mensagens").header("Authorization", "Bearer " + tecnicoToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/ordens-servico/" + os.getIdOrdemServico() + "/saida")
                        .header("Authorization", "Bearer " + tecnicoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"formaPagamento\":\"PIX\",\"valor\":100.00}"))
                .andExpect(status().isForbidden());

        // Técnico consulta apenas o resumo sem PII (sem telefone nem preview com dados do cliente)
        mockMvc.perform(get("/api/tecnico/ordens-servico/" + os.getIdOrdemServico() + "/whatsapp")
                        .header("Authorization", "Bearer " + tecnicoToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].tipoEvento").value("PRONTO"))
                .andExpect(jsonPath("$[0].status").value("PENDENTE"))
                .andExpect(jsonPath("$[0]", not(hasKey("destinatario"))))
                .andExpect(jsonPath("$[0]", not(hasKey("mensagemPreview"))));

        // Atendimento / Administrador acessa status e mensagens completos
        mockMvc.perform(get("/api/whatsapp/status").header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true))
                .andExpect(jsonPath("$.provider").value("LOCAL_WEB"))
                .andExpect(jsonPath("$.providerStatus.connected").value(true));

        mockMvc.perform(get("/api/whatsapp/mensagens?osId=" + os.getIdOrdemServico())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].destinatario").value("5528991230006"))
                .andExpect(jsonPath("$[0].clienteNome").value("Rafael Souza"));
    }

    @Test
    void deveEnviarOrcamentoAutomaticoApenasQuandoNotificarClienteForTrueViaApi() throws Exception {
        UsuarioSistema tecnico = garantirUsuario("TECNICO");
        UsuarioSistema admin = garantirUsuario("ADMINISTRADOR");
        String tecnicoToken = tokenService.issueToken(tecnico);
        String adminToken = tokenService.issueToken(admin);

        Cliente cliente = criarCliente("Lucas Mendes", "(28) 99123-0007");
        OrdemServico os = criarOs(cliente.getIdCliente(), "Botão L2 frouxo");
        String versao1 = tecnicoService.buscar(os.getIdOrdemServico()).get("versao").toString();

        // 1) Técnico: "Salvar orçamento" (notificarCliente=false) não envia WhatsApp
        mockMvc.perform(post("/api/tecnico/ordens-servico/" + os.getIdOrdemServico() + "/orcamento")
                        .header("Authorization", "Bearer " + tecnicoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format(
                                "{\"versao\":\"%s\",\"diagnostico\":\"Mola desgastada\",\"servicoRealizado\":\"Troca da mola do gatilho\",\"valorServico\":90.00,\"notificarCliente\":false}",
                                versao1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("AGUARDANDO_APROVACAO"));
        assertTrue(outbox.listarMensagens(null, os.getIdOrdemServico(), 10).isEmpty());

        // 2) Atendimento: PUT /api/ordens-servico/{id} sem notificarCliente=true também não envia
        mockMvc.perform(put("/api/ordens-servico/" + os.getIdOrdemServico())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format(
                                "{\"idCliente\":%d,\"idEquipamento\":%d,\"problemaRelatado\":\"Botão L2 frouxo\",\"diagnostico\":\"Mola desgastada\",\"servicoRealizado\":\"Troca da mola do gatilho\",\"valorServico\":95.00,\"status\":\"AGUARDANDO_APROVACAO\",\"notificarCliente\":false}",
                                cliente.getIdCliente(), os.getEquipamento().getIdEquipamento())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("AGUARDANDO_APROVACAO"));
        assertTrue(outbox.listarMensagens(null, os.getIdOrdemServico(), 10).isEmpty());

        // 3) Técnico: "Salvar e avisar cliente" (notificarCliente=true) enfileira ORCAMENTO
        String versao2 = tecnicoService.buscar(os.getIdOrdemServico()).get("versao").toString();
        mockMvc.perform(post("/api/tecnico/ordens-servico/" + os.getIdOrdemServico() + "/orcamento")
                        .header("Authorization", "Bearer " + tecnicoToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format(
                                "{\"versao\":\"%s\",\"diagnostico\":\"Mola desgastada\",\"servicoRealizado\":\"Troca da mola do gatilho\",\"valorServico\":95.00,\"notificarCliente\":true}",
                                versao2)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("AGUARDANDO_APROVACAO"));

        List<Map<String, Object>> msgs = outbox.listarMensagens(null, os.getIdOrdemServico(), 10);
        assertEquals(1, msgs.size());
        assertEquals("ORCAMENTO", msgs.get(0).get("tipoEvento"));

        // Histórico da área técnica diferencia orçamento salvo sem aviso vs salvo e avisado ao cliente
        mockMvc.perform(get("/api/tecnico/ordens-servico/" + os.getIdOrdemServico() + "/historico")
                        .header("Authorization", "Bearer " + tecnicoToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].tipo").value("ORCAMENTO_REGISTRADO"))
                .andExpect(jsonPath("$[0].notificarCliente").value(true))
                .andExpect(jsonPath("$[1].tipo").value("ORCAMENTO_REGISTRADO"))
                .andExpect(jsonPath("$[1].notificarCliente").value(false));

        // 4) Atendimento: PUT /api/ordens-servico/{id} com notificarCliente=true e novo valor enfileira ORCAMENTO
        mockMvc.perform(put("/api/ordens-servico/" + os.getIdOrdemServico())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(String.format(
                                "{\"idCliente\":%d,\"idEquipamento\":%d,\"problemaRelatado\":\"Botão L2 frouxo\",\"diagnostico\":\"Mola desgastada\",\"servicoRealizado\":\"Troca da mola do gatilho\",\"valorServico\":110.00,\"status\":\"AGUARDANDO_APROVACAO\",\"notificarCliente\":true}",
                                cliente.getIdCliente(), os.getEquipamento().getIdEquipamento())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("AGUARDANDO_APROVACAO"));
        assertEquals(2, outbox.listarMensagens(null, os.getIdOrdemServico(), 10).size());
    }

    private Cliente criarCliente(String nome, String telefone) {
        ClienteRequest request = new ClienteRequest();
        request.setNome(nome);
        request.setTelefone(telefone);
        request.setObservacoes("Cliente teste WhatsApp");
        return clienteService.criar(request);
    }

    private OrdemServico criarOs(Long idCliente, String problema) {
        Long idEquipamento = db.queryForObject("SELECT id_equipamento FROM equipamento ORDER BY id_equipamento LIMIT 1", Long.class);
        OrdemServicoRequest request = new OrdemServicoRequest();
        request.setIdCliente(idCliente);
        request.setIdEquipamento(idEquipamento);
        request.setProblemaRelatado(problema);
        request.setStatus("EM_ANALISE");
        return ordemServicoService.criar(request);
    }

    private UsuarioSistema garantirUsuario(String perfil) {
        List<Long> ids = db.queryForList(
                "SELECT id_usuario FROM usuario_sistema WHERE perfil = ? AND ativo = 1 ORDER BY id_usuario LIMIT 1",
                Long.class,
                perfil
        );
        if (!ids.isEmpty()) {
            return usuarios.findById(ids.get(0)).get();
        }
        String login = "teste_" + perfil.toLowerCase() + "_" + SEQUENCE.incrementAndGet();
        db.update(
                "INSERT INTO usuario_sistema(nome, login, senha, perfil, ativo) VALUES(?,?,?,?,1)",
                "Usuario " + perfil,
                login,
                "$2a$10$7EqJtq98hPqEX7fNZaFWoO",
                perfil
        );
        return usuarios.findByLogin(login).get();
    }

    private static String readUtf8(InputStream stream) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[1024];
        int n;
        while ((n = stream.read(buffer)) != -1) {
            out.write(buffer, 0, n);
        }
        return new String(out.toByteArray(), StandardCharsets.UTF_8);
    }

    private static void writeJson(HttpExchange exchange, int status, String payload) throws IOException {
        byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=UTF-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream out = exchange.getResponseBody()) {
            out.write(bytes);
        }
    }
}
