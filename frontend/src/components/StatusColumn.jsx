import React from 'react';
import OSCard from './OSCard';

export default function StatusColumn({group,onOpen,active,disabled}){
 return <section className={`status-column status-column--${group.id} ${active?'is-mobile-active':''}`} aria-labelledby={`column-${group.id}`}>
  <header><h2 id={`column-${group.id}`}>{group.label}</h2><span aria-label={`${group.orders.length} ${group.orders.length===1?'ordem':'ordens'}`}>{group.orders.length}</span></header>
  <div className="status-column-body">{group.orders.length?group.orders.map(o=><OSCard key={o.idOrdemServico} ordem={o} tone={group.id} onOpen={onOpen} disabled={disabled}/>):<p className="status-empty">Nada aqui</p>}</div>
 </section>
}
