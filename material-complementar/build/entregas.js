
/* ---------- entregas semanais (NT) ---------- */
const DIA=864e5;
const dLoc=(s,h=0,mi=0)=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,h,mi)};
const dBR=t=>t.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit'});
const SEM=SEMANAS.map(s=>{const ab=dLoc(s.seg);return Object.assign({},s,{ab,prazo:new Date(ab.getTime()+6*DIA+(23*60+59)*6e4),lib:new Date(ab.getTime()+8*DIA+18*36e5)})});
let rotDb={},rotBanco={},libAll={},casosDb={},espDb={},meusEnv={},minhasNotas={},bancoDb={},envAll={},corrAll={},nomes={},assetsCap=null,dlCap2=undefined,syncing=false;
const libs={};
function lib(src){return libs[src]||(libs[src]=new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{delete libs[src];no(new Error('lib'))};document.head.appendChild(s)}))}
const PDFLIB='https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
const PDFJS='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',PDFJSW='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
async function pdfImgs(blob,max=10){
 await lib(PDFJSW);await lib(PDFJS);pdfjsLib.GlobalWorkerOptions.workerSrc=PDFJSW;
 const doc=await pdfjsLib.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;const out=[];
 for(let i=1;i<=Math.min(doc.numPages,max);i++){const p=await doc.getPage(i);const v0=p.getViewport({scale:1});const v=p.getViewport({scale:Math.min(2.2,1500/v0.width)});const cv=document.createElement('canvas');cv.width=Math.round(v.width);cv.height=Math.round(v.height);await p.render({canvasContext:cv.getContext('2d'),viewport:v}).promise;out.push(await new Promise(r=>cv.toBlob(r,'image/jpeg',.82)))}
 return {imgs:out,pages:doc.numPages};
}
/* arquivo original do aluno como PDF (enviado em PDF ou como páginas JPG) */
async function origPdf(env){
 if(env.local)return env.local;
 if(Array.isArray(env.im)&&env.im.length){const bs=[];for(const id of env.im.slice(0,12))bs.push(await (await fetch('/_blob/'+encodeURIComponent(id))).blob());return imgsToPdf(bs)}
 return (await fetch('/_blob/'+encodeURIComponent(env.a))).blob();
}
async function imgsToPdf(files){
 await lib(PDFLIB);const {PDFDocument}=PDFLib;const pdf=await PDFDocument.create();
 for(const f of files){const b=await shrink(f);const im=await pdf.embedJpg(new Uint8Array(await b.arrayBuffer()));const W=595.28,H=841.89,k=Math.min(W/im.width,H/im.height);const pg=pdf.addPage([W,H]);pg.drawImage(im,{x:(W-im.width*k)/2,y:(H-im.height*k)/2,width:im.width*k,height:im.height*k})}
 return new Blob([await pdf.save()],{type:'application/pdf'});
}
const ntDe=(notas,etapa,ate)=>{const ss=SEM.filter(s=>s.etapa===etapa&&(!ate||s.lib<=ate));if(!ss.length)return 0;return ss.reduce((a,s)=>a+(notas&&notas[s.id]?Math.max(0,Math.min(5,Number(notas[s.id].n)||0)):0),0)/ss.length*0.6};
const notaFmt=n=>fmt(Math.max(0,Math.min(5,Number(n)||0)));
function estado(s,now=new Date()){return now<s.ab?'fechada':now<=s.prazo?'aberta':now<s.lib?'correcao':'devolvida'}

function renderEntregas(){
 const box=$('#entList');if(!box)return;const now=new Date();
 if(!db||!uid){box.innerHTML='<div class="info">As entregas funcionam com a plataforma aberta no Claude, com a sua conta da turma.</div>';return}
 $('#ntN1').textContent=fmt(ntDe(minhasNotas,'N1',now));
 $('#ntN2').textContent=fmt(ntDe(minhasNotas,'N2',now));
 box.innerHTML=SEM.map(s=>{
  const st=estado(s,now),c=casosDb[s.id],e=meusEnv[s.id],n=st==='devolvida'?minhasNotas[s.id]:null,esp=espDb[s.id];
  const head=`<div class="eh"><span class="k">Entrega ${String(s.n).padStart(2,'0')} · ${s.etapa}</span><span class="tag">${dBR(s.ab)} a ${dBR(s.prazo)}</span></div><h3>${st==='fechada'?esc(s.tema):esc(c?c.t:s.tema)}</h3>`;
  if(st==='fechada')return `<div class="card ent off">${head}<p class="mute small">${ic('clock')} Abre na segunda-feira, ${dBR(s.ab)}. Leitura prévia: ${esc(s.leitura)}.</p></div>`;
  let body=c?`<details class="enun"${st==='aberta'?' open':''}><summary>Enunciado</summary><div class="tx">${esc(c.enun)}</div></details>`:'<p class="mute small">O enunciado será publicado em instantes.</p>';
  if(st==='aberta')body+=`<div class="up"><p class="small">Escreva a peça à mão na folha de resposta, digitalize (PDF ou fotos de todas as páginas, em ordem) e envie até <b>domingo, ${dBR(s.prazo)}, 23h59</b>. Você pode reenviar até o prazo; vale o último arquivo.</p><div class="row"><label class="btn sm">${ic('upload')}Escolher arquivo<input type="file" accept="application/pdf,image/*" multiple hidden data-up="${s.id}"></label><span class="msg" id="um${s.id}">${e?`Enviado em ${esc(new Date(e.at).toLocaleString('pt-BR'))} · ${Number(e.pg)||1} página(s)`:'Nenhum arquivo enviado.'}</span></div></div>`;
  else if(st==='correcao')body+=`<p class="small">${e?`${ic('check')} Recebido em ${esc(new Date(e.at).toLocaleString('pt-BR'))}.`:'<b>Não enviado.</b>'} Em correção. A devolução sai na terça-feira, ${dBR(s.lib)}, às 18h.</p>`;
  else{
   if(!e)body+='<p class="small"><b>Não enviado:</b> nota 0,00 nesta entrega.</p>';
   else if(!n)body+='<p class="small">Recebido. A correção ainda não foi lançada pelo professor.</p>';
   else body+=`<div class="res"><div class="score"><b>${notaFmt(n.n)}</b><span class="mute">/ 5,00</span></div><div class="row"><button class="btn sm pri" data-pdf="${s.id}">${ic('down')}Baixar PDF corrigido</button><span class="msg" id="pm${s.id}"></span></div></div>${n.obs?`<div class="info"><b>Observação do professor:</b> ${esc(n.obs)}</div>`:''}<details><summary>Correção item a item</summary><div class="scroll"><table class="t"><thead><tr><th>Item do espelho</th><th class="n">Nota</th></tr></thead><tbody>${(Array.isArray(n.itens)?n.itens:[]).map(i=>`<tr><td>${esc(i.item)}<div class="mute small">${esc(i.comentario)}</div></td><td class="n">${fmt(i.nota)} / ${fmt(i.max)}</td></tr>`).join('')}</tbody></table></div></details>`;
   if(esp&&!e)body+='<p class="mute small">O espelho fica disponível só para quem entregou a peça.</p>';
   if(esp&&e)body+=`<details><summary>Espelho oficial · peça: ${esc(PN[esp.pid]||'')}</summary><div class="scroll"><table class="t"><tbody>${(esp.esp||[]).map(x=>`<tr><td>${esc(x[0])}</td><td class="n">${fmt(x[1])}</td></tr>`).join('')}</tbody></table></div>${esp.nota?`<p class="small">${esc(esp.nota)}</p>`:''}</details>`;
  }
  return `<div class="card ent">${head}${body}</div>`;
 }).join('');
 box.querySelectorAll('[data-up]').forEach(i=>i.onchange=()=>enviar(i.dataset.up,[...i.files]));
 box.querySelectorAll('[data-pdf]').forEach(b=>b.onclick=()=>baixarCorrigido(b.dataset.pdf,uid,b));
}
async function enviar(sid,files){
 const m=$('#um'+sid);const s=SEM.find(x=>x.id===sid);
 if(!files.length)return;if(s&&new Date()>s.prazo){m.textContent='Prazo encerrado.';return}
 if(!assetsCap){m.textContent='Seu acesso não permite enviar arquivos. Peça ao professor acesso de Colaborador à plataforma.';return}
 try{
  m.textContent='Preparando o arquivo…';
  let blob;const pdfs=files.filter(f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name));
  if(pdfs.length)blob=pdfs[0];else blob=await imgsToPdf(files.slice(0,12));
  if(blob.size>30*1048576){m.textContent='Arquivo acima de 30 MB. Digitalize com resolução menor.';return}
  let pg=files.length;try{await lib(PDFLIB);pg=(await PDFLib.PDFDocument.load(new Uint8Array(await blob.arrayBuffer()),{ignoreEncryption:true})).getPageCount()}catch(e){}
  m.textContent='Enviando…';
  let ids=null,up=null;
  try{up=await assetsCap.upload(blob,{type:'application/pdf'})}
  catch(e){
   if(!(e&&e.code==='unsupported_type'))throw e;
   // conta de fora da organização: o PDF não é aceito; envia as páginas como imagens JPG
   m.textContent='Convertendo as páginas em imagens…';
   const pgs=pdfs.length?(await pdfImgs(blob,12)).imgs:await Promise.all(files.slice(0,12).map(shrink));
   ids=[];for(let i=0;i<pgs.length;i++){m.textContent=`Enviando página ${i+1} de ${pgs.length}…`;ids.push((await assetsCap.upload(pgs[i],{type:'image/jpeg'})).id)}
   pg=ids.length;
  }
  const ref=db.doc('envios/'+uid);const cur=await ref.get();const d=cur.exists?Object.assign({},cur.data()):{};
  d[sid]=Object.assign({a:ids?ids[0]:up.id,at:new Date().toISOString(),pg,nome:String(files[0].name||'').slice(0,120)},ids?{im:ids}:{});
  await ref.set(d);meusEnv=d;renderEntregas();renderPraticos();
 }catch(e){m.textContent=e&&e.code==='unsupported_type'?String(e.message||'Tipo de arquivo não aceito.'):e&&e.code==='quota_or_state'?'Armazenamento da plataforma cheio. Avise o professor.':'Não consegui enviar. Tente de novo.'}
}

/* PDF corrigido */
const W1252=/[^\x20-\x7E\xA0-\xFF€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ\n]/g;
const w1252=t=>String(t??'').normalize('NFC').replace(/[≥]/g,'>=').replace(/[≤]/g,'<=').replace(/\t/g,' ').replace(W1252,'');
async function baixarCorrigido(sid,aluno,btn){
 const m=aluno===TESTE?$('#tsMsg'):$('#pm'+sid)||$('#cm');if(btn)btn.disabled=true;if(m)m.textContent='Montando o PDF…';
 try{
  const env=(aluno===TESTE?tsEnv:aluno===uid?meusEnv:envAll[aluno]||{})[sid];const n=(aluno===TESTE?tsCorr:aluno===uid&&!isOwner?minhasNotas:corrAll[aluno]||minhasNotas)[sid];
  if(!env||!n)throw new Error('dados');
  await lib(PDFLIB);const {PDFDocument,StandardFonts,rgb}=PDFLib;
  const out=await PDFDocument.create();const F=await out.embedFont(StandardFonts.Helvetica),FB=await out.embedFont(StandardFonts.HelveticaBold);
  let bg=null;try{bg=await out.embedJpg(new Uint8Array(await (await fetch('material/timbrado.jpg')).arrayBuffer()))}catch(e){}
  const s=SEM.find(x=>x.id===sid),c=casosDb[sid]||(isOwner&&bancoDb[sid])||{},esp=espDb[sid]||(aluno===TESTE?bancoDb[sid]:null);
  const mm=v=>v*72/25.4,W=595.28,H=841.89,L=mm(25),R=W-mm(22),TOP=H-mm(37),BOT=mm(44);
  let pg,y;const navy=rgb(0,.255,.506),ink=rgb(.11,.14,.2),mute=rgb(.36,.4,.47),red=rgb(.7,.1,.1);
  const nova=()=>{pg=out.addPage([W,H]);if(bg)pg.drawImage(bg,{x:0,y:0,width:W,height:H});y=TOP};
  const wrap=(t,f,sz,w)=>{const lines=[];for(const par of w1252(t).split('\n')){let cur='';for(const wd of par.split(' ')){const tt=cur?cur+' '+wd:wd;if(f.widthOfTextAtSize(tt,sz)>w&&cur){lines.push(cur);cur=wd}else cur=tt}lines.push(cur)}return lines};
  const txt=(t,{f=F,sz=10,c=ink,x=L,w=R-L,lh=1.35,gap=4}={})=>{for(const l of wrap(t,f,sz,w)){if(y-sz<BOT)nova();pg.drawText(l,{x,y:y-sz,size:sz,font:f,color:c});y-=sz*lh}y-=gap};
  const bar=t=>{if(y-22<BOT)nova();pg.drawRectangle({x:L,y:y-18,width:R-L,height:18,color:navy});const tw=FB.widthOfTextAtSize(w1252(t),9.5);pg.drawText(w1252(t),{x:(L+R-tw)/2,y:y-12.5,size:9.5,font:FB,color:rgb(1,1,1)});y-=28};
  nova();
  txt('PRÁTICA JURÍDICA SIMULADA IV – PENAL · DEVOLUTIVA DA ENTREGA '+String(s.n).padStart(2,'0'),{f:FB,sz:8,c:navy,gap:2});
  txt(c.t||s.tema,{f:FB,sz:16,c:rgb(0,.18,.32),gap:2});
  txt(`${s.etapa} · semana de ${dBR(s.ab)} a ${dBR(s.prazo)} · enviado em ${new Date(env.at).toLocaleString('pt-BR')}`,{sz:9,c:mute,gap:10});
  pg.drawRectangle({x:L,y:y-46,width:R-L,height:46,color:rgb(.93,.96,.98)});
  pg.drawText(w1252('Nota da peça'),{x:L+12,y:y-17,size:8.5,font:FB,color:navy});
  pg.drawText(w1252(notaFmt(n.n)+' / 5,00'),{x:L+12,y:y-38,size:20,font:FB,color:ink});
  const contrib=fmt(Math.max(0,Math.min(5,Number(n.n)||0))/5*10);
  pg.drawText(w1252(`Equivale a ${contrib} / 10 nesta entrega. A NT (3,0) da ${s.etapa} é a média das entregas da etapa.`),{x:L+150,y:y-27,size:8.5,font:F,color:mute});
  y-=58;
  if(n.pecaAdequada===false)txt('Peça inadequada ao problema: no padrão FGV, nota zero na peça.',{f:FB,c:red});
  txt(`Peça feita: ${n.peca||'—'}${esp?'   ·   Peça esperada: '+(PN[esp.pid]||''):''}   ·   Legibilidade: ${n.leg||'—'}`,{sz:9,c:mute,gap:8});
  bar('CORREÇÃO ITEM A ITEM');
  for(const i of (Array.isArray(n.itens)?n.itens:[])){const sc=`${fmt(i.nota)} / ${fmt(i.max)}`;const l0=y;txt(i.item,{f:FB,sz:9.2,w:R-L-70,gap:1});pg.drawText(w1252(sc),{x:R-FB.widthOfTextAtSize(sc,9.2),y:Math.min(l0,TOP)-9.2,size:9.2,font:FB,color:navy});if(i.comentario)txt(i.comentario,{sz:8.6,c:mute,w:R-L-70,gap:6});pg.drawLine({start:{x:L,y:y+2},end:{x:R,y:y+2},thickness:.3,color:rgb(.8,.84,.89)});y-=4}
  if(Array.isArray(n.ident)&&n.ident.length){bar('RISCO DE IDENTIFICAÇÃO');n.ident.forEach(t=>txt('• '+t,{sz:9.2,c:red,gap:2}))}
  if(Array.isArray(n.fortes)&&n.fortes.length){bar('PONTOS FORTES');n.fortes.forEach(t=>txt('• '+t,{sz:9.2,gap:2}))}
  if(Array.isArray(n.melhorar)&&n.melhorar.length){bar('O QUE MELHORAR');n.melhorar.forEach(t=>txt('• '+t,{sz:9.2,gap:2}))}
  if(n.obs){bar('OBSERVAÇÃO DO PROFESSOR');txt(n.obs,{sz:9.6})}
  if(esp&&Array.isArray(esp.esp)){bar('ESPELHO OFICIAL');esp.esp.forEach(x=>{const sc=fmt(x[1]);const l0=y;txt(x[0],{sz:8.8,w:R-L-50,gap:2});pg.drawText(sc,{x:R-F.widthOfTextAtSize(sc,8.8),y:l0-8.8,size:8.8,font:F,color:ink})});if(esp.nota)txt(esp.nota,{sz:8.8,c:mute})}
  txt('Correção feita com apoio de IA a partir do espelho e revisada pelo professor. Pedidos de revisão: em sala, na aula seguinte à devolução.',{sz:7.6,c:mute});
  // peça do aluno com carimbo
  const orig=await PDFDocument.load(new Uint8Array(await (await origPdf(env)).arrayBuffer()),{ignoreEncryption:true});
  const cps=await out.copyPages(orig,orig.getPageIndices());
  cps.forEach((p,i)=>{out.addPage(p);const {width:pw,height:ph}=p.getSize();const t=w1252(i===0?`CORRIGIDO · NOTA ${notaFmt(n.n)} / 5,00`:`CORRIGIDO · ENTREGA ${String(s.n).padStart(2,'0')}`);const sz=i===0?12:8;const tw=FB.widthOfTextAtSize(t,sz);p.drawRectangle({x:pw-tw-28,y:ph-sz-24,width:tw+16,height:sz+12,borderColor:red,borderWidth:1.2,color:rgb(1,1,1),opacity:.85,borderOpacity:1});p.drawText(t,{x:pw-tw-20,y:ph-sz-17,size:sz,font:FB,color:red})});
  const total=out.getPageCount();out.getPages().forEach((p,i)=>{const t=w1252(`Página ${i+1} de ${total}`);const {width:pw}=p.getSize();p.drawText(t,{x:pw-mm(22)-F.widthOfTextAtSize(t,7),y:mm(14),size:7,font:F,color:mute})});
  out.setTitle(`Entrega ${s.n} corrigida`);
  const bytes=await out.save();const fn=`Entrega-${String(s.n).padStart(2,'0')}-corrigida.pdf`;
  if(dlCap2===undefined){try{dlCap2=await claude.use('downloads')}catch(e){dlCap2=null}}
  if(dlCap2){await dlCap2.save({filename:fn,data:new Blob([bytes],{type:'application/pdf'})});if(m)m.textContent='Arquivo salvo.'}
  else{const u=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'}));const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener';a.textContent='Abrir o PDF corrigido';if(m){m.textContent='';m.appendChild(a)}}
 }catch(e){if(m)m.textContent=e&&e.code==='declined'?'Download cancelado.':'Não consegui montar o PDF agora. Tente de novo.'}
 if(btn)btn.disabled=false;
}

/* professor */
async function sincronizar(){
 if(!isOwner||!db||syncing)return;syncing=true;const now=new Date();
 try{
  for(const s of SEM){
   const b=bancoDb[s.id];if(!b)continue;
   // o caso entra no banco da turma até 3 dias antes; a tela do aluno só o mostra na segunda-feira
   if(now>=new Date(s.ab.getTime()-3*DIA)&&!casosDb[s.id])await db.doc('casos/'+s.id).set({t:b.t,pid:b.pid,enun:b.enun});
   // espelho e notas são gravados após o prazo; a tela do aluno só os mostra na terça, 18h
   if(now>s.prazo){
    if(!espDb[s.id])await db.doc('espelhos/'+s.id).set({pid:b.pid,esp:b.esp,nota:b.nota||''});
    for(const a of Object.keys(corrAll)){const c=corrAll[a][s.id];if(!c||!c.ok)continue;const r=db.doc('notas/'+a);const cur=await r.get();const d=cur.exists?Object.assign({},cur.data()):{};if(JSON.stringify(d[s.id])!==JSON.stringify(c)){d[s.id]=c;await r.set(d)}}
   }
  }
  // casos dos cadernos: o roteiro vai para a área do aluno depois que ele entrega a peça
  for(const a of Object.keys(envAll)){const env=envAll[a]||{};const falta=PRATICOS.filter(c=>env[c.id]&&rotBanco[c.id]&&!(libAll[a]&&libAll[a][c.id]));if(!falta.length)continue;const r=db.doc('liberados/'+a);const cur=await r.get();const d=cur.exists?Object.assign({},cur.data()):{};falta.forEach(c=>d[c.id]={b:rotBanco[c.id].b,at:new Date().toISOString()});await r.set(d);libAll[a]=d}
 }catch(e){}
 syncing=false;renderCorrecoes();
}
async function corrigir(aluno,sid,silent,dry){
 const st=$('#cpStatus');const s=SEM.find(x=>x.id===sid),b=bancoDb[sid],env=(aluno===TESTE?tsEnv:envAll[aluno]||{})[sid];
 if(!b||!env)return false;if(!sample){st.textContent='A correção por IA precisa da página aberta no Claude.';return false}
 let lim={};try{lim=await sample.limits()}catch(e){}
 if(!lim.images){st.textContent='Este acesso não permite enviar imagens à IA.';return false}
 let imgs;if(Array.isArray(env.im)&&env.im.length){imgs=[];for(const id of env.im.slice(0,12))imgs.push(await (await fetch('/_blob/'+encodeURIComponent(id))).blob())}else imgs=(await pdfImgs(await origPdf(env),12)).imgs;
 // a IA recebe no máximo lim.images.maxCount imagens por chamada: peças longas são transcritas em lotes e corrigidas pela transcrição
 const maxN=Math.max(1,Number(lim.images.maxCount)||4);let trans='';
 if(imgs.length>maxN){
  const parts=[];
  for(let i=0;i<imgs.length;i+=maxN){
   const lote=imgs.slice(i,i+maxN);if(!silent)st.textContent=`Transcrevendo páginas ${i+1} a ${i+lote.length} de ${imgs.length}…`;
   const r=await sample(`Estas imagens são as páginas ${i+1} a ${i+lote.length} (de ${imgs.length}) de uma peça processual penal escrita à mão por um aluno, digitalizada. Transcreva o texto manuscrito fielmente, na ordem, sem corrigir erros, sem resumir e sem comentar. Marque [ilegível] onde não for possível ler. Inicie cada página com a linha "--- Página N ---". Responda só com a transcrição.`,{images:lote,modelTier:'complex'});
   parts.push(String(r.text||'').trim());
  }
  trans=parts.join('\n\n');
  if(!silent)st.textContent='Corrigindo pela transcrição…';
 }
 const prompt=`Você é examinador(a) da banca FGV na 2ª fase do Exame de Ordem, área Direito Penal, e professor(a) de Prática Penal. Corrija a peça manuscrita de um aluno com o rigor da banca e devolutiva didática, em português.

ENUNCIADO:
${b.enun}

Peça adequada: ${PN[b.pid]||b.pid}.
ESPELHO (item — pontos):
${b.esp.map(e=>'- '+e[0]+' — '+fmt(e[1])).join('\n')}

REGRAS:
- Peça inadequada ao problema recebe nota zero (salvo fungibilidade recursal aceitável).
- Citação de artigo sem desenvolvimento ligado ao fato não pontua. Cada item vale total, metade (ideia incompleta) ou zero; nunca exceda o valor do item.
- Nome, assinatura, dado inventado (nome de advogado, OAB, cidade ou data não dados) ou marca pessoal: aponte como risco de identificação.
${trans?'- A peça do aluno está transcrita abaixo, página a página. Não pontue trechos marcados como [ilegível].':'- Transcreva fielmente as imagens, em ordem; marque [ilegível] quando necessário. Não pontue o que não conseguir ler.'}${trans?'\n\nTRANSCRIÇÃO DA PEÇA DO ALUNO:\n'+trans.slice(0,60000):''}

Responda SOMENTE com JSON: {"peca":"peça que o aluno fez","pecaAdequada":true,"leg":"boa|regular|ruim","itens":[{"item":"texto do item do espelho","max":0.0,"nota":0.0,"comentario":"por que ganhou ou perdeu, em 1 ou 2 frases"}],"total":0.0,"ident":["..."],"fortes":["..."],"melhorar":["..."],"transcricao":"..."}`;
 const r=await sample.json(trans?prompt.replace('"transcricao":"..."','"transcricao":""'):prompt,trans?{modelTier:'complex'}:{images:imgs,modelTier:'complex'});
 const itens=(Array.isArray(r.itens)?r.itens:[]).map(i=>({item:String(i.item||''),max:Number(i.max)||0,nota:Math.max(0,Math.min(Number(i.max)||0,Number(i.nota)||0)),comentario:String(i.comentario||'')}));
 let n=r.pecaAdequada===false?0:itens.reduce((a,i)=>a+i.nota,0);n=Math.round(Math.max(0,Math.min(5,n))*100)/100;
 const c={n,itens,peca:String(r.peca||''),pecaAdequada:r.pecaAdequada!==false,leg:String(r.leg||''),ident:(r.ident||[]).map(String),fortes:(r.fortes||[]).map(String),melhorar:(r.melhorar||[]).map(String),transcricao:String(trans||r.transcricao||'').slice(0,20000),obs:'',at:new Date().toISOString(),ok:true,ia:true};
 if(dry){tsCorr={[sid]:c};return c}
 const ref=db.doc('correcoes/'+aluno);const cur=await ref.get();const d=cur.exists?Object.assign({},cur.data()):{};d[sid]=c;await ref.set(d);corrAll[aluno]=d;
 if(new Date()>s.prazo){const nr=db.doc('notas/'+aluno);const nc=await nr.get();const nd=nc.exists?Object.assign({},nc.data()):{};nd[sid]=c;await nr.set(nd)}
 return true;
}
function pendentes(){const now=new Date();const out=[];for(const a of Object.keys(envAll))for(const s of SEM){if(a===TESTE||now<=s.prazo)continue;if(envAll[a][s.id]&&!(corrAll[a]&&corrAll[a][s.id]))out.push([a,s.id])}return out}
/* teste do professor: corrige um PDF qualquer sem salvar nada */
const TESTE='__teste__';let tsFiles=[],tsEnv={},tsCorr={};
function tsInit(){
 const sel=$('#tsCaso');if(!sel)return;
 const opts=SEM.filter(s=>bancoDb[s.id]).map(s=>`<option value="${s.id}">Entrega ${String(s.n).padStart(2,'0')} · ${esc(bancoDb[s.id].t||s.tema)}</option>`).join('');
 const v=sel.value;sel.innerHTML=opts||'<option value="">Banco de casos vazio</option>';if(v)sel.value=v;
 $('#tsGo').disabled=!(tsFiles.length&&sel.value);
}
async function tsCorrigir(){
 const st=$('#tsMsg'),sid=$('#tsCaso').value,go=$('#tsGo');if(!sid||!tsFiles.length)return;
 if(!sample){st.textContent='A correção por IA precisa da página aberta no Claude.';return}
 go.disabled=true;$('#tsPdf').hidden=true;$('#tsRes').innerHTML='';
 try{
  st.textContent='Preparando o arquivo…';
  const pdfs=tsFiles.filter(f=>f.type==='application/pdf'||/\.pdf$/i.test(f.name));
  const blob=pdfs.length?pdfs[0]:await imgsToPdf(tsFiles.slice(0,12));
  tsEnv={[sid]:{a:'',local:blob,at:new Date().toISOString(),pg:0,nome:tsFiles[0].name}};
  const real=$('#cpStatus');// corrigir escreve o progresso em #cpStatus: espelha no teste
  const obs=new MutationObserver(()=>{st.textContent=real.textContent});obs.observe(real,{childList:true,characterData:true,subtree:true});
  st.textContent='A IA está lendo e corrigindo a peça… pode levar alguns minutos.';
  let c;try{c=await corrigir(TESTE,sid,false,true)}finally{obs.disconnect();real.textContent=''}
  if(!c){go.disabled=false;return}
  st.textContent='Correção concluída. Nada foi salvo.';
  $('#tsRes').innerHTML=`<div class="info" style="margin-top:8px"><b>Nota: ${notaFmt(c.n)} / 5,00</b> · Peça feita: ${esc(c.peca||'—')} · Legibilidade: ${esc(c.leg||'—')}<ul style="margin:8px 0 0">${c.itens.map(i=>`<li>${esc(i.item)}: <b>${fmt(i.nota)} / ${fmt(i.max)}</b>${i.comentario?' · '+esc(i.comentario):''}</li>`).join('')}</ul></div>`;
  $('#tsPdf').hidden=false;
 }catch(e){const c=e&&e.code;st.textContent=c==='rate_limited'?'Limite de uso da IA atingido. Tente mais tarde.':c==='not_granted'?'Você não autorizou a plataforma a usar o Claude. Recarregue e clique em Permitir.':c==='image_rejected'?'A IA não aceitou uma das páginas (arquivo grande ou ilegível).':'Não consegui corrigir'+(c?` (${c})`:'')+'. Tente de novo.'}
 go.disabled=false;
}
async function corrigirTodos(){
 const st=$('#cpStatus'),b=$('#cpGo');const p=pendentes();if(!p.length){st.textContent='Nenhuma entrega pendente.';return}
 b.disabled=true;let ok=0,falha='';
 const MSG={not_granted:'Você não autorizou a plataforma a usar o Claude. Recarregue a página e clique em Permitir.',sampling_disabled:'O uso do Claude está desativado nesta conta.',session_expired:'Sua sessão expirou: entre de novo no Claude.',rate_limited:'Limite de uso da IA atingido. Continue mais tarde.',images_unavailable:'Este acesso não permite enviar imagens à IA.',image_rejected:'Uma das páginas digitalizadas não foi aceita pela IA (arquivo grande ou ilegível).',invalid_json:'A IA respondeu fora do formato. Clique de novo para tentar.',refused:'A IA recusou esta correção. Corrija manualmente no detalhe.'};
 for(let i=0;i<p.length;i++){st.textContent=`Corrigindo ${i+1} de ${p.length}…`;
  try{if(await corrigir(p[i][0],p[i][1]))ok++;else{falha=st.textContent}}
  catch(e){const c=e&&e.code;falha=MSG[c]||('Falha na correção'+(c?` (${c})`:'')+'. Tente de novo.');if(c&&c!=='upstream_error'&&c!=='invalid_json'&&c!=='image_rejected'&&c!=='refused')break}}
 b.disabled=false;st.textContent=`${ok} de ${p.length} correção(ões) concluída(s).`+(falha&&ok<p.length?' '+falha:'');renderCorrecoes();
}
function renderCorrecoes(){
 const box=$('#cpBox');if(!box)return;
 if(!isOwner){box.innerHTML='<div class="info">Área do professor.</div>';return}
 const alunos=Object.keys(envAll).sort((a,b)=>(nomes[a]||'').localeCompare(nomes[b]||''));const now=new Date();
 const nb=Object.keys(bancoDb).length;
 $('#cpResumo').innerHTML=`<span class="tag">Banco: ${nb}/${SEM.length} casos</span><span class="tag">Casos publicados: ${Object.keys(casosDb).length}</span><span class="tag">Espelhos liberados: ${Object.keys(espDb).length}</span><span class="tag">Pendentes de correção: ${pendentes().length}</span><span class="tag">Roteiros no banco: ${Object.keys(rotBanco).length}/${PRATICOS.length}</span><span class="tag">Casos dos cadernos entregues: ${Object.values(envAll).reduce((n,e)=>n+PRATICOS.filter(c=>e[c.id]).length,0)}</span>`;
 if(!alunos.length){box.innerHTML='<p class="mute">Nenhuma entrega recebida ainda.</p>';return}
 const cell=(a,s)=>{const e=(envAll[a]||{})[s.id],c=(corrAll[a]||{})[s.id];if(!e)return now>s.prazo?'<td class="n mute">0</td>':'<td class="n mute">·</td>';return `<td class="n"><button class="lk" data-a="${esc(a)}" data-s="${s.id}">${c?notaFmt(c.n):'P'}</button></td>`};
 box.innerHTML=`<div class="scroll"><table class="t cp"><thead><tr><th>Aluno</th>${SEM.map(s=>`<th class="n" title="${esc(s.tema)}">${String(s.n).padStart(2,'0')}</th>`).join('')}<th class="n">NT N1</th><th class="n">NT N2</th></tr></thead><tbody>${alunos.map(a=>`<tr><td><b>${esc(nomes[a]||'Aluno')}</b></td>${SEM.map(s=>cell(a,s)).join('')}<td class="n"><b>${fmt(ntDe(corrAll[a],'N1'))}</b></td><td class="n"><b>${fmt(ntDe(corrAll[a],'N2'))}</b></td></tr>`).join('')}</tbody></table></div><p class="mute small">P = enviada, aguardando correção · 0 = não enviada após o prazo · NT = média das entregas da etapa (0 a 5) × 0,6, de 0 a 3,0.</p>`;
 box.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>detalhe(b.dataset.a,b.dataset.s));
}
function detalhe(a,sid){
 const d=$('#cpDet'),s=SEM.find(x=>x.id===sid),e=(envAll[a]||{})[sid],c=(corrAll[a]||{})[sid];
 d.innerHTML=`<div class="card pad"><div class="row" style="justify-content:space-between"><h3>${esc(nomes[a]||'Aluno')} · Entrega ${String(s.n).padStart(2,'0')}</h3><a class="btn sm" href="/_blob/${encodeURIComponent(e.a)}" target="_blank" rel="noopener">${ic('file')}Ver PDF enviado</a></div>
 <p class="mute small">Enviado em ${esc(new Date(e.at).toLocaleString('pt-BR'))} · ${Number(e.pg)||1} página(s). Devolução ao aluno: ${dBR(s.lib)}, 18h.</p>
 ${c?`<div class="score"><b>${notaFmt(c.n)}</b><span class="mute">/ 5,00 · peça feita: ${esc(c.peca)}</span></div><div class="scroll"><table class="t"><tbody>${(c.itens||[]).map(i=>`<tr><td>${esc(i.item)}<div class="mute small">${esc(i.comentario)}</div></td><td class="n">${fmt(i.nota)} / ${fmt(i.max)}</td></tr>`).join('')}</tbody></table></div><details><summary>Transcrição</summary><pre class="tr">${esc(c.transcricao)}</pre></details>`:'<p>Ainda não corrigida.</p>'}
 <div class="grid2" style="margin-top:12px"><label class="small">Nota final (0 a 5)<input id="cdN" type="number" min="0" max="5" step="0.05" value="${c?c.n:''}"></label><label class="small">Observação para o aluno<textarea id="cdO" rows="3">${esc(c&&c.obs||'')}</textarea></label></div>
 <div class="row" style="margin-top:10px"><button class="btn sm pri" id="cdSave">Salvar</button><button class="btn sm" id="cdIA">${c?'Corrigir de novo com IA':'Corrigir com IA'}</button>${c?`<button class="btn sm" id="cdPdf">${ic('down')}PDF corrigido</button>`:''}<span class="msg" id="cm"></span></div></div>`;
 d.scrollIntoView({block:'start'});
 $('#cdSave').onclick=async()=>{const m=$('#cm');const v=Math.max(0,Math.min(5,Number(String($('#cdN').value).replace(',','.'))||0));const cur=Object.assign({},(corrAll[a]||{})[sid]||{itens:[],ia:false,ok:true});cur.n=Math.round(v*100)/100;cur.obs=$('#cdO').value.trim().slice(0,2000);cur.rev=true;cur.ok=true;cur.at=cur.at||new Date().toISOString();try{const r=db.doc('correcoes/'+a);const g=await r.get();const dd=g.exists?Object.assign({},g.data()):{};dd[sid]=cur;await r.set(dd);corrAll[a]=dd;if(new Date()>s.prazo){const nr=db.doc('notas/'+a);const nc=await nr.get();const nd=nc.exists?Object.assign({},nc.data()):{};nd[sid]=cur;await nr.set(nd)}m.textContent='Salvo.';renderCorrecoes()}catch(e){m.textContent='Não consegui salvar.'}};
 $('#cdIA').onclick=async()=>{const m=$('#cm');m.textContent='Corrigindo… pode levar um minuto.';try{await corrigir(a,sid);m.textContent='Corrigida.';detalhe(a,sid);renderCorrecoes()}catch(e){m.textContent=e&&e.code==='rate_limited'?'Limite de uso atingido.':'Não consegui corrigir agora.'}};
 if($('#cdPdf'))$('#cdPdf').onclick=()=>baixarCorrigido(sid,a,$('#cdPdf'));
}
async function exportarNotas(){
 const rows=[['Aluno',...SEM.map(s=>'E'+String(s.n).padStart(2,'0')),'NT N1','NT N2']];
 for(const a of Object.keys(envAll))rows.push([nomes[a]||a,...SEM.map(s=>{const c=(corrAll[a]||{})[s.id];return c?String(c.n).replace('.',','):'0'}),fmt(ntDe(corrAll[a],'N1')),fmt(ntDe(corrAll[a],'N2'))]);
 const csv='﻿'+rows.map(r=>r.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(';')).join('\n');
 const m=$('#cpStatus');try{if(dlCap2===undefined){try{dlCap2=await claude.use('downloads')}catch(e){dlCap2=null}}if(!dlCap2)throw 0;await dlCap2.save({filename:'notas-NT-entregas.csv',data:csv});m.textContent='Planilha salva.'}catch(e){try{await navigator.clipboard.writeText(csv);m.textContent='Planilha copiada para a área de transferência.'}catch(_){m.textContent='Não consegui exportar.'}}
}
function releasedCases(){
 CASOS.length=0;const now=new Date();SEM.forEach(s=>{const c=casosDb[s.id],e=espDb[s.id];if(c&&e&&now>=s.lib&&(isOwner||meusEnv[s.id]))CASOS.push({id:s.id,peca:c.pid,titulo:c.t,enun:c.enun,esp:e.esp})});
 renderCases();if(location.hash==='#corrigir')renderCorr();
}
async function entregasInit(){
 renderEntregas();renderCorrecoes();renderPraticos();if(!db||!uid)return;
 try{assetsCap=await claude.use('assets')}catch(e){assetsCap=null}
 db.collection('casos').onSnapshot(sn=>{casosDb={};sn.docs.forEach(d=>casosDb[d.id]=d.data());renderEntregas();releasedCases();renderCorrecoes()},()=>{});
 db.collection('espelhos').onSnapshot(sn=>{espDb={};sn.docs.forEach(d=>espDb[d.id]=d.data());renderEntregas();releasedCases();renderCorrecoes()},()=>{});
 db.doc('envios/'+uid).onSnapshot(sn=>{meusEnv=sn.exists?sn.data():{};renderEntregas();renderPraticos();releasedCases()},()=>{});
 db.doc('notas/'+uid).onSnapshot(sn=>{minhasNotas=sn.exists?sn.data():{};renderEntregas()},()=>{});
 db.doc('liberados/'+uid).onSnapshot(sn=>{rotDb=sn.exists?sn.data():{};renderPraticos()},()=>{});
 if(isOwner){
  $('#cpGo').onclick=corrigirTodos;$('#cpCsv').onclick=exportarNotas;
  if($('#tsFile')){$('#tsFile').onchange=e=>{tsFiles=[...e.target.files];$('#tsMsg').textContent=tsFiles.length?tsFiles.length+' arquivo(s): '+tsFiles.map(f=>f.name).join(', '):'';tsInit()};$('#tsCaso').onchange=tsInit;$('#tsGo').onclick=tsCorrigir;$('#tsPdf').onclick=()=>baixarCorrigido($('#tsCaso').value,TESTE,$('#tsPdf'))}
  db.collection('banco').onSnapshot(sn=>{bancoDb={};sn.docs.forEach(d=>bancoDb[d.id]=d.data());sincronizar();tsInit()},()=>{});
  db.collection('roteiros').onSnapshot(sn=>{rotBanco={};sn.docs.forEach(d=>rotBanco[d.id]=d.data());sincronizar()},()=>{});
  db.collection('liberados').onSnapshot(sn=>{libAll={};sn.docs.forEach(d=>libAll[d.id]=d.data());renderCorrecoes()},()=>{});
  db.collection('correcoes').onSnapshot(sn=>{corrAll={};sn.docs.forEach(d=>corrAll[d.id]=d.data());renderCorrecoes()},()=>{});
  db.collection('envios').onSnapshot(async sn=>{envAll={};sn.docs.forEach(d=>envAll[d.id]=d.data());const ids=Object.keys(envAll).filter(i=>!nomes[i]);if(ids.length&&userCap){try{const ps=await userCap.profiles(ids);ids.forEach(i=>nomes[i]=(ps[i]&&ps[i].name)||'Aluno')}catch(e){}}renderCorrecoes();sincronizar()},()=>{});
  setInterval(sincronizar,10*60*1000);
 }
 setInterval(renderEntregas,5*60*1000);
}

/* casos dos cadernos: roteiro só depois da entrega */
function rotHtml(r){return (Array.isArray(r&&r.b)?r.b:[]).map(x=>x.k==='tab'?`<div class="scroll"><table class="t">${(x.rows||[]).map((row,i)=>`<tr>${row.map((c,j)=>i===0?`<th${j===row.length-1&&j?' class="n"':''}>${esc(c)}</th>`:`<td${j===row.length-1&&j?' class="n"':''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div>`:`<p class="${x.k==='li'?'rli':''}">${x.k==='li'?(x.n?esc(String(x.n))+'. ':'• '):''}${(x.r||[]).map(r=>r[1]?`<b>${esc(r[0])}</b>`:esc(r[0])).join('')}</p>`).join('')}
function renderPraticos(){
 const box=$('#prList');if(!box)return;
 const on=!!(db&&uid);
 box.innerHTML=PRATICOS.map(c=>{
  const e=meusEnv[c.id],r=rotDb[c.id];
  let body=`<details class="enun"${e?'':' open'}><summary>Enunciado</summary><div class="tx">${c.enun.map(esc).join('\n\n')}</div></details>`;
  if(!on)body+='<p class="mute small">A entrega e o roteiro funcionam com a plataforma aberta no Claude, com a sua conta da turma.</p>';
  else if(!e)body+=`<div class="up"><p class="small">Escreva a peça à mão, digitalize (PDF ou fotos de todas as páginas, em ordem) e envie. O roteiro de resolução e a distribuição dos pontos são liberados depois da entrega. Este caso é de treino: não vale nota.</p><div class="row"><label class="btn sm">${ic('upload')}Enviar minha peça<input type="file" accept="application/pdf,image/*" multiple hidden data-up="${c.id}"></label><span class="msg" id="um${c.id}">Nenhum arquivo enviado.</span></div></div>`;
  else if(!r)body+=`<p class="small">${ic('check')} Peça entregue em ${esc(new Date(e.at).toLocaleString('pt-BR'))}. O roteiro de resolução é liberado assim que o professor abrir a plataforma, em geral no mesmo dia ou no seguinte.</p>`;
  else body+=`<p class="small">${ic('check')} Peça entregue em ${esc(new Date(e.at).toLocaleString('pt-BR'))}.</p><details class="rot" open><summary>Roteiro de resolução</summary><div class="rotx">${rotHtml(r)}</div></details><p class="mute small">Compare item por item com a sua peça e reescreva o que faltou.</p>`;
  return `<div class="card ent"><div class="eh"><span class="k">${esc(c.cad)}</span><span class="tag">Caso prático</span></div><h3>${esc(c.tit)}</h3>${body}</div>`;
 }).join('');
 box.querySelectorAll('[data-up]').forEach(i=>i.onchange=()=>enviar(i.dataset.up,[...i.files]));
}
