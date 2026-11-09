import React from 'react';
import {benchAge} from '../utils/tecnico';

const formatDate=value=>value?new Date(`${String(value).slice(0,10)}T12:00:00`).toLocaleDateString('pt-BR'):'Não informada';

export default function OSCard({ordem,tone,onOpen,disabled,showDeliveryDate=false}){
 const id=String(ordem.idOrdemServico).padStart(4,'0'),age=benchAge(ordem.dataEntrada);
 const model=String(ordem.equipamento||'Aparelho não informado').replace(/^(Sony|Microsoft)\s*[·–-]\s*/i,'').replace(/^Nintendo\s*[·–-]\s*(?=Nintendo\b)/i,'');
 return <article className={`os-card os-card--${tone}`}>
   <button type="button" className="os-card-hit" onClick={()=>onOpen(ordem.idOrdemServico)} disabled={disabled} aria-label={`Abrir OS #${id}, ${model}, ${ordem.clienteNome}`}/>
   <div className="os-card-top"><strong>#{id}</strong><span className={`os-age ${age.tone}`} title={`Entrada: ${ordem.dataEntrada||'não informada'}`}>{age.label}</span></div>
   <h3>{model}</h3>
   <p className="os-defect" title={ordem.problemaRelatado}>{ordem.problemaRelatado||'Defeito não informado'}</p>
   <div className="os-card-bottom"><span title={ordem.clienteNome}>{ordem.clienteNome||'Cliente não informado'}</span><strong>{ordem.valorServico==null?'sem orçamento':Number(ordem.valorServico).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}</strong></div>
   {showDeliveryDate&&<p className="os-delivery-date">Entregue em <strong>{formatDate(ordem.dataSaida)}</strong></p>}
   {ordem.status==='NAO_AUTORIZADO'&&<p className="os-refused">Orçamento recusado</p>}
   {tone==='budget'&&<button type="button" className="os-budget-action" onClick={()=>onOpen(ordem.idOrdemServico)} disabled={disabled}>Orçar</button>}
 </article>
}
