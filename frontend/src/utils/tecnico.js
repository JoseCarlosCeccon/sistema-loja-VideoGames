export const canBudget = status => ['RECEBIDO','EM_ANALISE','AGUARDANDO_APROVACAO','NAO_AUTORIZADO'].includes(status);
export const canReady = status => ['APROVADO','EM_MANUTENCAO'].includes(status);
export const normalizeSearch = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function filterOrders(orders,query,filter){
  return orders.filter(o=>(filter==='todas'||(filter==='abertas'?!['ENTREGUE','CANCELADO'].includes(o.status):o.status===filter))
    && normalizeSearch([o.idOrdemServico,o.clienteNome,o.equipamento,o.numeroSerie].join(' ')).includes(normalizeSearch(query)));
}
