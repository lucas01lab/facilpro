/* FácilPro 4.3 — cálculo de juros simples por atraso.
   Compras antigas preservam o cálculo original. Compras parceladas calculam
   cada parcela separadamente; o parcelamento não acrescenta juros.
   Pagamentos de cada parcela liquidam juros vencidos primeiro e depois principal.
*/
(function(){
 'use strict';
 const cents=n=>Math.round((Number(n)+Number.EPSILON)*100);
 const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s||'')&&!isNaN(Date.parse(s+'T12:00:00Z'));
 const day=s=>validDate(s)?Date.parse(s+'T12:00:00Z')/86400000:null;
 const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
 const total=v=>(v.itens||[]).reduce((s,i)=>s+cents(i.preco)*Number(i.quantidade),0);
 const config=db=>({ativo:db?.configAtraso?.ativo===true,taxa:Number(db?.configAtraso?.taxa)||0});
 const rateOf=v=>(v.jurosAtraso?.ativo===true && Number.isFinite(Number(v.jurosAtraso?.taxa)))?Math.max(0,Math.min(2,Number(v.jurosAtraso.taxa))):0;
 const installmentCents=p=>Number.isSafeInteger(Number(p?.valorCentavos))?Number(p.valorCentavos):cents(p?.valor||0);
 function calcSingle(original,dueDate,rate,payments,asOf){
  const due=day(dueDate),end=day(asOf);let principal=Math.max(0,original),interest=0,interestTotal=0,daysLate=0,from=due,paid=0;
  const list=[...(Array.isArray(payments)?payments:[])].filter(p=>Number.isFinite(Number(p.valor))&&Number(p.valor)>=0).sort((a,b)=>String(a.data||'').localeCompare(String(b.data||'')));
  const accrue=to=>{
   if(due===null||to===null||from===null||to<=from||!rate||principal<=0)return;
   const start=Math.max(from,due),days=Math.max(0,to-start);
   if(days){const add=Math.round(principal*rate*days/3000);interest+=add;interestTotal+=add;daysLate+=days;}
   from=to;
  };
  for(const p of list){const value=cents(p.valor);const when=day(String(p.data||'').slice(0,10));if(end!==null&&when!==null&&when>end)continue;
   if(when!==null)accrue(when);
   paid+=value;const toInterest=Math.min(interest,value);interest-=toInterest;principal=Math.max(0,principal-(value-toInterest));
  }
  if(end!==null)accrue(end);
  const outstanding=principal+interest;
  const daysLateValue=outstanding>0&&due!==null&&end!==null?Math.max(0,end-due):0;
  return {original,paid,principal,interest,interestTotal,outstanding,daysLate:daysLateValue,overdue:daysLateValue>0?outstanding:0,rate};
 }
 function calcInstallment(v,parcel,asOf=today()){
  return calcSingle(installmentCents(parcel),parcel?.vencimento,rateOf(v),parcel?.pagamentos,asOf);
 }
 function calc(v,asOf=today()){
  if(Array.isArray(v?.parcelas)&&v.parcelas.length){
   const parts=v.parcelas.map(p=>calcInstallment(v,p,asOf));
   const entryPayments=(Array.isArray(v.pagamentos)?v.pagamentos:[]).filter(p=>Number.isFinite(Number(p.valor))&&Number(p.valor)>=0);
   const entryPaid=entryPayments.reduce((s,p)=>s+cents(p.valor),0);
   const paid=entryPaid+parts.reduce((s,p)=>s+p.paid,0);
   const principal=parts.reduce((s,p)=>s+p.principal,0);
   const interest=parts.reduce((s,p)=>s+p.interest,0);
   const interestTotal=parts.reduce((s,p)=>s+p.interestTotal,0);
   const outstanding=principal+interest;
   const daysLate=Math.max(0,...parts.filter(p=>p.outstanding>0).map(p=>p.daysLate));
   return {original:total(v),paid,principal,interest,interestTotal,outstanding,daysLate,overdue:parts.reduce((s,p)=>s+(p.overdue||0),0),rate:rateOf(v),installments:parts};
  }
  return calcSingle(total(v),v?.vencimento,rateOf(v),v?.pagamentos,asOf);
 }
 window.FACILPRO_ATRASO={calc,calcParcela:calcInstallment,config,today};
})();
