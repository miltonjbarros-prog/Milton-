import { CONFIG_PADRAO, MODELOS_PADRAO, ETAPAS } from '../lib/padroes.js';
import { distribuir, modeloSugerido, ordenar, diasDe, importarCSV, exportarCSV, soGabinete, atoDe } from '../lib/triagem.js';
import { pecasDoPdf, pecaDeDocumento, selecionarPecas, pesoDaPeca, tokensAprox } from '../lib/pecas.js';
import { montarPedido, textoParaAssistente, soModelo, gerarClaude, gerarGemini } from '../lib/ia.js';
import { paraHTML, paraDocx } from '../lib/formato.js';

// ---------------- estado ----------------
const E = {
  config: structuredClone(CONFIG_PADRAO),
  modelos: [],
  mapa: {},          // numero -> item
  triagem: [],
  minuta: { numero: '', pecas: [], pedido: null, texto: '', controle: null },
  modeloEditando: null,
};

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hojeISO = () => new Date().toLocaleDateString('sv-SE');
const curto = (n) => (n || '').slice(0, 15);

function mesclar(base, extra) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(extra || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base?.[k] && typeof base[k] === 'object' ? mesclar(base[k], v) : v;
  }
  return out;
}

async function carregar() {
  const r = await chrome.storage.local.get(['config', 'modelos', 'mapa']);
  E.config = mesclar(structuredClone(CONFIG_PADRAO), r.config || {});
  E.modelos = r.modelos?.length ? r.modelos : structuredClone(MODELOS_PADRAO);
  E.mapa = r.mapa || {};
}
const salvarConfig = () => chrome.storage.local.set({ config: E.config });
const salvarModelos = () => chrome.storage.local.set({ modelos: E.modelos });
const salvarMapa = () => chrome.storage.local.set({ mapa: E.mapa });

let timerAviso;
function aviso(msg, erro = false, ms = 4500) {
  const el = $('#aviso');
  el.textContent = msg;
  el.className = 'aviso' + (erro ? ' erro' : '');
  el.hidden = false;
  clearTimeout(timerAviso);
  timerAviso = setTimeout(() => { el.hidden = true; }, ms);
}

function baixarArquivo(conteudo, nome, tipo = 'text/plain') {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo], { type: tipo });
  const url = URL.createObjectURL(blob);
  return chrome.downloads.download({ url, filename: nome, conflictAction: 'uniquify', saveAs: false })
    .finally(() => setTimeout(() => URL.revokeObjectURL(url), 60000));
}
// Sem acentos: o Chrome recusa alguns nomes acentuados em downloads.
const nomeSeguro = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w .()-]+/g, '-').replace(/\s+/g, ' ').trim();
const pastaDoProcesso = (numero) => `${nomeSeguro(E.config.pasta || 'Gabinete PJe')}/${hojeISO()}/${nomeSeguro(numero || 'sem-numero')}`;

// ---------------- conversa com o PJe ----------------

async function abaPJe() {
  const abas = await chrome.tabs.query({ url: 'https://*.jus.br/*' });
  if (!abas.length) throw new Error('Abra o PJe numa aba do navegador.');
  const ativa = abas.find((a) => a.active && a.highlighted) || abas.find((a) => a.active);
  return ativa || abas.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
}

/** Envia um pedido a todos os frames da aba do PJe e junta as respostas. */
async function pedirAoPJe(acao, extra = {}, { ms = 1800, primeira = false } = {}) {
  const aba = await abaPJe();
  const req = Math.random().toString(36).slice(2);
  const respostas = [];
  return new Promise((resolve) => {
    let fim;
    const ouvir = (msg) => {
      if (msg?.origem !== 'pje' || msg.req !== req) return;
      respostas.push(msg);
      if (primeira && msg.tipo !== 'erro') concluir();
    };
    const concluir = () => { clearTimeout(fim); chrome.runtime.onMessage.removeListener(ouvir); resolve(respostas); };
    chrome.runtime.onMessage.addListener(ouvir);
    fim = setTimeout(concluir, ms);
    chrome.tabs.sendMessage(aba.id, { alvo: 'pje', acao, req, ...extra }).catch(() => {});
  });
}

// ---------------- abas ----------------

function abrirAba(nome) {
  $$('.abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === nome));
  $$('.aba').forEach((s) => s.classList.toggle('ativa', s.id === 'aba-' + nome));
  if (nome === 'mapa') renderMapa();
  if (nome === 'minuta') prepararMinuta();
  if (nome === 'modelos') renderModelos();
  if (nome === 'config') preencherConfig();
}

// ---------------- TRIAGEM ----------------

function processarLote(itens) {
  const lote = distribuir(soGabinete(itens), E.config, E.mapa).map((it) => {
    const m = modeloSugerido(it, E.modelos);
    return { ...it, modeloId: m?.id || '' };
  });
  E.triagem = ordenar(lote, $('#prioridadesPrimeiro').checked);
  renderTriagem();
}

async function lerTela() {
  const botao = document.querySelector('[data-acao="lerTela"]');
  botao.disabled = true;
  try {
    const todos = new Map();
    for (let pagina = 1; pagina <= 40; pagina++) {
      botao.textContent = `Lendo página ${pagina}...`;
      const resp = await pedirAoPJe('lerLista');
      let novos = 0;
      for (const r of resp.filter((x) => x.tipo === 'lista')) {
        for (const it of r.itens) if (!todos.has(it.numero)) { todos.set(it.numero, it); novos++; }
      }
      if (!$('#todasPaginas').checked || !novos) break;
      const prox = await pedirAoPJe('proximaPagina', {}, { primeira: true, ms: 1500 });
      if (!prox.some((x) => x.tipo === 'ok')) break;
      await new Promise((r) => setTimeout(r, 2500));
    }
    if (!todos.size) {
      aviso('Não encontrei processos nesta tela. Abra a lista de conclusos no PJe (ou use "Importar CSV"). Se a tela estiver aberta, gere o "Diagnóstico da tela" nas Configurações.', true, 9000);
      return;
    }
    processarLote([...todos.values()]);
    aviso(`${todos.size} processos lidos.`);
  } catch (e) {
    aviso(e.message, true);
  } finally {
    botao.disabled = false;
    botao.textContent = 'Ler conclusos desta tela';
  }
}

function opcoes(lista, atual, vazio) {
  return (vazio !== undefined ? `<option value="">${esc(vazio)}</option>` : '') +
    lista.map((v) => `<option ${v === atual ? 'selected' : ''}>${esc(v)}</option>`).join('');
}

function atosConhecidos() {
  const s = new Set((E.config.atos || []).map((a) => a.ato));
  ['Sentença', 'Decisão', 'Despacho', 'Urgência', 'Audiência', 'Outros'].forEach((a) => s.add(a));
  return [...s];
}

function cartaoHTML(it, { triagem = false } = {}) {
  const dias = diasDe(it);
  const velho = dias >= (E.config.diasAlerta || 100);
  const prior = (it.prioridades || []).length > 0;
  const modelo = E.modelos.find((m) => m.id === it.modeloId);
  const chips = [
    it.ato && `<span class="chip ato">${esc(it.ato)}</span>`,
    ...(it.prioridades || []).map((p) => `<span class="chip p">${esc(p)}</span>`),
    ...(it.etiquetas || []).filter((e) => !(it.prioridades || []).includes(e)).slice(0, 4).map((e) => `<span class="chip">${esc(e)}</span>`),
  ].filter(Boolean).join('');
  const equipe = E.config.equipe || [];
  return `<div class="proc ${velho ? 'velho' : prior ? 'prior' : ''}" data-numero="${esc(it.numero)}" ${triagem ? '' : 'draggable="true"'}>
    <div class="l1"><span class="numero" title="Clique para copiar">${esc(it.numero)}</span><span class="dias">${dias} d</span></div>
    <div class="l2">${esc([it.classe, it.assunto].filter(Boolean).join(' · ') || it.texto?.slice(0, 90) || '')}</div>
    ${it.tarefa ? `<div class="l2">${esc(it.tarefa)}</div>` : ''}
    <div class="chips">${chips}</div>
    <div class="l3">
      ${triagem
        ? `<select data-campo="ato">${opcoes(atosConhecidos(), it.ato)}</select>
           <select data-campo="responsavel">${opcoes(equipe, it.responsavel, '— responsável —')}</select>`
        : `<select data-campo="etapa">${opcoes(ETAPAS, it.etapa)}</select>`}
      <button data-acao="minutarItem" title="${esc(modelo ? 'Modelo sugerido: ' + modelo.nome : 'Abrir na aba Minuta')}">Minutar${modelo ? ' ★' : ''}</button>
      ${it.link ? `<button data-acao="abrirLink" title="Abrir no PJe">↗</button>` : ''}
      ${triagem ? '' : `<button data-acao="removerItem" title="Tirar do mapa">×</button>`}
    </div>
    ${it.regra && triagem ? `<div class="dica">${esc(it.responsavel || 'sem responsável')} · por ${esc(it.regra)}</div>` : ''}
  </div>`;
}

function resumoHTML(lista) {
  if (!lista.length) return '';
  const alerta = E.config.diasAlerta || 100;
  const velhos = lista.filter((i) => diasDe(i) >= alerta).length;
  const maisVelho = Math.max(...lista.map(diasDe));
  const porAto = {};
  lista.forEach((i) => { porAto[i.ato || 'Outros'] = (porAto[i.ato || 'Outros'] || 0) + 1; });
  return `<span class="num"><b>${lista.length}</b> processos</span>
    <span class="num ${velhos ? 'alerta' : ''}"><b>${velhos}</b> com ${alerta}+ dias</span>
    <span class="num">mais antigo: <b>${maisVelho}</b> dias</span>
    ${Object.entries(porAto).map(([a, n]) => `<span class="num">${esc(a)}: <b>${n}</b></span>`).join('')}`;
}

function filtrar(lista, termo, ato) {
  const t = termo.trim().toLowerCase();
  return lista.filter((i) => (!ato || i.ato === ato) && (!t || JSON.stringify(i).toLowerCase().includes(t)));
}

function renderTriagem() {
  const vis = filtrar(E.triagem, $('#filtroTriagem').value, $('#filtroAto').value);
  $('#filtroAto').innerHTML = opcoes(atosConhecidos(), $('#filtroAto').value, 'Todos os atos');
  $('#resumoTriagem').innerHTML = resumoHTML(E.triagem);
  $('#listaTriagem').innerHTML = vis.map((i) => cartaoHTML(i, { triagem: true })).join('') ||
    (E.triagem.length ? '<p class="dica">Nada com esse filtro.</p>' : '');
  $('#rodapeTriagem').hidden = !E.triagem.length;
}

function enviarAoMapa() {
  let novos = 0;
  for (const it of E.triagem) {
    const antigo = E.mapa[it.numero];
    if (!antigo) novos++;
    E.mapa[it.numero] = { ...(antigo || {}), ...it, responsavel: it.responsavel || antigo?.responsavel || '', etapa: antigo?.etapa || 'A triar', atualizado: Date.now() };
  }
  salvarMapa();
  aviso(`${novos} novos no mapa (${E.triagem.length - novos} atualizados).`);
  abrirAba('mapa');
}

async function filaDownload() {
  const comLink = filtrar(E.triagem, $('#filtroTriagem').value, $('#filtroAto').value).filter((i) => i.link);
  if (!comLink.length) return aviso('Esta tela do PJe não traz links diretos para os autos. Baixe pela aba Minuta, processo a processo.', true, 7000);
  if (!confirm(`Abrir ${comLink.length} processos em segundo plano e baixar os autos para "${E.config.pasta}/${hojeISO()}"?`)) return;
  await chrome.runtime.sendMessage({ alvo: 'bg', acao: 'filaDownload', itens: comLink.map((i) => ({ numero: i.numero, link: i.link })), pasta: E.config.pasta, data: hojeISO() });
  aviso('Fila iniciada. Pode continuar trabalhando.');
}

// ---------------- MAPA ----------------

function colunasDoMapa(visao, itens) {
  if (visao === 'etapa') return ETAPAS;
  if (visao === 'ato') return [...new Set([...atosConhecidos().filter((a) => itens.some((i) => i.ato === a)), ...itens.map((i) => i.ato || 'Outros')])];
  const eq = [...(E.config.equipe || [])];
  itens.forEach((i) => { if (i.responsavel && !eq.includes(i.responsavel)) eq.push(i.responsavel); });
  return [...eq, 'Sem responsável'];
}

function renderMapa() {
  const visao = $('#visaoMapa').value;
  const itens = filtrar(Object.values(E.mapa), $('#filtroMapa').value, '');
  $('#resumoMapa').innerHTML = resumoHTML(itens.filter((i) => i.etapa !== 'Assinado'));
  const campo = visao === 'etapa' ? 'etapa' : visao === 'ato' ? 'ato' : 'responsavel';
  const cols = colunasDoMapa(visao, itens);
  $('#quadro').innerHTML = cols.map((c) => {
    const dela = ordenar(itens.filter((i) => (i[campo] || (campo === 'responsavel' ? 'Sem responsável' : 'Outros')) === c), true);
    return `<div class="coluna" data-coluna="${esc(c)}"><h4><span>${esc(c)}</span><span>${dela.length}</span></h4>${dela.map((i) => cartaoHTML(i)).join('')}</div>`;
  }).join('') || '<p class="dica">O mapa está vazio. Leia os conclusos na aba Triagem e clique em "Enviar ao mapa".</p>';
}

function moverNoMapa(numero, coluna) {
  const it = E.mapa[numero];
  if (!it) return;
  const visao = $('#visaoMapa').value;
  if (visao === 'etapa') it.etapa = coluna;
  else if (visao === 'ato') it.ato = coluna;
  else it.responsavel = coluna === 'Sem responsável' ? '' : coluna;
  it.regra = 'manual';
  salvarMapa();
  renderMapa();
}

// ---------------- MINUTA ----------------

function itemAtual() {
  const n = E.minuta.numero;
  return E.mapa[n] || E.triagem.find((i) => i.numero === n) || (n ? { numero: n } : null);
}

function prepararMinuta() {
  const todos = [...new Map([...E.triagem, ...Object.values(E.mapa)].map((i) => [i.numero, i])).values()];
  $('#listaNumeros').innerHTML = ordenar(todos).map((i) => `<option value="${esc(i.numero)}">${esc(i.classe || '')} ${diasDe(i)}d</option>`).join('');
  const it = itemAtual();
  $('#minutaInfo').innerHTML = it ? esc([it.classe, it.assunto, it.tarefa, it.responsavel && `com ${it.responsavel}`].filter(Boolean).join(' · ')) : '';
  const sug = it ? modeloSugerido({ ...it, ato: it.ato || atoDe(it, E.config) }, E.modelos) : null;
  const atual = $('#minutaModelo').value || it?.modeloId || sug?.id || '';
  $('#minutaModelo').innerHTML = `<option value="">— sem modelo (a IA define a estrutura) —</option>` +
    E.modelos.map((m) => `<option value="${esc(m.id)}" ${m.id === atual ? 'selected' : ''}>${m.id === sug?.id ? '★ ' : ''}${esc(m.nome)}</option>`).join('');
  if (it?.minuta && !E.minuta.texto) mostrarMinuta(it.minuta);
  renderPecas();
}

function trocarProcesso(numero) {
  numero = (numero || '').trim();
  if (numero === E.minuta.numero) return;
  E.minuta = { numero, pecas: [], pedido: null, texto: '', controle: null };
  $('#minutaModelo').value = '';
  $('#minutaExtras').value = '';
  $('#assistido').hidden = true;
  $('#usoTokens').textContent = '';
  mostrarMinuta('');
  prepararMinuta();
}

function renderPecas() {
  const p = E.minuta.pecas;
  $('#listaPecas').innerHTML = p.map((x, i) => `<label class="peca"><input type="checkbox" data-peca="${i}" ${x.selecionada ? 'checked' : ''}>
    <span class="t">${esc(x.titulo)}${x.id ? ` <span class="m">ID ${esc(x.id)}</span>` : ''}</span>
    <span class="m">${x.texto ? `${Math.round(x.texto.length / 1000)} mil car.` : x.carregando ? '...' : '—'}</span></label>`).join('');
  const lim = E.config.ia.limitePorPeca;
  const total = p.filter((x) => x.selecionada && x.texto).reduce((s, x) => s + Math.min(x.texto.length, lim), 0);
  $('#totalPecas').textContent = p.length ? `${p.filter((x) => x.selecionada).length} de ${p.length} peças marcadas · ≈ ${tokensAprox(total).toLocaleString('pt-BR')} tokens de entrada` : '';
}

async function abrirPDF(arquivo) {
  $('#progressoPecas').textContent = 'Lendo o PDF...';
  try {
    const buf = await arquivo.arrayBuffer();
    const { pecas, paginas } = await pecasDoPdf(buf, (i, n) => { $('#progressoPecas').textContent = `Lendo página ${i} de ${n}...`; });
    E.minuta.pecas = selecionarPecas(pecas, E.config.ia.limiteCaracteres, E.config.ia.limitePorPeca);
    $('#progressoPecas').textContent = `${paginas} páginas, ${pecas.length} peças. As principais já estão marcadas.`;
    if (!E.minuta.numero) {
      const m = (pecas.map((p) => p.texto).join(' ').match(/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/) || [])[0];
      if (m) { $('#minutaNumero').value = m; trocarProcesso(m); E.minuta.pecas = selecionarPecas(pecas, E.config.ia.limiteCaracteres, E.config.ia.limitePorPeca); }
    }
    renderPecas();
  } catch (e) {
    $('#progressoPecas').textContent = '';
    aviso('Não consegui ler o PDF: ' + e.message, true);
  }
}

async function carregarTextoPeca(i) {
  const p = E.minuta.pecas[i];
  if (!p || p.texto || !p.href) return;
  p.carregando = true;
  renderPecas();
  const r = await pedirAoPJe('baixarDocumento', { href: p.href }, { primeira: true, ms: 30000 });
  const doc = r.find((x) => x.tipo === 'documento');
  p.carregando = false;
  if (doc) Object.assign(p, await pecaDeDocumento({ ...p, tipo: doc.contentType, base64: doc.base64 }));
  renderPecas();
}

async function lerDocumentos() {
  $('#progressoPecas').textContent = 'Lendo a árvore de documentos...';
  try {
    const r = await pedirAoPJe('listarDocumentos');
    const resp = r.find((x) => x.tipo === 'documentos');
    if (!resp) { $('#progressoPecas').textContent = ''; return aviso('Não achei a lista de documentos. Abra os autos digitais do processo no PJe, ou use "Abrir PDF dos autos".', true, 7000); }
    if (resp.numero && resp.numero !== E.minuta.numero) { $('#minutaNumero').value = resp.numero; trocarProcesso(resp.numero); }
    const docs = resp.docs.map((d) => ({ ...d, texto: '' }));
    // pré-seleção pelo título (peso) e pelas mais recentes
    const n = docs.length;
    docs.forEach((d, i) => { d.selecionada = d.href && (pesoDaPeca(d) >= 55 || (i >= n - 5 && pesoDaPeca(d) >= 25)); });
    E.minuta.pecas = docs;
    renderPecas();
    const marcadas = docs.map((d, i) => (d.selecionada ? i : -1)).filter((i) => i >= 0);
    for (let k = 0; k < marcadas.length; k++) {
      $('#progressoPecas').textContent = `Baixando peças ${k + 1} de ${marcadas.length}...`;
      await carregarTextoPeca(marcadas[k]);
    }
    $('#progressoPecas').textContent = `${docs.length} documentos; ${marcadas.length} peças principais carregadas.`;
  } catch (e) {
    $('#progressoPecas').textContent = '';
    aviso(e.message, true);
  }
}

async function baixarAutos() {
  const numero = E.minuta.numero || 'processo';
  await chrome.runtime.sendMessage({ alvo: 'bg', acao: 'esperarDownload', numero, pasta: E.config.pasta, data: hojeISO() });
  const r = await pedirAoPJe('downloadAutos', {}, { primeira: true, ms: 2500 });
  if (r.some((x) => x.tipo === 'ok')) aviso(`Download pedido ao PJe. O arquivo vai para Downloads/${pastaDoProcesso(numero)}. Depois use "Abrir PDF dos autos".`, false, 8000);
  else aviso('Não achei o botão de download nesta tela. Abra os autos do processo no PJe.', true);
}

function mostrarMinuta(texto) {
  E.minuta.texto = texto;
  $('#textoMinuta').value = texto;
  $('#previa').innerHTML = texto ? paraHTML(texto, E.config.formatacao) : '';
}

async function gerar() {
  const it = itemAtual() || { numero: '' };
  const modelo = E.modelos.find((m) => m.id === $('#minutaModelo').value) || null;
  const modo = $('#minutaModo').value || E.config.ia.modo;
  if (modo === 'modelo') {
    if (!modelo?.texto) return aviso('Escolha um modelo com texto para usar o modo sem IA.', true);
    mostrarMinuta(soModelo(modelo, it, E.config));
    return;
  }
  const pendentes = E.minuta.pecas.map((p, i) => (p.selecionada && !p.texto && p.href ? i : -1)).filter((i) => i >= 0);
  for (const i of pendentes) await carregarTextoPeca(i);

  E.minuta.pedido = montarPedido({ item: it, modelo, pecas: E.minuta.pecas, extras: $('#minutaExtras').value, config: E.config });
  const est = tokensAprox(E.minuta.pedido.sistema.length + E.minuta.pedido.usuario.length);

  if (modo === 'assistido') {
    await copiarPedido();
    chrome.tabs.create({ url: E.config.ia.assistente || 'https://claude.ai/new', active: true });
    $('#assistido').hidden = false;
    $('#respostaAssistente').value = '';
    $('#usoTokens').textContent = `(pedido com ≈ ${est.toLocaleString('pt-BR')} tokens)`;
    return;
  }

  const ia = E.config.ia;
  if (modo === 'claude' && !ia.claudeChave) return aviso('Informe a chave da API do Claude nas Configurações (ou use o modo assistido).', true);
  if (modo === 'gemini' && !ia.geminiChave) return aviso('Informe a chave da API do Gemini nas Configurações (ou use o modo assistido).', true);
  const botao = document.querySelector('[data-acao="gerar"]');
  botao.disabled = true;
  $('#botaoParar').hidden = false;
  E.minuta.controle = new AbortController();
  $('#usoTokens').textContent = `(gerando... ≈ ${est.toLocaleString('pt-BR')} tokens de entrada)`;
  let ultimo = 0;
  const aoTexto = (t) => { if (Date.now() - ultimo > 250) { ultimo = Date.now(); mostrarMinuta(t); } };
  try {
    const fn = modo === 'gemini' ? gerarGemini : gerarClaude;
    const { texto, uso } = await fn(E.minuta.pedido, ia, aoTexto, E.minuta.controle.signal);
    mostrarMinuta(texto);
    guardarNoItem(texto);
    $('#usoTokens').textContent = uso?.entrada ? `(${uso.entrada.toLocaleString('pt-BR')} tokens de entrada · ${uso.saida?.toLocaleString('pt-BR')} de saída)` : '';
    aviso('Pré-minuta pronta. Revise os pontos [CONFERIR].');
  } catch (e) {
    if (e.name !== 'AbortError') aviso(e.message, true, 9000);
    $('#usoTokens').textContent = '';
  } finally {
    botao.disabled = false;
    $('#botaoParar').hidden = true;
  }
}

async function copiarPedido() {
  if (!E.minuta.pedido) return;
  await navigator.clipboard.writeText(textoParaAssistente(E.minuta.pedido));
  aviso('Pedido copiado. Cole no assistente (Ctrl+V).');
}

function guardarNoItem(texto) {
  const n = E.minuta.numero;
  if (n && E.mapa[n]) {
    E.mapa[n].minuta = texto;
    if (E.mapa[n].etapa === 'A triar') E.mapa[n].etapa = 'Minutando';
    salvarMapa();
  }
}

function nomeMinuta(ext) {
  const it = itemAtual();
  const modelo = E.modelos.find((m) => m.id === $('#minutaModelo').value);
  const ato = modelo?.ato || it?.ato || 'Minuta';
  return `${pastaDoProcesso(E.minuta.numero)}/${nomeSeguro(E.minuta.numero || 'minuta')} - ${nomeSeguro(ato)} (pre-minuta)${ext}`;
}

// ---------------- MODELOS ----------------

function renderModelos() {
  $('#listaModelos').innerHTML = E.modelos.map((m) => `<div class="modelo-item" data-modelo="${esc(m.id)}"><span>${esc(m.nome)}</span><small>${esc(m.ato || '')}</small></div>`).join('');
}

function editarModelo(id) {
  const m = E.modelos.find((x) => x.id === id) || { id: 'm' + Date.now(), nome: 'Novo modelo', ato: 'Despacho', gatilhos: [], texto: '# DESPACHO\n\n', instrucoes: '' };
  E.modeloEditando = m.id;
  $('#mNome').value = m.nome;
  $('#mAto').value = m.ato || 'Outros';
  $('#mGatilhos').value = (m.gatilhos || []).join(', ');
  $('#mTexto').value = m.texto || '';
  $('#mInstrucoes').value = m.instrucoes || '';
  $('#editorModelo').hidden = false;
  $('#editorModelo').scrollIntoView({ behavior: 'smooth' });
}

function salvarModelo() {
  const m = {
    id: E.modeloEditando,
    nome: $('#mNome').value.trim() || 'Sem nome',
    ato: $('#mAto').value,
    gatilhos: $('#mGatilhos').value.split(',').map((s) => s.trim()).filter(Boolean),
    texto: $('#mTexto').value,
    instrucoes: $('#mInstrucoes').value,
  };
  const i = E.modelos.findIndex((x) => x.id === m.id);
  if (i >= 0) E.modelos[i] = m; else E.modelos.push(m);
  salvarModelos();
  renderModelos();
  aviso('Modelo salvo.');
}

function importarModelos(lista) {
  let n = 0;
  for (const m of lista || []) {
    if (!m?.nome) continue;
    m.id = m.id || 'm' + Date.now() + n;
    const i = E.modelos.findIndex((x) => x.id === m.id);
    if (i >= 0) E.modelos[i] = m; else E.modelos.push(m);
    n++;
  }
  salvarModelos();
  return n;
}

// ---------------- CONFIG ----------------

function lerCaminho(obj, caminho) { return caminho.split('.').reduce((o, k) => o?.[k], obj); }
function gravarCaminho(obj, caminho, v) { const ks = caminho.split('.'); const ult = ks.pop(); ks.reduce((o, k) => (o[k] = o[k] || {}), obj)[ult] = v; }

function renderRegras() {
  const campos = ['etiquetas', 'assunto', 'classe', 'tarefa', 'ato', 'texto'];
  $('#regras').innerHTML = (E.config.regras || []).map((r, i) => `<div class="regra" data-regra="${i}">
    <select data-r="campo">${campos.map((c) => `<option ${c === r.campo ? 'selected' : ''}>${c}</option>`).join('')}</select>
    <input data-r="contem" value="${esc((Array.isArray(r.contem) ? r.contem : [r.contem]).join(', '))}" placeholder="contém (vírgula)">
    <select data-r="responsavel">${opcoes(E.config.equipe || [], r.responsavel, '—')}</select>
    <button type="button" data-acao="apagarRegra" title="Apagar">×</button></div>`).join('');
}

function preencherConfig() {
  const f = $('#formConfig');
  for (const el of f.elements) {
    if (!el.name) continue;
    let v = lerCaminho(E.config, el.name);
    if (el.name === 'equipe' || el.name === 'rodizioEntre') v = (v || []).join(', ');
    if (el.name === 'atos') v = (v || []).map((a) => `${a.termo} = ${a.ato}`).join('\n');
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v ?? '';
  }
  renderRegras();
}

function lerRegrasDaTela() {
  return $$('#regras .regra').map((d) => ({
    campo: d.querySelector('[data-r=campo]').value,
    contem: d.querySelector('[data-r=contem]').value.split(',').map((s) => s.trim()).filter(Boolean),
    responsavel: d.querySelector('[data-r=responsavel]').value,
  }));
}

function salvarFormConfig(ev) {
  ev.preventDefault();
  const f = $('#formConfig');
  const lista = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
  for (const el of f.elements) {
    if (!el.name) continue;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.type === 'number') v = Number(v);
    if (el.name === 'equipe' || el.name === 'rodizioEntre') v = lista(v);
    if (el.name === 'atos') v = v.split('\n').map((l) => l.split('=').map((s) => s.trim())).filter(([t, a]) => t && a).map(([termo, ato]) => ({ termo, ato }));
    gravarCaminho(E.config, el.name, v);
  }
  E.config.regras = lerRegrasDaTela();
  salvarConfig();
  renderRegras();
  aviso('Configurações salvas.');
}

function importarPerfil(dados) {
  if (dados.config) E.config = mesclar(E.config, dados.config);
  const n = dados.modelos ? importarModelos(dados.modelos) : 0;
  if (dados.mapa) { E.mapa = { ...E.mapa, ...dados.mapa }; salvarMapa(); }
  salvarConfig();
  preencherConfig();
  aviso(`Perfil importado${n ? ` com ${n} modelos` : ''}.`);
}

async function lerArquivoJSON(input) {
  const f = input.files[0];
  input.value = '';
  if (!f) return null;
  try { return JSON.parse(await f.text()); } catch (e) { aviso('Arquivo JSON inválido.', true); return null; }
}

// ---------------- eventos ----------------

const ACOES = {
  telaCheia: () => chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel/panel.html?cheia=1') }),
  lerTela,
  enviarMapa: enviarAoMapa,
  filaDownload,
  exportarTriagem: () => baixarArquivo(exportarCSV(E.triagem), `${nomeSeguro(E.config.pasta)}/${hojeISO()}/triagem ${hojeISO()}.csv`, 'text/csv'),
  exportarMapa: () => baixarArquivo(exportarCSV(ordenar(Object.values(E.mapa))), `${nomeSeguro(E.config.pasta)}/mapa ${hojeISO()}.csv`, 'text/csv'),
  backupMapa: () => baixarArquivo(JSON.stringify({ mapa: E.mapa }, null, 1), `${nomeSeguro(E.config.pasta)}/mapa ${hojeISO()}.json`, 'application/json'),
  limparAssinados: () => {
    const n = Object.values(E.mapa).filter((i) => i.etapa === 'Assinado').length;
    if (!n) return aviso('Nenhum processo na etapa "Assinado".');
    if (!confirm(`Tirar ${n} processos assinados do mapa?`)) return;
    for (const [k, v] of Object.entries(E.mapa)) if (v.etapa === 'Assinado') delete E.mapa[k];
    salvarMapa(); renderMapa();
  },
  lerDocumentos,
  baixarAutos,
  gerar,
  parar: () => E.minuta.controle?.abort(),
  copiarPedido,
  usarResposta: () => {
    const t = $('#respostaAssistente').value.trim();
    if (!t) return aviso('Cole a resposta do assistente primeiro.', true);
    mostrarMinuta(t); guardarNoItem(t); $('#assistido').hidden = true;
  },
  baixarDocx: async () => {
    if (!E.minuta.texto) return aviso('Gere a pré-minuta primeiro.', true);
    await baixarArquivo(paraDocx(E.minuta.texto, E.config.formatacao), nomeMinuta('.docx'));
    aviso(`Salvo em Downloads/${pastaDoProcesso(E.minuta.numero)}.`);
  },
  copiarFormatado: async () => {
    if (!E.minuta.texto) return;
    const html = paraHTML(E.minuta.texto, E.config.formatacao);
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([E.minuta.texto.replace(/^#+\s|^>\s|\*\*/gm, '')], { type: 'text/plain' }) })]);
    aviso('Copiado com formatação. Cole no editor do PJe ou no Word.');
  },
  inserirPJe: async () => {
    if (!E.minuta.texto) return;
    const r = await pedirAoPJe('inserirTexto', { html: paraHTML(E.minuta.texto, E.config.formatacao) }, { primeira: true, ms: 2500 });
    aviso(r.some((x) => x.tipo === 'ok') ? 'Texto inserido no editor do PJe. Confira antes de salvar.' : 'Não achei o editor aberto no PJe. Use "Copiar formatado" e cole (Ctrl+V).', !r.some((x) => x.tipo === 'ok'));
  },
  marcarMinutado: () => {
    const n = E.minuta.numero;
    if (!n) return aviso('Informe o processo.', true);
    E.mapa[n] = { ...(itemAtual() || { numero: n }), minuta: E.minuta.texto, etapa: 'Revisão', atualizado: Date.now() };
    salvarMapa();
    aviso('Marcado como minutado (etapa Revisão).');
  },
  novoModelo: () => editarModelo(null),
  salvarModelo,
  fecharModelo: () => { $('#editorModelo').hidden = true; },
  apagarModelo: () => {
    if (!confirm('Apagar este modelo?')) return;
    E.modelos = E.modelos.filter((m) => m.id !== E.modeloEditando);
    salvarModelos(); renderModelos(); $('#editorModelo').hidden = true;
  },
  exportarModelos: () => baixarArquivo(JSON.stringify({ modelos: E.modelos }, null, 1), `${nomeSeguro(E.config.pasta)}/modelos ${hojeISO()}.json`, 'application/json'),
  novaRegra: () => { E.config.regras = [...lerRegrasDaTela(), { campo: 'assunto', contem: [], responsavel: '' }]; renderRegras(); },
  apagarRegra: (el) => { const i = Number(el.closest('.regra').dataset.regra); const r = lerRegrasDaTela(); r.splice(i, 1); E.config.regras = r; renderRegras(); },
  diagnostico: async () => {
    try {
      const r = await pedirAoPJe('diagnostico', {}, { ms: 2500 });
      if (!r.length) return aviso('A tela do PJe não respondeu. Recarregue a página do PJe (F5) e tente de novo.', true);
      const txt = r.map((x) => `===== ${x.frame ? 'IFRAME' : 'PÁGINA'} ${x.url}\n${x.estrutura}`).join('\n\n');
      await baixarArquivo(txt, `${nomeSeguro(E.config.pasta)}/diagnostico ${hojeISO()}.txt`);
      aviso('Diagnóstico salvo na pasta. Ele não contém nomes nem números de processo.', false, 7000);
    } catch (e) { aviso(e.message, true); }
  },
  backupTudo: () => baixarArquivo(JSON.stringify({ config: { ...E.config, ia: { ...E.config.ia, claudeChave: '', geminiChave: '' } }, modelos: E.modelos, mapa: E.mapa }, null, 1), `${nomeSeguro(E.config.pasta)}/gabinete-inteligente ${hojeISO()}.json`, 'application/json'),
  minutarItem: (el) => {
    const n = el.closest('[data-numero]').dataset.numero;
    abrirAba('minuta');
    $('#minutaNumero').value = n;
    trocarProcesso(n);
    const it = itemAtual();
    if (it?.modeloId) $('#minutaModelo').value = it.modeloId;
  },
  abrirLink: (el) => {
    const n = el.closest('[data-numero]').dataset.numero;
    const it = E.mapa[n] || E.triagem.find((i) => i.numero === n);
    if (it?.link) chrome.tabs.create({ url: it.link });
  },
  removerItem: (el) => { const n = el.closest('[data-numero]').dataset.numero; delete E.mapa[n]; salvarMapa(); renderMapa(); },
};

document.addEventListener('click', (ev) => {
  const aba = ev.target.closest('[data-aba]');
  if (aba) return abrirAba(aba.dataset.aba);
  const num = ev.target.closest('.numero');
  if (num) { navigator.clipboard.writeText(num.textContent); return aviso(`Copiado: ${num.textContent}`, false, 1500); }
  const mod = ev.target.closest('[data-modelo]');
  if (mod) return editarModelo(mod.dataset.modelo);
  const b = ev.target.closest('[data-acao]');
  if (b && ACOES[b.dataset.acao]) {
    ev.preventDefault();
    Promise.resolve(ACOES[b.dataset.acao](b)).catch((e) => aviso(e.message, true));
  }
});

document.addEventListener('change', (ev) => {
  const t = ev.target;
  const card = t.closest('[data-numero]');
  if (card && t.dataset.campo) {
    const n = card.dataset.numero;
    const alvo = card.closest('#listaTriagem') ? E.triagem.find((i) => i.numero === n) : E.mapa[n];
    if (alvo) { alvo[t.dataset.campo] = t.value; alvo.regra = 'manual'; }
    if (!card.closest('#listaTriagem')) { salvarMapa(); renderMapa(); }
    return;
  }
  if (t.dataset.peca !== undefined) {
    const i = Number(t.dataset.peca);
    E.minuta.pecas[i].selecionada = t.checked;
    renderPecas();
    if (t.checked) carregarTextoPeca(i);
  }
});

$('#filtroTriagem').addEventListener('input', renderTriagem);
$('#filtroAto').addEventListener('change', renderTriagem);
$('#prioridadesPrimeiro').addEventListener('change', () => { E.triagem = ordenar(E.triagem, $('#prioridadesPrimeiro').checked); renderTriagem(); });
$('#filtroMapa').addEventListener('input', renderMapa);
$('#visaoMapa').addEventListener('change', renderMapa);
$('#minutaNumero').addEventListener('change', (e) => trocarProcesso(e.target.value));
$('#verPrevia').addEventListener('change', (e) => {
  if (!e.target.checked) { $('#textoMinuta').hidden = false; $('#previa').hidden = true; }
  else { mostrarMinuta($('#textoMinuta').value); guardarNoItem(E.minuta.texto); $('#textoMinuta').hidden = true; $('#previa').hidden = false; }
});
$('#textoMinuta').addEventListener('input', (e) => { E.minuta.texto = e.target.value; });
$('#formConfig').addEventListener('submit', salvarFormConfig);

$('#arquivoCSV').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const buf = await f.arrayBuffer();
  let texto = new TextDecoder('utf-8').decode(buf);
  if (texto.includes('�')) texto = new TextDecoder('windows-1252').decode(buf);
  const itens = importarCSV(texto);
  if (!itens.length) return aviso('Não achei processos no arquivo. Confira se é o CSV do Painel Gerencial.', true);
  processarLote(itens);
  aviso(`${itens.length} processos importados do CSV.`);
});
$('#arquivoPDF').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) abrirPDF(f); });
$('#arquivoModelos').addEventListener('change', async (e) => { const d = await lerArquivoJSON(e.target); if (d) aviso(`${importarModelos(d.modelos || d)} modelos importados.`); renderModelos(); });
$('#arquivoPerfil').addEventListener('change', async (e) => { const d = await lerArquivoJSON(e.target); if (d) importarPerfil(d); });
$('#arquivoMapa').addEventListener('change', async (e) => { const d = await lerArquivoJSON(e.target); if (d?.mapa) { E.mapa = { ...E.mapa, ...d.mapa }; salvarMapa(); renderMapa(); aviso('Mapa restaurado.'); } });

// arrastar e soltar no mapa
document.addEventListener('dragstart', (e) => { const c = e.target.closest?.('.proc[draggable]'); if (c) e.dataTransfer.setData('text/plain', c.dataset.numero); });
document.addEventListener('dragover', (e) => { const col = e.target.closest?.('.coluna'); if (col) { e.preventDefault(); col.classList.add('sobre'); } });
document.addEventListener('dragleave', (e) => { const col = e.target.closest?.('.coluna'); if (col) col.classList.remove('sobre'); });
document.addEventListener('drop', (e) => {
  const col = e.target.closest?.('.coluna');
  if (!col) return;
  e.preventDefault();
  moverNoMapa(e.dataTransfer.getData('text/plain'), col.dataset.coluna);
});

// mensagens da fila de download
chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.origem !== 'bg') return;
  if (msg.tipo === 'fila') {
    if (msg.etapa === 'fim') aviso(`Fila concluída: ${msg.ok} de ${msg.total} autos baixados em ${E.config.pasta}/${hojeISO()}.`, false, 9000);
    else if (msg.etapa === 'falhou') aviso(`Não consegui baixar ${msg.numero} (${msg.i + 1}/${msg.total}).`, true, 3000);
    else aviso(`Baixando autos ${msg.i + 1}/${msg.total}: ${msg.numero}`, false, 15000);
  }
});

// mantém painel e tela cheia em sincronia
chrome.storage.onChanged.addListener((mud) => {
  if (mud.mapa) { E.mapa = mud.mapa.newValue || {}; if ($('#aba-mapa').classList.contains('ativa')) renderMapa(); }
  if (mud.modelos) E.modelos = mud.modelos.newValue || E.modelos;
  if (mud.config) E.config = mesclar(structuredClone(CONFIG_PADRAO), mud.config.newValue || {});
});

if (new URLSearchParams(location.search).has('cheia')) document.body.classList.add('cheia');

await carregar();
renderTriagem();
if (!E.config.equipe?.length && !E.config.gabinete.juiz) {
  aviso('Bem-vindo(a)! Comece pelas Configurações: equipe, gabinete e modo de IA (ou importe o perfil do gabinete).', false, 9000);
}
