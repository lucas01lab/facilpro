/* FácilPro 4.3 — Vendas, fiados e parcelas. Usa db e save() existentes. */
(function () {
  'use strict';
  const $v = key => document.getElementById(key);
  const cents = n => Math.round((Number(n) + Number.EPSILON) * 100);
  const asMoney = c => money(c / 100);
  const sum = list => list.reduce((total, n) => total + n, 0);
  let cart = [];
  const sales = () => { if (!Array.isArray(db.vendas)) db.vendas = []; return db.vendas; };
  // Never silently treat malformed historic purchases as zero or "paid".
  const invalidItems = v => !Array.isArray(v.itens) || !v.itens.length || v.itens.some(i =>
    !Number.isSafeInteger(Number(i.quantidade)) || Number(i.quantidade) < 1 ||
    i.quantidade == null || String(i.quantidade).trim() === '' ||
    !Number.isFinite(Number(i.preco)) || Number(i.preco) < 0
  );
  const totalCents = v => invalidItems(v) ? 0 : sum(v.itens.map(i => cents(i.preco) * Number(i.quantidade)));
  const allPayments = v => [...(Array.isArray(v.pagamentos)?v.pagamentos:[]), ...(Array.isArray(v.parcelas)?v.parcelas.flatMap(p=>Array.isArray(p.pagamentos)?p.pagamentos:[]):[])];
  const paidCents = v => sum(allPayments(v).map(p => Number.isFinite(Number(p.valor)) && Number(p.valor) >= 0 ? cents(p.valor) : 0));
  const late = v => window.FACILPRO_ATRASO.calc(v);
  const dueCents = v => late(v).outstanding;
  const safeId = s => String(s || '').replace(/[^a-zA-Z0-9_-]/g,'');

  function splitCents(total,count){const base=Math.floor(total/count),extra=total%count;return Array.from({length:count},(_,i)=>base+(i<extra?1:0));}
  function monthlyDate(first,offset){
    const [year,month,day]=first.split('-').map(Number);
    const target=new Date(year,month-1+offset,1),last=new Date(target.getFullYear(),target.getMonth()+1,0).getDate();
    const d=Math.min(day,last);
    return `${target.getFullYear()}-${String(target.getMonth()+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
  }
  function renderInstallmentPreview(){
    const box=$v('vParcelasPreview');if(!box)return;
    const count=Number($v('vParcelas').value||1),total=sum(cart.map(i=>cents(i.preco)*i.quantidade));
    const entryValue=Number($v('vEntrada').value||0),entry=Number.isFinite(entryValue)&&entryValue>0?cents(entryValue):0;
    const balance=Math.max(0,total-entry);
    if(!count||count===1){box.textContent=balance?'O saldo ficará em um único vencimento.':'Compra quitada na hora.';return;}
    if(!balance){box.textContent='A entrada quita a compra. Não serão criadas parcelas.';return;}
    const values=splitCents(balance,count);
    box.innerHTML=`<b>Prévia sem juros de parcelamento:</b> ${count} parcelas sobre o saldo de ${asMoney(balance)} — ${values.map((v,i)=>`${i+1}ª ${asMoney(v)}`).join(' · ')}.`;
  }
  function renderCart() {
    $v('vCarrinho').innerHTML = cart.map((i,index) => `<div class="fiado-cartrow"><span><b>${esc(i.nome)}</b><br><small>${i.quantidade} × ${money(i.preco)} = ${asMoney(cents(i.preco)*i.quantidade)}</small></span><button type="button" class="secondary danger" onclick="FACILPRO_VENDAS.remover(${index})">Remover</button></div>`).join('') || '<p class="muted">Adicione os produtos desta compra.</p>';
    $v('vTotal').textContent = 'Total da compra: ' + asMoney(sum(cart.map(i=>cents(i.preco)*i.quantidade)));
    renderInstallmentPreview();
  }
  function currentProduct() {
    const found=db.servicos.find(s=>s.id===$v('vProduto').value);
    $v('vPreco').value=found ? Number(found.preco).toFixed(2) : '';
  }
  function addProduct() {
    const product=db.servicos.find(s=>s.id===$v('vProduto').value);
    const qty=Number($v('vQtd').value),price=Number($v('vPreco').value);
    if(!product)return alert('Escolha um produto cadastrado em Produtos e serviços.');
    if(!Number.isSafeInteger(qty)||qty<1||qty>100000)return alert('Informe uma quantidade válida.');
    if($v('vPreco').value===''||!Number.isFinite(price)||price<0||price>1000000)return alert('Informe um preço unitário válido.');
    if(sum(cart.map(i=>cents(i.preco)*i.quantidade))+cents(price)*qty>100000000)return alert('Compra acima do limite de R$ 1.000.000,00.');
    cart.push({id:product.id,nome:product.nome,quantidade:qty,preco:Math.round(price*100)/100});
    $v('vQtd').value='1';renderCart();
  }
  function register(e) {
    e.preventDefault();
    const cliente=$v('vCliente').value,entry=Number($v('vEntrada').value||0),count=Number($v('vParcelas').value||1);
    if(!db.clientes.some(c=>c.id===cliente))return alert('Selecione um cliente cadastrado.');
    if(!cart.length)return alert('Adicione pelo menos um produto.');
    if(!Number.isInteger(count)||count<1||count>12)return alert('Escolha de 1 a 12 parcelas.');
    const amount=sum(cart.map(i=>cents(i.preco)*i.quantidade));
    if(!Number.isFinite(entry)||entry<0||cents(entry)>amount)return alert('O valor pago não pode ser negativo nem ultrapassar o total.');
    const entryCents=cents(entry),balance=amount-entryCents,due=$v('vVencimento').value;
    if(due && !/^\d{4}-\d{2}-\d{2}$/.test(due))return alert('Informe uma data de vencimento válida.');
    if(balance>0 && count>1 && count>balance)return alert('O saldo é muito baixo para essa quantidade de parcelas. Reduza o número de parcelas.');
    if(balance>0 && count>1 && !due)return alert('Informe a data do primeiro vencimento para gerar as parcelas.');
    if(db.configAtraso?.ativo && balance>0 && !due)return alert('Informe o vencimento para uma venda fiada com juros por atraso ativados.');
    const now=new Date().toISOString();
    const venda={id:id(),cliente,data:now,vencimento:due,itens:cart.map(i=>({...i})),pagamentos:entryCents>0?[{id:id(),valor:entryCents/100,data:now}]:[],jurosAtraso:{ativo:db.configAtraso?.ativo===true && balance>0, taxa:Number(db.configAtraso?.taxa)||0}};
    if(count>1 && balance>0){
      const values=splitCents(balance,count);
      venda.parcelamento={quantidade:count,semJuros:true};
      venda.parcelas=values.map((value,index)=>({id:id(),numero:index+1,valorCentavos:value,vencimento:monthlyDate(due,index),pagamentos:[]}));
    }
    sales().push(venda);
    cart=[];$v('fVenda').reset();renderCart();save();msg(count>1&&balance>0?'Compra parcelada salva e saldo atualizado':'Compra salva e saldo atualizado');
  }
  function payment(key,partIndex) {
    const v=sales().find(x=>x.id===key);if(!v)return;
    if(invalidItems(v))return alert('Esta compra contém itens inválidos. Não registre pagamentos até corrigir os dados.');
    const isInstallment=Array.isArray(v.parcelas)&&v.parcelas.length>0;
    const parcel=isInstallment?v.parcelas[Number(partIndex)]:null;
    if(isInstallment && (!parcel || !Number.isInteger(Number(partIndex))))return alert('Selecione uma parcela para registrar o pagamento.');
    const state=isInstallment?window.FACILPRO_ATRASO.calcParcela(v,parcel):late(v);
    const outstanding=state.outstanding;if(!outstanding)return alert('Essa parcela/compra já está quitada.');
    const label=isInstallment?`Parcela ${parcel.numero} de ${v.parcelas.length}`:'compra';
    const raw=prompt(`Valor recebido na ${label} (R$). Saldo: ${asMoney(outstanding)}`);
    if(raw===null)return;
    const value=Number(raw.trim().replace(/\s/g,'').replace(',','.'));
    if(!Number.isFinite(value)||value<=0||cents(value)>outstanding || cents(value)<1)return alert('Digite um pagamento positivo, de até '+asMoney(outstanding));
    if(!confirm('Confirmar recebimento de '+asMoney(cents(value))+'?'))return;
    const target=isInstallment?(parcel.pagamentos ||= []):(v.pagamentos ||= []);
    target.push({id:id(),valor:Math.round(value*100)/100,data:new Date().toISOString()});
    save();msg(isInstallment?'Pagamento da parcela registrado':'Pagamento parcial registrado');
  }
  function deleteSale(key) {
    const list=sales();
    const v=list.find(x=>x.id===key);
    if(!v)return alert('Compra não encontrada. Atualize a página e tente novamente.');
    const person=db.clientes.find(c=>c.id===v.cliente);
    const hasPayments=allPayments(v).length>0;
    const summary=invalidItems(v)?'Registro com itens inconsistentes':
      'Total '+asMoney(totalCents(v))+'; saldo '+asMoney(dueCents(v));
    if(!confirm('Excluir permanentemente a compra de '+(person?.nome||'cliente')+'?\n'+summary+
      (hasPayments?'\nATENÇÃO: pagamentos registrados nesta compra também serão excluídos do histórico e do financeiro.':'')+
      '\nEssa operação não pode ser desfeita sem restaurar um backup.'))return;
    db.vendas=list.filter(x=>x.id!==key);
    save();
    msg('Compra excluída. Valores financeiros recalculados.');
  }
  let currentReceipt={message:'',phone:''};
  function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
  function receipt(clientKey) {
    const client=db.clientes.find(c=>c.id===clientKey);if(!client)return;
    const list=sales().filter(v=>v.cliente===clientKey).sort((a,b)=>a.data.localeCompare(b.data));
    const valid=list.filter(v=>!invalidItems(v));
    const total=sum(valid.map(totalCents)),paid=sum(valid.map(paidCents)),due=sum(valid.map(dueCents));
    const canvas=$v('receiptCanvas');
    if(!canvas)return alert('Não foi possível localizar a área do comprovante. Atualize a página e tente novamente.');
    canvas.width=900;canvas.height=Math.max(1200,1100+valid.reduce((n,v)=>n+180+(v.itens||[]).length*42+(v.parcelas||[]).length*34,0));
    const ctx=canvas.getContext('2d');
    if(!ctx)return alert('Seu navegador não conseguiu preparar a imagem do comprovante.');
    ctx.fillStyle='#f1f5f9';ctx.fillRect(0,0,900,canvas.height);
    ctx.fillStyle='#14243b';ctx.fillRect(0,0,900,245);
    ctx.fillStyle='#22c55e';ctx.beginPath();ctx.arc(790,85,105,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#fff';ctx.font='bold 56px Arial';ctx.fillText('FácilPro',60,100);
    ctx.font='26px Arial';ctx.fillText('SEU NEGÓCIO ORGANIZADO',62,150);
    ctx.font='bold 34px Arial';ctx.fillText('COMPROVANTE DE COMPRAS',60,215);
    let y=315;ctx.fillStyle='#fff';roundRect(ctx,45,y,810,125,22);ctx.fill();
    ctx.fillStyle='#64748b';ctx.font='22px Arial';ctx.fillText('CLIENTE',75,y+42);
    ctx.fillStyle='#14243b';ctx.font='bold 34px Arial';ctx.fillText(String(client.nome||'Cliente').slice(0,35),75,y+88);
    y+=165;
    for(const v of valid){
      ctx.fillStyle='#fff';roundRect(ctx,45,y,810,180+(v.itens||[]).length*42+(v.parcelas||[]).length*34,18);ctx.fill();
      ctx.fillStyle='#2563eb';ctx.font='bold 24px Arial';ctx.fillText(new Date(v.data).toLocaleDateString('pt-BR')+(v.vencimento?' · Vencimento '+v.vencimento.split('-').reverse().join('/') :''),75,y+40);
      let iy=y+82;ctx.fillStyle='#334155';ctx.font='22px Arial';
      for(const item of v.itens||[]){ctx.fillText(`${item.quantidade} × ${String(item.nome).slice(0,34)}`,75,iy);ctx.textAlign='right';ctx.fillText(asMoney(cents(item.preco)*item.quantidade),820,iy);ctx.textAlign='left';iy+=42;}
      if(Array.isArray(v.parcelas)&&v.parcelas.length){ctx.fillStyle='#2563eb';ctx.font='bold 19px Arial';ctx.fillText(`${v.parcelas.length} parcelas sem juros de parcelamento:`,75,iy+4);iy+=31;for(const part of v.parcelas){const st=window.FACILPRO_ATRASO.calcParcela(v,part);ctx.fillStyle='#475569';ctx.font='18px Arial';ctx.fillText(`${part.numero}ª · ${asMoney(part.valorCentavos)} · vence ${part.vencimento.split('-').reverse().join('/')} · saldo ${asMoney(st.outstanding)}`,75,iy);iy+=30;}}ctx.fillStyle='#64748b';ctx.font='bold 21px Arial';ctx.fillText('Total '+asMoney(totalCents(v))+'  ·  Pago '+asMoney(paidCents(v)),75,iy+8);y=iy+55;
    }
    y+=10;ctx.fillStyle='#14243b';roundRect(ctx,45,y,810,235,22);ctx.fill();
    ctx.fillStyle='#cbd5e1';ctx.font='24px Arial';ctx.fillText('RESUMO FINANCEIRO',75,y+48);
    ctx.fillStyle='#fff';ctx.font='26px Arial';ctx.fillText('Total comprado',75,y+100);ctx.textAlign='right';ctx.fillText(asMoney(total),820,y+100);
    ctx.textAlign='left';ctx.fillText('Total pago',75,y+150);ctx.textAlign='right';ctx.fillStyle='#86efac';ctx.fillText(asMoney(paid),820,y+150);
    ctx.textAlign='left';ctx.fillStyle='#fff';ctx.font='bold 30px Arial';ctx.fillText('Saldo em aberto',75,y+205);ctx.textAlign='right';ctx.fillStyle='#fca5a5';ctx.fillText(asMoney(due),820,y+205);ctx.textAlign='left';
    y+=285;ctx.fillStyle='#64748b';ctx.font='22px Arial';ctx.textAlign='center';ctx.fillText('Obrigado pela preferência!',450,y);ctx.font='18px Arial';ctx.fillText('Comprovante gerado pelo FácilPro · '+new Date().toLocaleString('pt-BR'),450,y+35);ctx.textAlign='left';
    const lines=valid.flatMap(v=>{
      const rows=['',new Date(v.data).toLocaleDateString('pt-BR')+':',...(v.itens||[]).map(i=>`${i.quantidade}x ${i.nome} — ${asMoney(cents(i.preco)*i.quantidade)}`)];
      if(Array.isArray(v.parcelas)&&v.parcelas.length){rows.push('Parcelamento sem juros:');for(const p of v.parcelas){const st=window.FACILPRO_ATRASO.calcParcela(v,p);rows.push(`${p.numero}ª parcela: ${asMoney(p.valorCentavos)} · vence ${p.vencimento.split('-').reverse().join('/')} · saldo ${asMoney(st.outstanding)}`);}}
      rows.push(`Total: ${asMoney(totalCents(v))} | Pago: ${asMoney(paidCents(v))}`);return rows;
    });
    const message=`Comprovante FácilPro — ${client.nome}\n${lines.join('\n')}\n\nTotal comprado: ${asMoney(total)}\nTotal pago: ${asMoney(paid)}\nSaldo em aberto (incluindo juros aplicáveis): ${asMoney(due)}`;
    let phone=(client.fone||'').replace(/\D/g,'');if(phone.length===10||phone.length===11)phone='55'+phone;
    currentReceipt={message,phone:phone.length>=12?phone:''};
    const modal=$v('receiptModal');
    if(!modal)return alert('A janela do comprovante não está disponível.');
    modal.hidden=false;
  }
  function downloadReceipt(){const canvas=$v('receiptCanvas');canvas.toBlob(blob=>{if(!blob)return alert('Não foi possível gerar a imagem.');const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='comprovante-facilpro.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);},'image/png');}
  function printReceipt(){const data=$v('receiptCanvas').toDataURL('image/png'),w=window.open('','_blank');if(!w)return alert('Permita janelas pop-up para salvar o PDF.');w.document.write(`<html><head><title>Comprovante FácilPro</title><style>body{margin:0;text-align:center}img{width:100%;max-width:750px}@media print{img{max-width:100%}}</style></head><body><img src="${data}"><script>window.onload=()=>window.print()<\/script></body></html>`);w.document.close();}
  async function sendReceipt(){
    const canvas=$v('receiptCanvas');
    if(!canvas)return alert('Não foi possível localizar a imagem do comprovante. Gere o comprovante novamente.');
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob)return alert('Não foi possível preparar a imagem do comprovante.');
    const file=new File([blob],'comprovante-facilpro.png',{type:'image/png'});
    const shareData={files:[file],title:'Comprovante FácilPro',text:currentReceipt.message};
    if(navigator.share && navigator.canShare && navigator.canShare({files:[file]})){
      try{await navigator.share(shareData);}
      catch(err){if(err && err.name!=='AbortError')alert('Não foi possível compartilhar a imagem. Tente baixar o comprovante e anexá-lo no WhatsApp.');}
      return;
    }
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download='comprovante-facilpro.png';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),3000);
    const wa='https://wa.me/'+currentReceipt.phone+'?text='+encodeURIComponent(currentReceipt.message);
    alert('Seu navegador não permite anexar a imagem diretamente. A imagem foi baixada. No WhatsApp, anexe o arquivo comprovante-facilpro.png à conversa.');
    window.open(wa,'_blank','noopener');
  }

  let lastRateKey=null;
  function render() {
    if(!$v('vCliente'))return;
    const rateKey=JSON.stringify(window.FACILPRO_ATRASO.config(db));
    if(rateKey!==lastRateKey){renderRate();lastRateKey=rateKey;}
    const choice=$v('vCliente').value,prodChoice=$v('vProduto').value;
    $v('vCliente').innerHTML=opts(db.clientes);$v('vCliente').value=choice;
    $v('vProduto').innerHTML=opts(db.servicos);$v('vProduto').value=prodChoice;
    if(!prodChoice && db.servicos.length){$v('vProduto').value=db.servicos[0].id;currentProduct();}
    renderCart();
    const search=($v('vBusca').value||'').toLocaleLowerCase('pt-BR').trim();
    const groups=db.clientes.filter(c=>sales().some(v=>v.cliente===c.id) && c.nome.toLocaleLowerCase('pt-BR').includes(search));
    $v('vResumo').innerHTML=groups.map(c=>{
      const list=sales().filter(v=>v.cliente===c.id).sort((a,b)=>b.data.localeCompare(a.data));
      const valid=list.filter(v=>!invalidItems(v));
      const badCount=list.length-valid.length;
      const all=sum(valid.map(totalCents)),paid=sum(valid.map(paidCents)),due=sum(valid.map(dueCents)),juros=sum(valid.map(v=>late(v).interest));
      return `<article class="fiado-cliente"><h3>${esc(c.nome)}</h3><div class="fiado-line">${list.length} compra(s) · Total válido: <b>${asMoney(all)}</b> · Pago: ${asMoney(paid)}</div>${juros?`<div class="fiado-line">Juros pendentes: <b>${asMoney(juros)}</b></div>`:''}<div class="fiado-line ${due?'fiado-saldo':'fiado-pago'}">${due?'Em aberto: ':'Saldo em aberto: '}${asMoney(due)}</div>${badCount?`<p class="fiado-note" style="color:#b91c1c"><b>Atenção:</b> ${badCount} compra(s) com dados inconsistentes, fora dos totais acima. Confira ou exclua apenas os registros errados.</p>`:''}<div class="actions"><button type="button" class="secondary" onclick="FACILPRO_VENDAS.compartilhar('${safeId(c.id)}')">Gerar comprovante profissional</button></div><details><summary>Ver compras e pagamentos</summary>${list.map(v=>{
        const broken=invalidItems(v);
        const info=broken?null:late(v);
        const remaining=broken?0:dueCents(v),dueDate=v.vencimento ? v.vencimento.split('-').reverse().join('/') : 'Sem vencimento';
        const items=(v.itens||[]).map(i=>`${esc(i.nome||'Produto não identificado')} (${broken && (!Number.isSafeInteger(Number(i.quantidade)) || i.quantidade==null)?'quantidade inválida':esc(i.quantidade)} × ${money(i.preco)})`).join('<br>');
        const details=broken?'<div class="fiado-line" style="color:#b91c1c"><b>Registro inconsistente: quantidade/preço inválido. Não contado no resumo.</b></div>':`<div class="fiado-line">Total: ${asMoney(totalCents(v))} · Pago: ${asMoney(paidCents(v))} · <strong>Saldo: ${asMoney(remaining)}</strong>${info.interest?`<br>Juros por atraso em aberto: ${asMoney(info.interest)} · ${info.daysLate} dia(s) de atraso · ${info.rate}% ao mês`:''}</div>`;
        const installmentRows=Array.isArray(v.parcelas)?v.parcelas.map((part,index)=>{const st=window.FACILPRO_ATRASO.calcParcela(v,part),date=part.vencimento?part.vencimento.split('-').reverse().join('/'):'Sem vencimento',status=st.outstanding?(st.daysLate>0?'Atrasada':'Pendente'):'Paga';return `<div class="fiado-line" style="padding:6px 0;border-top:1px solid #e5eaf3"><b>${part.numero}ª/${v.parcelas.length} parcela · ${status}</b><br>Valor: ${asMoney(Number(part.valorCentavos)||0)} · Vencimento: ${esc(date)}<br>Pago: ${asMoney(st.paid)} · Saldo: <strong>${asMoney(st.outstanding)}</strong>${st.interest?` · Juros por atraso: ${asMoney(st.interest)}`:''}${st.outstanding?`<br><button type="button" class="secondary" onclick="FACILPRO_VENDAS.pagar('${safeId(v.id)}',${index})">+ Receber esta parcela</button>`:''}</div>`;}).join(''):'';
        const payCount=allPayments(v).length;
        return `<div class="fiado-venda"><b>${esc(new Date(v.data).toLocaleDateString('pt-BR'))}</b> · ${broken?'Revisar dados':remaining?'Fiado / parcial':'Quitada'}<div class="fiado-line">${items}</div>${details}${installmentRows?`<div class="fiado-note"><b>Parcelamento em ${v.parcelas.length} vezes sem juros de parcelamento</b></div>${installmentRows}`:`<div class="fiado-note">Vencimento: ${esc(dueDate)} · ${payCount} pagamento(s)</div>${!broken&&remaining?`<button type="button" class="secondary" onclick="FACILPRO_VENDAS.pagar('${safeId(v.id)}')">+ Registrar pagamento</button>`:''}` }<button type="button" class="secondary danger" onclick="FACILPRO_VENDAS.excluir('${safeId(v.id)}')">Excluir compra</button></div>`;
      }).join('')}</details></article>`;
    }).join('') || '<p class="muted">Nenhuma compra registrada para essa busca.</p>';
  }
  function renderRate(){
    const c=window.FACILPRO_ATRASO.config(db),field=$v('jurosTaxa');
    $v('jurosAtivo').checked=c.ativo;
    field.value=['0.5','1','2'].includes(String(c.taxa))?String(c.taxa):'custom';
    $v('jurosOutro').value=String(c.taxa);
    $v('jurosOutroBox').hidden=field.value!=='custom';
    $v('jurosEstado').textContent=c.ativo?'Ativo: '+c.taxa.toLocaleString('pt-BR')+'% ao mês para novas vendas.':'Desativado: novas vendas sem juros automáticos.';
  }
  $v('jurosTaxa').addEventListener('change',()=>{$v('jurosOutroBox').hidden=$v('jurosTaxa').value!=='custom';});
  $v('fAtraso').addEventListener('submit',e=>{
    e.preventDefault(); const select=$v('jurosTaxa').value;
    const rate=Number(select==='custom'?$v('jurosOutro').value:select);
    if(!Number.isFinite(rate)||rate<0||rate>2|| (select==='custom' && $v('jurosOutro').value===''))return alert('Informe uma taxa entre 0 e 2% ao mês.');
    db.configAtraso={ativo:$v('jurosAtivo').checked,taxa:rate};
    save();renderRate();msg('Taxa padrão salva para novas vendas.');
  });
  $v('vProduto').addEventListener('change',currentProduct);
  $v('vAdicionar').addEventListener('click',addProduct);
  $v('vParcelas').addEventListener('change',renderInstallmentPreview);
  $v('vEntrada').addEventListener('input',renderInstallmentPreview);
  $v('vBusca').addEventListener('input',render);
  $v('fVenda').addEventListener('submit',register);
  window.FACILPRO_VENDAS={render,pagar:payment,excluir:deleteSale,compartilhar:receipt,fecharComprovante(){ const modal=$v('receiptModal');if(modal)modal.hidden=true; },baixarImagem:downloadReceipt,salvarPDF:printReceipt,whatsapp:sendReceipt,remover(index){cart.splice(index,1);renderCart();}};
  render();
})();
