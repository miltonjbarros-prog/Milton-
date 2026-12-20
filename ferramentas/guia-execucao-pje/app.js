import * as pdfjsLib from './lib/pdf.min.mjs';
import {
  lerPaginas, lerMarcadores, montarDocumentos, dividirBlocos, classificarTodos, montarChecklist,
  numeroDoProcesso, nomeDoReu, faixas, lerFaixas, rotuloDoc, ITENS, OUTRAS,
} from './motor.js';
import { itensDoModo } from './regras.js';
import { gerarPdf } from './gerar.js';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./lib/pdf.worker.min.mjs', import.meta.url).href;

const $ = (id) => document.getElementById(id);
const estado = {
  nomeArquivo: '',
  bytes: null,
  pdf: null,
  paginas: [],
  base: null,
  docs: [],
  modo: 'definitiva',
  ajustes: new Map(),
  manuais: [],
  lista: [],
};

// ---------------------------------------------------------------- arquivo

const soltar = $('soltar');
$('arquivo').addEventListener('change', (e) => e.target.files[0] && abrir(e.target.files[0]));
soltar.addEventListener('dragover', (e) => { e.preventDefault(); soltar.classList.add('sobre'); });
soltar.addEventListener('dragleave', () => soltar.classList.remove('sobre'));
soltar.addEventListener('drop', (e) => {
  e.preventDefault();
  soltar.classList.remove('sobre');
  const f = e.dataTransfer.files[0];
  if (f) abrir(f);
});
document.querySelectorAll('input[name=tipo]').forEach((r) => r.addEventListener('change', () => {
  estado.modo = document.querySelector('input[name=tipo]:checked').value;
  if (estado.base) reprocessar();
}));
$('origem').value = localStorage.getItem('guiaExecucao.origem') || '';
$('origem').addEventListener('change', () => localStorage.setItem('guiaExecucao.origem', $('origem').value.trim()));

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
    estado.paginas = await lerPaginas(estado.pdf, (i, n) => mostrarProgresso(i, n, `Lendo página ${i} de ${n}…`));
    const marcadores = await lerMarcadores(estado.pdf);
    estado.base = montarDocumentos(estado.paginas, marcadores);
    $('processo').value = numeroDoProcesso(estado.paginas);
    $('executado').value = nomeDoReu(estado.paginas);
    $('progresso').hidden = true;
    reprocessar();
  } catch (err) {
    console.error(err);
    mostrarProgresso(0, 1, '');
    $('progresso').hidden = true;
    alert(`Não consegui ler este PDF.\n\n${err.message || err}`);
  }
}

function mostrarProgresso(i, n, texto) {
  $('progresso').hidden = false;
  $('barra').style.width = `${Math.round((i / n) * 100)}%`;
  $('progressoTexto').textContent = texto;
}

// ---------------------------------------------------------------- classificação

function reprocessar() {
  estado.docs = dividirBlocos(estado.base.docs, estado.paginas, estado.modo);
  classificarTodos(estado.docs, estado.modo);
  $('resultado').hidden = false;
  $('passo3').hidden = false;
  preencherSelectManual();
  desenhar();
}

function chavesValidas() {
  return new Set([...itensDoModo(estado.modo).map((i) => i.chave), OUTRAS.chave]);
}

function atribuicao() {
  const validas = chavesValidas();
  const mapa = new Map();
  for (const d of estado.docs) {
    let a = estado.ajustes.has(d.chave) ? estado.ajustes.get(d.chave) : d.sugestao;
    if (a && !validas.has(a)) a = OUTRAS.chave;
    mapa.set(d.chave, a || '');
  }
  for (const m of estado.manuais) mapa.set(m.chave, validas.has(m.item) ? m.item : OUTRAS.chave);
  return mapa;
}

function todosOsDocs() {
  return [...estado.docs, ...estado.manuais];
}

// ---------------------------------------------------------------- tela

function desenhar() {
  const atr = atribuicao();
  estado.lista = montarChecklist(todosOsDocs(), atr, estado.modo);
  desenharAlertas();
  desenharChecklist();
  desenharDocumentos(atr);
  desenharManuais();
}

function desenharAlertas() {
  const caixa = $('alertas');
  caixa.innerHTML = '';
  const faltam = estado.lista.filter((l) => l.situacao === 'falta');
  if (faltam.length) {
    caixa.append(alerta('erro', `Peças obrigatórias não localizadas (${faltam.length})`, faltam.map((l) => l.item.nome)));
  } else {
    caixa.append(alerta('ok', 'Todas as peças obrigatórias foram localizadas.', []));
  }
  const avisos = [];
  if (estado.base.metodo !== 'pje') {
    avisos.push(estado.base.metodo === 'marcadores'
      ? 'O PDF não tem o carimbo "Num. … - Pág. …" do PJe; os documentos foram separados pelos marcadores do PDF.'
      : 'O PDF não tem o carimbo do PJe nem marcadores; os documentos foram separados pelos títulos das páginas. Confira com atenção.');
  }
  const semTexto = estado.base.paginasSemTexto;
  if (semTexto.length) {
    avisos.push(`${semTexto.length} página(s) sem texto legível, provavelmente digitalizadas: ${faixas(semTexto)}. A extensão não consegue ler essas páginas. Se alguma for peça da guia (ex.: certidão em carimbo), inclua-a à mão.`);
  }
  const duvidosos = estado.lista.flatMap((l) => l.docs.filter((d) => d.confianca === 'baixa').map((d) => `${rotuloDoc(d)} → ${l.item.nome}`));
  if (duvidosos.length) avisos.push(...duvidosos.map((t) => `Conferir: ${t}`));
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
    if (l.item.chave === OUTRAS.chave && !l.docs.length) continue;
    const tr = document.createElement('tr');
    const td0 = document.createElement('td');
    td0.className = `sit-${l.situacao}`;
    td0.textContent = ICONE[l.situacao];
    const td1 = document.createElement('td');
    td1.innerHTML = `<div class="nome"></div><div class="norma"></div>`;
    td1.querySelector('.nome').textContent = l.item.nome;
    td1.querySelector('.norma').textContent = `${l.item.norma}${l.exige === 'obrigatorio' ? ' · obrigatória' : ' · se houver'}`;
    const td2 = document.createElement('td');
    if (l.docs.length) {
      for (const d of [...l.docs].sort((a, b) => a.paginas[0] - b.paginas[0])) td2.append(linhaDoc(d));
    } else if (l.situacao === 'contido') {
      td2.textContent = l.contidoEm ? `Dentro de: ${rotuloDoc(l.contidoEm)}` : `Suprido por: ${l.supridoPor.nome}`;
      td2.className = 'semPeca';
    } else if (l.situacao === 'falta') {
      td2.textContent = 'Não localizado';
      td2.className = 'falta';
    } else {
      td2.textContent = 'Não localizado (conferir se houve)';
      td2.className = 'semPeca';
    }
    tr.append(td0, td1, td2);
    tbody.append(tr);
  }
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
  nome.textContent = rotuloDoc(d) + (d.id && d.fonte !== 'manual' ? ` (ID ${d.id})` : '');
  const pags = document.createElement('span');
  pags.className = 'pags';
  const f = faixas(d.paginas);
  pags.textContent = `${/[–,]/.test(f) ? 'págs.' : 'pág.'} ${f} do PDF`;
  div.append(cb, nome, pags);
  if (d.confianca === 'baixa') div.append(selo('conferir'));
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

function opcoesDeItem(selecionado, comVazio) {
  const frag = document.createDocumentFragment();
  if (comVazio) frag.append(new Option('— não incluir —', ''));
  for (const it of [...itensDoModo(estado.modo), OUTRAS]) frag.append(new Option(it.nome, it.chave, false, it.chave === selecionado));
  return frag;
}

function desenharDocumentos(atr) {
  const tbody = $('documentos');
  tbody.innerHTML = '';
  for (const d of estado.docs) {
    const tr = document.createElement('tr');
    const td0 = document.createElement('td');
    td0.textContent = faixas(d.paginas);
    const td1 = document.createElement('td');
    td1.textContent = rotuloDoc(d) + (d.id ? ` (ID ${d.id})` : '');
    if (d.fonte === 'trecho') td1.className = 'trecho';
    const td2 = document.createElement('td');
    const sel = document.createElement('select');
    sel.append(opcoesDeItem(atr.get(d.chave), true));
    sel.value = atr.get(d.chave) || '';
    sel.addEventListener('change', () => {
      estado.ajustes.set(d.chave, sel.value);
      desenhar();
    });
    td2.append(sel);
    const td3 = document.createElement('td');
    td3.append(botaoVer(d));
    tr.append(td0, td1, td2, td3);
    tbody.append(tr);
  }
}

function preencherSelectManual() {
  const sel = $('manualItem');
  const atual = sel.value;
  sel.innerHTML = '';
  sel.append(opcoesDeItem(atual || 'transito', false));
}

$('manualIncluir').addEventListener('click', () => {
  try {
    const paginas = lerFaixas($('manualPaginas').value, estado.paginas.length);
    if (!paginas.length) throw new Error('Informe as páginas.');
    const item = $('manualItem').value;
    const nomeItem = [...ITENS, OUTRAS].find((i) => i.chave === item).nome;
    estado.manuais.push({
      chave: `manual${Date.now()}`,
      item,
      paginas,
      fonte: 'manual',
      rotuloFixo: $('manualDescricao').value.trim() || nomeItem,
      pontuacao: [],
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
    const nomeItem = [...ITENS, OUTRAS].find((i) => i.chave === m.item).nome;
    li.textContent = `${m.rotuloFixo} — ${nomeItem} — págs. ${faixas(m.paginas)} `;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'link';
    b.textContent = 'remover';
    b.addEventListener('click', () => {
      estado.manuais = estado.manuais.filter((x) => x !== m);
      desenhar();
    });
    li.append(b);
    ul.append(li);
  }
}

// ---------------------------------------------------------------- prévia

async function previa(d) {
  const dlg = $('previa');
  $('previaTitulo').textContent = `${rotuloDoc(d)} — págs. ${faixas(d.paginas)}`;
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
  if (faltam.length && !confirm(`Faltam ${faltam.length} peça(s) obrigatória(s):\n\n• ${faltam.map((l) => l.item.nome).join('\n• ')}\n\nGerar o PDF assim mesmo?`)) return;

  const secoes = estado.lista
    .filter((l) => l.docs.length)
    .map((l) => ({
      titulo: l.item.nome,
      docs: [...l.docs]
        .sort((a, b) => a.paginas[0] - b.paginas[0])
        .map((d) => ({ rotulo: rotuloDoc(d), id: d.fonte === 'manual' ? '' : d.id, data: d.data || '', paginas: d.paginas })),
    }));
  if (!secoes.length) {
    alert('Nenhuma peça selecionada.');
    return;
  }
  const botao = $('gerar');
  botao.disabled = true;
  $('gerarStatus').textContent = 'Gerando o PDF…';
  try {
    const bytes = await gerarPdf(estado.bytes, { secoes, faltando: faltam.map((l) => l.item.nome) }, {
      processo: $('processo').value.trim(),
      executado: $('executado').value.trim(),
      origem: $('origem').value.trim(),
      tipoGuia: estado.modo,
      listarFaltantes: $('listarFaltantes').checked,
      numerarPaginas: $('numerarPaginas').checked,
    });
    const nome = `Pecas_execucao_${estado.modo}_${($('processo').value.trim() || estado.nomeArquivo.replace(/\.pdf$/i, '')).replace(/[^\w.-]+/g, '_')}.pdf`;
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
