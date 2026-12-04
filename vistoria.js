/* FácilPro 4.4 — Vistoria automotiva opcional com fotos privadas no Supabase Storage. */
(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let currentAppointment=null;
  function data(){return window.FACILPRO_DATA?.()||null}
  function appointment(){const d=data();return d?.agenda?.find(a=>a.id===currentAppointment)||null}
  function client(){return window.FACILPRO_STORAGE_CLIENT||null}
  function ensureModal(){
    if($('vehicleInspectionModal'))return;
    const wrap=document.createElement('div');wrap.id='vehicleInspectionModal';wrap.className='cloud-modal';wrap.hidden=true;
    wrap.innerHTML=`<div class="cloud-modal-card vehicle-inspection-card" role="dialog" aria-modal="true" aria-labelledby="vehicleInspectionTitle">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:center"><h2 id="vehicleInspectionTitle">📷 Vistoria do veículo</h2><button type="button" class="secondary" id="viClose">Fechar</button></div>
      <p class="field-note">Registre opcionalmente as condições do veículo na chegada. As fotos ficam privadas e vinculadas a este atendimento.</p>
      <form id="viForm">
        <label for="viPlate">Placa</label><input id="viPlate" maxlength="10" placeholder="ABC1D23">
        <label for="viModel">Modelo do veículo</label><input id="viModel" maxlength="80" placeholder="Ex.: Honda Civic">
        <label for="viColor">Cor</label><input id="viColor" maxlength="40" placeholder="Ex.: Prata">
        <label for="viNotes">Riscos, amassados e observações</label><textarea id="viNotes" rows="3" maxlength="1500" placeholder="Descreva os danos já existentes e a localização deles..."></textarea>
        <button class="primary" type="submit">Salvar dados da vistoria</button>
      </form>
      <div style="border-top:1px solid #e2e8f0;margin-top:16px;padding-top:14px">
        <h3>Adicionar fotos</h3>
        <label for="viStage">Etapa das fotos</label><select id="viStage"><option value="entrada">Chegada / antes do serviço</option><option value="saida">Saída / depois do serviço</option></select>
        <label for="viFiles">Selecionar fotos (JPEG, PNG, WebP ou HEIC)</label><input id="viFiles" type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple>
        <p class="field-note">Até 15 MB por foto. Envie fotos nítidas dos lados, para-choques e danos existentes.</p>
        <button class="primary" id="viUpload" type="button">Enviar fotos para a nuvem</button>
        <p id="viStatus" role="status" class="field-note"></p>
      </div>
      <div id="viPhotos"></div>
    </div>`;
    document.body.appendChild(wrap);
    $('viClose').onclick=fechar;
    wrap.addEventListener('click',e=>{if(e.target===wrap)fechar()});
    $('viForm').addEventListener('submit',salvarDados);
    $('viUpload').addEventListener('click',enviarFotos);
  }
  function abrir(id){
    const d=data(),a=d?.agenda?.find(x=>x.id===id);
    if(!a)return alert('Atendimento não encontrado.');
    if(d.tipoNegocio!=='automotivo')return alert('A vistoria está disponível somente para Serviços automotivos.');
    if(!client())return alert('Conecte-se novamente ao FácilPro para acessar o armazenamento privado.');
    currentAppointment=id;ensureModal();
    const v=a.vistoria||{};
    $('viPlate').value=v.placa||'';$('viModel').value=v.modelo||'';$('viColor').value=v.cor||'';$('viNotes').value=v.observacoes||'';
    $('viFiles').value='';$('viStatus').textContent='';
    $('vehicleInspectionModal').hidden=false;
    renderPhotos();
  }
  function fechar(){if($('vehicleInspectionModal'))$('vehicleInspectionModal').hidden=true;currentAppointment=null}
  function salvarDados(e){
    e.preventDefault();const a=appointment();if(!a)return;
    a.vistoria={...(a.vistoria||{}),placa:$('viPlate').value.trim().toUpperCase(),modelo:$('viModel').value.trim(),cor:$('viColor').value.trim(),observacoes:$('viNotes').value.trim(),atualizadaEm:new Date().toISOString(),fotos:Array.isArray(a.vistoria?.fotos)?a.vistoria.fotos:[]};
    window.FACILPRO_SAVE?.();$('viStatus').textContent='Dados da vistoria salvos.';
  }
  async function enviarFotos(){
    const a=appointment(),d=data(),supabase=client(),files=[...($('viFiles').files||[])];
    if(!a||!d||!supabase)return;
    if(!a.vistoria){salvarDados(new Event('submit',{cancelable:true}));}
    if(!files.length)return $('viStatus').textContent='Selecione pelo menos uma foto.';
    if(files.some(f=>f.size>15728640))return $('viStatus').textContent='Cada foto deve ter no máximo 15 MB.';
    const allowed=['image/jpeg','image/png','image/webp','image/heic','image/heif'];
    if(files.some(f=>!allowed.includes(f.type)))return $('viStatus').textContent='Formato não permitido. Use JPEG, PNG, WebP ou HEIC.';
    $('viUpload').disabled=true;
    const status=$('viStatus');let ok=0;
    try{
      const {data:userData,error:userError}=await supabase.auth.getUser();
      if(userError||!userData?.user)throw new Error('Sessão expirada. Entre novamente.');
      a.vistoria=a.vistoria||{fotos:[]};
      a.vistoria.fotos=Array.isArray(a.vistoria.fotos)?a.vistoria.fotos:[];
      for(const file of files){
        const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
        const path=`${userData.user.id}/${a.id}/${crypto.randomUUID()}.${ext}`;
        status.textContent=`Enviando ${ok+1} de ${files.length}...`;
        const {error}=await supabase.storage.from('vistoria-veiculos').upload(path,file,{contentType:file.type,upsert:false});
        if(error)throw error;
        a.vistoria.fotos.push({path,nome:file.name,etapa:$('viStage').value,tamanho:file.size,criadaEm:new Date().toISOString()});
        ok++;
        window.FACILPRO_SAVE?.();
      }
      $('viFiles').value='';
      status.textContent=`${ok} foto(s) enviada(s) e salva(s) na nuvem.`;
      renderPhotos();
    }catch(err){status.textContent=`Falha no envio${ok?`. ${ok} foto(s) já foram salvas`:''}: ${err.message||'Erro desconhecido'}`;renderPhotos()}
    finally{$('viUpload').disabled=false}
  }
  async function renderPhotos(){
    const a=appointment(),box=$('viPhotos');if(!box)return;
    box.replaceChildren();if(!a?.vistoria?.fotos?.length){box.innerHTML='<p class="field-note">Nenhuma foto anexada ainda.</p>';return}
    const supabase=client();
    const heading=document.createElement('h3');heading.textContent='Fotos registradas';box.appendChild(heading);
    for(const photo of a.vistoria.fotos){
      const row=document.createElement('div');row.className='item';
      const info=document.createElement('div');
      const title=document.createElement('b');title.textContent=photo.etapa==='saida'?'Saída / depois':'Chegada / antes';
      const small=document.createElement('small');small.textContent=`${photo.nome||'Foto'} · ${new Date(photo.criadaEm).toLocaleString('pt-BR')}`;
      info.append(title,document.createElement('br'),small);row.appendChild(info);
      const open=document.createElement('button');open.type='button';open.className='secondary';open.textContent='Abrir foto';
      open.onclick=async()=>{const {data,error}=await supabase.storage.from('vistoria-veiculos').createSignedUrl(photo.path,300);if(error)return alert('Não foi possível abrir a foto: '+error.message);window.open(data.signedUrl,'_blank','noopener')};
      row.appendChild(open);box.appendChild(row);
    }
  }
  window.FACILPRO_VISTORIA={abrir};
  document.addEventListener('DOMContentLoaded',ensureModal);
})();