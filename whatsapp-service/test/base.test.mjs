import {test} from 'node:test';
import assert from 'node:assert/strict';
import {normalizePhone,renderMessage,createQueue} from '../src/base.mjs';
test('telefones brasileiros e rejeicao de numeros invalidos',()=>{assert.equal(normalizePhone('(28) 99999-1234'),'5528999991234');assert.throws(()=>normalizePhone('123'));});
test('dois modelos configuraveis e sem interpolacao de codigo',()=>{assert.match(renderMessage({type:'ORCAMENTO',os:4,cliente:'Ana',equipamento:'PS5',valor:'180,00',diagnostico:'HDMI',servico:'Troca'},{}),/180,00/);assert.match(renderMessage({type:'PRONTO',os:4,cliente:'Ana',equipamento:'PS5'},{}),/pronto/);assert.throws(()=>renderMessage({type:'OUTRO'},{}));});
test('fila persistente impede duplicacao e nao reenvia resultado incerto',()=>{const q=createQueue(':memory:');const event={key:'os4-v1',type:'PRONTO',phone:'5528999991234',os:4,cliente:'Ana',equipamento:'PS5'};q.add(event);q.add(event);assert.equal(q.count(),1);const job=q.claim();assert.equal(q.claim(),null);q.finish(job.id,'INCERTO',null);assert.equal(q.claim(),null);q.close();});
