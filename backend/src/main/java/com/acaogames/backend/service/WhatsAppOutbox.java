package com.acaogames.backend.service;

import com.acaogames.backend.exception.BadRequestException;
import com.acaogames.backend.exception.ResourceNotFoundException;
import com.acaogames.backend.model.OrdemServico;
import com.acaogames.backend.repository.OrdemServicoRepository;
import com.acaogames.backend.service.whatsapp.LocalWhatsAppWebSender;
import com.acaogames.backend.service.whatsapp.MetaCloudWhatsAppSender;
import com.acaogames.backend.service.whatsapp.WhatsAppDispatchRequest;
import com.acaogames.backend.service.whatsapp.WhatsAppPhoneFormatter;
import com.acaogames.backend.service.whatsapp.WhatsAppProviderStatus;
import com.acaogames.backend.service.whatsapp.WhatsAppSendResult;
import com.acaogames.backend.service.whatsapp.WhatsAppSender;
import com.acaogames.backend.service.whatsapp.WhatsAppTemplateRenderer;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@EnableScheduling
@Order(110)
public class WhatsAppOutbox implements CommandLineRunner {

    private static final long EXPIRATION_MS = 86400000L;

    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final WhatsAppTemplateRenderer renderer;
    private final LocalWhatsAppWebSender localSender;
    private final MetaCloudWhatsAppSender cloudSender;
    private final OrdemServicoRepository ordens;
    private final boolean enabled;
    private final String provider;
    private final int maxAttempts;
    private final ReentrantLock dispatchLock = new ReentrantLock();
    private final ReentrantLock startLock = new ReentrantLock();
    private volatile long lastStartTriggerMs = 0L;

    public WhatsAppOutbox(
            JdbcTemplate db,
            ObjectMapper json,
            WhatsAppTemplateRenderer renderer,
            LocalWhatsAppWebSender localSender,
            MetaCloudWhatsAppSender cloudSender,
            OrdemServicoRepository ordens,
            @Value("${WHATSAPP_ENABLED:false}") boolean enabled,
            @Value("${WHATSAPP_PROVIDER:local_web}") String provider,
            @Value("${WHATSAPP_MAX_ATTEMPTS:3}") int maxAttempts
    ) {
        this.db = db;
        this.json = json;
        this.renderer = renderer;
        this.localSender = localSender;
        this.cloudSender = cloudSender;
        this.ordens = ordens;
        this.enabled = enabled;
        this.provider = provider == null ? "local_web" : provider.trim().toLowerCase();
        this.maxAttempts = Math.max(1, maxAttempts);
    }

    @Override
    public void run(String... args) {
        ensureSchema();
        long now = System.currentTimeMillis();
        db.update(
                "UPDATE whatsapp_outbox SET status='INCERTO', "
                        + "ultimo_erro='Envio interrompido durante reinício do servidor. Confira o WhatsApp antes de reenviar.', "
                        + "atualizado_em=? WHERE status='PROCESSANDO'",
                now
        );
    }

    public Map<String, Object> register(OrdemServico os) {
        return register(os, null);
    }

    public Map<String, Object> register(OrdemServico os, String customMessage) {
        if (!enabled || os == null || os.getCliente() == null || os.getEquipamento() == null) {
            return null;
        }

        String type = "AGUARDANDO_APROVACAO".equals(os.getStatus())
                ? "ORCAMENTO"
                : "PRONTO".equals(os.getStatus()) ? "PRONTO" : null;
        if (type == null) {
            return null;
        }

        if ("ORCAMENTO".equals(type) && (
                os.getValorServico() == null
                        || isBlank(os.getDiagnostico())
                        || isBlank(os.getServicoRealizado())
        )) {
            return null;
        }

        try {
            ensureSchema();
            String rawPhone = safeTrim(os.getCliente().getTelefone());
            Optional<String> normalizedPhone = WhatsAppPhoneFormatter.normalizeBrazilianPhone(rawPhone);
            String targetPhone = normalizedPhone.orElse(rawPhone);
            String equipmentLabel = WhatsAppTemplateRenderer.formatEquipamento(os.getEquipamento());

            Map<String, Object> dedup = new LinkedHashMap<String, Object>();
            dedup.put("type", type);
            dedup.put("os", os.getIdOrdemServico());
            dedup.put("cliente", safeTrim(os.getCliente().getNome()));
            dedup.put("phone", targetPhone);
            dedup.put("equipamento", equipmentLabel);

            Map<String, Object> payload = new LinkedHashMap<String, Object>(dedup);
            if ("ORCAMENTO".equals(type)) {
                String valorVista = os.getValorServico().setScale(2, RoundingMode.HALF_UP).toPlainString().replace('.', ',');
                java.math.BigDecimal prazoBd = os.getValorServicoPrazo() != null ? os.getValorServicoPrazo() : os.getValorServico();
                String valorPrazo = prazoBd.setScale(2, RoundingMode.HALF_UP).toPlainString().replace('.', ',');
                int parcelas = (os.getParcelasPrazo() != null && os.getParcelasPrazo() > 0) ? os.getParcelasPrazo() : 5;

                dedup.put("diagnostico", safeTrim(os.getDiagnostico()));
                dedup.put("servico", safeTrim(os.getServicoRealizado()));
                dedup.put("valor", valorVista);
                dedup.put("valor_vista", valorVista);
                dedup.put("valor_prazo", valorPrazo);
                dedup.put("parcelas", String.valueOf(parcelas));
                dedup.put("observacoes", safeTrim(os.getObservacoes()));

                payload.put("diagnostico", safeTrim(os.getDiagnostico()));
                payload.put("servico", safeTrim(os.getServicoRealizado()));
                payload.put("valor", valorVista);
                payload.put("valor_vista", valorVista);
                payload.put("valor_prazo", valorPrazo);
                payload.put("parcelas", String.valueOf(parcelas));
                payload.put("observacoes", safeTrim(os.getObservacoes()));

                String cleanedCustom = safeTrim(customMessage);
                if (!cleanedCustom.isEmpty()) {
                    dedup.put("mensagemPersonalizada", cleanedCustom);
                    payload.put("mensagemPersonalizada", cleanedCustom);
                }
            } else {
                payload.put("diagnostico", "");
                payload.put("servico", "");
                payload.put("valor", "");
                payload.put("valor_vista", "");
                payload.put("valor_prazo", "");
                payload.put("parcelas", "");
                payload.put("observacoes", "");
            }

            String key = Base64.getUrlEncoder().withoutPadding().encodeToString(
                    MessageDigest.getInstance("SHA-256").digest(json.writeValueAsBytes(dedup))
            );
            payload.put("key", key);

            String preview = renderer.render(payload);
            String initialStatus = normalizedPhone.isPresent() ? "PENDENTE" : "FALHA";
            String initialError = normalizedPhone.isPresent()
                    ? null
                    : "Telefone do cliente inválido para WhatsApp. Atualize o cadastro (DDD + número) e tente novamente.";
            long now = System.currentTimeMillis();

            db.update(
                    "INSERT OR IGNORE INTO whatsapp_outbox("
                            + "event_key, payload, status, tentativas, criado, "
                            + "id_ordem_servico, tipo_evento, cliente_nome, destinatario, "
                            + "mensagem_preview, provider, ultimo_erro, atualizado_em"
                            + ") VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    key,
                    json.writeValueAsString(payload),
                    initialStatus,
                    0,
                    now,
                    os.getIdOrdemServico(),
                    type,
                    safeTrim(os.getCliente().getNome()),
                    targetPhone,
                    preview,
                    activeSender().providerCode(),
                    initialError,
                    now
            );

            // Não processa síncrono no register para respeitar desacoplamento do outbox
            List<Map<String, Object>> latest = db.queryForList(
                    "SELECT id, status, ultimo_erro AS ultimoErro, tipo_evento AS tipoEvento, destinatario FROM whatsapp_outbox WHERE event_key=?",
                    key
            );
            return latest.isEmpty() ? null : latest.get(0);
        } catch (Exception ex) {
            System.err.println("Aviso: nao foi possivel enfileirar notificacao WhatsApp para OS #"
                    + os.getIdOrdemServico() + ": " + ex.getMessage());
            return null;
        }
    }

    @Scheduled(fixedDelay = 10000, initialDelay = 15000)
    public void forward() {
        if (!enabled) {
            return;
        }
        processPending();
    }

    public int processPending() {
        if (!enabled) {
            return 0;
        }

        if (!dispatchLock.tryLock()) {
            return 0;
        }

        int processed = 0;
        try {
            ensureSchema();
            long now = System.currentTimeMillis();
            db.update(
                    "UPDATE whatsapp_outbox SET status='FALHA', "
                            + "ultimo_erro='Tempo limite de 24 horas na fila expirado. Clique em Tentar novamente se desejar reenviar.', "
                            + "atualizado_em=? "
                            + "WHERE status='PENDENTE' AND criado<?",
                    now,
                    now - EXPIRATION_MS
            );

            List<Map<String, Object>> pendingRows = db.queryForList(
                    "SELECT id, event_key, payload, tentativas, force_retry "
                            + "FROM whatsapp_outbox WHERE status='PENDENTE' AND tentativas<? ORDER BY id LIMIT 10",
                    maxAttempts
            );

            WhatsAppSender sender = activeSender();
            for (Map<String, Object> row : pendingRows) {
                long id = ((Number) row.get("id")).longValue();
                long attemptTime = System.currentTimeMillis();
                int claimed = db.update(
                        "UPDATE whatsapp_outbox SET status='PROCESSANDO', ultima_tentativa=?, atualizado_em=? "
                                + "WHERE id=? AND status='PENDENTE'",
                        attemptTime,
                        attemptTime,
                        id
                );
                if (claimed == 0) {
                    continue;
                }

                processed++;
                dispatchClaimedRow(id, row, sender);
            }
            return processed;
        } catch (Exception ex) {
            System.err.println("Fila WhatsApp indisponivel; verificar configuracao local: " + ex.getMessage());
            return processed;
        } finally {
            dispatchLock.unlock();
        }
    }

    public Map<String, Object> retentar(Long id) {
        ensureSchema();
        List<Map<String, Object>> rows = db.queryForList(
                "SELECT id, id_ordem_servico, status, payload, destinatario, cliente_nome FROM whatsapp_outbox WHERE id=?",
                id
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Notificação WhatsApp não encontrada.");
        }

        Map<String, Object> row = rows.get(0);
        String currentStatus = safeTrim(asString(row.get("status")));
        if ("ENVIADO".equals(currentStatus)) {
            throw new BadRequestException("Esta mensagem já foi enviada e não pode ser reenviada para evitar duplicidade.");
        }
        if ("PROCESSANDO".equals(currentStatus)) {
            throw new BadRequestException("Esta mensagem já está em processamento.");
        }

        String payloadRaw = asString(row.get("payload"));
        Map<String, Object> payload = parsePayload(payloadRaw);
        Long osId = row.get("id_ordem_servico") instanceof Number
                ? ((Number) row.get("id_ordem_servico")).longValue()
                : null;

        String clienteNome = safeTrim(asString(row.get("cliente_nome")));
        String destinatario = safeTrim(asString(row.get("destinatario")));
        if (osId != null) {
            Optional<OrdemServico> maybeOs = ordens.findById(osId);
            if (maybeOs.isPresent()) {
                OrdemServico os = maybeOs.get();
                if (os.getCliente() != null) {
                    clienteNome = safeTrim(os.getCliente().getNome());
                    String rawPhone = safeTrim(os.getCliente().getTelefone());
                    destinatario = WhatsAppPhoneFormatter.normalizeBrazilianPhone(rawPhone).orElse(rawPhone);
                    payload.put("cliente", clienteNome);
                    payload.put("phone", destinatario);
                }
            }
        }

        String preview = payload.isEmpty() ? "" : safeRender(payload);
        boolean wasUncertainOrBlocked = "INCERTO".equals(currentStatus) || "BLOQUEADO".equals(currentStatus);
        long now = System.currentTimeMillis();

        try {
            db.update(
                    "UPDATE whatsapp_outbox SET status='PENDENTE', tentativas=0, ultimo_erro=NULL, "
                            + "criado=?, atualizado_em=?, cliente_nome=?, destinatario=?, payload=?, mensagem_preview=?, force_retry=? "
                            + "WHERE id=?",
                    now,
                    now,
                    clienteNome,
                    destinatario,
                    json.writeValueAsString(payload),
                    preview,
                    wasUncertainOrBlocked ? 1 : 0,
                    id
            );
        } catch (Exception ex) {
            throw new IllegalStateException("Não foi possível preparar o reenvio da mensagem.", ex);
        }

        if (enabled) {
            processPending();
        }

        return buscarMensagem(id);
    }

    public List<Map<String, Object>> listarMensagens(String status, Long ordemServicoId, int limit) {
        ensureSchema();
        StringBuilder sql = new StringBuilder(
                "SELECT id, id_ordem_servico AS idOrdemServico, tipo_evento AS tipoEvento, "
                        + "cliente_nome AS clienteNome, destinatario, mensagem_preview AS mensagemPreview, "
                        + "status, tentativas, ultimo_erro AS ultimoErro, provider, "
                        + "external_message_id AS externalMessageId, criado, "
                        + "ultima_tentativa AS ultimaTentativa, enviado_em AS enviadoEm, "
                        + "atualizado_em AS atualizadoEm "
                        + "FROM whatsapp_outbox WHERE 1=1 "
        );
        List<Object> params = new ArrayList<Object>();
        if (!isBlank(status)) {
            sql.append("AND status=? ");
            params.add(status.trim().toUpperCase());
        }
        if (ordemServicoId != null) {
            sql.append("AND id_ordem_servico=? ");
            params.add(ordemServicoId);
        }
        sql.append("ORDER BY id DESC LIMIT ?");
        params.add(Math.max(1, Math.min(limit, 200)));
        return db.queryForList(sql.toString(), params.toArray());
    }

    public List<Map<String, Object>> listarResumoTecnicoPorOs(Long ordemServicoId) {
        ensureSchema();
        return db.queryForList(
                "SELECT id, tipo_evento AS tipoEvento, status, ultimo_erro AS ultimoErro, "
                        + "enviado_em AS enviadoEm, atualizado_em AS atualizadoEm "
                        + "FROM whatsapp_outbox WHERE id_ordem_servico=? ORDER BY id DESC LIMIT 10",
                ordemServicoId
        );
    }

    public Map<String, Object> buscarMensagem(Long id) {
        ensureSchema();
        List<Map<String, Object>> rows = db.queryForList(
                "SELECT id, id_ordem_servico AS idOrdemServico, tipo_evento AS tipoEvento, "
                        + "cliente_nome AS clienteNome, destinatario, mensagem_preview AS mensagemPreview, "
                        + "status, tentativas, ultimo_erro AS ultimoErro, provider, "
                        + "external_message_id AS externalMessageId, criado, "
                        + "ultima_tentativa AS ultimaTentativa, enviado_em AS enviadoEm, "
                        + "atualizado_em AS atualizadoEm "
                        + "FROM whatsapp_outbox WHERE id=?",
                id
        );
        if (rows.isEmpty()) {
            throw new ResourceNotFoundException("Notificação WhatsApp não encontrada.");
        }
        return rows.get(0);
    }

    public Map<String, Object> statusGeral() {
        ensureSchema();
        WhatsAppSender sender = activeSender();
        WhatsAppProviderStatus providerStatus = enabled
                ? sender.status()
                : new WhatsAppProviderStatus(
                        sender.providerCode(), false, false, false, true, false, false, false, false, null,
                        "Integração WhatsApp desativada (WHATSAPP_ENABLED=false)."
                );

        Map<String, Long> contagem = new LinkedHashMap<String, Long>();
        contagem.put("PENDENTE", 0L);
        contagem.put("PROCESSANDO", 0L);
        contagem.put("ENVIADO", 0L);
        contagem.put("FALHA", 0L);
        contagem.put("INCERTO", 0L);
        contagem.put("SIMULADO", 0L);

        List<Map<String, Object>> groups = db.queryForList(
                "SELECT status, COUNT(*) AS total FROM whatsapp_outbox GROUP BY status"
        );
        for (Map<String, Object> row : groups) {
            String key = asString(row.get("status"));
            long count = row.get("total") instanceof Number ? ((Number) row.get("total")).longValue() : 0L;
            contagem.put(key, Long.valueOf(count));
        }

        Map<String, Object> result = new LinkedHashMap<String, Object>();
        result.put("enabled", Boolean.valueOf(enabled));
        result.put("provider", sender.providerCode());
        result.put("maxAttempts", Integer.valueOf(maxAttempts));
        result.put("providerStatus", providerStatus);
        result.put("summary", contagem);
        result.put("templates", renderer.templates());
        return result;
    }

    public Map<String, Object> iniciarServicoLocal() {
        ensureSchema();
        if (!enabled) {
            throw new BadRequestException("A integração WhatsApp está desativada (WHATSAPP_ENABLED=false no .env).");
        }
        if (activeSender() != localSender) {
            throw new BadRequestException("O início manual só se aplica ao serviço local de WhatsApp Web.");
        }

        WhatsAppProviderStatus current = localSender.status();
        if (current.isReachable() && current.isReady()) {
            Map<String, Object> resp = new LinkedHashMap<String, Object>();
            resp.put("started", Boolean.FALSE);
            resp.put("alreadyRunning", Boolean.TRUE);
            resp.put("message", "O serviço local de WhatsApp já está em funcionamento.");
            resp.put("status", statusGeral());
            return resp;
        }
        if (current.isReachable() && current.isQrPending()) {
            Map<String, Object> resp = new LinkedHashMap<String, Object>();
            resp.put("started", Boolean.FALSE);
            resp.put("alreadyRunning", Boolean.TRUE);
            resp.put("message", "O serviço já está aberto aguardando a leitura do QR Code na janela 'WhatsApp Acao Games'.");
            resp.put("status", statusGeral());
            return resp;
        }

        startLock.lock();
        try {
            long now = System.currentTimeMillis();
            if (now - lastStartTriggerMs < 5000L) {
                Map<String, Object> resp = new LinkedHashMap<String, Object>();
                resp.put("started", Boolean.FALSE);
                resp.put("alreadyRunning", Boolean.TRUE);
                resp.put("message", "Inicialização já solicitada há instantes. Aguarde alguns segundos pela conexão.");
                resp.put("status", statusGeral());
                return resp;
            }

            String osName = System.getProperty("os.name", "").toLowerCase();
            if (!osName.contains("win")) {
                throw new BadRequestException("Início automático via PowerShell suportado apenas em Windows.");
            }

            Path scriptPath = resolveLocalStartScript();
            if (scriptPath == null) {
                throw new IllegalStateException("Script scripts/start-whatsapp.ps1 não encontrado no computador servidor.");
            }
            Path projectRoot = scriptPath.getParent().getParent();
            Path envFile = projectRoot.resolve("whatsapp-service").resolve(".env");
            if (!Files.isRegularFile(envFile)) {
                throw new BadRequestException("Arquivo whatsapp-service/.env não encontrado. Configure antes de iniciar.");
            }

            ProcessBuilder pb = new ProcessBuilder(
                    "powershell.exe",
                    "-NoProfile",
                    "-ExecutionPolicy", "Bypass",
                    "-Command",
                    "Start-Process -FilePath 'powershell.exe' "
                            + "-ArgumentList @('-NoExit','-ExecutionPolicy','Bypass','-File',$env:WA_SCRIPT_PATH) "
                            + "-WorkingDirectory $env:WA_WORK_DIR -WindowStyle Normal"
            );
            pb.directory(projectRoot.toFile());
            pb.environment().put("WA_SCRIPT_PATH", scriptPath.toAbsolutePath().toString());
            pb.environment().put("WA_WORK_DIR", projectRoot.toAbsolutePath().toString());
            pb.redirectErrorStream(true);

            Process launcher = pb.start();
            launcher.waitFor(5, TimeUnit.SECONDS);
            lastStartTriggerMs = System.currentTimeMillis();

            try {
                Thread.sleep(1500L);
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
            }

            Map<String, Object> resp = new LinkedHashMap<String, Object>();
            resp.put("started", Boolean.TRUE);
            resp.put("alreadyRunning", Boolean.FALSE);
            resp.put("message", "Serviço local de WhatsApp iniciado. Aguarde alguns segundos pela conexão (ou leia o QR Code na janela aberta).");
            resp.put("status", statusGeral());
            return resp;
        } catch (BadRequestException ex) {
            throw ex;
        } catch (IllegalStateException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalStateException("Não foi possível iniciar scripts/start-whatsapp.ps1: " + ex.getMessage(), ex);
        } finally {
            startLock.unlock();
        }
    }

    private Path resolveLocalStartScript() {
        Path cwd = Paths.get(System.getProperty("user.dir", ".")).toAbsolutePath().normalize();
        Path[] candidates = new Path[] {
                cwd.resolve("scripts").resolve("start-whatsapp.ps1").normalize(),
                cwd.resolve("..").resolve("scripts").resolve("start-whatsapp.ps1").normalize()
        };
        for (Path candidate : candidates) {
            if (Files.isRegularFile(candidate)) {
                return candidate;
            }
        }
        return null;
    }

    private void dispatchClaimedRow(long id, Map<String, Object> row, WhatsAppSender sender) {
        String eventKey = asString(row.get("event_key"));
        int currentAttempts = row.get("tentativas") instanceof Number ? ((Number) row.get("tentativas")).intValue() : 0;
        boolean forceRetry = row.get("force_retry") instanceof Number && ((Number) row.get("force_retry")).intValue() == 1;
        Map<String, Object> payload = parsePayload(asString(row.get("payload")));
        String type = asString(payload.get("type"));
        String rawPhone = asString(payload.get("phone"));

        Optional<String> normalizedPhone = WhatsAppPhoneFormatter.normalizeBrazilianPhone(rawPhone);
        if (!normalizedPhone.isPresent()) {
            long now = System.currentTimeMillis();
            db.update(
                    "UPDATE whatsapp_outbox SET status='FALHA', tentativas=?, provider=?, "
                            + "ultimo_erro=?, force_retry=0, atualizado_em=? WHERE id=?",
                    currentAttempts + 1,
                    sender.providerCode(),
                    "Telefone do cliente inválido para WhatsApp. Atualize o cadastro (DDD + número) e tente novamente.",
                    now,
                    id
            );
            return;
        }

        String rendered = safeRender(payload);
        WhatsAppDispatchRequest request = new WhatsAppDispatchRequest(
                id,
                eventKey,
                type,
                normalizedPhone.get(),
                rendered,
                payload,
                forceRetry
        );

        WhatsAppSendResult result = sender.send(request);
        long now = System.currentTimeMillis();

        switch (result.getOutcome()) {
            case SENT:
                db.update(
                        "UPDATE whatsapp_outbox SET status='ENVIADO', provider=?, external_message_id=?, "
                                + "mensagem_preview=?, ultimo_erro=NULL, force_retry=0, enviado_em=?, atualizado_em=? WHERE id=?",
                        sender.providerCode(),
                        result.getExternalMessageId(),
                        rendered,
                        now,
                        now,
                        id
                );
                break;
            case SIMULATED:
                db.update(
                        "UPDATE whatsapp_outbox SET status='SIMULADO', provider=?, mensagem_preview=?, "
                                + "ultimo_erro=NULL, force_retry=0, atualizado_em=? WHERE id=?",
                        sender.providerCode(),
                        rendered,
                        now,
                        id
                );
                break;
            case PERMANENT_FAILURE:
                db.update(
                        "UPDATE whatsapp_outbox SET status='FALHA', tentativas=?, provider=?, "
                                + "ultimo_erro=?, force_retry=0, atualizado_em=? WHERE id=?",
                        currentAttempts + 1,
                        sender.providerCode(),
                        truncateError(result.getErrorMessage()),
                        now,
                        id
                );
                break;
            case UNCERTAIN:
                db.update(
                        "UPDATE whatsapp_outbox SET status='INCERTO', tentativas=?, provider=?, "
                                + "ultimo_erro=?, force_retry=0, atualizado_em=? WHERE id=?",
                        currentAttempts + 1,
                        sender.providerCode(),
                        truncateError(result.getErrorMessage()),
                        now,
                        id
                );
                break;
            case RETRYABLE_FAILURE:
            default:
                int nextAttempts = currentAttempts + 1;
                String nextStatus = nextAttempts >= maxAttempts ? "FALHA" : "PENDENTE";
                db.update(
                        "UPDATE whatsapp_outbox SET status=?, tentativas=?, provider=?, "
                                + "ultimo_erro=?, force_retry=0, atualizado_em=? WHERE id=?",
                        nextStatus,
                        nextAttempts,
                        sender.providerCode(),
                        truncateError(result.getErrorMessage()),
                        now,
                        id
                );
                break;
        }
    }

    private WhatsAppSender activeSender() {
        if ("cloud_api".equals(provider) || "meta_cloud".equals(provider) || "oficial".equals(provider)) {
            return cloudSender;
        }
        return localSender;
    }

    private void ensureSchema() {
        db.execute(
                "CREATE TABLE IF NOT EXISTS whatsapp_outbox("
                        + "id INTEGER PRIMARY KEY, "
                        + "event_key TEXT UNIQUE NOT NULL, "
                        + "payload TEXT NOT NULL, "
                        + "status TEXT NOT NULL DEFAULT 'PENDENTE', "
                        + "tentativas INTEGER NOT NULL DEFAULT 0, "
                        + "criado INTEGER NOT NULL"
                        + ")"
        );
        addColumnIfMissing("id_ordem_servico", "ALTER TABLE whatsapp_outbox ADD COLUMN id_ordem_servico INTEGER");
        addColumnIfMissing("tipo_evento", "ALTER TABLE whatsapp_outbox ADD COLUMN tipo_evento TEXT");
        addColumnIfMissing("cliente_nome", "ALTER TABLE whatsapp_outbox ADD COLUMN cliente_nome TEXT");
        addColumnIfMissing("destinatario", "ALTER TABLE whatsapp_outbox ADD COLUMN destinatario TEXT");
        addColumnIfMissing("mensagem_preview", "ALTER TABLE whatsapp_outbox ADD COLUMN mensagem_preview TEXT");
        addColumnIfMissing("provider", "ALTER TABLE whatsapp_outbox ADD COLUMN provider TEXT");
        addColumnIfMissing("ultimo_erro", "ALTER TABLE whatsapp_outbox ADD COLUMN ultimo_erro TEXT");
        addColumnIfMissing("external_message_id", "ALTER TABLE whatsapp_outbox ADD COLUMN external_message_id TEXT");
        addColumnIfMissing("ultima_tentativa", "ALTER TABLE whatsapp_outbox ADD COLUMN ultima_tentativa INTEGER");
        addColumnIfMissing("enviado_em", "ALTER TABLE whatsapp_outbox ADD COLUMN enviado_em INTEGER");
        addColumnIfMissing("atualizado_em", "ALTER TABLE whatsapp_outbox ADD COLUMN atualizado_em INTEGER");
        addColumnIfMissing("force_retry", "ALTER TABLE whatsapp_outbox ADD COLUMN force_retry INTEGER NOT NULL DEFAULT 0");
        db.execute("CREATE INDEX IF NOT EXISTS idx_whatsapp_outbox_os ON whatsapp_outbox(id_ordem_servico, id DESC)");
        db.execute("CREATE INDEX IF NOT EXISTS idx_whatsapp_outbox_status ON whatsapp_outbox(status, id DESC)");
    }

    private void addColumnIfMissing(String columnName, String alterSql) {
        List<Map<String, Object>> cols = db.queryForList("PRAGMA table_info(whatsapp_outbox)");
        for (Map<String, Object> col : cols) {
            Object name = col.get("name");
            if (name != null && columnName.equalsIgnoreCase(name.toString())) {
                return;
            }
        }
        db.execute(alterSql);
    }

    private Map<String, Object> parsePayload(String raw) {
        if (isBlank(raw)) {
            return new LinkedHashMap<String, Object>();
        }
        try {
            return json.readValue(raw, new TypeReference<LinkedHashMap<String, Object>>() {
            });
        } catch (Exception ex) {
            return new LinkedHashMap<String, Object>();
        }
    }

    private String safeRender(Map<String, Object> payload) {
        try {
            return renderer.render(payload);
        } catch (Exception ex) {
            return "";
        }
    }

    private static String truncateError(String error) {
        String text = safeTrim(error);
        if (text.length() <= 500) {
            return text.isEmpty() ? null : text;
        }
        return text.substring(0, 497) + "...";
    }

    private static String asString(Object value) {
        return value == null ? "" : value.toString();
    }

    private static String safeTrim(String value) {
        return value == null ? "" : value.trim();
    }

    private static boolean isBlank(String value) {
        return value == null || value.trim().isEmpty();
    }
}
