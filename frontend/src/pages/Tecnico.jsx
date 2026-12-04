import React,{useEffect,useRef,useState} from 'react';
import {api} from '../services/api';
import {canBudget,canReady,filterOrders,normalizeSearch,groupBoardOrders,tecnicoHistoryTitle} from '../utils/tecnico';

import ServiceOrderStatusBadge from '../components/ServiceOrderStatusBadge';
import UserMenu from '../components/UserMenu';
import logo from '../assets/images/logo-acao-games.png';
import './tecnico.css';
import './tecnico-theme.css';
import './tecnico-board.css';
import StatusColumn from '../components/StatusColumn';
import OSCard from '../components/OSCard';
import WhatsAppOrderStatus from '../components/WhatsAppOrderStatus';
import WhatsAppBudgetPreview from '../components/WhatsAppBudgetPreview';
import {WhatsAppHeaderStatus,WhatsAppStatusBanner} from '../components/WhatsAppStatusBanner';
import ChecklistEntrada from '../components/ChecklistEntrada';
import {serviceOrderStatusLabel} from '../utils/serviceOrderStatus';
import {getWhatsAppHealth,renderOrcamentoPreview} from '../utils/whatsapp';


const technicianName=name=>name==='Tecnico Padrao'?'Técnico Padrão':name;
const statusName=status=>status==='NAO_AUTORIZADO'?'Não autorizado':serviceOrderStatusLabel(status);
const categoryName=name=>({Peca:'Peça',Acessorio:'Acessório',Servico:'Serviço'}[name]||name);
const date=s=>s?new Date(String(s).slice(0,10)+'T12:00:00').toLocaleDateString('pt-BR'):'Não informado';
const isControlEquipment=equipamento=>{
  if(!equipamento)return false;
  const text=typeof equipamento==='string'?equipamento.toLowerCase():[equipamento.tipoEquipamento,equipamento.modelo,equipamento.marca].filter(Boolean).join(' ').toLowerCase();
  return text.includes('controle')||text.includes('dualsense')||text.includes('dualshock')||text.includes('joy-con')||text.includes('gamepad');
};

function Icon({name}){return <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{name==='box'?<><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 5v10l9 5 9-5V8M12 13v10"/></>:name==='search'?<><circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/></>:name==='check'?<path d="m5 12 4 4L19 6"/>:name==='refresh'?<path d="M4 10a8 8 0 1 1 1 7M4 4v6h6"/>:name==='back'?<path d="M20 12H4m6-6-6 6 6 6"/>:name==='printer'?<><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></>:<><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v4H9zM9 12h6m-6 4h4"/></>}</svg>}

export default function TecnicoPage({user,onLogout,themeMode,onToggleTheme}){
 const [tab,setTab]=useState('ordens'),[orders,setOrders]=useState([]),[stock,setStock]=useState([]),[query,setQuery]=useState(''),[mobileStatus,setMobileStatus]=useState('budget');
 const [selected,setSelected]=useState(null),[form,setForm]=useState(null),[history,setHistory]=useState([]),[error,setError]=useState(''),[refreshError,setRefreshError]=useState(''),[notice,setNotice]=useState('');
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[readyConfirm,setReadyConfirm]=useState(false),[conflict,setConflict]=useState(false);
 const [nextStatus,setNextStatus]=useState('');
 const [whatsappRefresh,setWhatsappRefresh]=useState(0);
 const [whatsappStatus,setWhatsappStatus]=useState(null);
 const [whatsappStatusError,setWhatsappStatusError]=useState('');
 const [whatsappStatusLoading,setWhatsappStatusLoading]=useState(false);
 const [startingWhatsAppApi,setStartingWhatsAppApi]=useState(false);
 const [customMessage,setCustomMessage]=useState('');
 const [isMessageCustomized,setIsMessageCustomized]=useState(false);
 const [messageStale,setMessageStale]=useState(false);
 const [savingAction,setSavingAction]=useState('');
 const requestId=useRef(0), detailRequestId=useRef(0), feedbackRef=useRef(null), searchRef=useRef(null);
 const dirty=selected&&form&&['diagnostico','servicoRealizado','valorServico','valorServicoPrazo','parcelasPrazo','observacoes'].some(k=>String(form[k]??'')!==String(selected[k]??''));
 useEffect(()=>{refresh();return()=>{requestId.current++;detailRequestId.current++}},[]);
 useEffect(()=>{const handler=e=>{if(dirty){e.preventDefault();e.returnValue=''}};window.addEventListener('beforeunload',handler);return()=>window.removeEventListener('beforeunload',handler)},[dirty]);
 useEffect(()=>{if(notice)feedbackRef.current?.scrollIntoView({behavior:'smooth',block:'nearest'})},[notice]);
 useEffect(()=>{const t=setInterval(()=>refresh(true),30000);return()=>clearInterval(t)},[]);
 useEffect(()=>{
  checkWhatsAppStatus(true);
  const t=setInterval(()=>checkWhatsAppStatus(true),20000);
  const onFocus=()=>checkWhatsAppStatus(true);
  window.addEventListener('focus',onFocus);
  return()=>{clearInterval(t);window.removeEventListener('focus',onFocus)};
 },[]);
 useEffect(()=>{function focusSearch(e){const target=e.target;if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!target?.closest('input,textarea,select,[contenteditable="true"]')){e.preventDefault();searchRef.current?.focus()}}window.addEventListener('keydown',focusSearch);return()=>window.removeEventListener('keydown',focusSearch)},[]);
 async function checkWhatsAppStatus(silent=true){
  if(!silent)setWhatsappStatusLoading(true);
  try{
   const data=await api.get('/tecnico/whatsapp/status');
   setWhatsappStatus(data||null);
   setWhatsappStatusError('');
  }catch(e){
   setWhatsappStatus(null);
   if(e?.status===404){setWhatsappStatusError('')}
   else{setWhatsappStatusError(e.message||'Não foi possível verificar o status do WhatsApp.')}
  }finally{if(!silent)setWhatsappStatusLoading(false)}
 }
 async function handleStartWhatsAppApi(){
  if(startingWhatsAppApi)return;
  setStartingWhatsAppApi(true);setError('');
  try{
   const result=await api.post('/tecnico/whatsapp/iniciar',{});
   if(result?.status){setWhatsappStatus(result.status);setWhatsappStatusError('')}
   setNotice(result?.message||'Serviço local de WhatsApp iniciado. Aguarde alguns segundos pela conexão.');
   window.setTimeout(()=>checkWhatsAppStatus(true),4000);
   window.setTimeout(()=>checkWhatsAppStatus(true),9000);
   window.setTimeout(()=>checkWhatsAppStatus(true),16000);
  }catch(e){setError(e.message||'Não foi possível iniciar o serviço local de WhatsApp.')}
  finally{setStartingWhatsAppApi(false)}
 }
 async function refresh(silent=false){const id=++requestId.current;if(!silent){setLoading(true);setRefreshError('')}try{
  const [os,products]=await Promise.all([api.get('/tecnico/ordens-servico'),api.get('/tecnico/estoque')]);
  if(id!==requestId.current)return;setOrders(os);setStock(products);setRefreshError('');
 }catch(e){if(id===requestId.current)setRefreshError(e.message)}finally{if(id===requestId.current)setLoading(false)}}
 async function openOrder(id){const detailId=++detailRequestId.current;setLoading(true);setError('');setNotice('');try{
  const [os,events]=await Promise.all([api.get(`/tecnico/ordens-servico/${id}`),api.get(`/tecnico/ordens-servico/${id}/historico`)]);
  if(detailId!==detailRequestId.current)return;
  setSelected(os);setNextStatus(os.status);setForm({diagnostico:os.diagnostico||'',servicoRealizado:os.servicoRealizado||'',valorServico:os.valorServico??'',valorServicoPrazo:os.valorServicoPrazo??'',parcelasPrazo:os.parcelasPrazo??5,observacoes:os.observacoes||''});setHistory(events);setConflict(false);setReadyConfirm(false);setCustomMessage('');setIsMessageCustomized(false);setMessageStale(false);
 }catch(e){if(detailId===detailRequestId.current)setError(e.message)}finally{if(detailId===detailRequestId.current)setLoading(false)}}
 function leave(){if(dirty&&!window.confirm('Descartar as alterações que ainda não foram salvas?'))return false;detailRequestId.current++;setSelected(null);setReadyConfirm(false);setConflict(false);setCustomMessage('');setIsMessageCustomized(false);setMessageStale(false);return true}
 function navigate(next){if(saving||!leave())return;setTab(next);setQuery('');setNotice('');refresh()}
 async function save(event,notificarCliente=false){if(event?.preventDefault)event.preventDefault();const formEl=event?.currentTarget?.form||event?.currentTarget;if(formEl?.reportValidity&&!formEl.reportValidity())return;if(saving||conflict)return;setSaving(true);setSavingAction(notificarCliente?'notify':'save');setError('');try{
  const customTrimmed=isMessageCustomized?customMessage.trim():'';
  const mensagemPersonalizada=notificarCliente&&customTrimmed&&customTrimmed!==budgetPreview.trim()?customTrimmed:null;
  const os=await api.post(`/tecnico/ordens-servico/${selected.idOrdemServico}/orcamento`,{...form,valorServico:Number(form.valorServico),versao:selected.versao,notificarCliente,mensagemPersonalizada});
  setSelected(os);setNextStatus(os.status);setForm({diagnostico:os.diagnostico||'',servicoRealizado:os.servicoRealizado||'',valorServico:os.valorServico??'',valorServicoPrazo:os.valorServicoPrazo??'',parcelasPrazo:os.parcelasPrazo??5,observacoes:os.observacoes||''});setCustomMessage('');setIsMessageCustomized(false);setMessageStale(false);
  if(notificarCliente){
    const envio = os.whatsappEnvio;
    if(envio && (envio.status === 'FALHA' || envio.status === 'BLOQUEADO')){
      const motivo = envio.ultimoErro || 'Erro ao conectar ou enviar pelo WhatsApp';
      setError(`Atenção: O orçamento foi salvo, mas o WhatsApp NÃO foi enviado ao cliente! Motivo: ${motivo}`);
      setNotice('');
      window.alert(`⚠️ Atenção: O orçamento foi salvo, mas a mensagem de WhatsApp NÃO pôde ser enviada ao cliente!\n\nMotivo:\n${motivo}`);
    } else {
      setNotice('Orçamento salvo e envio automático de WhatsApp agendado para o cliente.');
    }
  } else {
    setNotice('Orçamento salvo sem aviso no WhatsApp. A OS está aguardando aprovação.');
  }
  setOrders(a=>a.map(o=>o.idOrdemServico===os.idOrdemServico?os:o));
  setWhatsappRefresh(n=>n+1);
  try{setHistory(await api.get(`/tecnico/ordens-servico/${os.idOrdemServico}/historico`))}catch{setHistory([])}
 }catch(e){setError(e.message);if(e.status===409)setConflict(true)}finally{setSaving(false);setSavingAction('')}}
 async function markReady(){if(saving||conflict)return;setSaving(true);setError('');try{
  const os=await api.post(`/tecnico/ordens-servico/${selected.idOrdemServico}/pronto`,{versao:selected.versao});setSelected(os);setNextStatus(os.status);setReadyConfirm(false);
  const envio = os.whatsappEnvio;
  if(envio && (envio.status === 'FALHA' || envio.status === 'BLOQUEADO')){
    const motivo = envio.ultimoErro || 'Erro ao conectar ou enviar pelo WhatsApp';
    setError(`Atenção: O aparelho foi marcado como pronto, mas o WhatsApp NÃO foi enviado! Motivo: ${motivo}`);
    window.alert(`⚠️ Atenção: O aparelho foi marcado como pronto, mas a mensagem de WhatsApp NÃO pôde ser enviada!\n\nMotivo:\n${motivo}`);
  } else {
    setNotice('Aparelho marcado como pronto. A retirada e o pagamento continuam no atendimento.');
  }
  setOrders(a=>a.map(o=>o.idOrdemServico===os.idOrdemServico?os:o));
  setWhatsappRefresh(n=>n+1);
  try{setHistory(await api.get(`/tecnico/ordens-servico/${os.idOrdemServico}/historico`))}catch{setHistory([])}
 }catch(e){setError(e.message);if(e.status===409)setConflict(true)}finally{setSaving(false)}}
 const visibleOrders=filterOrders(orders,query,'abertas');
 const deliveredOrders=filterOrders(orders,query,'ENTREGUE');
 const notAuthorizedOrders=filterOrders(orders,query,'NAO_AUTORIZADO');
 const groups=groupBoardOrders(visibleOrders);
 const visibleStock=stock.filter(p=>normalizeSearch([p.nome,p.categoria,p.descricao].join(' ')).includes(normalizeSearch(query)));
 const whatsappHealth=getWhatsAppHealth(whatsappStatus,whatsappStatusError);
 const budgetPreview=selected&&form?renderOrcamentoPreview({osId:selected.idOrdemServico,clienteNome:selected.clienteNome,equipamento:selected.equipamento,diagnostico:form.diagnostico,servicoRealizado:form.servicoRealizado,valorServico:form.valorServico,valorServicoPrazo:form.valorServicoPrazo,parcelasPrazo:form.parcelasPrazo,observacoes:form.observacoes,template:whatsappStatus?.templates?.ORCAMENTO}):'';
 function change(k,v){setForm(f=>({...f,[k]:v}));setNotice('');if(isMessageCustomized)setMessageStale(true)}
 function printStockReport(){
  const url=api.fileUrl(`/tecnico/estoque/pdf${query?`?busca=${encodeURIComponent(query)}`:''}`);
  window.open(url,'_blank','noopener,noreferrer');
 }
 async function changeStatus(){
  if(saving||conflict||dirty)return;
  setSaving(true);setError('');setNotice('');
  try{
   const os=await api.post(`/tecnico/ordens-servico/${selected.idOrdemServico}/status`,{status:nextStatus,versao:selected.versao});
   setSelected(os);setNextStatus(os.status);setOrders(a=>a.map(o=>o.idOrdemServico===os.idOrdemServico?os:o));
   setNotice('Status atualizado.');setReadyConfirm(false);
   setWhatsappRefresh(n=>n+1);
   try{setHistory(await api.get(`/tecnico/ordens-servico/${os.idOrdemServico}/historico`))}catch{setHistory([])}
  }catch(e){setError(e.message);if(e.status===409)setConflict(true)}finally{setSaving(false)}
 }
 return <div className={`technician-shell tm-${themeMode}`}><header className="tm-header"><div className="tm-header-inner"><div className="tm-brand"><img src={logo} alt="Ação Games"/></div>
 {!selected&&<div style={{display:'flex',gap:'10px',alignItems:'center',flex:1,minWidth:0}}>
   <label className="tm-search" style={{flex:1}}><Icon name="search"/><span className="tm-sr">Pesquisar</span><input ref={searchRef} value={query} onChange={e=>setQuery(e.target.value)} placeholder={tab==='estoque'?'Buscar produto, peça ou categoria':'Buscar OS, cliente, aparelho ou série'}/><kbd>/</kbd></label>
   {tab==='estoque'&&<button type="button" className="tm-button tm-primary tm-stock-print-btn" onClick={printStockReport} title="Gerar relatório em PDF para conferência física no estoque" disabled={loading} style={{flexShrink:0}}><Icon name="printer"/>Gerar PDF</button>}
 </div>}
 <div className="tm-account"><WhatsAppHeaderStatus health={whatsappHealth} loading={whatsappStatusLoading} onClick={()=>checkWhatsAppStatus(false)}/><button className="tm-theme" onClick={onToggleTheme} aria-label={themeMode==='light'?'Ativar tema escuro':'Ativar tema claro'}>{themeMode==='light'?'☾':'☀'}</button><UserMenu name={technicianName(user.nome||user.login)} profile="Técnico" onLogout={()=>{if(!dirty||window.confirm('Sair e descartar as alterações não salvas?'))onLogout()}}/></div></div>
 <nav className="tm-tabs" aria-label="Área do técnico"><button className={tab==='ordens'?'active':''} onClick={()=>navigate('ordens')} disabled={saving}>Orçamentos</button><button className={tab==='entregues'?'active':''} onClick={()=>navigate('entregues')} disabled={saving}>Entregues</button><button className={tab==='nao-autorizados'?'active':''} onClick={()=>navigate('nao-autorizados')} disabled={saving}>Não autorizados</button><button className={tab==='estoque'?'active':''} onClick={()=>navigate('estoque')} disabled={saving}>Estoque</button></nav></header>
 <main className="tm-main"><WhatsAppStatusBanner health={whatsappHealth} loading={whatsappStatusLoading} starting={startingWhatsAppApi} onStartApi={handleStartWhatsAppApi} onRefresh={()=>checkWhatsAppStatus(false)}/>{refreshError&&<div className="tm-feedback tm-error" role="alert">{refreshError} Nova tentativa automática em até 30 segundos.</div>} {error&&<div className="tm-feedback tm-error" role="alert">{error}{conflict&&<button className="tm-button" onClick={()=>{if(!dirty||window.confirm('Recarregar e descartar os dados digitados?'))openOrder(selected.idOrdemServico)}}>Recarregar OS</button>}</div>}
 {notice&&<div className="tm-feedback tm-success" role="status" ref={feedbackRef}>{notice}</div>}
 {loading&&<p className="tm-loading" role="status">Carregando dados do sistema…</p>}
 {!selected&&<>{tab==='ordens'?<><div className="mobile-status-segments" role="group" aria-label="Filtrar ordens por etapa">{groups.map(g=><button key={g.id} className={mobileStatus===g.id?'active':''} aria-pressed={mobileStatus===g.id} onClick={()=>setMobileStatus(g.id)}>{g.label}<span>{g.orders.length}</span></button>)}</div><div className="status-board" aria-label="Ordens de serviço por etapa">{groups.map(g=><StatusColumn key={g.id} group={g} active={mobileStatus===g.id} onOpen={openOrder} disabled={loading||saving}/>)}</div></>:tab==='entregues'?<section className="tm-delivered"><h1>Aparelhos entregues</h1><div className="tm-delivered-list">{deliveredOrders.map(o=><OSCard key={o.idOrdemServico} ordem={o} tone="ready" onOpen={openOrder} disabled={loading||saving} showDeliveryDate/>)}</div>{!loading&&!deliveredOrders.length&&<Empty>Nenhum aparelho entregue encontrado.</Empty>}</section>:tab==='nao-autorizados'?<section className="tm-delivered tm-not-authorized"><h1>Aparelhos não autorizados</h1><div className="tm-delivered-list">{notAuthorizedOrders.map(o=><OSCard key={o.idOrdemServico} ordem={o} tone="not-authorized" onOpen={openOrder} disabled={loading||saving}/>)}</div>{!loading&&!notAuthorizedOrders.length&&<Empty>Nenhum aparelho não autorizado encontrado.</Empty>}</section>:<div className="tm-stock-section"><div className="tm-stock-toolbar"><div className="tm-stock-toolbar-info"><h2>Conferência de Estoque</h2><p>{visibleStock.length} {visibleStock.length===1?'produto encontrado':'produtos encontrados'} {query?`para "${query}"`:'no catálogo'}</p></div><button type="button" className="tm-button tm-primary tm-stock-print-btn" onClick={printStockReport} title="Gerar relatório em PDF para conferência física no estoque" disabled={loading}><Icon name="printer"/>Gerar PDF de Conferência</button></div><div className="tm-stock">{visibleStock.map(p=><article key={p.idProduto} className="tm-stock-item"><span className="tm-stock-icon"><Icon name="box"/></span><div><span className="tm-category">{categoryName(p.categoria)}</span><h2>{p.nome}</h2>{p.descricao&&<p>{p.descricao}</p>}</div><div className={`tm-quantity ${p.quantidadeEstoque<=p.estoqueMinimo?'low':''}`}><strong>{p.quantidadeEstoque}</strong><span>em estoque</span><small>Mínimo: {p.estoqueMinimo}</small></div></article>)}{!loading&&!visibleStock.length&&<Empty>Nenhum produto encontrado.</Empty>}</div></div>}</>}
 {selected&&form&&<><button className="tm-back" onClick={()=>{if(leave())refresh()}} disabled={saving}><Icon name="back"/>Voltar para os orçamentos</button><section className="tm-detail"><div className="tm-detail-heading"><div><span className="tm-eyebrow">OS #{String(selected.idOrdemServico).padStart(4,'0')} · Aparelho</span><h2>{selected.clienteNome}</h2></div><ServiceOrderStatusBadge status={selected.status}/></div><dl><div><dt>Equipamento</dt><dd>{selected.equipamento}</dd></div><div><dt>Entrada</dt><dd>{date(selected.dataEntrada)}</dd></div>{!isControlEquipment(selected.equipamento)&&<div><dt>Número de série</dt><dd>{selected.numeroSerie||'Não informado'}</dd></div>}<div><dt>Cor</dt><dd>{selected.cor||'Não informada'}</dd></div></dl><div className="tm-reported"><strong>Problema relatado pelo cliente</strong><p>{selected.problemaRelatado}</p></div>{!isControlEquipment(selected.equipamento)&&selected.checklistEntrada?<ChecklistEntrada value={selected.checklistEntrada} readOnly />:null}<WhatsAppOrderStatus orderId={selected.idOrdemServico} refreshKey={whatsappRefresh} readOnly compact/></section>
 {!['ENTREGUE','CANCELADO','NAO_AUTORIZADO'].includes(selected.status)&&<section className="tm-detail tm-status-edit"><label htmlFor="tecnico-status">Status do aparelho</label><div><select id="tecnico-status" value={nextStatus} onChange={e=>setNextStatus(e.target.value)} disabled={saving||conflict}>{['RECEBIDO','EM_ANALISE','AGUARDANDO_APROVACAO','APROVADO','NAO_AUTORIZADO','EM_MANUTENCAO','PRONTO'].map(s=><option key={s} value={s}>{statusName(s)}</option>)}</select><button className="tm-button tm-primary" onClick={changeStatus} disabled={saving||conflict||dirty||nextStatus===selected.status}>Salvar status</button></div>{dirty&&<p>Salve ou descarte as alterações do orçamento antes de mudar o status.</p>}</section>}
 <section className="tm-detail"><div className="tm-detail-heading"><div><span className="tm-eyebrow">Avaliação técnica</span><h2>{canBudget(selected.status)?'Registrar orçamento':'Orçamento registrado'}</h2></div></div>
 <form onSubmit={save}><fieldset disabled={!canBudget(selected.status)||saving||conflict} className="tm-fields"><label>Diagnóstico<textarea required maxLength={5000} rows={3} value={form.diagnostico} onChange={e=>change('diagnostico',e.target.value)} /></label><label>Serviço proposto<textarea required maxLength={5000} rows={3} value={form.servicoRealizado} onChange={e=>change('servicoRealizado',e.target.value)} /></label><label>Valor à vista (R$)<input type="number" inputMode="decimal" min="0" max="99999999.99" step="0.01" required value={form.valorServico} onChange={e=>change('valorServico',e.target.value)}/></label><label>Valor a prazo (R$)<input type="number" inputMode="decimal" min="0" max="99999999.99" step="0.01" placeholder={form.valorServico||'0.00'} value={form.valorServicoPrazo} onChange={e=>change('valorServicoPrazo',e.target.value)}/></label><label>Parcelas a prazo<select value={form.parcelasPrazo} onChange={e=>change('parcelasPrazo',Number(e.target.value))}>{[1,2,3,4,5,6,7,8,9,10,11,12].map(n=><option key={n} value={n}>em até {n}x</option>)}</select></label><label>Observações<textarea maxLength={5000} rows={3} value={form.observacoes} onChange={e=>change('observacoes',e.target.value)}/></label></fieldset>
 {canBudget(selected.status)&&<WhatsAppBudgetPreview previewText={budgetPreview} customMessage={customMessage} isCustomized={isMessageCustomized} staleWarning={messageStale} disabled={saving||conflict} onStartCustomize={()=>{setCustomMessage(budgetPreview);setIsMessageCustomized(true);setMessageStale(false)}} onChangeCustomMessage={val=>{setCustomMessage(val);setMessageStale(false)}} onResetDefault={()=>{setCustomMessage('');setIsMessageCustomized(false);setMessageStale(false)}}/>}
 {canBudget(selected.status)&&<div className="tm-form-footer"><p>O orçamento fica aguardando aprovação no atendimento. Use "Salvar e avisar cliente" para enviar automaticamente pelo WhatsApp.</p><div style={{display:'flex',flexWrap:'wrap',gap:'10px'}}><button type="submit" className="tm-button tm-secondary" disabled={saving||conflict}>{saving&&savingAction==='save'?'Salvando…':'Salvar orçamento'}</button><button type="button" className="tm-button tm-primary" disabled={saving||conflict} onClick={e=>save(e,true)}><Icon name="check"/>{saving&&savingAction==='notify'?'Salvando e avisando…':'Salvar e avisar cliente'}</button></div></div>}</form>
 {canReady(selected.status)&&<div className="tm-ready"><Icon name="check"/><div><h3>Serviço concluído?</h3><p>Marque o aparelho como pronto para o atendimento organizar a retirada.</p></div>{!readyConfirm?<button className="tm-button tm-primary" disabled={saving||conflict} onClick={()=>setReadyConfirm(true)}>Marcar como pronto</button>:<div className="tm-ready-confirm"><p>Confirma que o aparelho foi reparado e testado?</p><div><button className="tm-button tm-secondary" onClick={()=>setReadyConfirm(false)} disabled={saving}>Cancelar</button><button className="tm-button tm-primary" onClick={markReady} disabled={saving}>{saving?'Salvando…':'Confirmar aparelho pronto'}</button></div></div>}</div>}
 {selected.status==='PRONTO'&&<div className="tm-feedback tm-success">Aparelho pronto. A entrega e o pagamento são registrados pelo atendimento.</div>}</section>
 <section className="tm-detail"><div className="tm-detail-heading"><h2>Histórico da área técnica</h2></div>{history.length?<ol className="tm-history">{history.map(e=><li key={e.id}><span className="tm-history-dot"/><div><strong>{tecnicoHistoryTitle(e)}</strong><span>{technicianName(e.tecnico)} · {e.data}</span></div></li>)}</ol>:<p className="tm-helper">Nenhuma atualização registrada pela área técnica nesta OS.</p>}</section></>}
 </main></div>
}
function Empty({children}){return <div className="tm-empty"><Icon name="search"/><p>{children}</p></div>}
