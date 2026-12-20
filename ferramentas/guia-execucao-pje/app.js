import * as pdfjsLib from './lib/pdf.min.mjs';
import {
  lerPaginas, lerMarcadores, prepararPaginas, identificar, montarUnidades, analisar, montarChecklist,
  rotuloUnidade, faixas, lerFaixas, formatarProcesso,
} from './motor.js';
import { secoesDoModo, tituloSecao } from './regras.js';
import { gerarPdf } from './gerar.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./lib/pdf.worker.min.mjs', import.meta.url).href;

const $ = (id) => document.getElementById(id);
const estado = {
  nomeArquivo: '',
  bytes: null,
  pdf: null,
  paginas: [],
  base: null,
  identidade: null,
  unidades: [],
  modo: 'definitiva',
  ajustes: new Map(),
  manuais: [],
  lista: [],
  avisos: [],
};

// ---------------------------------------------------------------- arquivo e campos

const soltar = $('soltar');
$('arquivo').addEventListener('change', (e) => e.target.files[0] && abrir(e.target.files[0]));
soltar.addEventListener('dragover', (e) => { e.preventDefault(); soltar.classList.add('sobre'); });
soltar.addEventListener('dragleave', () => soltar.classList.remove('sobre'));
soltar.addEventListener('drop', (e) => {
  e.preventDefault();
  soltar.classList.remove('sobre');
  if (e.dataTransfer.files[0]) abrir(e.dataTransfer.files[0]);
});
document.querySelectorAll('input[name=tipo]').forEach((r) => r.addEventListener('change', () => {
  estado.modo = document.querySelector('input[name=tipo]:checked').value;
  if (estado.base) reanalisar();
}));
$('origem').value = localStorage.getItem('guiaExecucao.origem') || '';
$('origem').addEventListener('change', () => localStorage.setItem('guiaExecucao.origem', $('origem').value.trim()));
$('processo').addEventListener('change', () => estado.base && reanalisar());
$('reu').addEventListener('change', () => estado.base && reanalisar());

async function abrir(arquivo) {
  if (!/\.pdf$/i.test(arquivo.name) && arquivo.type !== 'application/pdf') {
    alert('Escolha um arquivo PDF.');
    return;
  }
  estado.nomeArquivo = arquivo.name;
  estado.ajustes = new Map();
  estado.manuais = [];
  $('soltarTexto').textContent = arquivo.name;
  $('resultado').hidden = true;
  $('passo3').hidden = true;
  mostrarProgresso(0, 1, 'Abrindo o PDF…');
  try {
    estado.bytes = new Uint8Array(await arquivo.arrayBuffer());
    if (estado.pdf) await estado.pdf.destroy();
    estado.pdf = await pdfjsLib.getDocument({ data: estado.bytes.slice(), isEvalSupported: false }).promise;
    estado.paginas = prepararPaginas(await lerPaginas(estado.pdf, (i, n) => mostrarProgresso(i, n, `Lendo página ${i} de ${n}…`)));
    estado.base = montarUnidades(estado.paginas, await lerMarcadores(estado.pdf));
    estado.identidade = identificar(estado.paginas, arquivo.name);
    $('processo').value = formatarProcesso(estado.identidade.processo);
    $('reu').value = estado.identidade.reus[0]?.nome || '';
    const dl = $('reusEncontrados');
    dl.innerHTML = '';
    for (const r of estado.identidade.reus) dl.append(new Option(`${r.contagem} menção(ões)`, r.nome));
    $('progresso').hidden = true;
    reanalisar();
  } catch (err) {
    console.error(err);
    $('progresso').hidden = true;
    alert(`Não consegui ler este PDF.\n\n${err.message || err}`);
  }
}

function mostrarProgresso(i, n, texto) {
  $('progresso').hidden = false;
  $('barra').style.width = `${Math.round((i / n) * 100)}%`;
  $('progressoTexto').textContent = texto;
}

// ---------------------------------------------------------------- análise

function reanalisar() {
  estado.unidades = analisar(estado.paginas, estado.base.unidades, {
    modo: estado.modo,
    processo: $('processo').value,
    reu: $('reu').value.trim(),
  });
  $('resultado').hidden = false;
  $('passo3').hidden = false;
  const reu = $('reu').value.trim();
  const outros = estado.identidade.reus.filter((r) => r.nome !== reu);
  $('outrosNomes').textContent = outros.length
    ? `Outras pessoas citadas como réu, conduzido ou condenado nos autos: ${outros.map((r) => `${r.nome} (${r.contagem})`).join('; ')}. Os documentos delas são descartados.`
    : '';
  preencherSelectManual();
  desenhar();
}

function secoesValidas() {
  return new Set(secoesDoModo(estado.modo).map((s) => s.chave));
}

function atribuicao() {
  const validas = secoesValidas();
  const mapa = new Map();
  for (const u of estado.unidades) {
    let a = estado.ajustes.has(u.chave) ? estado.ajustes.get(u.chave) : u.descartado ? '' : u.secao || '';
    if (a && !validas.has(a)) a = 'outras';
    mapa.set(u.chave, a);
  }
  for (const m of estado.manuais) mapa.set(m.chave, validas.has(m.secao) ? m.secao : 'outras');
  return mapa;
}

const todas = () => [...estado.unidades, ...estado.manuais];

// ---------------------------------------------------------------- tela

function desenhar() {
  const atr = atribuicao();
  const r = montarChecklist(todas(), atr, estado.paginas, estado.modo);
  estado.lista = r.lista;
  estado.avisos = r.avisos;
  desenharAlertas();
  desenharChecklist();
  desenharDescartados(atr);
  desenharDocumentos(atr);
  desenharManuais();
}

function desenharAlertas() {
  const caixa = $('alertas');
  caixa.innerHTML = '';
  const faltam = estado.lista.filter((l) => l.situacao === 'falta');
  caixa.append(faltam.length
    ? alerta('erro', `Peças obrigatórias não localizadas (${faltam.length})`, faltam.map((l) => l.nomeFalta))
    : alerta('ok', 'Todas as peças obrigatórias foram localizadas.', []));
  const avisos = [...estado.avisos];
  if (estado.base.metodo === 'digitalizado') avisos.unshift('PDF sem o carimbo do PJe: tratado como autos digitalizados, separados página a página pelos títulos. Confira com atenção.');
  if (estado.base.metodo === 'marcadores') avisos.unshift('PDF sem o carimbo do PJe: documentos separados pelos marcadores do PDF.');
  const semTexto = estado.paginas.filter((p) => p.semTexto).map((p) => p.indice);
  if (semTexto.length) avisos.push(`${semTexto.length} página(s) sem texto legível (imagem sem OCR): ${faixas(semTexto)}. A extensão não lê essas páginas; se alguma for peça da guia, inclua-a à mão.`);
  if (!$('reu').value.trim()) avisos.push('Informe o nome do réu: sem ele, a extensão não consegue descartar documentos de outras pessoas.');
  if (!$('processo').value.trim()) avisos.push('Informe o número do processo: sem ele, a extensão não consegue descartar documentos de outros processos.');
  const duvidosos = estado.lista.flatMap((l) => l.docs.filter((d) => d.confianca === 'baixa').map((d) => `${rotuloUnidade(d)} (${textoPags(d.paginas)}) → ${l.titulo}`));
  avisos.push(...duvidosos.map((x) => `Conferir: ${x}`));
  if (avisos.length) caixa.append(alerta('aviso', 'Atenção', avisos));
}

function alerta(tipo, titulo, itens) {
  const div = document.createElement('div');
  div.className = `alerta ${tipo}`;
  const b = document.createElement('b');
  b.textContent = titulo;
  div.append(b);
  if (itens.length) {
    const ul = document.createElement('ul');
    for (const t of itens) {
      const li = document.createElement('li');
      li.textContent = t;
      ul.append(li);
    }
    div.append(ul);
  }
  return div;
}

const ICONE = { ok: '✔', falta: '✖', contido: '✔', se_houver: '○', vazio: '○' };

function desenharChecklist() {
  const tbody = $('checklist');
  tbody.innerHTML = '';
  for (const l of estado.lista) {
    if (l.secao.chave === 'outras' && !l.docs.length) continue;
    const tr = document.createElement('tr');
    const td0 = document.createElement('td');
    td0.className = `sit-${l.situacao}`;
    td0.textContent = ICONE[l.situacao];
    const td1 = document.createElement('td');
    td1.innerHTML = '<div class="nome"></div><div class="norma"></div>';
    td1.querySelector('.nome').textContent = l.docs.length ? l.titulo : l.nomeFalta;
    td1.querySelector('.norma').textContent = [l.norma, l.exige === 'obrigatorio' ? 'obrigatória' : 'se houver'].filter(Boolean).join(' · ');
    const td2 = document.createElement('td');
    if (l.docs.length) for (const d of l.docs) td2.append(linhaDoc(d));
    else if (l.situacao === 'contido') { td2.textContent = 'Suprido pelo auto de prisão em flagrante'; td2.className = 'semPeca'; }
    else if (l.situacao === 'falta') { td2.textContent = 'Não localizado'; td2.className = 'falta'; }
    else { td2.textContent = 'Não localizado (conferir se houve)'; td2.className = 'semPeca'; }
    tr.append(td0, td1, td2);
    tbody.append(tr);
  }
}

function textoPags(paginas) {
  const f = faixas(paginas);
  return `${/[–,]/.test(f) ? 'págs.' : 'pág.'} ${f}`;
}

function linhaDoc(d) {
  const div = document.createElement('div');
  div.className = 'doc';
  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = true;
  cb.title = 'Desmarque para não incluir no PDF';
  cb.addEventListener('change', () => {
    if (d.fonte === 'manual') estado.manuais = estado.manuais.filter((m) => m !== d);
    else estado.ajustes.set(d.chave, '');
    desenhar();
  });
  const nome = document.createElement('span');
  nome.textContent = rotuloUnidade(d) + (d.id && d.fonte === 'pje' ? ` (ID ${d.id})` : '');
  const pags = document.createElement('span');
  pags.className = 'pags';
  pags.textContent = `${textoPags(d.paginas)} do PDF`;
  div.append(cb, nome, pags);
  if (d.confianca === 'baixa') {
    const sl = selo(d.semNome ? 'conferir: nome do réu não lido' : 'conferir');
    if (d.semNome) sl.title = 'O nome do réu não foi encontrado no texto (OCR ruim ou peça sem nome). Abra em "ver" e confirme.';
    div.append(sl);
  }
  if (d.fonte === 'manual') div.append(selo('à mão', 'manual'));
  div.append(botaoVer(d));
  return div;
}

function selo(texto, classe = '') {
  const s = document.createElement('span');
  s.className = `selo ${classe}`;
  s.textContent = texto;
  return s;
}

function botaoVer(d) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'link';
  b.textContent = 'ver';
  b.addEventListener('click', () => previa(d));
  return b;
}

function nomeGrupo(chave) {
  const info = { tipos: new Set(), carimbo: false, dataTransito: '', datasAudiencia: [], outrosProcessos: [] };
  const l = estado.lista.find((x) => x.secao.chave === chave);
  return l && l.docs.length ? l.titulo : tituloSecao(chave, info, estado.modo);
}

function selectGrupo(valor, aoMudar) {
  const sel = document.createElement('select');
  sel.append(new Option('— não incluir —', ''));
  for (const s of secoesDoModo(estado.modo)) sel.append(new Option(nomeGrupo(s.chave), s.chave));
  sel.value = valor || '';
  sel.addEventListener('change', () => aoMudar(sel.value));
  return sel;
}

function desenharDescartados(atr) {
  const lista = estado.unidades.filter((u) => u.descartado);
  $('descartados').hidden = !lista.length;
  $('descartados').open = lista.length > 0;
  $('descartadosTitulo').textContent = `Descartados por serem de outro processo ou de outra pessoa (${lista.length})`;
  const tbody = $('listaDescartados');
  tbody.innerHTML = '';
  for (const u of lista) {
    const tr = document.createElement('tr');
    const c = (t) => { const td = document.createElement('td'); td.textContent = t; return td; };
    const td3 = document.createElement('td');
    td3.append(selectGrupo(atr.get(u.chave), (v) => { estado.ajustes.set(u.chave, v); desenhar(); }));
    const td4 = document.createElement('td');
    td4.append(botaoVer(u));
    tr.append(c(faixas(u.paginas)), c(rotuloUnidade(u)), c(u.descartado), td3, td4);
    tbody.append(tr);
  }
}

function desenharDocumentos(atr) {
  const tbody = $('documentos');
  tbody.innerHTML = '';
  for (const u of estado.unidades) {
    const tr = document.createElement('tr');
    const td0 = document.createElement('td');
    td0.textContent = faixas(u.paginas);
    const td1 = document.createElement('td');
    td1.textContent = rotuloUnidade(u) + (u.descartado ? ` — descartado: ${u.descartado}` : '');
    if (u.fonte === 'extra') td1.className = 'trecho';
    const td2 = document.createElement('td');
    td2.append(selectGrupo(atr.get(u.chave), (v) => { estado.ajustes.set(u.chave, v); desenhar(); }));
    const td3 = document.createElement('td');
    td3.append(botaoVer(u));
    tr.append(td0, td1, td2, td3);
    tbody.append(tr);
  }
}

function preencherSelectManual() {
  const sel = $('manualItem');
  const atual = sel.value;
  sel.innerHTML = '';
  for (const s of secoesDoModo(estado.modo)) sel.append(new Option(nomeGrupo(s.chave), s.chave));
  sel.value = atual && [...sel.options].some((o) => o.value === atual) ? atual : (estado.modo === 'definitiva' ? 'transito' : 'outras');
}

$('manualIncluir').addEventListener('click', () => {
  try {
    const paginas = lerFaixas($('manualPaginas').value, estado.paginas.length);
    if (!paginas.length) throw new Error('Informe as páginas.');
    const secao = $('manualItem').value;
    estado.manuais.push({
      chave: `manual${Date.now()}`, secao, paginas, fonte: 'manual', ordem: 1e9,
      rotuloFixo: $('manualDescricao').value.trim() || 'Páginas incluídas à mão',
    });
    $('manualPaginas').value = '';
    $('manualDescricao').value = '';
    desenhar();
  } catch (err) {
    alert(err.message);
  }
});

function desenharManuais() {
  const ul = $('manuais');
  ul.innerHTML = '';
  for (const m of estado.manuais) {
    const li = document.createElement('li');
    li.textContent = `${m.rotuloFixo} — ${nomeGrupo(m.secao)} — ${textoPags(m.paginas)} `;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'link';
    b.textContent = 'remover';
    b.addEventListener('click', () => { estado.manuais = estado.manuais.filter((x) => x !== m); desenhar(); });
    li.append(b);
    ul.append(li);
  }
}

// ---------------------------------------------------------------- prévia

async function previa(d) {
  const dlg = $('previa');
  $('previaTitulo').textContent = `${rotuloUnidade(d)} — ${textoPags(d.paginas)}`;
  const caixa = $('previaPaginas');
  caixa.innerHTML = '';
  dlg.showModal();
  for (const i of d.paginas.slice(0, 6)) {
    const page = await estado.pdf.getPage(i + 1);
    const vp1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(1.4, 820 / vp1.width) });
    const canvas = document.createElement('canvas');
    canvas.width = vp.width;
    canvas.height = vp.height;
    caixa.append(canvas);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
  }
  if (d.paginas.length > 6) {
    const p = document.createElement('p');
    p.textContent = `… e mais ${d.paginas.length - 6} página(s).`;
    caixa.append(p);
  }
}
$('previaFechar').addEventListener('click', () => $('previa').close());

// ---------------------------------------------------------------- gerar

$('gerar').addEventListener('click', async () => {
  const faltam = estado.lista.filter((l) => l.situacao === 'falta');
  if (faltam.length && !confirm(`Faltam ${faltam.length} peça(s) obrigatória(s):\n\n• ${faltam.map((l) => l.nomeFalta).join('\n• ')}\n\nGerar o PDF assim mesmo?`)) return;
  const secoes = estado.lista.filter((l) => l.docs.length).map((l) => ({ titulo: l.titulo, paginas: l.docs.flatMap((d) => d.paginas) }));
  if (!secoes.length) {
    alert('Nenhuma peça selecionada.');
    return;
  }
  const botao = $('gerar');
  botao.disabled = true;
  $('gerarStatus').textContent = 'Gerando o PDF…';
  try {
    const processo = $('processo').value.trim();
    const bytes = await gerarPdf(estado.bytes, { secoes }, {
      processo,
      reu: $('reu').value.trim(),
      origem: $('origem').value.trim(),
      classe: estado.identidade.classe,
      tipoGuia: estado.modo,
      separadores: $('separadores').checked,
      numerarPaginas: $('numerarPaginas').checked,
    });
    const curto = (processo.match(/\d{7}-\d{2}\.\d{4}/) || [estado.nomeArquivo.replace(/\.pdf$/i, '')])[0];
    const nome = `Pecas_Execucao_${curto.replace(/[^\w.-]+/g, '_')}.pdf`;
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    $('gerarStatus').textContent = `Pronto: ${nome}`;
  } catch (err) {
    console.error(err);
    $('gerarStatus').textContent = '';
    alert(`Não consegui gerar o PDF.\n\n${err.message || err}`);
  } finally {
    botao.disabled = false;
  }
});
