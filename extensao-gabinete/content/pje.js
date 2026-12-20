/*
 * EMES GAB — leitor das telas do PJe.
 *
 * Roda em todas as páginas *.jus.br (e nos iframes delas). Não altera nada
 * sozinho: só responde a pedidos do painel lateral. Cada frame responde por
 * conta própria com chrome.runtime.sendMessage, e o painel junta as respostas.
 *
 * A leitura é heurística (o layout do PJe muda entre tribunais e versões):
 * procura números CNJ na página e sobe na árvore até a "linha" que contém um
 * único processo. Seletores podem ser ajustados nas Configurações.
 */
(() => {
  if (window.__gabineteInteligente) return;
  window.__gabineteInteligente = true;

  const CNJ = /\b(\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4})\b/g;
  const CNJ1 = /\b(\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4})\b/;
  const DATA = /\b(\d{2})\/(\d{2})\/(\d{2,4})\b/g;
  const FRAME = Math.random().toString(36).slice(2);

  const PRIORIDADES = [
    ['Réu preso', /r[ée]u\s+preso|preso|pris[ãa]o|flagrante|cust[óo]dia/i],
    ['Urgente', /urg[êe]n|liminar|tutela|plant[ãa]o/i],
    ['Idoso', /idos[oa]|estatuto do idoso|60\s*anos|80\s*anos/i],
    ['Saúde', /sa[úu]de|medicament|tratamento|interna[çc][ãa]o|cirurgia|plano de sa[úu]de/i],
    ['Criança/adolescente', /crian[çc]a|adolescente|ECA\b|infr?a[çc][ãa]o|alimentos/i],
    ['PcD/doença grave', /defici[êe]n|doen[çc]a grave|PcD/i],
    ['Violência doméstica', /viol[êe]ncia dom[ée]stica|maria da penha|medida protetiva|MPUMP/i],
    ['Meta CNJ', /\bmeta\s*\d/i],
    ['Sigiloso', /sigil|segredo de justi[çc]a/i],
  ];

  const txt = (el) => (el && (el.innerText || el.textContent) || '').replace(/ /g, ' ');
  const limpa = (s) => (s || '').replace(/\s+/g, ' ').trim();

  function cfgSeletores() {
    return new Promise((res) => {
      try {
        chrome.storage.local.get('config', (r) => res((r && r.config && r.config.seletores) || {}));
      } catch (e) { res({}); }
    });
  }

  function numerosNo(el) {
    const s = new Set();
    for (const m of txt(el).matchAll(CNJ)) s.add(m[1]);
    return s;
  }

  /** Sobe a partir do nó até o maior ancestral que ainda contém um só processo. */
  function linhaDoProcesso(node, numero) {
    let el = node.nodeType === 1 ? node : node.parentElement;
    let melhor = el;
    while (el && el !== document.body) {
      const nums = numerosNo(el);
      if (nums.size > 1) break;
      if (nums.has(numero)) melhor = el;
      if (txt(el).length > 4000) break;
      el = el.parentElement;
    }
    return melhor;
  }

  function parseData(d, m, a) {
    let ano = Number(a);
    if (ano < 100) ano += 2000;
    const dt = new Date(ano, Number(m) - 1, Number(d));
    return isNaN(dt) ? null : dt;
  }

  function extraiCampos(row, numero, seletores) {
    const bruto = txt(row);
    const t = limpa(bruto);
    const item = { numero, texto: t.slice(0, 600) };

    // Divide a linha em "células" (td, spans, quebras) para não misturar os campos.
    const celulas = bruto.split(/[\t\n]+/).map(limpa).filter(Boolean);
    const PARE = '(?=\\s+(?:Assunto|Polo|Autor|Classe|Órgão|Tarefa|Última|Desde|Prioridade|Etiqueta)|$)';
    const rotulo = (re) => {
      for (const c of celulas) { const m = c.match(re); if (m) return limpa(m[1]); }
      const m = t.match(new RegExp(re.source.replace(/^\^/, '').replace(/\$$/, '') + PARE, 'i'));
      return m ? limpa(m[1]) : '';
    };
    const celNum = celulas.find((c) => c.includes(numero)) || '';

    // Classe: rótulo "Classe:" ou sigla colada antes do número (ex.: "ProceComCiv 0001234-...").
    const sigla = (celNum.match(new RegExp('([A-Za-zÀ-ú]{2,20})\\s+' + numero.replace(/[.-]/g, '\\$&'))) || [])[1] || '';
    item.classe = rotulo(/^Classe(?: judicial)?\s*:?\s*(.{3,80}?)$/i) || sigla;
    item.assunto = rotulo(/^Assuntos?(?: principal)?\s*:?\s*(.{3,160}?)$/i);
    item.tarefa = rotulo(/^Tarefa\s*:?\s*(.{3,100}?)$/i) || (celulas.find((c) => /^\[[GS]\]/.test(c)) || '');

    const celPartes = celulas.find((c) => /\s(?:X|x|×|versus|vs\.?)\s/.test(c) && !/^Assunto/i.test(c)) || '';
    const mPartes = celPartes.match(/^(.{3,160}?)\s+(?:X|x|×|versus|vs\.?)\s+(.{3,160})$/);
    if (mPartes) {
      item.poloAtivo = limpa(mPartes[1].replace(CNJ, '').replace(sigla ? new RegExp('^' + sigla + '\\b') : /^$/, ''));
      item.poloPassivo = limpa(mPartes[2]);
    }

    // Datas: a mais antiga costuma ser a de chegada na tarefa ("desde").
    const datas = [];
    for (const m of t.matchAll(DATA)) { const d = parseData(m[1], m[2], m[3]); if (d) datas.push(d); }
    const mDesde = t.match(/(?:desde|conclus[oa]s?\s+em|chegada|entrada)\s*:?\s*(\d{2})\/(\d{2})\/(\d{2,4})/i);
    let base = mDesde ? parseData(mDesde[1], mDesde[2], mDesde[3]) : (datas.length ? new Date(Math.min(...datas)) : null);
    const mDias = t.match(/(\d{1,4})\s*dias?\b/i);
    if (base) {
      item.desde = base.toISOString().slice(0, 10);
      item.dias = Math.max(0, Math.round((Date.now() - base.getTime()) / 864e5));
    } else if (mDias) {
      item.dias = Number(mDias[1]);
    }

    // Etiquetas: chips/labels dentro da linha.
    const selEtq = seletores.etiquetas || '[class*="etiqueta" i], [class*="tag" i], [class*="label" i], .badge, mat-chip, .chip';
    const etqs = new Set();
    try {
      row.querySelectorAll(selEtq).forEach((e) => {
        const v = limpa(txt(e));
        if (v && v.length <= 60 && !CNJ1.test(v)) etqs.add(v);
      });
    } catch (e) { /* seletor inválido configurado */ }
    item.etiquetas = [...etqs];

    item.prioridades = PRIORIDADES.filter(([, re]) => re.test(t)).map(([n]) => n);
    if (/prioridade|priorit[áa]rio/i.test(t) && !item.prioridades.length) item.prioridades.push('Prioridade');
    // Segredo de justiça: texto da linha ou ícone/título de sigilo (o PJe usa cadeado com title/alt).
    item.sigilo = /segredo de justi[çc]a|sigilos[oa]/i.test(t) ||
      !!row.querySelector('[title*="sigil" i], [title*="segredo" i], [alt*="sigil" i], [alt*="segredo" i], [class*="sigilo" i]');

    // Link para abrir os autos, se houver.
    const a = row.querySelector('a[href*="Processo" i], a[href*="autos" i], a[href*="detalhe" i], a[href*="ConsultaProcesso" i]')
      || row.querySelector('a[href]:not([href^="javascript"]):not([href="#"])');
    if (a && a.href) item.link = a.href;
    return item;
  }

  function tarefaSelecionada() {
    const cand = document.querySelectorAll('.selected, .active, [aria-selected="true"], .ativo, .selecionado');
    for (const el of cand) {
      const v = limpa(txt(el));
      if (/minutar|conclus|analisar|assinar|\[G\]|\[S\]/i.test(v) && v.length < 120) return v;
    }
    const h = document.querySelector('h1, h2, .titulo, .title');
    return h ? limpa(txt(h)).slice(0, 120) : '';
  }

  async function lerLista() {
    const seletores = await cfgSeletores();
    const vistos = new Map();
    if (seletores.linha) {
      try {
        document.querySelectorAll(seletores.linha).forEach((row) => {
          const n = (txt(row).match(CNJ1) || [])[1];
          if (n && !vistos.has(n)) vistos.set(n, extraiCampos(row, n, seletores));
        });
      } catch (e) { /* ignora seletor inválido */ }
    }
    if (!vistos.size) {
      // Só texto visível: ignora scripts, estilos e modelos ocultos.
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA)$/.test(n.parentElement?.tagName || '') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
      });
      let node;
      while ((node = walker.nextNode())) {
        const v = node.nodeValue;
        if (!v || v.length < 25) continue;
        for (const m of v.matchAll(CNJ)) {
          const n = m[1];
          if (vistos.has(n)) continue;
          const row = linhaDoProcesso(node, n);
          vistos.set(n, extraiCampos(row, n, seletores));
        }
      }
    }
    const tarefa = tarefaSelecionada();
    const itens = [...vistos.values()].map((i) => ({ ...i, tarefa: i.tarefa || tarefa }));
    return { itens, tarefa, url: location.href, titulo: document.title };
  }

  function clicavelPorTexto(regex, escopo = document) {
    const els = escopo.querySelectorAll('a, button, input[type=button], input[type=submit], [role=button], span[onclick], i[onclick], img[onclick]');
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const rotulo = [txt(el), el.title, el.getAttribute('aria-label'), el.value, el.alt, el.className].join(' ');
      if (regex.test(rotulo) && !el.disabled && !/disabled|desabilit/i.test(el.className)) return el;
    }
    return null;
  }

  function proximaPagina() {
    const el = clicavelPorTexto(/pr[óo]xim|next|seguinte|»|›|chevron_right|fa-angle-right|fa-chevron-right/i);
    if (el) { el.click(); return true; }
    return false;
  }

  // ---------- Painel do usuário: lista de tarefas ("Minhas tarefas") ----------
  const textoProprio = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ').replace(/\s+/g, ' ').trim();
  let abriuTarefa = false;
  const RE_TAREFA = /^\[[A-Z]{1,3}\]\s*\S.{2,150}$/;

  function elementosDeTarefa() {
    const achados = [];
    for (const el of document.querySelectorAll('a, span, div, li, td, p, strong, b, label')) {
      const t = textoProprio(el);
      if (RE_TAREFA.test(t) && !CNJ1.test(t)) achados.push({ el, nome: t });
    }
    return achados;
  }

  /** Quantidade de processos da tarefa: o número inteiro sozinho na mesma linha do painel. */
  function quantidadeDaTarefa(el) {
    let row = el;
    for (let k = 0; k < 6 && row.parentElement; k++) {
      row = row.parentElement;
      const linhas = (row.innerText || '').split('\n').map((s) => s.trim()).filter(Boolean);
      const nomes = linhas.filter((l) => RE_TAREFA.test(l));
      if (nomes.length > 1) break; // subiu demais: pegou outra tarefa
      const n = linhas.find((l) => /^\d{1,5}$/.test(l));
      if (n) return Number(n);
    }
    return null;
  }

  function listarTarefas() {
    const vistas = new Map();
    for (const { el, nome } of elementosDeTarefa()) {
      if (vistas.has(nome)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue; // oculto
      vistas.set(nome, { nome, qtd: quantidadeDaTarefa(el) });
    }
    return [...vistas.values()];
  }

  function abrirTarefa(nome) {
    const alvo = elementosDeTarefa().find((x) => x.nome === nome);
    if (!alvo) return false;
    const el = alvo.el.closest('a, button, [role="button"], [role="link"], [ng-click], [onclick]') || alvo.el;
    el.scrollIntoView({ block: 'center' });
    for (const tipo of ['mousedown', 'mouseup', 'click']) el.dispatchEvent(new MouseEvent(tipo, { bubbles: true, cancelable: true, view: window }));
    return true;
  }

  // ---------- abrir um processo da lista (para o download em lote) ----------
  function elementoDoNumero(numero) {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA)$/.test(n.parentElement?.tagName || '') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue.includes(numero)) continue;
      const el = node.parentElement;
      const r = el.getBoundingClientRect();
      if (r.width || r.height) return el;
    }
    return null;
  }

  // Endereço dos autos capturado do window.open do PJe (gancho instalado pelo painel no "mundo" da página).
  let reqCaptura = null;
  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || typeof ev.data.__emesAbrir !== 'string' || !reqCaptura) return;
    responder('url', { req: reqCaptura, url: ev.data.__emesAbrir });
    reqCaptura = null;
    document.dispatchEvent(new CustomEvent('emes-captura', { detail: false }));
  });

  function abrirProcesso(numero, req, capturar = true) {
    const el = elementoDoNumero(numero);
    if (!el) return false;
    const link = el.closest('a[href]');
    if (capturar && link && /^https?:/i.test(link.href) && !/#$/.test(link.href)) {
      responder('url', { req, url: link.href }); // link comum: a extensão abre sozinha, em segundo plano
      return true;
    }
    if (capturar) {
      reqCaptura = req;
      document.dispatchEvent(new CustomEvent('emes-captura', { detail: true }));
      setTimeout(() => { if (reqCaptura === req) { reqCaptura = null; document.dispatchEvent(new CustomEvent('emes-captura', { detail: false })); } }, 6000);
    }
    // O número costuma ser o link que abre os autos; senão, um botão/ícone de "autos" na mesma linha.
    let alvo = el.closest('a, button, [role="link"], [role="button"], [onclick], [ng-click]');
    if (!alvo) {
      const row = linhaDoProcesso(el.firstChild || el, numero);
      alvo = clicavelPorTexto(/autos|abrir|visualizar|detalhe|fa-folder|fa-eye/i, row) || el;
    }
    alvo.scrollIntoView({ block: 'center' });
    for (const tipo of ['mousedown', 'mouseup', 'click']) alvo.dispatchEvent(new MouseEvent(tipo, { bubbles: true, cancelable: true, view: window }));
    return true;
  }

  function numerosVisiveis() {
    const t = document.body ? document.body.innerText || '' : '';
    return [...new Set((t.match(CNJ) || []))];
  }

  // ---------- autos digitais ----------
  // Documento na árvore/linha do tempo: "12345678 - Petição Inicial", "ID 12345678 - ...", "12345678 | ...".
  const RE_DOC = /^(?:id\.?:?\s*)?(\d{6,12})\s*[-–—|:]\s*(\S.{2,220})$/i;
  // Documento com o id no fim: "Petição Inicial (12345678)" ou "Petição Inicial - ID 12345678".
  const RE_DOC_FIM = /^(\S.{2,200}?)\s*(?:\(\s*(?:id\.?:?\s*)?(\d{6,12})\s*\)|[-–]\s*id\.?:?\s*(\d{6,12}))$/i;
  const docsPorId = new Map();

  function urlUtil(href) {
    if (!href) return '';
    if (/^(javascript|#|mailto)/i.test(href.trim())) return '';
    try { const u = new URL(href, location.href); return /^https?:$/.test(u.protocol) && !/#$/.test(u.href) && u.href !== location.href ? u.href : ''; } catch { return ''; }
  }

  function listarDocumentos() {
    const docs = [];
    const vistos = new Set();
    const els = document.querySelectorAll('a, li, span, div, td, label, p, strong, b');
    for (const el of els) {
      if (el.children.length > 6) continue;
      const bruto = txt(el);
      if (bruto.length > 400) continue;
      const linhas = bruto.split('\n').map(limpa).filter(Boolean);
      if (linhas.length > 4) continue; // contêiner de vários documentos: fica para os filhos
      if (linhas.filter((l) => RE_DOC.test(l) || RE_DOC_FIM.test(l)).length > 1) continue; // idem
      let id = '', titulo = '';
      for (const l of linhas) {
        let m = l.match(RE_DOC);
        if (m && !CNJ1.test(l)) { id = m[1]; titulo = m[2]; break; }
        m = l.match(RE_DOC_FIM);
        if (m && !CNJ1.test(l)) { id = m[2] || m[3]; titulo = m[1]; break; }
      }
      if (!id || vistos.has(id)) continue;
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height && !el.closest('[class*="tree"], [class*="timeline"], [id*="TimeLine"], [id*="arvore"]')) continue;
      vistos.add(id);
      const clicavel = el.closest('a, button, [onclick], [ng-click], [role="link"], [role="button"]') || el.querySelector('a, [onclick], [ng-click]') || el;
      docsPorId.set(id, clicavel);
      const a = el.closest('a[href]') || el.querySelector('a[href]');
      const dm = bruto.match(/(\d{2})\/(\d{2})\/(\d{4})/);
      docs.push({ id, titulo: titulo.replace(/\s*\d{2}\/\d{2}\/\d{4}.*$/, '').trim() || 'Documento', data: dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : '', href: urlUtil(a && a.getAttribute('href') && a.href) });
    }
    const corpo = limpa(txt(document.body));
    const numero = (corpo.match(CNJ1) || [])[1] || '';
    let numeros = [...new Set(corpo.match(CNJ) || [])];
    // o número do processo pode estar no quadro/página de cima
    try { if (window !== window.top) numeros = [...new Set([...numeros, ...(limpa(txt(window.top.document.body)).match(CNJ) || [])])]; } catch (e) { /* outro domínio */ }
    return { numero, numeros, docs, url: location.href };
  }

  /** Endereços de documento visíveis agora (visualizador do PJe: iframe/object/embed/link de download). */
  function fontesDeDocumento() {
    const s = new Set();
    document.querySelectorAll('iframe[src], frame[src], object[data], embed[src]').forEach((e) => {
      const u = urlUtil(e.getAttribute('src') || e.getAttribute('data'));
      if (u && /download|binario|documento|arquivo|\.pdf|visualiz|conteudo|idBin|idProcessoDoc/i.test(u)) s.add(u);
    });
    document.querySelectorAll('a[href]').forEach((a) => {
      const u = urlUtil(a.getAttribute('href') && a.href);
      if (u && /download|binario|\.pdf/i.test(u + ' ' + a.title + ' ' + txt(a))) s.add(u);
    });
    return s;
  }

  /** Clica no documento da árvore e devolve o endereço que o visualizador carregou. */
  async function urlDoDocumento(id, req) {
    if (!docsPorId.has(id)) listarDocumentos();
    const el = docsPorId.get(id);
    if (!el) return false;
    const antes = fontesDeDocumento();
    reqCaptura = req; // se o PJe abrir o documento numa janela, o gancho entrega o endereço
    document.dispatchEvent(new CustomEvent('emes-captura', { detail: true }));
    el.scrollIntoView({ block: 'center' });
    for (const tipo of ['mousedown', 'mouseup', 'click']) el.dispatchEvent(new MouseEvent(tipo, { bubbles: true, cancelable: true, view: window }));
    // Visualizador PDF.js na página: o arquivo fica dentro dele (o painel pega os bytes de lá).
    const temVisualizador = [...document.querySelectorAll('iframe, frame')].some((f) => /viewer\.html|pdfjs|pdf\.js/i.test(f.getAttribute('src') || ''));
    for (let k = 0; k < 24; k++) {
      await new Promise((ok) => setTimeout(ok, 500));
      if (reqCaptura !== req) return true; // o gancho já respondeu com 'url'
      if (temVisualizador && k >= 2 && ![...fontesDeDocumento()].some((u) => !antes.has(u))) {
        reqCaptura = null; document.dispatchEvent(new CustomEvent('emes-captura', { detail: false }));
        responder('clicado', { req }); return true;
      }
      const novas = [...fontesDeDocumento()].filter((u) => !antes.has(u));
      const comId = novas.find((u) => u.includes(id)) || novas[0];
      if (comId) { reqCaptura = null; document.dispatchEvent(new CustomEvent('emes-captura', { detail: false })); responder('url', { req, url: comId }); return true; }
    }
    reqCaptura = null;
    document.dispatchEvent(new CustomEvent('emes-captura', { detail: false }));
    return false;
  }

  /** Fora dos autos (ex.: tela da tarefa): acha o ícone/link que abre os autos digitais. */
  function abrirAutos(req, capturar = true) {
    let alvo = null;
    for (const a of document.querySelectorAll('a[href], [onclick]')) {
      const h = (a.getAttribute('href') || '') + ' ' + (a.getAttribute('onclick') || '');
      if (/listAutosDigitais|autosDigitais|autos-digitais|Detalhe\/list/i.test(h)) { alvo = a; break; }
    }
    if (!alvo) alvo = clicavelPorTexto(/autos digitais|autos do processo|abrir (os )?autos|visualizar (os )?autos|ver autos|^\s*autos\s*$|icone-autos|fa-folder-open/i);
    if (!alvo) return false;
    const url = alvo.tagName === 'A' ? urlUtil(alvo.getAttribute('href') && alvo.href) : '';
    if (capturar && url) { responder('url', { req, url }); return true; }
    if (capturar) {
      reqCaptura = req;
      document.dispatchEvent(new CustomEvent('emes-captura', { detail: true }));
      setTimeout(() => { if (reqCaptura === req) { reqCaptura = null; document.dispatchEvent(new CustomEvent('emes-captura', { detail: false })); } }, 6000);
    }
    alvo.scrollIntoView({ block: 'center' });
    for (const tipo of ['mousedown', 'mouseup', 'click']) alvo.dispatchEvent(new MouseEvent(tipo, { bubbles: true, cancelable: true, view: window }));
    return true;
  }

  async function buscar(href) {
    const r = await fetch(href, { credentials: 'include' });
    return { tipo: r.headers.get('content-type') || '', buf: await r.arrayBuffer() };
  }

  const ehVisualizador = (html) => /PDF\.js viewer|pdfjs-dist|id="viewerContainer"/i.test(html);

  async function baixarDocumento(href) {
    let { tipo, buf } = await buscar(href);
    // Visualizador PDF.js (autos digitais do TJES): baixa o arquivo do parâmetro "file", se houver.
    if (/html/i.test(tipo) && buf.byteLength < 400000 && ehVisualizador(new TextDecoder().decode(buf))) {
      let arquivo = '';
      try { arquivo = new URL(href).searchParams.get('file') || decodeURIComponent((new URL(href).hash.match(/file=([^&]+)/) || [])[1] || ''); } catch { /* ignora */ }
      if (arquivo && !/^blob:/i.test(arquivo)) {
        const u = new URL(arquivo, href).href;
        if (new URL(u).origin === location.origin) {
          const r2 = await buscar(u).catch(() => null);
          if (r2 && !/html/i.test(r2.tipo) && r2.buf.byteLength) ({ tipo, buf } = r2);
        }
      }
      if (/html/i.test(tipo)) return { visualizador: true, contentType: tipo, base64: '', tamanho: 0 };
    }
    // O PJe às vezes devolve uma página HTML que só embute o PDF: segue o arquivo de verdade.
    if (/html/i.test(tipo) && buf.byteLength < 400000) {
      const html = new TextDecoder().decode(buf);
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const fonte = doc.querySelector('object[data], embed[src], iframe[src]');
      const alvo = fonte && (fonte.getAttribute('data') || fonte.getAttribute('src'));
      if (alvo && !/^(javascript|about)/i.test(alvo)) {
        const u = new URL(alvo, href).href;
        if (new URL(u).origin === location.origin) { const r2 = await buscar(u); if (!/html/i.test(r2.tipo) || r2.buf.byteLength > buf.byteLength) ({ tipo, buf } = r2); }
      }
    }
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return { contentType: tipo, base64: btoa(bin), tamanho: bytes.length };
  }

  // No PJe o ícone de download abre um painel; o botão "Download" desse painel gera o PDF.
  // Cada pedido clica no próximo botão de download ainda não clicado.
  function clicarDownloadAutos() {
    const re = /download (dos |de )?autos|baixar (os )?autos|baixar processo|gerar pdf|fa-download|icon-download|\bdownload\b/i;
    const els = document.querySelectorAll('a, button, input[type=button], input[type=submit], [role=button], span[onclick], i[onclick], img[onclick]');
    for (const el of els) {
      if (el.dataset.emesClicado) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const rotulo = [txt(el), el.title, el.getAttribute('aria-label'), el.value, el.alt, el.className, el.querySelector('i') ? el.querySelector('i').className : ''].join(' ');
      if (!re.test(rotulo) || el.disabled) continue;
      el.dataset.emesClicado = '1';
      el.click();
      return true;
    }
    return false;
  }

  function inserirNoEditor(html) {
    // Editor do PJe costuma ser CKEditor/TinyMCE (iframe com body contenteditable) ou um contenteditable.
    const alvos = [];
    if (document.activeElement && document.activeElement.isContentEditable) alvos.push(document.activeElement);
    document.querySelectorAll('[contenteditable="true"], .cke_editable, .mce-content-body').forEach((e) => alvos.push(e));
    if (document.body && document.body.isContentEditable) alvos.push(document.body);
    const alvo = alvos.find((e) => e.getBoundingClientRect().width > 200 || e === document.body);
    if (!alvo) return false;
    alvo.focus();
    const ok = document.execCommand && document.execCommand('insertHTML', false, html);
    if (!ok) alvo.innerHTML += html;
    alvo.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  function diagnostico() {
    // Estrutura da página sem conteúdo pessoal: só tags, classes, ids e rótulos de botões.
    const mascara = (s) => limpa(s).replace(CNJ, '<CNJ>').replace(/\d/g, '9').replace(/\b[A-ZÁ-Ú][a-zá-ú]{2,}(\s+[A-ZÁ-Ú][a-zá-ú]{2,})+/g, '<NOME>').slice(0, 60);
    const linhas = [];
    const ver = (el, prof) => {
      if (prof > 14 || linhas.length > 1500) return;
      const id = el.id ? '#' + el.id : '';
      const cls = typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 4).join('.') : '';
      const proprio = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join(' ');
      const rot = /^(A|BUTTON|LABEL|TH|H\d|SPAN|TD)$/.test(el.tagName) ? mascara(proprio) : '';
      linhas.push(' '.repeat(prof) + el.tagName.toLowerCase() + id + cls + (rot ? `  "${rot}"` : ''));
      for (const c of el.children) ver(c, prof + 1);
    };
    if (document.body) ver(document.body, 0);
    return { url: location.href.replace(/[?#].*$/, ''), frame: window !== window.top, estrutura: linhas.join('\n') };
  }

  // ---------- Caminho ensinado: grava os cliques reais do usuário e repete em outros processos ----------
  const SEL_ACAO = 'a, button, [role="button"], [role="menuitem"], [role="link"], [role="tab"], input[type="button"], input[type="submit"], [onclick], [ng-click]';
  const iconeDe = (el) => {
    const i = el.matches && el.matches('i, mat-icon, img, svg, span[class*="icon" i], span[class*="fa-"]') ? el : el.querySelector('i, mat-icon, img, svg, span[class*="icon" i], span[class*="fa-"]');
    if (!i) return '';
    return limpa([i.tagName === 'MAT-ICON' ? txt(i) : '', typeof i.className === 'string' ? i.className : (i.getAttribute('class') || ''), i.getAttribute('alt') || '', i.getAttribute('src') ? i.getAttribute('src').split('/').pop() : ''].join(' ')).slice(0, 120);
  };
  const textoAcao = (el) => limpa(txt(el)).replace(CNJ, '<CNJ>').slice(0, 80);
  const classesDe = (el) => (typeof el.className === 'string' ? el.className : (el.getAttribute('class') || '')).split(/\s+/).filter((c) => c && !/^(ng-|cdk-|mat-focus|mat-ripple|ativo|active|hover|focus|selected)/.test(c)).slice(0, 6);
  const quadroAtual = () => location.host + location.pathname;

  function descrever(alvo) {
    const el = alvo.closest(SEL_ACAO) || alvo.closest('mat-icon, i, img, svg, span, td, div') || alvo;
    const d = {
      tag: el.tagName, id: el.id && !/\d{3,}/.test(el.id) ? el.id : '', title: el.getAttribute('title') || '', aria: el.getAttribute('aria-label') || '',
      texto: textoAcao(el), icone: iconeDe(el), classes: classesDe(el), href: (el.getAttribute('href') || '').replace(/\d+/g, '9').slice(0, 80),
      quadro: quadroAtual(), topo: window === window.top,
    };
    // Clique dentro da linha de um processo: guarda o caminho a partir da linha.
    const nums = [...new Set((txt(el.closest('tr, li, mat-row, [role="row"]') || el.parentElement || el).match(CNJ) || []))];
    let numero = '';
    for (const m of (txt(el).match(CNJ) || [])) numero = m;
    if (!numero && nums.length === 1) numero = nums[0];
    if (!numero) {
      // sobe até achar uma linha com um único processo
      let a = el;
      for (let k = 0; k < 12 && a && a !== document.body; k++, a = a.parentElement) {
        const ns = [...new Set(txt(a).match(CNJ) || [])];
        if (ns.length > 1) break;
        if (ns.length === 1) { numero = ns[0]; break; }
      }
    }
    if (numero) {
      const no = elementoDoNumero(numero);
      const linha = no ? linhaDoProcesso(no.firstChild || no, numero) : null;
      if (linha && linha.contains(el)) {
        const caminho = [];
        for (let a = el; a && a !== linha; a = a.parentElement) caminho.unshift({ i: [...a.parentElement.children].indexOf(a), tag: a.tagName });
        d.naLinha = true; d.caminho = caminho; d.noNumero = (txt(el).match(CNJ) || []).includes(numero);
      }
    }
    return { d, numero };
  }

  let gravando = false;
  try { chrome.storage.local.get('gravandoCaminho', (r) => { gravando = !!(r && r.gravandoCaminho); }); chrome.storage.onChanged.addListener((m) => { if (m.gravandoCaminho) gravando = !!m.gravandoCaminho.newValue; }); } catch (e) { /* sem storage */ }
  document.addEventListener('click', (ev) => {
    if (!gravando || !ev.isTrusted || !(ev.target instanceof Element)) return;
    try { const r = descrever(ev.target); responder('clique', { req: 'gravacao', ...r, momento: Date.now() }); } catch (e) { /* ignora */ }
  }, true);

  function pontuar(el, d) {
    let p = 0;
    if (d.id && el.id === d.id) p += 6;
    if (d.title && el.getAttribute('title') === d.title) p += 4;
    if (d.aria && el.getAttribute('aria-label') === d.aria) p += 4;
    if (d.texto && textoAcao(el) === d.texto) p += 3;
    if (d.icone && iconeDe(el) === d.icone) p += 3;
    if (d.href && (el.getAttribute('href') || '').replace(/\d+/g, '9').slice(0, 80) === d.href) p += 2;
    const cs = classesDe(el);
    p += Math.min(3, d.classes.filter((c) => cs.includes(c)).length);
    if (el.tagName === d.tag) p += 1;
    return p;
  }
  const visivel = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };

  function acharAlvo(d, numero) {
    if (d.naLinha) {
      const no = elementoDoNumero(numero);
      if (!no) return null;
      const linha = linhaDoProcesso(no.firstChild || no, numero);
      if (d.noNumero) return no.closest(SEL_ACAO) || no;
      let el = linha;
      for (const passo of d.caminho) { const c = el && el.children[passo.i]; if (!c || c.tagName !== passo.tag) { el = null; break; } el = c; }
      if (el && pontuar(el, d) >= 2) return el;
      // layout mudou um pouco: procura dentro da linha o elemento mais parecido
      let melhor = null, nota = 2;
      for (const c of linha.querySelectorAll(d.tag)) { const p = pontuar(c, d); if (p > nota && visivel(c)) { melhor = c; nota = p; } }
      return melhor;
    }
    let melhor = null, nota = 3;
    for (const c of document.querySelectorAll(d.tag)) { const p = pontuar(c, d); if (p > nota && visivel(c)) { melhor = c; nota = p; } }
    return melhor;
  }

  function clicar(el) {
    el.scrollIntoView({ block: 'center' });
    const r = el.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: 0 };
    try { el.dispatchEvent(new PointerEvent('pointerdown', o)); } catch (e) { /* antigo */ }
    el.dispatchEvent(new MouseEvent('mousedown', o));
    try { el.dispatchEvent(new PointerEvent('pointerup', o)); } catch (e) { /* antigo */ }
    el.dispatchEvent(new MouseEvent('mouseup', o));
    el.click();
  }

  async function repetirClique(d, numero, exigirQuadro) {
    if (exigirQuadro && d.quadro && d.quadro !== quadroAtual()) return false;
    for (let k = 0; k < 4; k++) {
      const el = acharAlvo(d, numero);
      if (el) { clicar(el); return true; }
      await new Promise((ok) => setTimeout(ok, 700));
    }
    return false;
  }

  const responder = (tipo, dados) => {
    try { chrome.runtime.sendMessage({ origem: 'pje', frame: FRAME, tipo, ...dados }); } catch (e) { /* painel fechado */ }
  };

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.alvo !== 'pje') return;
    const req = msg.req;
    (async () => {
      try {
        switch (msg.acao) {
          case 'lerLista': {
            const r = await lerLista();
            if (r.itens.length) responder('lista', { req, ...r });
            break;
          }
          case 'proximaPagina':
            if (proximaPagina()) responder('ok', { req });
            break;
          case 'listarDocumentos': {
            const r = listarDocumentos();
            if (r.docs.length) responder('documentos', { req, ...r });
            break;
          }
          case 'baixarDocumento': {
            const origem = new URL(msg.href, location.href).origin;
            if (origem !== location.origin) break;
            const r = await baixarDocumento(msg.href);
            responder('documento', { req, ...r });
            break;
          }
          case 'repetirClique':
            if (await repetirClique(msg.passo, msg.numero, msg.exigirQuadro)) responder('ok', { req });
            break;
          case 'urlDoDocumento':
            await urlDoDocumento(msg.id, req);
            break;
          case 'abrirAutos':
            if (abrirAutos(req, msg.capturar !== false)) responder('ok', { req });
            break;
          case 'downloadAutos':
            if (clicarDownloadAutos()) responder('ok', { req });
            break;
          case 'inserirTexto':
            if (inserirNoEditor(msg.html)) responder('ok', { req });
            break;
          case 'listarTarefas': {
            const tarefas = listarTarefas();
            if (tarefas.length) responder('tarefas', { req, tarefas });
            break;
          }
          case 'abrirTarefa':
            if (abrirTarefa(msg.nome)) { abriuTarefa = true; responder('ok', { req }); }
            break;
          case 'voltar':
            // Só o quadro que abriu a tarefa volta (o histórico é compartilhado entre os quadros).
            if (abriuTarefa) { abriuTarefa = false; history.back(); responder('ok', { req }); }
            break;
          case 'abrirProcesso':
            if (abrirProcesso(msg.numero, req, msg.capturar !== false)) responder('ok', { req });
            break;
          case 'numerosVisiveis': {
            const nums = numerosVisiveis();
            if (nums.length) responder('numeros', { req, numeros: nums });
            break;
          }
          case 'ping': {
            // Resumo para o painel explicar por que não achou processos (sem dados pessoais).
            const txt = document.body ? document.body.innerText || '' : '';
            const quadros = [...document.querySelectorAll('iframe, frame')].map((f) => { try { return new URL(f.src, location.href).host; } catch { return ''; } }).filter(Boolean);
            const masc = (u) => { try { const x = new URL(u, location.href); return x.host + x.pathname.replace(/\d+/g, '9') + (x.search ? '?' + [...x.searchParams.keys()].join('&') : '') + (x.hash ? x.hash.replace(/\d+/g, '9').replace(/\?.*$/, '?…').slice(0, 120) : ''); } catch { return ''; } };
            responder('pong', { req, host: location.host, numeros: (txt.match(CNJ) || []).length, quadros, top: window === window.top, texto: txt.length, caminho: masc(location.href), quadrosCaminho: [...document.querySelectorAll('iframe, frame')].map((f) => masc(f.src)).filter(Boolean) });
            break;
          }
          case 'diagnostico':
            responder('diagnostico', { req, ...diagnostico() });
            break;
        }
      } catch (e) {
        responder('erro', { req, erro: String(e && e.message || e) });
      }
    })();
    return false;
  });
})();
