import { CONFIG_PADRAO, MODELOS_PADRAO, ETAPAS, INSTANCIAS } from '../lib/padroes.js';
import { lerPolitica, aplicarPolitica, camposTravados, modosPermitidos, semSegredosDaPolitica, baixarBiblioteca } from '../lib/politica.js';
import { mascarar, restaurar, totalMascarado, AVISO_MASCARA, sigiloso, registrar, lerRegistro, registroCSV } from '../lib/protecao.js';
import { distribuir, modeloSugerido, ordenar, diasDe, importarCSV, exportarCSV, soGabinete, atoDe } from '../lib/triagem.js';

const etapas = () => (E.config.etapas?.length ? E.config.etapas : ETAPAS);
const etapaInicial = () => etapas()[0];
const etapaFinal = () => etapas()[etapas().length - 1];
const etapaDepois = (atual, k = 1) => etapas()[Math.min(etapas().length - 1, Math.max(0, etapas().indexOf(atual)) + k)];
const ausente = (nome) => (E.config.ausentes || []).includes(nome);
import { pecasDoPdf, pecaDeDocumento, selecionarPecas, pesoDaPeca, tokensAprox, digitalizadas, tamanhoDaPeca, lerDigitalizadas, imagemDaPagina, pdfDasDigitalizadas, limparFontes, TOKENS_POR_IMAGEM } from '../lib/pecas.js';
import { montarPedido, textoParaAssistente, soModelo, gerarClaude, gerarGemini } from '../lib/ia.js';
import { paraHTML, paraDocx } from '../lib/formato.js';
import { salvarAutos, lerAutos, salvarDoc, lerDoc } from '../lib/acervo.js';

// ---------------- estado ----------------
const E = {
  config: structuredClone(CONFIG_PADRAO),
  modelos: [],
  mapa: {},          // numero -> item
  triagem: [],
  minuta: { numero: '', pecas: [], pedido: null, texto: '', controle: null },
  modeloEditando: null,
  politica: {},      // definida pela TI do tribunal (chrome.storage.managed)
  travados: new Set(),
};

let politicaPronta = Promise.resolve();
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
  const r = await chrome.storage.local.get(['config', 'modelos', 'mapa', 'caminhoLote']);
  E.caminho = r.caminhoLote || null;
  chrome.storage.local.set({ gravandoCaminho: false }); // gravação interrompida (painel fechado) não fica ligada
  E.config = aplicarPolitica(mesclar(structuredClone(CONFIG_PADRAO), r.config || {}), E.politica);
  E.modelos = r.modelos?.length ? r.modelos : structuredClone(MODELOS_PADRAO);
  E.mapa = r.mapa || {};
}
const salvarConfig = () => chrome.storage.local.set({ config: semSegredosDaPolitica(E.config, E.politica) });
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
async function pedirAoPJe(acao, extra = {}, { ms = 1800, primeira = false, tabId = null } = {}) {
  const aba = tabId ? { id: tabId } : await abaPJe();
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

/** Garante que a extensão está ativa em todos os quadros da aba do PJe (sem precisar de F5). */
async function prepararAbaPJe() {
  let pong = await pedirAoPJe('ping', {}, { ms: 900 });
  if (pong.some((x) => x.tipo === 'pong')) {
    // Quadros que ainda não responderam (ex.: abertos antes da instalação) recebem o leitor agora.
    const quadros = new Set(pong.flatMap((x) => x.quadros || []));
    if (quadros.size <= pong.filter((x) => !x.top).length) return pong;
  }
  try {
    const aba = await abaPJe();
    await chrome.scripting.executeScript({ target: { tabId: aba.id, allFrames: true }, files: ['content/pje.js'] });
  } catch (e) { /* quadro de endereço não permitido: o diagnóstico mostra */ }
  return pedirAoPJe('ping', {}, { ms: 1200 });
}

function explicarSemProcessos(pong) {
  const respostas = pong.filter((x) => x.tipo === 'pong');
  if (!respostas.length) {
    return 'O EMES GAB não conseguiu acessar a aba do PJe. Clique na aba do PJe, aperte F5 e tente de novo.';
  }
  const numeros = respostas.reduce((s, x) => s + (x.numeros || 0), 0);
  const lidos = new Set(respostas.map((x) => x.host));
  const fora = [...new Set(respostas.flatMap((x) => x.quadros || []))].filter((h) => h && !lidos.has(h) && !/\.(jus\.br|cnj\.cloud)$/i.test(h));
  if (!numeros && fora.length) {
    return `A lista parece estar num quadro de outro endereço (${fora.slice(0, 2).join(', ')}), que a extensão ainda não lê. Gere o "Diagnóstico da tela" (Config.) e envie o arquivo para ajuste.`;
  }
  if (!numeros) {
    return 'Não há números de processo visíveis nesta tela. No PJe, clique no nome da tarefa (ex.: "Minutar sentença") para abrir a lista de processos e tente de novo.';
  }
  return `Vejo ${numeros} números de processo na tela, mas não consegui montar a lista. Gere o "Diagnóstico da tela" (Config.) e envie o arquivo para ajuste; enquanto isso, use "Importar CSV".`;
}

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/** Lê a lista de processos visível (e as páginas seguintes, se marcado). */
async function lerPaginas(botao, prefixo = '', todos = new Map(), tarefa = '') {
  for (let pagina = 1; pagina <= 40; pagina++) {
    botao.textContent = `${prefixo}Lendo página ${pagina}...`;
    const resp = await pedirAoPJe('lerLista');
    let novos = 0;
    for (const r of resp.filter((x) => x.tipo === 'lista')) {
      for (const it of r.itens) {
        if (todos.has(it.numero)) continue;
        if (tarefa) it.tarefa = tarefa; // a tarefa que o EMES abriu vale mais que o texto da tela
        todos.set(it.numero, it); novos++;
      }
    }
    if (!$('#todasPaginas').checked || !novos) break;
    const prox = await pedirAoPJe('proximaPagina', {}, { primeira: true, ms: 1500 });
    if (!prox.some((x) => x.tipo === 'ok')) break;
    await espera(2500);
  }
  return todos;
}

// Tarefas que costumam ser do gabinete (minutar, conclusos, decidir...).
const RE_TAREFA_GAB = /minutar|conclus|julgar|decis|despach|senten|ato judicial|analisar|elaborar/i;

function mostrarTarefas(tarefas) {
  E.tarefas = tarefas;
  $('#listaTarefas').innerHTML = tarefas.map((t, i) => {
    const marcar = /^\[G\]/i.test(t.nome) && RE_TAREFA_GAB.test(t.nome) && t.qtd !== 0;
    return `<label class="tarefa"><input type="checkbox" data-tarefa="${i}" ${marcar ? 'checked' : ''}><span>${esc(t.nome)}</span><b>${t.qtd ?? ''}</b></label>`;
  }).join('');
  $('#tarefasPJe').hidden = false;
  const soma = tarefas.reduce((s, t) => s + (t.qtd || 0), 0);
  aviso(`Você está no painel de tarefas (${tarefas.length} tarefas, ${soma} processos). Marque as do gabinete e clique em "Ler processos das tarefas marcadas".`, false, 12000);
}

async function lerTarefas() {
  const marcadas = $$('#listaTarefas [data-tarefa]').filter((c) => c.checked).map((c) => E.tarefas[Number(c.dataset.tarefa)]);
  if (!marcadas.length) return aviso('Marque ao menos uma tarefa.', true);
  const botao = document.querySelector('[data-acao="lerTarefas"]');
  botao.disabled = true;
  const todos = new Map();
  const falhas = [];
  const abaP = await abaPJe();
  const urlPainel = abaP.url;
  E.urlPainel = urlPainel; chrome.storage.local.set({ urlPainelPJe: urlPainel }); // para o lote achar as outras tarefas
  try {
    for (let k = 0; k < marcadas.length; k++) {
      const t = marcadas[k];
      const prefixo = `Tarefa ${k + 1}/${marcadas.length}: `;
      await voltarParaLista(abaP.id, urlPainel);
      botao.textContent = prefixo + 'abrindo...';
      let ok = (await pedirAoPJe('abrirTarefa', { nome: t.nome }, { primeira: true, ms: 2000 })).some((x) => x.tipo === 'ok');
      if (!ok) { // a lista de tarefas não está à vista: espera mais um pouco e tenta de novo
        await espera(3000);
        ok = (await pedirAoPJe('abrirTarefa', { nome: t.nome }, { primeira: true, ms: 2000 })).some((x) => x.tipo === 'ok');
      }
      if (!ok) { falhas.push(t.nome); continue; }
      // espera a lista de processos aparecer (até ~12 s)
      let antes = todos.size;
      for (let i = 0; i < 8; i++) {
        await espera(1500);
        const r = await pedirAoPJe('lerLista', {}, { ms: 1200 });
        if (r.some((x) => x.tipo === 'lista')) break;
      }
      await lerPaginas(botao, prefixo, todos, t.nome.replace(/\s+/g, ' '));
      if (todos.size === antes) falhas.push(t.nome);
    }
    await voltarParaLista(abaP.id, urlPainel);
  } finally {
    botao.disabled = false;
    botao.textContent = 'Ler processos das tarefas marcadas';
  }
  if (!todos.size) return aviso('Abri as tarefas, mas não consegui ler os processos. Gere o "Diagnóstico da tela" (Config.) com uma tarefa aberta no PJe e envie o arquivo.', true, 15000);
  processarLote([...todos.values()]);
  $('#tarefasPJe').hidden = true;
  aviso(`${todos.size} processos lidos de ${marcadas.length - falhas.length} tarefas.` + (falhas.length ? ` Sem leitura: ${falhas.slice(0, 3).join('; ')}.` : ''), !!falhas.length, 12000);
}

async function lerTela() {
  const botao = document.querySelector('[data-acao="lerTela"]');
  botao.disabled = true;
  try {
    botao.textContent = 'Conectando ao PJe...';
    const pong = await prepararAbaPJe();
    const todos = await lerPaginas(botao);
    if (!todos.size) {
      // Painel do usuário: em vez de processos, a tela mostra as tarefas.
      const t = (await pedirAoPJe('listarTarefas')).filter((x) => x.tipo === 'tarefas').flatMap((x) => x.tarefas);
      if (t.length) { mostrarTarefas(t); return; }
      aviso(explicarSemProcessos(await pedirAoPJe('ping', {}, { ms: 900 }).then((p) => (p.length ? p : pong))), true, 15000);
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
    ...(it.sigilo ? ['<span class="chip sigilo" title="Segredo de justiça">🔒 sigilo</span>'] : []),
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
        : `<select data-campo="etapa">${opcoes(etapas(), it.etapa)}</select>`}
      <button data-acao="minutarItem" title="${esc(modelo ? 'Modelo sugerido: ' + modelo.nome : 'Abrir na aba Minuta')}">Minutar${modelo ? ' ★' : ''}</button>
      ${it.link ? `<button data-acao="abrirLink" title="Abrir no PJe">↗</button>` : ''}
      ${triagem ? `<button data-acao="removerTriado" title="Tirar da triagem">×</button>` : `<button data-acao="removerItem" title="Tirar do mapa">×</button>`}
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
    E.mapa[it.numero] = { ...(antigo || {}), ...it, responsavel: it.responsavel || antigo?.responsavel || '', etapa: antigo?.etapa || etapaInicial(), atualizado: Date.now() };
  }
  salvarMapa();
  aviso(`${novos} novos no mapa (${E.triagem.length - novos} atualizados). A triagem foi esvaziada.`);
  E.triagem = [];
  renderTriagem();
  abrirAba('mapa');
}

// ---------------- DOWNLOAD EM LOTE ----------------

function abrirLote(de) {
  const itens = de === 'mapa'
    ? ordenar(Object.values(E.mapa).filter((i) => i.etapa !== etapaFinal()))
    : filtrar(E.triagem, $('#filtroTriagem').value, $('#filtroAto').value);
  E.loteItens = de === 'abas' ? [] : itens;
  $('#botaoLote').hidden = !E.loteItens.length;
  $('#loteQtd').textContent = E.loteItens.length ? `(${itens.length} processos)` : '';
  if (!E.loteItens.length && de !== 'abas') aviso(de === 'mapa' ? 'Não há processos em aberto no mapa: use "Baixar das abas abertas".' : 'A triagem está vazia: leia os processos (Ler conclusos desta tela) ou use "Baixar das abas abertas".', true, 8000);
  $('#loteResultado').innerHTML = '';
  $('#loteProgresso').textContent = '';
  $('#caixaLote').hidden = false;
  renderCaminho();
  window.scrollTo(0, 0);
}

const progLote = (t) => { $('#loteProgresso').textContent = t; };
function resultadoLote(numero, ok, msg) {
  $('#loteResultado').insertAdjacentHTML('afterbegin', `<div class="${ok ? 'ok' : 'falha'}">${ok ? '✓' : '✗'} ${esc(numero)} — ${esc(msg)}</div>`);
}

function esperarNovaAba(ms = 8000) {
  return new Promise((ok) => {
    const t = setTimeout(() => { chrome.tabs.onCreated.removeListener(f); ok(null); }, ms);
    function f(tab) { clearTimeout(t); chrome.tabs.onCreated.removeListener(f); ok(tab); }
    chrome.tabs.onCreated.addListener(f);
  });
}

async function esperarCarregar(tabId, ms = 45000) {
  const fim = Date.now() + ms;
  while (Date.now() < fim) {
    const tab = await chrome.tabs.get(tabId).catch(() => null);
    if (!tab) return false;
    if (tab.status === 'complete' && tab.url && !/^about:blank/.test(tab.url)) { await espera(2000); return true; }
    await espera(500);
  }
  return false;
}

const extDe = (ct, titulo) => (/pdf/i.test(ct) ? '.pdf' : /html/i.test(ct) ? '.html' : /jpe?g/i.test(ct) ? '.jpg' : /png/i.test(ct) ? '.png' : /\.\w{2,4}$/.test(titulo) ? '' : '.pdf');
const b64ParaBytes = (b64) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };

/** Resolve com o resultado, ou com `valor` se passar do tempo (ou se o usuário clicar em Parar). */
function comLimite(promessa, ms, valor) {
  return new Promise((ok) => {
    let fim = false;
    const acabar = (v) => { if (!fim) { fim = true; clearTimeout(t); clearInterval(p); ok(v); } };
    const t = setTimeout(() => acabar(valor), ms);
    const p = setInterval(() => E.lote && E.lote.parar && acabar(valor), 500);
    Promise.resolve(promessa).then(acabar, () => acabar(valor));
  });
}

async function injetarNaAba(tabId) {
  await comLimite(chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files: ['content/pje.js'] }).catch(() => {}), 6000);
  await instalarGancho(tabId);
}

/** O PJe novo guarda o login na sessionStorage da aba: copia para a aba nova e recarrega. */
async function copiarSessao(deTab, paraTab, url = '') {
  try {
    const [o] = await comLimite(chrome.scripting.executeScript({ target: { tabId: deTab }, func: () => ({ origem: location.origin, itens: Object.entries(sessionStorage) }) }), 5000, []) || [];
    if (!o || !o.result || !o.result.itens.length) return false;
    const [d] = await comLimite(chrome.scripting.executeScript({
      target: { tabId: paraTab },
      args: [o.result, url],
      func: (sess, url) => {
        if (location.origin !== sess.origem) return false;
        let mudou = false;
        for (const [k, v] of sess.itens) if (sessionStorage.getItem(k) !== v) { sessionStorage.setItem(k, v); mudou = true; }
        // recarrega já no endereço pedido (o app pode ter ido para a tela inicial sem o login)
        if (mudou) setTimeout(() => { if (url && location.href !== url) location.href = url; location.reload(); }, 50);
        return mudou;
      },
    }), 5000, []) || [];
    if (!d || !d.result) return false;
    await espera(1500);
    await esperarCarregar(paraTab);
    return true;
  } catch (e) { return false; }
}

/** PDF aberto no visualizador PDF.js do PJe (pega os bytes do próprio visualizador). */
async function pdfDoVisualizador(tabId, evitarFp) {
  const res = await comLimite(chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    world: 'MAIN',
    args: [evitarFp || ''],
    func: async (evitar) => {
      const app = window.PDFViewerApplication;
      if (!app) return null;
      for (let i = 0; i < 40; i++) {
        const d = app.pdfDocument;
        const fp = d && ((d.fingerprints && d.fingerprints[0]) || d.fingerprint);
        if (d && fp && fp !== evitar) {
          const data = await d.getData();
          let bin = '';
          for (let k = 0; k < data.length; k += 0x8000) bin += String.fromCharCode.apply(null, data.subarray(k, k + 0x8000));
          return { fp, base64: btoa(bin), tamanho: data.length, contentType: 'application/pdf' };
        }
        await new Promise((r) => setTimeout(r, 500));
      }
      return null;
    },
  }).catch(() => []), 30000, []);
  return (res || []).map((x) => x.result).find(Boolean) || null;
}

/** Abre os autos a partir da tela atual (ex.: tela da tarefa). Devolve a aba dos autos ou null. */
async function entrarNosAutos(tabId) {
  progLote(`${E.lote.rotulo} · procurando o ícone dos autos...`);
  const nums = new Set((await pedirAoPJe('numerosVisiveis', {}, { tabId, ms: 1200 })).flatMap((x) => x.numeros || []));
  if (nums.size > 1) { logLote(`entrarNosAutos: tela com ${nums.size} processos (lista), não clico`); return null; }
  // 1) como um clique seu: o próprio PJe abre a janela dos autos (com o login dela)
  const nat = await abrirNatural(tabId, 'abrirAutos', {});
  logLote(`entrarNosAutos natural: ${nat.achou ? (nat.aba ? 'nova aba' : nat.mesmaAba ? 'mesma aba' : 'nada abriu') : 'ícone dos autos não encontrado'}`);
  if (!nat.achou) return null;
  if (nat.aba) { await prepararAbaAberta(nat.aba.id); return { id: nat.aba.id, nova: true }; }
  if (nat.mesmaAba) { await prepararAbaAberta(tabId); return { id: tabId, nova: false }; }
  // 2) janela bloqueada: captura o endereço e abre numa aba
  await instalarGancho(tabId);
  const novaAba = esperarNovaAba(9000);
  const r = await pedirAoPJe('abrirAutos', {}, { tabId, ms: 3500 });
  const url = r.find((x) => x.tipo === 'url')?.url;
  logLote(`entrarNosAutos captura: ${url ? 'endereço ' + mascUrl(url) : r.map((x) => x.tipo).join(',') || 'sem resposta'}`);
  if (!url && !r.some((x) => x.tipo === 'ok')) return null;
  let alvo = null;
  if (url) { alvo = await chrome.tabs.create({ url, active: false }); novaAba.then((x) => x && x.id !== alvo.id && chrome.tabs.remove(x.id).catch(() => {})); }
  else alvo = await novaAba;
  if (alvo) { await esperarCarregar(alvo.id); if (url) await copiarSessao(tabId, alvo.id, url); await prepararAbaAberta(alvo.id); return { id: alvo.id, nova: true }; }
  await prepararAbaAberta(tabId);
  return { id: tabId, nova: false };
}

async function lerArvore(tabId, tentativas = 8) {
  for (let k = 0; k < tentativas; k++) {
    if (k) await injetarNaAba(tabId); // quadros que carregaram depois
    const r = await pedirAoPJe('listarDocumentos', {}, { tabId, ms: 1500 });
    const comDocs = r.filter((x) => x.tipo === 'documentos');
    if (comDocs.length) return comDocs.sort((x, y) => y.docs.length - x.docs.length)[0];
    await espera(1500);
  }
  return null;
}

/** Na aba dos autos: lê a árvore de documentos e baixa as peças. */
async function processarAutos(tabId, it, modo, profundidade = 0, silencioso = false) {
  await injetarNaAba(tabId);
  if (modo === 'pje') {
    let res = await baixarPeloPJe(tabId, it);
    if (!res.ok && !res.clicou && !profundidade) {
      const autos = await entrarNosAutos(tabId);
      if (autos) {
        try { return await processarAutos(autos.id, it, modo, 1); }
        finally { if (autos.nova) chrome.tabs.remove(autos.id).catch(() => {}); }
      }
    }
    if (!res.ok && !silencioso) res.msg += await salvarDiagnosticoDaFalha(tabId, it);
    logLote(`modo PDF: ${res.ok ? 'ok' : res.msg}`);
    return res;
  }
  const resp = await lerArvore(tabId, silencioso || !profundidade ? 3 : 10);
  logLote(`lista de documentos: ${resp ? resp.docs.length + ' documentos' : 'não encontrada'}`);
  if (resp && it.numero && /^\d{7}-/.test(it.numero)) {
    // Segurança: só aceita os autos se o número do processo aparece na tela (nunca grava peças no processo errado).
    const tela = await pedirAoPJe('numerosVisiveis', {}, { tabId, ms: 1200 });
    const todos = new Set([...(resp.numeros || []), ...tela.flatMap((x) => x.numeros || [])]);
    if (todos.size && !todos.has(it.numero)) {
      logLote(`outro processo na tela (${todos.size} números, nenhum é ${mascNum(it.numero)})`);
      return { ok: false, msg: 'abriu outro processo; nada foi gravado' };
    }
  }
  if (!resp) {
    // Talvez seja a tela da tarefa/detalhes, e não os autos: procura o ícone dos autos e entra.
    if (!profundidade) {
      const autos = await entrarNosAutos(tabId);
      if (autos) {
        try { return await processarAutos(autos.id, it, modo, 1); }
        finally { if (autos.nova) chrome.tabs.remove(autos.id).catch(() => {}); }
      }
    }
    const res = await baixarPeloPJe(tabId, it);
    logLote(`botão de download: ${res.ok ? 'ok' : res.msg}`);
    if (!res.ok && !silencioso) { await resumoAba(tabId, 'falha'); res.msg += await salvarDiagnosticoDaFalha(tabId, it); }
    return res;
  }
  const docs = resp.docs;
  const n = docs.length;
  const escolhidos = docs.filter((d, i) => modo === 'todos' || pesoDaPeca(d) >= 55 || (i >= n - 5 && pesoDaPeca(d) >= 25));
  const reg = { numero: it.numero, baixadoEm: new Date().toISOString(), docs: docs.map((d) => ({ id: d.id, titulo: d.titulo, data: d.data, href: d.href, guardado: false })) };
  let baixados = 0, semEndereco = 0, ultimoFp = '';
  for (let k = 0; k < escolhidos.length; k++) {
    if (E.lote.parar) break;
    const d = escolhidos[k];
    progLote(`${E.lote.rotulo} · peça ${k + 1}/${escolhidos.length}: ${d.titulo}`);
    let href = d.href, clicou = false;
    if (!href) {
      // Sem link: clica na peça e pega o arquivo que o visualizador do PJe carregou.
      const r = await pedirAoPJe('urlDoDocumento', { id: d.id }, { tabId, primeira: true, ms: 15000 });
      clicou = true;
      href = r.find((x) => x.tipo === 'url')?.url || '';
      if (href) reg.docs.find((x) => x.id === d.id).href = href;
    }
    let doc = null;
    if (href) {
      const r = await pedirAoPJe('baixarDocumento', { href }, { tabId, primeira: true, ms: 90000 });
      doc = r.find((x) => x.tipo === 'documento') || null;
    }
    // Visualizador PDF.js (autos digitais novos): o PDF está dentro do visualizador.
    if (!doc || doc.visualizador || !doc.tamanho || (/html/i.test(doc.contentType || '') && /viewer|pdfjs/i.test(href))) {
      if (!clicou) await pedirAoPJe('urlDoDocumento', { id: d.id }, { tabId, primeira: true, ms: 8000 });
      let v = await pdfDoVisualizador(tabId, ultimoFp);
      if (!v) { // o visualizador pode não estar pronto no 1º clique: clica de novo
        await pedirAoPJe('urlDoDocumento', { id: d.id }, { tabId, primeira: true, ms: 8000 });
        v = await pdfDoVisualizador(tabId, ultimoFp);
      }
      if (v) { ultimoFp = v.fp; doc = v; }
      else doc = null;
    }
    logLote(`peça ${mascNum(d.id)}: ${href ? mascUrl(href) : 'sem link'} → ${doc ? (doc.contentType || '?') + ' ' + (doc.tamanho || 0) + ' bytes' : 'não abriu'}`);
    if (!doc || !doc.tamanho) { semEndereco++; continue; }
    const bytes = b64ParaBytes(doc.base64);
    await baixarArquivo(new Blob([bytes], { type: doc.contentType || 'application/octet-stream' }), `${pastaDoProcesso(it.numero)}/${nomeSeguro(d.id + ' - ' + d.titulo).slice(0, 110)}${extDe(doc.contentType, d.titulo)}`);
    if (bytes.length < 40e6) {
      await salvarDoc(it.numero, d.id, doc.contentType, bytes.buffer);
      const m = reg.docs.find((x) => x.id === d.id);
      Object.assign(m, { guardado: true, contentType: doc.contentType, tamanho: bytes.length });
    }
    baixados++;
  }
  await salvarAutos(reg);
  if (baixados) return { ok: true, msg: `${baixados} peças de ${n} documentos${semEndereco ? ` (${semEndereco} não abriram)` : ''}` };
  const pdf = await baixarPeloPJe(tabId, it);
  if (pdf.ok) return pdf;
  return { ok: false, msg: `achei ${n} documentos, mas nenhum abriu para download` + (await salvarDiagnosticoDaFalha(tabId, it)) };
}

/** Guarda a estrutura da tela que falhou (sem nomes nem números) para calibrar o leitor. */
async function salvarDiagnosticoDaFalha(tabId, it) {
  try {
    const r = await pedirAoPJe('diagnostico', {}, { tabId, ms: 2500 });
    if (!r.length) return '';
    const txt = r.map((x) => `===== ${x.frame ? 'IFRAME' : 'PÁGINA'} ${x.url}\n${x.estrutura}`).join('\n\n');
    const nome = `diagnostico-autos ${hojeISO()} ${String(Date.now()).slice(-5)}.txt`;
    await baixarArquivo(txt, `${nomeSeguro(E.config.pasta)}/${nome}`);
    return ` · diagnóstico salvo em Downloads/${nomeSeguro(E.config.pasta)}/${nome}`;
  } catch (e) { return ''; }
}

async function baixarPeloPJe(tabId, it) {
  await chrome.runtime.sendMessage({ alvo: 'bg', acao: 'esperarDownload', numero: it.numero, pasta: E.config.pasta, data: hojeISO() });
  const iniciou = new Promise((ok) => {
    const t = setTimeout(() => { chrome.downloads.onCreated.removeListener(f); ok(false); }, 60000);
    function f() { clearTimeout(t); chrome.downloads.onCreated.removeListener(f); ok(true); }
    chrome.downloads.onCreated.addListener(f);
  });
  let clicou = false;
  for (let k = 0; k < 4 && !clicou; k++) {
    const r = await pedirAoPJe('downloadAutos', {}, { tabId, primeira: true, ms: 2000 });
    clicou = r.some((x) => x.tipo === 'ok');
    if (!clicou) await espera(2500);
  }
  if (!clicou) return { ok: false, msg: 'não reconheci a lista de documentos nem o botão de download nesta tela' };
  // O 1º clique costuma só abrir o painel de download: clica também no botão "Download" dele.
  let comecou = false;
  iniciou.then((v) => { comecou = v; });
  for (let k = 0; k < 3 && !comecou && !E.lote.parar; k++) {
    await espera(3000);
    if (comecou) break;
    await pedirAoPJe('downloadAutos', {}, { tabId, primeira: true, ms: 2000 });
  }
  return (await comLimite(iniciou, 65000, false)) ? { ok: true, msg: 'PDF dos autos pelo PJe' } : { ok: false, clicou: true, msg: 'cliquei em download no PJe, mas nenhum arquivo começou a baixar' };
}

/** Gancho no window.open do PJe: durante a captura, guarda o endereço em vez de abrir a janela
 *  (o Chrome bloquearia a janela aberta por um clique automático). */
function ganchoWindowOpen() {
  if (window.__emesGancho) return;
  window.__emesGancho = true;
  const original = window.open;
  let capturando = false;
  document.addEventListener('emes-captura', (e) => { capturando = !!e.detail; });
  window.open = function (url, ...resto) {
    if (!capturando || !url) return original.call(this, url, ...resto);
    capturando = false;
    try { window.postMessage({ __emesAbrir: new URL(url, location.href).href }, '*'); } catch (e) { /* ignora */ }
    return { focus() {}, close() {}, closed: false, document: null, location: {} };
  };
}

async function instalarGancho(tabId) {
  await comLimite(chrome.scripting.executeScript({ target: { tabId, allFrames: true }, world: 'MAIN', func: ganchoWindowOpen }).catch(() => {}), 5000);
}

/** Abre os autos de um processo visível na lista do PJe e processa. */
async function capturarEProcessar(it, modo, abaPJeId) {
  await instalarGancho(abaPJeId);
  const urlAntes = (await chrome.tabs.get(abaPJeId).catch(() => ({}))).url;
  logLote(`— ${mascNum(it.numero)} · aba do PJe: ${mascUrl(urlAntes)}`);
  // 1) como um clique seu: o PJe abre os autos do jeito dele (janela nova com o login, ou na mesma aba)
  const nat = await abrirNatural(abaPJeId, 'abrirProcesso', { numero: it.numero });
  logLote(`abrirProcesso natural: ${nat.achou ? (nat.aba ? 'nova aba' : nat.mesmaAba ? 'mesma aba' : 'nada abriu') : 'número não encontrado na tela'}`);
  if (!nat.achou) return { ok: false, msg: 'não achei o processo na lista' };
  if (nat.aba) {
    try { await prepararAbaAberta(nat.aba.id); return await processarAutos(nat.aba.id, it, modo); }
    finally { chrome.tabs.remove(nat.aba.id).catch(() => {}); }
  }
  if (nat.mesmaAba) {
    await prepararAbaAberta(abaPJeId);
    const res = await processarAutos(abaPJeId, it, modo);
    await voltarParaLista(abaPJeId, urlAntes);
    return res;
  }
  // Nada abriu em aba nova nem mudou o endereço: pode ter aberto dentro da própria tela (quadro).
  await espera(2500);
  await resumoAba(abaPJeId, 'após clique');
  const naTela = new Set((await pedirAoPJe('numerosVisiveis', {}, { ms: 1200 })).flatMap((x) => x.numeros || []));
  if (naTela.size <= 1) { // a lista sumiu: o processo abriu dentro da própria tela
    const local = await processarAutos(abaPJeId, it, modo, 0, true);
    logLote(`na própria tela: ${local.ok ? 'ok' : local.msg}`);
    if (local.ok) { await voltarParaLista(abaPJeId, urlAntes); return local; }
  } else logLote(`a lista continua na tela (${naTela.size} processos): a janela deve ter sido bloqueada`);
  if ((await chrome.tabs.get(abaPJeId).catch(() => ({}))).url !== urlAntes) await voltarParaLista(abaPJeId, urlAntes);
  // 2) janela bloqueada pelo navegador: captura o endereço e abre numa aba
  const novaAba = esperarNovaAba(9000);
  const r = await pedirAoPJe('abrirProcesso', { numero: it.numero }, { ms: 3500 });
  if (!r.some((x) => x.tipo === 'ok' || x.tipo === 'url')) { novaAba.then((t) => t && chrome.tabs.remove(t.id).catch(() => {})); return { ok: false, msg: 'não achei o processo na lista' }; }
  const url = r.find((x) => x.tipo === 'url')?.url;
  logLote(`abrirProcesso captura: ${url ? 'endereço ' + mascUrl(url) : 'sem endereço'}`);
  if (url) {
    const t = await chrome.tabs.create({ url, active: false });
    novaAba.then((x) => x && x.id !== t.id && chrome.tabs.remove(x.id).catch(() => {}));
    try { await esperarCarregar(t.id); await copiarSessao(abaPJeId, t.id, url); await prepararAbaAberta(t.id); return await processarAutos(t.id, it, modo); }
    finally { chrome.tabs.remove(t.id).catch(() => {}); }
  }
  const tab = await novaAba;
  if (tab) {
    try { await prepararAbaAberta(tab.id); return await processarAutos(tab.id, it, modo); }
    finally { chrome.tabs.remove(tab.id).catch(() => {}); }
  }
  await prepararAbaAberta(abaPJeId);
  const res = await processarAutos(abaPJeId, it, modo);
  if ((await chrome.tabs.get(abaPJeId).catch(() => ({}))).url !== urlAntes) await voltarParaLista(abaPJeId, urlAntes);
  return res;
}

/** Clica como o usuário (sem interceptar a janela) e vê o que o PJe fez: aba nova, mesma aba ou nada. */
async function abrirNatural(tabId, acao, extra) {
  const urlAntes = (await chrome.tabs.get(tabId).catch(() => ({}))).url;
  const novaAba = esperarNovaAba(12000);
  const r = await pedirAoPJe(acao, { ...extra, capturar: false }, { tabId, primeira: true, ms: 3500 });
  if (!r.some((x) => x.tipo === 'ok')) { novaAba.then((t) => t && chrome.tabs.remove(t.id).catch(() => {})); return { achou: false }; }
  const fim = Date.now() + 12000;
  let aba = null;
  novaAba.then((t) => { aba = t; });
  while (Date.now() < fim && !aba) {
    await espera(400);
    const u = (await chrome.tabs.get(tabId).catch(() => ({}))).url;
    if (u && u !== urlAntes) { await espera(1500); if (aba) break; novaAba.then((t) => t && chrome.tabs.remove(t.id).catch(() => {})); return { achou: true, mesmaAba: true }; }
  }
  if (aba) return { achou: true, aba };
  return { achou: true };
}

/** Espera a aba carregar e o PJe novo (aplicativo) desenhar a tela. */
async function prepararAbaAberta(tabId) {
  await esperarCarregar(tabId);
  await injetarNaAba(tabId);
  const fim = Date.now() + 30000;
  while (Date.now() < fim && !(E.lote && E.lote.parar)) {
    const r = await pedirAoPJe('ping', {}, { tabId, ms: 1200 });
    const texto = r.reduce((n, x) => n + (x.texto || 0), 0);
    if (texto > 400 || r.some((x) => x.numeros > 0)) break;
    await espera(1500);
    await injetarNaAba(tabId);
  }
  await resumoAba(tabId, 'aberta');
}

// ---------- registro do lote (sem dados pessoais) ----------
const mascNum = (n) => String(n || '').replace(/^(\d{3})\d{4}-\d{2}/, '$1****-**');
function mascUrl(u) {
  try { const x = new URL(u); return x.host + x.pathname.replace(/\d+/g, '9') + (x.search ? '?' + [...x.searchParams.keys()].join('&') : '') + (x.hash ? x.hash.replace(/\d+/g, '9').replace(/\?.*$/, '?…').slice(0, 120) : ''); } catch { return String(u || '').slice(0, 30); }
}
function logLote(t) { if (E.lote && E.lote.log) (globalThis.registroLote = E.lote.log).push(`${new Date().toLocaleTimeString('pt-BR')} ${t}`); }
async function resumoAba(tabId, rotulo) {
  if (!E.lote || !E.lote.log) return;
  const r = await pedirAoPJe('ping', {}, { tabId, ms: 1500 });
  if (!r.length) return logLote(`[${rotulo}] a tela não respondeu`);
  for (const x of r) logLote(`[${rotulo}] ${x.top ? 'PÁGINA' : 'quadro'} ${x.caminho || x.host} · texto ${x.texto || 0} · processos ${x.numeros} · quadros: ${(x.quadrosCaminho || []).join(' | ') || '—'}`);
}
async function salvarRegistroLote() {
  if (!E.lote || !E.lote.log || !E.lote.log.length) return '';
  const nome = `registro-lote ${hojeISO()} ${new Date().toTimeString().slice(0, 5).replace(':', 'h')}.txt`;
  await baixarArquivo(`EMES GAB ${chrome.runtime.getManifest().version} · registro do lote (sem nomes; números mascarados)\n\n` + E.lote.log.join('\n'), `${nomeSeguro(E.config.pasta)}/${nome}`);
  return ` Registro: Downloads/${nomeSeguro(E.config.pasta)}/${nome}`;
}

/** Permite janelas do PJe (como você já faz para usar o PJe): sem isso o navegador bloqueia a janela dos autos. */
async function liberarJanelasDoPJe() {
  if (!chrome.contentSettings || !chrome.contentSettings.popups) return logLote('contentSettings indisponível');
  for (const primaryPattern of ['https://*.jus.br/*', 'https://*.cnj.cloud/*']) {
    try { await chrome.contentSettings.popups.set({ primaryPattern, setting: 'allow' }); } catch (e) { logLote('popups: ' + e.message); }
  }
}

/** Devolve a aba do PJe à lista de onde saiu (sem travar se o histórico não responder). */
async function voltarParaLista(tabId, urlAntes) {
  // Não usa o "voltar" do navegador: no PJe novo ele leva a uma tela vazia. Recoloca o endereço da lista.
  const agora = (await chrome.tabs.get(tabId).catch(() => ({}))).url;
  if (urlAntes && agora !== urlAntes) {
    await comLimite(chrome.tabs.update(tabId, { url: urlAntes }).catch(() => {}), 5000);
    await esperarCarregar(tabId, 30000);
    await espera(2500);
  }
  await injetarNaAba(tabId);
}

// ---------------- CAMINHO ENSINADO (grava os cliques do usuário e repete) ----------------
const G = { gravando: false };

function rotuloPasso(p) {
  const d = p.d;
  const nome = (d.title || d.aria || (d.texto && d.texto.length <= 50 ? d.texto : '') || (d.icone ? 'ícone ' + d.icone.split(' ').filter((c) => /icon|fa-|mat/.test(c) || c.length < 20).slice(-1)[0] : '') || d.tag.toLowerCase()).replace(/<CNJ>/g, 'nº do processo');
  const onde = p.ctx === 0 ? 'Na tela do PJe' : `Na janela ${p.ctx}`;
  const efeito = { novaAba: '→ abre uma janela nova', mesmaAba: '→ muda a tela', download: '→ começa o download', nada: '' }[p.efeito] || '';
  return `${onde}: clicar em “${nome}”${d.noNumero ? ' (no número do processo)' : d.naLinha && p.ctx === 0 ? ' na linha do processo' : ''} ${efeito}`;
}

function renderCaminho() {
  const passos = G.gravando ? G.passos : (E.caminho ? E.caminho.passos : []);
  $('#caminhoPassos').innerHTML = passos.map((p, i) => `<li>${esc(rotuloPasso(p))}${G.gravando ? '' : ` <button class="mini" data-acao="tirarPasso" data-i="${i}" title="Tirar este passo">×</button>`}</li>`).join('');
  $('#botaoGravar').hidden = G.gravando;
  $('#botaoConcluirCaminho').hidden = !G.gravando;
  $('#botaoApagarCaminho').hidden = G.gravando || !E.caminho;
  $('#caminhoStatus').textContent = G.gravando ? `gravando… ${passos.length} clique(s)` : E.caminho ? `pronto (${E.caminho.passos.length} passos) — o lote vai repetir estes cliques` : 'nenhum: a extensão tenta sozinha';
}

async function ensinarCaminho() {
  const pje = await abaPJe().catch(() => null);
  if (!pje) return aviso('Abra o PJe na lista de processos (Painel do usuário ou uma tarefa) e tente de novo.', true);
  Object.assign(G, { gravando: true, passos: [], eventos: [], abas: new Map([[pje.id, 0]]), numero: '', listaUrl: pje.url, abaLista: pje.id });
  await chrome.storage.local.set({ gravandoCaminho: true });
  await injetarNaAba(pje.id);
  await chrome.storage.local.set({ gravandoCaminho: true }); // reavisa os quadros recém-injetados
  G.ouv = {
    msg: (msg, sender) => {
      if (!G.gravando || msg?.origem !== 'pje' || msg.tipo !== 'clique' || msg.req !== 'gravacao') return;
      const tabId = sender.tab && sender.tab.id;
      if (!G.abas.has(tabId)) G.abas.set(tabId, G.abas.size);
      if (!G.numero && msg.numero) G.numero = msg.numero;
      G.passos.push({ ctx: G.abas.get(tabId), d: msg.d, momento: msg.momento || Date.now(), efeito: 'nada' });
      renderCaminho();
    },
    criada: (tab) => { if (!G.gravando) return; G.abas.set(tab.id, G.abas.size); G.eventos.push({ tipo: 'novaAba', t: Date.now(), ctx: G.abas.get(tab.id) }); },
    atualizada: (tabId, ch) => { if (G.gravando && ch.url && G.abas.has(tabId)) G.eventos.push({ tipo: 'mesmaAba', t: Date.now(), ctx: G.abas.get(tabId) }); },
    download: () => { if (G.gravando) G.eventos.push({ tipo: 'download', t: Date.now() }); },
  };
  chrome.runtime.onMessage.addListener(G.ouv.msg);
  chrome.tabs.onCreated.addListener(G.ouv.criada);
  chrome.tabs.onUpdated.addListener(G.ouv.atualizada);
  chrome.downloads.onCreated.addListener(G.ouv.download);
  renderCaminho();
  aviso('Gravando. No PJe, com UM processo da lista: clique para abrir os autos (e, se quiser o PDF completo, clique no download até o arquivo começar a baixar). Depois volte aqui e clique em Concluir.', false, 20000);
}

/** Liga cada clique ao que aconteceu depois dele (janela nova, mudança de tela, download). */
function efeitosDaGravacao() {
  const ps = G.passos;
  for (let i = 0; i < ps.length; i++) {
    const ini = ps[i].momento - 300, fim = i + 1 < ps.length ? ps[i + 1].momento - 300 : ps[i].momento + 20000;
    const ev = G.eventos.filter((e) => e.t >= ini && e.t < fim);
    const nova = ev.find((e) => e.tipo === 'novaAba');
    if (ev.some((e) => e.tipo === 'download')) ps[i].efeito = 'download';
    else if (nova) { ps[i].efeito = 'novaAba'; ps[i].novaCtx = nova.ctx; }
    else if (ev.some((e) => e.tipo === 'mesmaAba' && e.ctx === ps[i].ctx)) ps[i].efeito = 'mesmaAba';
  }
  // cliques repetidos no mesmo lugar sem efeito (duplo clique, foco) não precisam ser repetidos
  return ps.filter((p, i) => !(i > 0 && p.efeito === 'nada' && JSON.stringify(p.d) === JSON.stringify(ps[i - 1].d) && p.ctx === ps[i - 1].ctx));
}

async function concluirCaminho() {
  if (!G.gravando) return;
  await espera(800);
  G.gravando = false;
  await chrome.storage.local.set({ gravandoCaminho: false });
  chrome.runtime.onMessage.removeListener(G.ouv.msg);
  chrome.tabs.onCreated.removeListener(G.ouv.criada);
  chrome.tabs.onUpdated.removeListener(G.ouv.atualizada);
  chrome.downloads.onCreated.removeListener(G.ouv.download);
  const passos = efeitosDaGravacao().map(({ ctx, d, efeito, novaCtx }) => ({ ctx, d, efeito, novaCtx }));
  if (!passos.length) { renderCaminho(); return aviso('Não gravei nenhum clique no PJe. Clique em Ensinar o caminho e faça os cliques na página do PJe (não neste painel).', true, 10000); }
  E.caminho = { passos, criadoEm: new Date().toISOString(), versao: chrome.runtime.getManifest().version };
  await chrome.storage.local.set({ caminhoLote: E.caminho });
  renderCaminho();
  const avisos = [];
  if (!passos[0].d.naLinha) avisos.push('o 1º clique não foi na linha de um processo da lista — comece clicando no processo (ou no ícone dele) na lista');
  if (passos.some((p) => p.ctx > 0 && ![...passos].some((q) => q.novaCtx === p.ctx))) avisos.push('houve clique numa janela que não foi aberta durante a gravação');
  // arquivo para o suporte calibrar (sem nomes; número do processo mascarado)
  const telas = [];
  for (const [tabId, ctx] of G.abas) {
    const r = await pedirAoPJe('diagnostico', {}, { tabId, ms: 2000 }).catch(() => []);
    for (const x of r) telas.push(`===== janela ${ctx} · ${x.frame ? 'QUADRO' : 'PÁGINA'} ${x.url}\n${x.estrutura}`);
  }
  await baixarArquivo(`EMES GAB ${E.caminho.versao} · caminho ensinado\n\n${passos.map((p, i) => `${i + 1}. ${rotuloPasso(p)}\n   ${JSON.stringify(p.d)}`).join('\n')}\n\n${telas.join('\n\n')}`, `${nomeSeguro(E.config.pasta)}/caminho-ensinado ${hojeISO()}.txt`);
  aviso(`Caminho gravado com ${passos.length} passos.` + (avisos.length ? ' Atenção: ' + avisos.join('; ') + '.' : ' Agora clique em Iniciar para repetir em todos os processos.'), !!avisos.length, 14000);
}

async function apagarCaminho() {
  E.caminho = null;
  await chrome.storage.local.remove('caminhoLote');
  renderCaminho();
}

function esperarDownloadNovo(ms) {
  return new Promise((ok) => {
    const t = setTimeout(() => { chrome.downloads.onCreated.removeListener(f); ok(null); }, ms);
    function f(item) { clearTimeout(t); chrome.downloads.onCreated.removeListener(f); ok(item); }
    chrome.downloads.onCreated.addListener(f);
  });
}

/** Repete o caminho ensinado para um processo. */
async function repetirCaminho(it, modo, abaPJeId) {
  const passos = E.caminho.passos;
  const urlLista = (await chrome.tabs.get(abaPJeId).catch(() => ({}))).url;
  const ctxAba = new Map([[0, abaPJeId]]);
  const abertas = [];
  let ultima = abaPJeId, baixou = false;
  logLote(`— ${mascNum(it.numero)} · caminho ensinado (${passos.length} passos) · ${mascUrl(urlLista)}`);
  try {
    for (let k = 0; k < passos.length; k++) {
      if (E.lote.parar) return { ok: false, msg: 'interrompido' };
      const p = passos[k];
      const tabId = ctxAba.get(p.ctx);
      if (!tabId) return { ok: false, msg: `passo ${k + 1}: a janela ${p.ctx} não abriu` };
      progLote(`${E.lote.rotulo} · passo ${k + 1}/${passos.length}`);
      await injetarNaAba(tabId);
      const urlAntes = (await chrome.tabs.get(tabId).catch(() => ({}))).url;
      const novaAba = p.efeito === 'novaAba' ? esperarNovaAba(25000) : null;
      let dl = null;
      if (p.efeito === 'download') {
        await chrome.runtime.sendMessage({ alvo: 'bg', acao: 'esperarDownload', numero: it.numero, pasta: E.config.pasta, data: hojeISO() });
        dl = esperarDownloadNovo(180000);
      }
      let clicou = false;
      for (let t = 0; t < 10 && !clicou && !E.lote.parar; t++) {
        let r = await pedirAoPJe('repetirClique', { passo: p.d, numero: it.numero, exigirQuadro: true }, { tabId, primeira: true, ms: 4000 });
        if (!r.some((x) => x.tipo === 'ok') && t >= 2) r = await pedirAoPJe('repetirClique', { passo: p.d, numero: it.numero, exigirQuadro: false }, { tabId, primeira: true, ms: 4000 });
        clicou = r.some((x) => x.tipo === 'ok');
        if (!clicou) { await espera(1500); await injetarNaAba(tabId); }
      }
      logLote(`passo ${k + 1} (${rotuloPasso(p)}): ${clicou ? 'cliquei' : 'não achei onde clicar'}`);
      if (!clicou) {
        if (novaAba) novaAba.then((t) => t && chrome.tabs.remove(t.id).catch(() => {}));
        await resumoAba(tabId, `passo ${k + 1}`);
        return { ok: false, msg: `passo ${k + 1}: não achei onde clicar (“${rotuloPasso(p)}”)` };
      }
      if (p.efeito === 'novaAba') {
        const t = await novaAba;
        if (!t) return { ok: false, msg: `passo ${k + 1}: o PJe não abriu a janela (pop-up bloqueado?)` };
        ctxAba.set(p.novaCtx, t.id); abertas.push(t.id); ultima = t.id;
        await prepararAbaAberta(t.id);
      } else if (p.efeito === 'mesmaAba') {
        for (let i = 0; i < 30; i++) { await espera(500); if ((await chrome.tabs.get(tabId).catch(() => ({}))).url !== urlAntes) break; }
        await prepararAbaAberta(tabId); ultima = tabId;
      } else if (p.efeito === 'download') {
        progLote(`${E.lote.rotulo} · esperando o PJe gerar o PDF...`);
        const item = await comLimite(dl, 185000, null);
        logLote(`download: ${item ? 'começou' : 'não começou'}`);
        if (!item) return { ok: false, msg: `passo ${k + 1}: o download não começou (o PJe pode estar gerando o PDF; tente de novo mais tarde)` };
        baixou = true;
        await espera(3000);
      } else {
        await espera(2000);
        ultima = tabId;
      }
    }
    if (baixou) return { ok: true, msg: 'PDF baixado pelo caminho ensinado' };
    // O caminho terminou nos autos: baixa as peças daqui.
    return await processarAutos(ultima, it, modo, 1);
  } finally {
    for (const id of abertas) chrome.tabs.remove(id).catch(() => {});
    if ((await chrome.tabs.get(abaPJeId).catch(() => ({}))).url !== urlLista) await voltarParaLista(abaPJeId, urlLista);
  }
}

/** Baixa as peças de todos os autos que o usuário deixou abertos em abas/janelas do PJe. */
async function loteDasAbas() {
  const modo = $('#loteModo').value;
  const pular = $('#lotePular').checked;
  E.lote = { parar: false, rotulo: '', log: [] };
  logLote(`abas abertas · modo ${modo}`);
  const botoes = [$('#botaoLote'), $('#botaoLoteAbas')];
  botoes.forEach((b) => { b.disabled = true; });
  $('#pararLote').hidden = false;
  $('#loteResultado').innerHTML = '';
  let ok = 0, falhas = 0, semAutos = 0;
  try {
    const abas = await chrome.tabs.query({ url: ['https://*.jus.br/*', 'https://*.cnj.cloud/*'] });
    for (let i = 0; i < abas.length && !E.lote.parar; i++) {
      const tab = abas[i];
      E.lote.rotulo = `Aba ${i + 1}/${abas.length}`;
      progLote(`${E.lote.rotulo} · lendo...`);
      await injetarNaAba(tab.id);
      const arv = await lerArvore(tab.id, 2);
      const numero = (arv && (arv.numero || (arv.numeros || [])[0])) || ((tab.title || '').match(/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/) || [])[0];
      if (!numero || (!arv && modo !== 'pje')) { semAutos++; await resumoAba(tab.id, 'aba sem autos'); continue; }
      if (pular && (await lerAutos(numero))) { resultadoLote(numero, true, 'já baixado'); continue; }
      E.lote.rotulo = `${E.lote.rotulo} ${numero}`;
      const r = await comLimite(processarAutos(tab.id, { numero }, modo, 1), 300000, { ok: false, msg: E.lote.parar ? 'interrompido' : 'o PJe não respondeu em 5 minutos' });
      r.ok ? ok++ : falhas++;
      resultadoLote(numero, r.ok, r.msg);
    }
  } finally {
    botoes.forEach((b) => { b.disabled = false; });
    $('#pararLote').hidden = true;
  }
  const reg = falhas || (!ok && semAutos) ? await salvarRegistroLote() : '';
  progLote(`Concluído: ${ok} baixados, ${falhas} com falha${semAutos ? `, ${semAutos} abas sem autos (ignoradas)` : ''}. Pasta: Downloads/${nomeSeguro(E.config.pasta)}/${hojeISO()}.${reg}`);
  if (!ok && !falhas) aviso('Não encontrei autos abertos. Abra no PJe os autos dos processos (cada um numa aba ou janela) e clique de novo.', true, 10000);
}

async function iniciarLote() {
  const modo = $('#loteModo').value;
  const pular = $('#lotePular').checked;
  E.lote = { parar: false, rotulo: '', log: [] };
  logLote(`modo ${modo} · ${E.loteItens.length} processos · ${navigator.userAgent.match(/Chrome\/[\d.]+/)}`);
  await liberarJanelasDoPJe();
  const botao = $('#botaoLote');
  botao.disabled = true;
  $('#pararLote').hidden = false;
  let ok = 0, falhas = 0;
  const pendentes = [];
  for (const it of E.loteItens) {
    if (pular && (await lerAutos(it.numero))) { resultadoLote(it.numero, true, 'já baixado'); continue; }
    pendentes.push(it);
  }
  const total = pendentes.length;
  let feitos = 0;
  const conta = () => `Processo ${feitos + 1}/${total}`;
  const registrar = (it, r) => { feitos++; r.ok ? ok++ : falhas++; resultadoLote(it.numero, r.ok, r.msg); };
  try {
    // 1) processos com link direto para os autos
    for (const it of pendentes.filter((i) => i.link && !E.caminho)) {
      if (E.lote.parar) break;
      E.lote.rotulo = `${conta()} ${it.numero}`;
      progLote(E.lote.rotulo + ' · abrindo os autos...');
      const tab = await chrome.tabs.create({ url: it.link, active: false });
      try { await esperarCarregar(tab.id); const pje = await abaPJe().catch(() => null); if (pje) await copiarSessao(pje.id, tab.id, it.link); registrar(it, await comLimite(processarAutos(tab.id, it, modo), 300000, { ok: false, msg: E.lote.parar ? 'interrompido' : 'o PJe não respondeu em 5 minutos' })); }
      catch (e) { registrar(it, { ok: false, msg: e.message }); }
      finally { chrome.tabs.remove(tab.id).catch(() => {}); }
    }
    // 2) sem link: abre pela lista do PJe (tarefa a tarefa)
    const semLink = pendentes.filter((i) => !i.link || E.caminho);
    if (semLink.length && !E.lote.parar) {
      await prepararAbaPJe();
      const abaId = (await abaPJe()).id;
      const porTarefa = new Map();
      for (const it of semLink) { const k = it.tarefa || ''; if (!porTarefa.has(k)) porTarefa.set(k, []); porTarefa.get(k).push(it); }
      const visiveis = async () => (await pedirAoPJe('numerosVisiveis', {}, { ms: 1200 })).flatMap((x) => x.numeros || []);
      const naoAchados = new Map();
      // Abre a tarefa (se preciso), percorre as páginas e baixa os processos de "falta" que aparecerem.
      const urlPainel = (await chrome.tabs.get(abaId).catch(() => ({}))).url;
      const varrerTarefa = async (tarefa, falta) => {
        let abriuTarefa = false;
        await voltarParaLista(abaId, urlPainel);
        if (!(await visiveis()).some((n) => falta.has(n)) && tarefa) {
          progLote(`Abrindo a tarefa ${tarefa}...`);
          let r = await pedirAoPJe('abrirTarefa', { nome: tarefa }, { primeira: true, ms: 2000 });
          if (!r.some((x) => x.tipo === 'ok')) {
            // a lista de tarefas não está à vista: vai ao Painel de tarefas (endereço guardado na leitura)
            const painel = E.urlPainel || (await chrome.storage.local.get('urlPainelPJe')).urlPainelPJe;
            if (painel) await voltarParaLista(abaId, painel); else await espera(3000);
            r = await pedirAoPJe('abrirTarefa', { nome: tarefa }, { primeira: true, ms: 2000 });
          }
          abriuTarefa = r.some((x) => x.tipo === 'ok');
          if (!abriuTarefa) return;
          for (let i = 0; i < 8; i++) { await espera(1500); if ((await visiveis()).some((n) => falta.has(n))) break; }
        }
        for (let pagina = 1; pagina <= 40 && falta.size && !E.lote.parar; pagina++) {
          const nums = (await visiveis()).filter((n) => falta.has(n));
          for (const n of nums) {
            if (E.lote.parar) break;
            const it = falta.get(n);
            if (tarefa) it.tarefa = tarefa; // corrige a tarefa registrada
            E.lote.rotulo = `${conta()} ${n}`;
            progLote(E.lote.rotulo + ' · abrindo os autos...');
            const urlLista = (await chrome.tabs.get(abaId).catch(() => ({}))).url;
            try { registrar(it, await comLimite(E.caminho ? repetirCaminho(it, modo, abaId) : capturarEProcessar(it, modo, abaId), 300000, { ok: false, msg: E.lote.parar ? 'interrompido' : 'o PJe não respondeu em 5 minutos' })); } catch (e) { registrar(it, { ok: false, msg: e.message }); }
            falta.delete(n);
            if (urlLista && (await chrome.tabs.get(abaId).catch(() => ({}))).url !== urlLista) await voltarParaLista(abaId, urlLista);
            await espera(800);
          }
          if (!falta.size) break;
          const prox = await pedirAoPJe('proximaPagina', {}, { primeira: true, ms: 1500 });
          if (!prox.some((x) => x.tipo === 'ok')) break;
          await espera(2500);
        }
        if (abriuTarefa) await voltarParaLista(abaId, urlPainel);
      };
      for (const [tarefa, grupo] of porTarefa) {
        if (E.lote.parar) break;
        const falta = new Map(grupo.map((i) => [i.numero, i]));
        await varrerTarefa(tarefa, falta);
        for (const [n, it] of falta) naoAchados.set(n, it);
      }
      // Não estavam na tarefa registrada: procura nas outras tarefas do gabinete.
      if (naoAchados.size && !E.lote.parar) {
        const jaVistas = new Set(porTarefa.keys());
        const outras = (E.tarefas || []).map((t) => t.nome.replace(/\s+/g, ' ')).filter((nome) => !jaVistas.has(nome) && RE_TAREFA_GAB.test(nome));
        for (const nome of outras) {
          if (!naoAchados.size || E.lote.parar) break;
          progLote(`Procurando ${naoAchados.size} processo(s) na tarefa ${nome}...`);
          await varrerTarefa(nome, naoAchados);
        }
      }
      for (const it of naoAchados.values()) registrar(it, { ok: false, msg: it.tarefa ? `não apareceu na tarefa "${it.tarefa}" nem nas outras tarefas do gabinete` : 'não está na tela do PJe' });
      salvarMapa();
    }
  } finally {
    botao.disabled = false;
    $('#pararLote').hidden = true;
  }
  const reg = falhas ? await salvarRegistroLote() : '';
  progLote(`${E.lote.parar ? 'Interrompido' : 'Concluído'}: ${ok} baixados, ${falhas} com falha. Pasta: Downloads/${nomeSeguro(E.config.pasta)}/${hojeISO()}.${reg}`);
  aviso(`Lote concluído: ${ok} processos baixados${falhas ? `, ${falhas} com falha` : ''}.`, !!falhas, 10000);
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
  if (visao === 'etapa') return etapas();
  if (visao === 'ato') return [...new Set([...atosConhecidos().filter((a) => itens.some((i) => i.ato === a)), ...itens.map((i) => i.ato || 'Outros')])];
  const eq = [...(E.config.equipe || [])];
  itens.forEach((i) => { if (i.responsavel && !eq.includes(i.responsavel)) eq.push(i.responsavel); });
  return [...eq, 'Sem responsável'];
}

function renderMapa() {
  const visao = $('#visaoMapa').value;
  const itens = filtrar(Object.values(E.mapa), $('#filtroMapa').value, '');
  $('#resumoMapa').innerHTML = resumoHTML(itens.filter((i) => i.etapa !== etapaFinal()));
  const campo = visao === 'etapa' ? 'etapa' : visao === 'ato' ? 'ato' : 'responsavel';
  const cols = colunasDoMapa(visao, itens);
  $('#quadro').innerHTML = cols.map((c) => {
    const valor = (i) => {
      if (campo === 'etapa') return etapas().includes(i.etapa) ? i.etapa : etapaInicial();
      return i[campo] || (campo === 'responsavel' ? 'Sem responsável' : 'Outros');
    };
    const dela = ordenar(itens.filter((i) => valor(i) === c), true);
    const marca = campo === 'responsavel' && ausente(c) ? ' <small>(ausente)</small>' : '';
    return `<div class="coluna${marca ? ' ausente' : ''}" data-coluna="${esc(c)}"><h4><span>${esc(c)}${marca}</span><span>${dela.length}</span></h4>${dela.map((i) => cartaoHTML(i)).join('')}</div>`;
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

// ---------------- ORGANIZAÇÃO (equipe, ausências, regras, colunas) ----------------

const orgAberta = () => !$('#organizacao').hidden;
function nomesNaTela() {
  if (orgAberta()) return $$('#orgEquipe .mNome').map((i) => i.value.trim()).filter(Boolean);
  return E.config.equipe || [];
}

function linhaMembro(nome, original, presente, rodizio) {
  const abertos = original ? Object.values(E.mapa).filter((i) => i.responsavel === original && i.etapa !== etapaFinal()).length : 0;
  return `<div class="membro" data-original="${esc(original)}" data-atual="${esc(nome)}">
    <input class="mNome" value="${esc(nome)}" title="Clique para renomear">
    <label class="check"><input type="checkbox" class="mPresente" ${presente ? 'checked' : ''}> presente</label>
    <label class="check"><input type="checkbox" class="mRodizio" ${rodizio ? 'checked' : ''}> rodízio</label>
    <span class="dica">${abertos} em aberto</span>
    <button data-acao="orgRemover" title="Tirar da equipe">×</button></div>`;
}

function abrirOrganizacao() {
  const c = E.config;
  const roda = c.rodizioEntre?.length ? c.rodizioEntre : c.equipe || [];
  $('#orgEquipe').innerHTML = (c.equipe || []).map((p) => linhaMembro(p, p, !ausente(p), roda.includes(p))).join('');
  $('#orgRodizio').checked = !!c.rodizio;
  $('#orgEtapas').value = etapas().join('\n');
  $('#organizacao').hidden = false;
  renderRegras();
  $('#organizacao').scrollIntoView({ behavior: 'smooth' });
}

function redistribuirAbertos(manter) {
  const fim = etapaFinal();
  const equipe = E.config.equipe || [];
  const abertos = Object.values(E.mapa).filter((i) => i.etapa !== fim);
  const fixos = abertos.filter((i) => manter && i.regra === 'manual' && equipe.includes(i.responsavel) && !ausente(i.responsavel));
  const mover = ordenar(abertos.filter((i) => !fixos.includes(i))).map((i) => ({ ...i, responsavel: '' }));
  const base = Object.fromEntries(fixos.map((i) => [i.numero, i]));
  let mudou = 0;
  for (const novo of distribuir(mover, E.config, base)) {
    if (E.mapa[novo.numero].responsavel !== novo.responsavel) mudou++;
    E.mapa[novo.numero] = { ...E.mapa[novo.numero], responsavel: novo.responsavel, regra: novo.regra, ato: novo.ato };
  }
  return mudou;
}

function salvarOrganizacao(redistribuir) {
  const linhas = $$('#orgEquipe .membro').map((d) => ({
    original: d.dataset.original,
    nome: d.querySelector('.mNome').value.trim(),
    presente: d.querySelector('.mPresente').checked,
    rodizio: d.querySelector('.mRodizio').checked,
  }));
  if (linhas.some((l) => !l.nome)) return aviso('Há um nome em branco na equipe.', true);
  const nomes = linhas.map((l) => l.nome);
  if (new Set(nomes).size !== nomes.length) return aviso('Há nomes repetidos na equipe.', true);
  const novasEtapas = [...new Set($('#orgEtapas').value.split('\n').map((s) => s.trim()).filter(Boolean))];
  if (novasEtapas.length < 2) return aviso('O fluxo precisa de pelo menos duas colunas.', true);

  const renomear = new Map(linhas.filter((l) => l.original && l.original !== l.nome).map((l) => [l.original, l.nome]));
  const saiu = new Set((E.config.equipe || []).filter((p) => !linhas.some((l) => l.original === p)));
  const etapasAntigas = etapas();

  for (const it of Object.values(E.mapa)) {
    if (renomear.has(it.responsavel)) it.responsavel = renomear.get(it.responsavel);
    else if (saiu.has(it.responsavel)) { it.responsavel = ''; it.regra = 'saiu da equipe'; }
    if (!novasEtapas.includes(it.etapa)) {
      const k = etapasAntigas.indexOf(it.etapa);
      it.etapa = k >= 0 && novasEtapas[k] ? novasEtapas[k] : novasEtapas[0];
    }
  }

  E.config.equipe = nomes;
  E.config.ausentes = linhas.filter((l) => !l.presente).map((l) => l.nome);
  const roda = linhas.filter((l) => l.rodizio).map((l) => l.nome);
  E.config.rodizioEntre = roda.length === nomes.length ? [] : roda;
  E.config.rodizio = $('#orgRodizio').checked;
  E.config.regras = lerRegrasDaTela().map((r) => ({ ...r, responsavel: saiu.has(r.responsavel) ? '' : r.responsavel }));
  E.config.etapas = novasEtapas;

  const mudou = redistribuir ? redistribuirAbertos($('#orgManter').checked) : 0;
  salvarConfig();
  salvarMapa();
  $('#organizacao').hidden = true;
  renderMapa();
  aviso(redistribuir ? `Organização salva. ${mudou} processos mudaram de responsável.` : 'Organização salva.', false, 6000);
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

function trocarProcesso(numero, { manterFontes = false } = {}) {
  numero = (numero || '').trim();
  if (numero === E.minuta.numero) return;
  E.minuta = { numero, pecas: [], pedido: null, texto: '', controle: null };
  if (!manterFontes) limparFontes();
  $('#minutaModelo').value = '';
  $('#minutaExtras').value = '';
  $('#assistido').hidden = true;
  $('#usoTokens').textContent = '';
  mostrarMinuta('');
  prepararMinuta();
  if (numero) carregarDoAcervo(numero);
}

/** Se os autos foram baixados em lote, a Minuta já abre com as peças. */
async function carregarDoAcervo(numero) {
  const reg = await lerAutos(numero).catch(() => null);
  if (!reg || E.minuta.numero !== numero || E.minuta.pecas.length) return;
  const n = reg.docs.length;
  const docs = reg.docs.map((d, i) => ({ ...d, texto: '', acervo: d.guardado, selecionada: d.guardado && (pesoDaPeca(d) >= 55 || (i >= n - 5 && pesoDaPeca(d) >= 25)) }));
  E.minuta.pecas = docs;
  renderPecas();
  const marcadas = docs.map((d, i) => (d.selecionada ? i : -1)).filter((i) => i >= 0);
  for (let k = 0; k < marcadas.length; k++) {
    if (E.minuta.numero !== numero) return;
    $('#progressoPecas').textContent = `Lendo peças baixadas ${k + 1} de ${marcadas.length}...`;
    await carregarTextoPeca(marcadas[k]);
  }
  const quando = new Date(reg.baixadoEm).toLocaleDateString('pt-BR');
  aposCarregarPecas(`Autos baixados em lote em ${quando}: ${n} documentos, ${marcadas.length} peças carregadas sem abrir o PJe.`);
}

function infoPeca(x) {
  if (x.carregando) return 'baixando...';
  if (!x.paginas) return x.href ? 'não baixada' : '—';
  const dig = digitalizadas(x);
  const pags = `${x.paginas.length} pág.`;
  if (!dig.length) return `${pags} · ${Math.round(tamanhoDaPeca(x) / 1000)} mil car.`;
  const lidas = dig.filter((p) => p.ocr);
  const conf = lidas.length ? Math.min(...lidas.map((p) => p.ocr.confianca)) : null;
  const alerta = conf !== null && (conf < 80 || lidas.some((p) => p.ocr.duvidas.length));
  return `${pags} · <b class="dig">${dig.length} digitalizada${dig.length > 1 ? 's' : ''}</b>` +
    (lidas.length < dig.length ? ' · OCR pendente' : ` · OCR ${conf}%${alerta ? ' <b class="alerta">⚠ conferir</b>' : ''}`);
}

function renderPecas() {
  const p = E.minuta.pecas;
  $('#listaPecas').innerHTML = p.map((x, i) => `<div class="peca"><input type="checkbox" data-peca="${i}" ${x.selecionada ? 'checked' : ''} title="Enviar esta peça">
    <details class="t"><summary>${esc(x.titulo)}${x.id ? ` <span class="m">ID ${esc(x.id)}</span>` : ''}</summary>
      <pre class="leitura">${esc((x.texto || '').slice(0, 6000)) || 'Ainda não lida.'}</pre></details>
    <span class="m">${infoPeca(x)}</span></div>`).join('');
  const lim = E.config.ia.limitePorPeca;
  const marcadas = p.filter((x) => x.selecionada);
  const chars = marcadas.reduce((s, x) => s + Math.min((x.paginas || []).filter((pg) => pg.tipo === 'texto').reduce((a, pg) => a + pg.texto.length, 0) || (x.texto || '').length, lim), 0);
  const imgs = marcadas.reduce((s, x) => s + digitalizadas(x).length, 0);
  const maxImg = E.config.ia.maxImagens ?? 30;
  const tokens = tokensAprox(chars) + Math.min(imgs, maxImg) * TOKENS_POR_IMAGEM;
  $('#totalPecas').innerHTML = p.length
    ? `${marcadas.length} de ${p.length} peças marcadas${imgs ? ` · <b>${imgs} páginas digitalizadas</b>` : ''} · ≈ ${tokens.toLocaleString('pt-BR')} tokens de entrada` +
      (imgs > maxImg ? `<br><b class="alerta">Mais de ${maxImg} páginas digitalizadas: as excedentes irão como texto de OCR, marcadas para conferência.</b>` : '')
    : '';
  $('#botaoOCR').hidden = !marcadas.some((x) => digitalizadas(x).some((pg) => !pg.ocr));
}

let ocrRodando = false;
/** OCR local das páginas digitalizadas das peças marcadas (para conferência e para o modo sem imagem). */
async function lerDigitalizadasMarcadas(automatico = false) {
  if (ocrRodando) return;
  const alvo = E.minuta.pecas.filter((x) => x.selecionada && digitalizadas(x).some((pg) => !pg.ocr));
  const total = alvo.reduce((s, x) => s + digitalizadas(x).filter((pg) => !pg.ocr).length, 0);
  if (!total || (automatico && total > 40)) return;
  ocrRodando = true;
  const numero = E.minuta.numero;
  try {
    for (const x of alvo) {
      await lerDigitalizadas(x, (msg) => { $('#progressoPecas').textContent = msg; });
      if (E.minuta.numero !== numero) return;
      renderPecas();
    }
    $('#progressoPecas').textContent = 'Páginas digitalizadas lidas. Abra a peça (▸) para conferir a leitura.';
  } catch (e) {
    $('#progressoPecas').textContent = '';
    aviso('OCR falhou: ' + e.message, true);
  } finally {
    ocrRodando = false;
  }
}

function aposCarregarPecas(msg) {
  $('#progressoPecas').textContent = msg;
  renderPecas();
  lerDigitalizadasMarcadas(true);
}

async function abrirPDF(arquivo) {
  $('#progressoPecas').textContent = 'Lendo o PDF...';
  try {
    const buf = await arquivo.arrayBuffer();
    const { pecas, paginas, digitalizadas: nDig } = await pecasDoPdf(buf, (m) => { $('#progressoPecas').textContent = m; }, { confiarCamada: E.config.ia.confiarCamada });
    if (!E.minuta.numero) {
      const m = (pecas.map((p) => p.texto).join(' ').match(/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/) || [])[0];
      if (m) { $('#minutaNumero').value = m; trocarProcesso(m, { manterFontes: true }); }
    }
    E.minuta.pecas = selecionarPecas(pecas, E.config.ia.limiteCaracteres, E.config.ia.limitePorPeca);
    aposCarregarPecas(`${paginas} páginas, ${pecas.length} peças${nDig ? `, ${nDig} páginas digitalizadas` : ''}. As principais já estão marcadas.`);
  } catch (e) {
    $('#progressoPecas').textContent = '';
    aviso('Não consegui ler o PDF: ' + e.message, true);
  }
}

async function carregarTextoPeca(i) {
  const p = E.minuta.pecas[i];
  if (p && !p.paginas && p.acervo) {
    // Peça baixada em lote: lê da cópia local, sem ir ao PJe.
    const numero = E.minuta.numero;
    const d = await lerDoc(numero, p.id);
    if (d && E.minuta.numero === numero) {
      const nova = await pecaDeDocumento({ ...p, tipo: d.contentType, bytes: d.bytes }, { confiarCamada: E.config.ia.confiarCamada });
      Object.assign(p, nova, { selecionada: p.selecionada, href: p.href, acervo: true });
      renderPecas();
      return;
    }
  }
  if (!p || p.paginas || !p.href) return;
  p.carregando = true;
  renderPecas();
  const r = await pedirAoPJe('baixarDocumento', { href: p.href }, { primeira: true, ms: 30000 });
  const doc = r.find((x) => x.tipo === 'documento');
  p.carregando = false;
  if (doc) {
    const nova = await pecaDeDocumento({ ...p, tipo: doc.contentType, base64: doc.base64 }, { confiarCamada: E.config.ia.confiarCamada });
    Object.assign(p, nova, { selecionada: p.selecionada, href: p.href });
  } else {
    aviso(`Não consegui baixar "${p.titulo}".`, true);
  }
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
    docs.forEach((d, i) => { d.selecionada = !!d.href && (pesoDaPeca(d) >= 55 || (i >= n - 5 && pesoDaPeca(d) >= 25)); });
    E.minuta.pecas = docs;
    renderPecas();
    const marcadas = docs.map((d, i) => (d.selecionada ? i : -1)).filter((i) => i >= 0);
    for (let k = 0; k < marcadas.length; k++) {
      $('#progressoPecas').textContent = `Baixando peças ${k + 1} de ${marcadas.length}...`;
      await carregarTextoPeca(marcadas[k]);
    }
    aposCarregarPecas(`${docs.length} documentos; ${marcadas.length} peças principais carregadas.`);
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

const temDigitalizadas = () => E.minuta.pecas.some((x) => x.selecionada && digitalizadas(x).length);

async function gerar() {
  await politicaPronta; // nenhuma geração antes de a política institucional estar aplicada
  const it = itemAtual() || { numero: '' };
  const modelo = E.modelos.find((m) => m.id === $('#minutaModelo').value) || null;
  const modo = $('#minutaModo').value || E.config.ia.modo;
  if (modo === 'modelo') {
    if (!modelo?.texto) return aviso('Escolha um modelo com texto para usar o modo sem IA.', true);
    mostrarMinuta(soModelo(modelo, it, E.config));
    return;
  }
  const pendentes = E.minuta.pecas.map((p, i) => (p.selecionada && !p.paginas && p.href ? i : -1)).filter((i) => i >= 0);
  for (const i of pendentes) await carregarTextoPeca(i);
  const base = { item: it, modelo, pecas: E.minuta.pecas, extras: $('#minutaExtras').value, config: E.config };
  const prot = E.config.protecao || {};
  const sig = sigiloso(it, E.minuta.pecas);
  if (sig && (modo === 'claude' || modo === 'gemini')) {
    if (prot.bloquearSigilososAPI) return aviso('Processo em segredo de justiça: o envio pela API está desativado. Use o modo assistido (ferramenta institucional) ou só o modelo.', true, 9000);
    if (!confirm('Este processo parece estar em SEGREDO DE JUSTIÇA. Enviar as peças para a API de IA mesmo assim?')) return;
  }
  // Máscara de dados pessoais: aplicada ao texto do pedido; a resposta é restaurada.
  const protegerPedido = (pedido) => {
    E.minuta.mascara = null;
    if (prot.mascarar) {
      const m = mascarar(pedido.usuario);
      pedido.usuario = m.texto;
      pedido.sistema += '\n\n' + AVISO_MASCARA;
      E.minuta.mascara = m.mapa;
    }
    return pedido;
  };
  const evento = (extra) => prot.registroUso && registrar({
    processo: E.minuta.numero, modo, modeloMinuta: modelo?.nome || '', sigiloso: sig ? 'sim' : 'não',
    dadosMascarados: totalMascarado(E.minuta.mascara), ...extra,
  });
  $('#revisado').checked = false;

  if (modo === 'assistido') {
    let nomeAnexo = '';
    if (temDigitalizadas()) {
      $('#progressoPecas').textContent = 'Separando as páginas digitalizadas num PDF para anexar...';
      const pdf = await pdfDasDigitalizadas(E.minuta.pecas.filter((x) => x.selecionada));
      if (pdf) {
        nomeAnexo = `${nomeSeguro(E.minuta.numero || 'processo')} - ANEXAR (paginas digitalizadas).pdf`;
        await baixarArquivo(new Blob([pdf], { type: 'application/pdf' }), `${pastaDoProcesso(E.minuta.numero)}/${nomeAnexo}`);
      }
      $('#progressoPecas').textContent = '';
    }
    E.minuta.pedido = protegerPedido(montarPedido({ ...base, digitalizadas: nomeAnexo ? 'anexo' : 'ocr', nomeAnexo }));
    evento({ evento: 'pedido copiado para o assistente', modeloIA: (() => { try { return new URL(E.config.ia.assistente).hostname; } catch { return ''; } })(), paginasImagem: nomeAnexo ? 'anexo PDF' : 0 });
    if (sig) aviso('Atenção: processo em segredo de justiça. Use apenas a ferramenta de IA institucional.', true, 8000);
    E.minuta.anexo = nomeAnexo;
    await copiarPedido();
    chrome.tabs.create({ url: E.config.ia.assistente || 'https://claude.ai/new', active: true });
    $('#passoAnexo').hidden = !nomeAnexo;
    $('#nomeAnexo').textContent = nomeAnexo ? `Downloads/${pastaDoProcesso(E.minuta.numero)}/${nomeAnexo}` : '';
    $('#assistido').hidden = false;
    $('#respostaAssistente').value = '';
    E.minuta.aguardando = true;
    const est = tokensAprox(E.minuta.pedido.sistema.length + E.minuta.pedido.usuario.length);
    $('#usoTokens').textContent = `(pedido com ≈ ${est.toLocaleString('pt-BR')} tokens)`;
    return;
  }

  const ia = E.config.ia;
  if (modo === 'claude' && !ia.claudeChave && !ia.proxyIA) return aviso('Informe a chave da API do Claude nas Configurações (ou use o modo assistido).', true);
  if (modo === 'gemini' && !ia.geminiChave) return aviso('Informe a chave da API do Gemini nas Configurações (ou use o modo assistido).', true);
  const botao = document.querySelector('[data-acao="gerar"]');
  botao.disabled = true;
  $('#botaoParar').hidden = false;
  E.minuta.controle = new AbortController();
  try {
    E.minuta.pedido = protegerPedido(montarPedido({ ...base, digitalizadas: 'imagens' }));
    const imgs = E.minuta.pedido.imagens;
    if (imgs.length) {
      E.minuta.pedido.imagensB64 = [];
      for (let k = 0; k < imgs.length; k++) {
        $('#usoTokens').textContent = `(preparando imagem ${k + 1} de ${imgs.length}...)`;
        E.minuta.pedido.imagensB64.push({ rotulo: imgs[k].rotulo, data: await imagemDaPagina(imgs[k].peca, imgs[k].n) });
      }
    }
    const est = tokensAprox(E.minuta.pedido.sistema.length + E.minuta.pedido.usuario.length) + imgs.length * TOKENS_POR_IMAGEM;
    $('#usoTokens').textContent = `(gerando... ≈ ${est.toLocaleString('pt-BR')} tokens de entrada${imgs.length ? `, ${imgs.length} páginas como imagem` : ''})`;
    let ultimo = 0;
    const aoTexto = (t) => { if (Date.now() - ultimo > 250) { ultimo = Date.now(); mostrarMinuta(restaurar(t, E.minuta.mascara)); } };
    const fn = modo === 'gemini' ? gerarGemini : gerarClaude;
    const r = await fn(E.minuta.pedido, ia, aoTexto, E.minuta.controle.signal);
    const texto = restaurar(r.texto, E.minuta.mascara);
    const uso = r.uso;
    mostrarMinuta(texto);
    evento({ evento: 'pré-minuta gerada pela API', modeloIA: modo === 'gemini' ? ia.geminiModelo : ia.claudeModelo, tokensEntrada: uso?.entrada, tokensSaida: uso?.saida, paginasImagem: imgs.length });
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

/** Lê a resposta do assistente direto da área de transferência. */
async function colarResposta(silencioso = false) {
  try {
    const t = (await navigator.clipboard.readText()).trim();
    const pedido = E.minuta.pedido ? textoParaAssistente(E.minuta.pedido).trim() : '';
    if (!t || t === pedido) { if (!silencioso) aviso('A área de transferência ainda tem o pedido. No Claude, clique em "Copiar" embaixo da resposta.', true, 7000); return false; }
    if (/^FALTA O ANEXO/i.test(t)) { aviso('O assistente avisou que falta o PDF anexo. Anexe o arquivo indicado e envie de novo.', true, 9000); return false; }
    $('#respostaAssistente').value = t;
    if (silencioso) aviso('Resposta do assistente detectada. Confira e clique em "Usar esta resposta".', false, 6000);
    return true;
  } catch (e) {
    if (!silencioso) aviso('Não consegui ler a área de transferência. Cole com Ctrl+V na caixa.', true);
    return false;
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
    if (E.mapa[n].etapa === etapaInicial()) E.mapa[n].etapa = etapaDepois(etapaInicial());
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
  $('#listaModelos').innerHTML = E.modelos.map((m) => `<div class="modelo-item" data-modelo="${esc(m.id)}"><span>${m.institucional ? '🏛 ' : ''}${esc(m.nome)}</span><small>${esc(m.ato || '')}${m.instancia ? ' · ' + esc({ '1grau': '1º grau', jec: 'Juizado', '2grau': '2º grau', turma: 'Turma' }[m.instancia] || m.instancia) : ''}</small></div>`).join('');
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
    <select data-r="responsavel">${opcoes(nomesNaTela(), r.responsavel, '—')}</select>
    <span><button type="button" data-acao="subirRegra" title="Subir (vale antes)">↑</button><button type="button" data-acao="apagarRegra" title="Apagar">×</button></span></div>`).join('');
}

function preencherConfig() {
  const f = $('#formConfig');
  for (const el of f.elements) {
    if (!el.name) continue;
    let v = lerCaminho(E.config, el.name);
    if (el.name === 'atos') v = (v || []).map((a) => `${a.termo} = ${a.ato}`).join('\n');
    if (el.type === 'checkbox') el.checked = !!v; else el.value = v ?? '';
    const trav = E.travados.has(el.name);
    el.disabled = trav;
    el.closest('label')?.classList.toggle('travado', trav);
    if (trav) el.title = 'Definido pelo tribunal';
  }
  aplicarModosPermitidos();
  const pol = E.politica;
  $('#infoPolitica').textContent = Object.keys(pol).length
    ? `Configuração institucional ativa${pol.tribunal ? ' (' + pol.tribunal + ')' : ''}: os campos esmaecidos são definidos pelo tribunal.`
    : '';
}

function aplicarModosPermitidos() {
  const ok = modosPermitidos(E.politica);
  for (const sel of [$('#minutaModo'), document.querySelector('[name="ia.modo"]')]) {
    for (const o of sel.options) if (o.value) o.hidden = o.disabled = !ok.includes(o.value);
  }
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
    if (!el.name || el.disabled) continue;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.type === 'number') v = Number(v);
    if (el.name === 'atos') v = v.split('\n').map((l) => l.split('=').map((s) => s.trim())).filter(([t, a]) => t && a).map(([termo, ato]) => ({ termo, ato }));
    gravarCaminho(E.config, el.name, v);
  }
  E.config.ia.modoDoUsuario = true;
  E.config = aplicarPolitica(E.config, E.politica);
  salvarConfig();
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

/** Revisão humana obrigatória (se a política ou a configuração exigir) + registro. */
function revisaoOk(acao) {
  const exige = !!E.config.protecao?.exigirRevisao;
  if (exige && !$('#revisado').checked) {
    $('#caixaRevisao').hidden = false;
    aviso('Marque a confirmação de revisão antes de usar a pré-minuta.', true, 6000);
    return false;
  }
  if (E.config.protecao?.registroUso) registrar({ evento: 'pré-minuta ' + acao, processo: E.minuta.numero, revisado: $('#revisado').checked ? 'sim' : (exige ? 'não' : 'não exigido') });
  return true;
}

async function atualizarBiblioteca(silencioso) {
  const url = E.politica.bibliotecaModelos;
  if (!url) return;
  try {
    const lista = await baixarBiblioteca(url);
    const proprios = E.modelos.filter((m) => !m.institucional && !lista.some((x) => x.id === m.id));
    E.modelos = [...lista, ...proprios];
    await salvarModelos();
    if (!silencioso) aviso(`${lista.length} modelos do tribunal atualizados.`);
  } catch (e) {
    if (!silencioso) aviso(e.message, true, 8000);
  }
}

function aplicarUnidade() {
  const cod = $('#cfgInstancia').value;
  const u = INSTANCIAS[cod];
  if (!u) return;
  if (!confirm(`Aplicar o padrão "${u.nome}"? Cargo, colunas do fluxo e atos serão substituídos e os modelos da unidade serão acrescentados. Equipe, regras e modelos próprios ficam.`)) return;
  const antigas = etapas();
  E.config.gabinete.instancia = cod;
  E.config.gabinete.cargo = u.cargo;
  E.config.etapas = [...u.etapas];
  E.config.atos = structuredClone(u.atos);
  // cartões do mapa: mesma posição no fluxo (a última etapa continua sendo "concluído")
  for (const it of Object.values(E.mapa)) {
    if (u.etapas.includes(it.etapa)) continue;
    const i = antigas.indexOf(it.etapa);
    it.etapa = i === antigas.length - 1 ? u.etapas[u.etapas.length - 1] : u.etapas[Math.min(Math.max(i, 0), u.etapas.length - 2)];
  }
  let n = 0;
  for (const id of u.modelos) {
    if (E.modelos.some((m) => m.id === id)) continue;
    const m = MODELOS_PADRAO.find((x) => x.id === id);
    if (m) { E.modelos.push(structuredClone(m)); n++; }
  }
  salvarConfig(); salvarModelos(); salvarMapa();
  preencherConfig();
  aviso(`Padrão "${u.nome}" aplicado${n ? `; ${n} modelos acrescentados` : ''}.`, false, 6000);
}

// ---------------- eventos ----------------

const ACOES = {
  telaCheia: () => chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel/panel.html?cheia=1') }),
  lerTela,
  lerTarefas,
  fecharTarefas: () => { $('#tarefasPJe').hidden = true; },
  marcarTarefas: (el) => {
    const q = el.dataset.quais;
    $$('#listaTarefas [data-tarefa]').forEach((c) => {
      const t = E.tarefas[Number(c.dataset.tarefa)];
      c.checked = q === 'todas' || (q === 'g' && /^\[G\]/i.test(t.nome));
    });
  },
  enviarMapa: enviarAoMapa,
  filaDownload,
  abrirLote: (el) => abrirLote(el.dataset.de),
  iniciarLote,
  loteAbas: () => loteDasAbas(),
  gravarCaminho: () => ensinarCaminho(),
  concluirCaminho: () => concluirCaminho(),
  apagarCaminho: () => { if (confirm('Apagar o caminho ensinado?')) apagarCaminho(); },
  tirarPasso: (el) => { E.caminho.passos.splice(Number(el.dataset.i), 1); if (!E.caminho.passos.length) apagarCaminho(); else { chrome.storage.local.set({ caminhoLote: E.caminho }); renderCaminho(); } },
  pararLote: () => { if (E.lote) E.lote.parar = true; progLote('Parando depois do processo atual...'); },
  fecharLote: () => { if ($('#botaoLote').disabled) return aviso('Clique em Parar antes de fechar.', true); $('#caixaLote').hidden = true; },
  exportarTriagem: () => baixarArquivo(exportarCSV(E.triagem), `${nomeSeguro(E.config.pasta)}/${hojeISO()}/triagem ${hojeISO()}.csv`, 'text/csv'),
  exportarMapa: () => baixarArquivo(exportarCSV(ordenar(Object.values(E.mapa))), `${nomeSeguro(E.config.pasta)}/mapa ${hojeISO()}.csv`, 'text/csv'),
  backupMapa: () => baixarArquivo(JSON.stringify({ mapa: E.mapa }, null, 1), `${nomeSeguro(E.config.pasta)}/mapa ${hojeISO()}.json`, 'application/json'),
  limparAssinados: () => {
    const n = Object.values(E.mapa).filter((i) => i.etapa === etapaFinal()).length;
    if (!n) return aviso(`Nenhum processo na etapa "${etapaFinal()}".`);
    if (!confirm(`Tirar do mapa ${n} processos em "${etapaFinal()}"?`)) return;
    for (const [k, v] of Object.entries(E.mapa)) if (v.etapa === etapaFinal()) delete E.mapa[k];
    salvarMapa(); renderMapa();
  },
  lerDocumentos,
  baixarAutos,
  gerar,
  parar: () => E.minuta.controle?.abort(),
  copiarPedido,
  lerOCR: () => lerDigitalizadasMarcadas(false),
  colarResposta: () => colarResposta(false),
  usarResposta: () => {
    const t = $('#respostaAssistente').value.trim();
    if (!t) return aviso('Cole a resposta do assistente primeiro.', true);
    const texto = restaurar(t, E.minuta.mascara);
    mostrarMinuta(texto); guardarNoItem(texto); $('#assistido').hidden = true; E.minuta.aguardando = false;
    $('#revisado').checked = false;
    if (E.config.protecao?.registroUso) registrar({ evento: 'resposta do assistente usada', processo: E.minuta.numero, modo: 'assistido', dadosMascarados: totalMascarado(E.minuta.mascara) });
  },
  baixarDocx: async () => {
    if (!E.minuta.texto) return aviso('Gere a pré-minuta primeiro.', true);
    if (!revisaoOk('docx salvo')) return;
    await baixarArquivo(paraDocx(E.minuta.texto, E.config.formatacao), nomeMinuta('.docx'));
    aviso(`Salvo em Downloads/${pastaDoProcesso(E.minuta.numero)}.`);
  },
  copiarFormatado: async () => {
    if (!E.minuta.texto) return;
    if (!revisaoOk('copiada')) return;
    const html = paraHTML(E.minuta.texto, E.config.formatacao);
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([E.minuta.texto.replace(/^#+\s|^>\s|\*\*/gm, '')], { type: 'text/plain' }) })]);
    aviso('Copiado com formatação. Cole no editor do PJe ou no Word.');
  },
  inserirPJe: async () => {
    if (!E.minuta.texto) return;
    if (!revisaoOk('inserida no editor do PJe')) return;
    const r = await pedirAoPJe('inserirTexto', { html: paraHTML(E.minuta.texto, E.config.formatacao) }, { primeira: true, ms: 2500 });
    aviso(r.some((x) => x.tipo === 'ok') ? 'Texto inserido no editor do PJe. Confira antes de salvar.' : 'Não achei o editor aberto no PJe. Use "Copiar formatado" e cole (Ctrl+V).', !r.some((x) => x.tipo === 'ok'));
  },
  marcarMinutado: () => {
    const n = E.minuta.numero;
    if (!n) return aviso('Informe o processo.', true);
    E.mapa[n] = { ...(itemAtual() || { numero: n }), minuta: E.minuta.texto, etapa: etapas().find((e) => /revis/i.test(e)) || etapaDepois(etapaInicial(), 2), atualizado: Date.now() };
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
  subirRegra: (el) => { const i = Number(el.closest('.regra').dataset.regra); const r = lerRegrasDaTela(); if (i > 0) [r[i - 1], r[i]] = [r[i], r[i - 1]]; E.config.regras = r; renderRegras(); },
  abrirOrganizacao: () => { abrirAba('mapa'); abrirOrganizacao(); },
  fecharOrganizacao: () => { $('#organizacao').hidden = true; },
  orgAdicionar: () => {
    const nome = $('#orgNovo').value.trim().toLocaleUpperCase('pt-BR');
    if (!nome) return;
    $('#orgEquipe').insertAdjacentHTML('beforeend', linhaMembro(nome, '', true, false));
    $('#orgNovo').value = '';
    renderRegras();
  },
  orgRemover: (el) => {
    const linha = el.closest('.membro');
    const nome = linha.dataset.original;
    const n = Object.values(E.mapa).filter((i) => i.responsavel === nome && i.etapa !== etapaFinal()).length;
    if (nome && n && !confirm(`${nome} tem ${n} processos em aberto. Eles ficarão sem responsável (ou serão redistribuídos se você clicar em "Salvar e redistribuir"). Continuar?`)) return;
    linha.remove();
    renderRegras();
  },
  salvarOrganizacao: () => salvarOrganizacao(false),
  salvarRedistribuir: () => salvarOrganizacao(true),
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
  exportarRegistro: async () => {
    const lista = await lerRegistro();
    if (!lista.length) return aviso('O registro de uso está vazio.');
    await baixarArquivo(registroCSV(lista), `${nomeSeguro(E.config.pasta)}/registro de uso da IA ${hojeISO()}.csv`, 'text/csv');
    aviso(`${lista.length} registros exportados.`);
  },
  atualizarBiblioteca: () => atualizarBiblioteca(false),
  aplicarUnidade,
  backupTudo: () => baixarArquivo(JSON.stringify({ config: { ...E.config, ia: { ...E.config.ia, claudeChave: '', geminiChave: '' } }, modelos: E.modelos.filter((m) => !m.institucional), mapa: E.mapa }, null, 1), `${nomeSeguro(E.config.pasta)}/emes-gab ${hojeISO()}.json`, 'application/json'),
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
  removerTriado: (el) => { const n = el.closest('[data-numero]').dataset.numero; E.triagem = E.triagem.filter((i) => i.numero !== n); renderTriagem(); },
  limparTriagem: () => {
    const vis = filtrar(E.triagem, $('#filtroTriagem').value, $('#filtroAto').value);
    const filtrado = vis.length < E.triagem.length;
    if (!confirm(filtrado ? `Tirar da triagem os ${vis.length} processos filtrados?` : `Limpar a triagem (${E.triagem.length} processos)? O mapa não é alterado.`)) return;
    const tirar = new Set(vis.map((i) => i.numero));
    E.triagem = E.triagem.filter((i) => !tirar.has(i.numero));
    renderTriagem();
    aviso('Triagem limpa.');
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
    if (t.checked) carregarTextoPeca(i).then(() => lerDigitalizadasMarcadas(true));
  }
});

// Renomear alguém na Organização já atualiza as regras na tela.
document.addEventListener('change', (ev) => {
  const t = ev.target;
  if (!t.classList?.contains('mNome')) return;
  const linha = t.closest('.membro');
  const antes = linha.dataset.atual, depois = t.value.trim();
  if (!depois || antes === depois) return;
  E.config.regras = lerRegrasDaTela().map((r) => (r.responsavel === antes ? { ...r, responsavel: depois } : r));
  linha.dataset.atual = depois;
  renderRegras();
}, true);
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
  if (mud.config) E.config = aplicarPolitica(mesclar(structuredClone(CONFIG_PADRAO), mud.config.newValue || {}), E.politica);
});

// Ao voltar do assistente, pega a resposta copiada sozinho.
window.addEventListener('focus', () => {
  if (E.minuta.aguardando && !$('#respostaAssistente').value.trim()) colarResposta(true);
});

if (new URLSearchParams(location.search).has('cheia')) document.body.classList.add('cheia');

await carregar();
/** Aplica a política institucional (pode chegar depois da abertura do painel). */
function aplicarPoliticaNaTela(p) {
  E.politica = p;
  E.travados = camposTravados(p);
  E.config = aplicarPolitica(E.config, p);
  $('#avisoInst').textContent = p.avisoInstitucional || '';
  $('#avisoInst').hidden = !p.avisoInstitucional;
  $('#botaoBiblioteca').hidden = !p.bibliotecaModelos;
  $('#caixaRevisao').hidden = !E.config.protecao?.exigirRevisao;
  aplicarModosPermitidos();
  if ($('#aba-config').classList.contains('ativa')) preencherConfig();
}
politicaPronta = lerPolitica().then((p) => { aplicarPoliticaNaTela(p); atualizarBiblioteca(true); });
chrome.storage.onChanged.addListener((mud, area) => { if (area === 'managed') lerPolitica().then(aplicarPoliticaNaTela); });
renderTriagem();
if (!E.config.equipe?.length && !E.config.gabinete.juiz) {
  aviso('Bem-vindo(a)! Comece pelas Configurações: equipe, gabinete e modo de IA (ou importe o perfil do gabinete).', false, 9000);
}
