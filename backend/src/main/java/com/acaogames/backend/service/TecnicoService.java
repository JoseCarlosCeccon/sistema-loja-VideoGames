package com.acaogames.backend.service;

import com.acaogames.backend.dto.TecnicoOrcamentoRequest;
import com.acaogames.backend.exception.*;
import com.acaogames.backend.model.*;
import com.acaogames.backend.repository.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.security.MessageDigest;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TecnicoService {
    @org.springframework.beans.factory.annotation.Autowired private WhatsAppOutbox whatsAppOutbox;
    private final OrdemServicoRepository ordens;
    private final ProdutoRepository produtos;
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final EstoquePdfService estoquePdfService;

    public TecnicoService(OrdemServicoRepository ordens, ProdutoRepository produtos, JdbcTemplate db, ObjectMapper json, EstoquePdfService estoquePdfService){
        this.ordens=ordens;this.produtos=produtos;this.db=db;this.json=json;this.estoquePdfService=estoquePdfService;
    }
    public List<Map<String,Object>> listar(){return ordens.findAll().stream().map(this::resposta).collect(Collectors.toList());}
    public Map<String,Object> buscar(Long id){return resposta(ordem(id));}
    public List<Map<String,Object>> estoque(){return produtos.findAll().stream().filter(Produto::isAtivo).map(p->{
        Map<String,Object> m=new LinkedHashMap<>();m.put("idProduto",p.getIdProduto());m.put("nome",p.getNome());
        m.put("categoria",p.getCategoria());m.put("descricao",p.getDescricao());m.put("quantidadeEstoque",p.getQuantidadeEstoque());
        m.put("estoqueMinimo",p.getEstoqueMinimo());return m;
    }).collect(Collectors.toList());}
    public byte[] relatorioEstoquePdf(String busca, String responsavel){
        List<Map<String,Object>> itens = estoque();
        if(busca != null && !busca.trim().isEmpty()){
            String termo = busca.trim().toLowerCase();
            itens = itens.stream().filter(p->{
                String nome = p.get("nome") != null ? p.get("nome").toString().toLowerCase() : "";
                String cat = p.get("categoria") != null ? p.get("categoria").toString().toLowerCase() : "";
                String desc = p.get("descricao") != null ? p.get("descricao").toString().toLowerCase() : "";
                return nome.contains(termo) || cat.contains(termo) || desc.contains(termo);
            }).collect(Collectors.toList());
        }
        return estoquePdfService.gerarPdf(itens, busca, responsavel);
    }
    public List<Map<String,Object>> historico(Long id){
        ordem(id);
        List<Map<String,Object>> rows = db.queryForList(
            "SELECT e.id_evento AS id, e.tipo, e.data_evento AS data, u.nome AS tecnico, e.dados "
            + "FROM evento_tecnico e JOIN usuario_sistema u ON u.id_usuario=e.id_usuario "
            + "WHERE e.id_ordem_servico=? ORDER BY e.id_evento DESC", id);
        for (Map<String,Object> row : rows) {
            Object rawDados = row.remove("dados");
            row.put("notificarCliente", Boolean.valueOf(extrairNotificarCliente(rawDados)));
        }
        return rows;
    }
    public List<Map<String,Object>> whatsappResumo(Long id){
        ordem(id);
        return whatsAppOutbox.listarResumoTecnicoPorOs(id);
    }
    public Map<String,Object> whatsappStatus(){
        return whatsAppOutbox.statusGeral();
    }
    public Map<String,Object> iniciarWhatsAppLocal(){
        return whatsAppOutbox.iniciarServicoLocal();
    }
    @Transactional
    public Map<String,Object> orcamento(Long id, TecnicoOrcamentoRequest r, UsuarioSistema tecnico){
        OrdemServico os=ordem(id); conferirVersao(os,r.getVersao());
        if(!Arrays.asList("RECEBIDO","EM_ANALISE","AGUARDANDO_APROVACAO","NAO_AUTORIZADO").contains(os.getStatus()))
            throw new BadRequestException("O status atual nao permite registrar um novo orcamento.");
        // Atualização estreita: cadastro, garantia, entrada, responsável da OS e caixa são preservados.
        db.update("UPDATE ordem_servico SET diagnostico=?,servico_realizado=?,valor_servico=?,valor_servico_prazo=?,parcelas_prazo=?,observacoes=?,"
            + "status='AGUARDANDO_APROVACAO',data_atualizacao=CURRENT_TIMESTAMP WHERE id_ordem_servico=?",
            r.getDiagnostico().trim(),r.getServicoRealizado().trim(),r.getValorServico(),r.getValorServicoPrazo(),r.getParcelasPrazo() == null ? 5 : r.getParcelasPrazo(),r.getObservacoes(),id);
        boolean notificarCliente=Boolean.TRUE.equals(r.getNotificarCliente());
        Map<String,Object> whatsappEnvio = null;
        if(notificarCliente) {
            whatsappEnvio = whatsAppOutbox.register(ordem(id), r.getMensagemPersonalizada());
        }
        Map<String,Object> result=buscar(id);
        if(whatsappEnvio != null) {
            result.put("whatsappEnvio", whatsappEnvio);
        }
        Map<String,Object> dados=new LinkedHashMap<>(result);
        dados.put("notificarCliente",Boolean.valueOf(notificarCliente));
        evento(id,tecnico,"ORCAMENTO_REGISTRADO",dados);
        return result;
    }
    @Transactional
    public Map<String,Object> alterarStatus(Long id,String destino,String versao,UsuarioSistema tecnico){
        OrdemServico os=ordem(id); conferirVersao(os,versao);
        List<String> permitidos=Arrays.asList("RECEBIDO","EM_ANALISE","AGUARDANDO_APROVACAO","APROVADO","NAO_AUTORIZADO","EM_MANUTENCAO","PRONTO");
        if(!permitidos.contains(os.getStatus()) || !permitidos.contains(destino))
            throw new BadRequestException("A entrega e o cancelamento são realizados pelo atendimento.");
        if(destino.equals(os.getStatus())) return buscar(id);
        if("PRONTO".equals(destino)) return pronto(id,versao,tecnico);
        String anterior=os.getStatus();
        db.update("UPDATE ordem_servico SET status=?,data_atualizacao=CURRENT_TIMESTAMP WHERE id_ordem_servico=?",destino,id);
        Map<String,Object> result=buscar(id);
        Map<String,Object> dados=new LinkedHashMap<>(result); dados.put("statusAnterior",anterior);
        evento(id,tecnico,"STATUS_ALTERADO",dados); return result;
    }
    @Transactional
    public Map<String,Object> pronto(Long id,String versao,UsuarioSistema tecnico){
        OrdemServico os=ordem(id);conferirVersao(os,versao);
        if(!Arrays.asList("RECEBIDO","EM_ANALISE","AGUARDANDO_APROVACAO","APROVADO","NAO_AUTORIZADO","EM_MANUTENCAO").contains(os.getStatus()))
            throw new BadRequestException("O status atual nao permite marcar o aparelho como pronto.");
        db.update("UPDATE ordem_servico SET status='PRONTO',data_atualizacao=CURRENT_TIMESTAMP WHERE id_ordem_servico=?",id);
        Map<String,Object> whatsappEnvio = whatsAppOutbox.register(ordem(id));
        Map<String,Object> result=buscar(id);
        if(whatsappEnvio != null) {
            result.put("whatsappEnvio", whatsappEnvio);
        }
        evento(id,tecnico,"APARELHO_PRONTO",result);
        return result;
    }
    private OrdemServico ordem(Long id){return ordens.findById(id).orElseThrow(()->new ResourceNotFoundException("Ordem de servico nao encontrada."));}
    private void conferirVersao(OrdemServico os,String versao){
        if(!resposta(os).get("versao").equals(versao))throw new ConflitoEdicaoException();
    }
    private Map<String,Object> resposta(OrdemServico os){
        Map<String,Object> m=new LinkedHashMap<>();
        m.put("idOrdemServico",os.getIdOrdemServico());m.put("clienteNome",os.getCliente().getNome());
        m.put("equipamento",os.getEquipamento().getMarca()+" · "+os.getEquipamento().getModelo());
        m.put("numeroSerie",os.getNumeroSerie());m.put("cor",os.getCor());m.put("dataEntrada",os.getDataEntrada());m.put("dataSaida",os.getDataSaida());
        m.put("status",os.getStatus());m.put("problemaRelatado",os.getProblemaRelatado());m.put("diagnostico",os.getDiagnostico());
        m.put("servicoRealizado",os.getServicoRealizado());m.put("valorServico",os.getValorServico());m.put("valorServicoPrazo",os.getValorServicoPrazo());m.put("parcelasPrazo",os.getParcelasPrazo()==null?5:os.getParcelasPrazo());
        m.put("observacoes",os.getObservacoes());m.put("checklistEntrada",os.getChecklistEntrada());m.put("dataAtualizacao",os.getDataAtualizacao());
        try{m.put("versao",Base64.getUrlEncoder().withoutPadding().encodeToString(MessageDigest.getInstance("SHA-256").digest(json.writeValueAsBytes(m))));}
        catch(Exception ex){throw new IllegalStateException("Nao foi possivel identificar a versao da OS.",ex);}
        return m;
    }
    private void evento(Long id,UsuarioSistema tecnico,String tipo,Map<String,Object> dados){
        try{db.update("INSERT INTO evento_tecnico(id_ordem_servico,id_usuario,tipo,dados) VALUES(?,?,?,?)",id,tecnico.getIdUsuario(),tipo,json.writeValueAsString(dados));}
        catch(java.io.IOException ex){throw new IllegalStateException("Nao foi possivel registrar o historico tecnico.",ex);}
    }
    private boolean extrairNotificarCliente(Object rawDados){
        if(rawDados==null)return false;
        try{return json.readTree(rawDados.toString()).path("notificarCliente").asBoolean(false);}
        catch(Exception ex){return false;}
    }
}
