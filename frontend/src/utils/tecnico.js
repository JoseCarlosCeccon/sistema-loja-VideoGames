export const canBudget = status => ['RECEBIDO','EM_ANALISE','AGUARDANDO_APROVACAO'].includes(status);
export const canReady = status => ['RECEBIDO','EM_ANALISE','AGUARDANDO_APROVACAO','APROVADO','EM_MANUTENCAO'].includes(status);
export const normalizeSearch = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function filterOrders(orders,query,filter){
  return orders.filter(o=>(filter==='todas'||(filter==='abertas'?!['ENTREGUE','CANCELADO','NAO_AUTORIZADO'].includes(o.status):o.status===filter))
    && normalizeSearch([o.idOrdemServico,'#'+String(o.idOrdemServico).padStart(4,'0'),o.clienteNome,o.equipamento,o.numeroSerie].join(' ')).includes(normalizeSearch(query)));
}

export const boardStatuses=[
 {id:'budget',label:'Para orçar',statuses:['RECEBIDO','EM_ANALISE']},
 {id:'approval',label:'Aguardando aprovação',statuses:['AGUARDANDO_APROVACAO']},
 {id:'repair',label:'Em reparo',statuses:['APROVADO','EM_MANUTENCAO']},
 {id:'ready',label:'Pronto',statuses:['PRONTO']}
];
export function groupBoardOrders(orders){return boardStatuses.map(g=>({...g,orders:orders.filter(o=>g.statuses.includes(o.status))}));}
export function benchAge(value,now=new Date()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return {days:null,label:'Data não informada',tone:''};
 const [y,m,d]=value.split('-').map(Number),input=new Date(Date.UTC(y,m-1,d));
 if(input.getUTCFullYear()!==y||input.getUTCMonth()!==m-1||input.getUTCDate()!==d)return {days:null,label:'Data não informada',tone:''};
 const days=Math.max(0,Math.floor((Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())-input.getTime())/86400000));
 return {days,label:days===0?'hoje':`há ${days} ${days===1?'dia':'dias'}`,tone:days>10?'danger':days>5?'warning':''};
}
export function tecnicoHistoryTitle(event){
 if(event?.tipo==='APARELHO_PRONTO')return 'Aparelho marcado como pronto';
 if(event?.tipo==='STATUS_ALTERADO')return 'Status alterado';
 return event?.notificarCliente?'Orçamento registrado e avisado ao cliente':'Orçamento registrado';
}
