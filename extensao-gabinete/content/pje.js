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

  function abrirProcesso(numero, req) {
    const el = elementoDoNumero(numero);
    if (!el) return false;
    const link = el.closest('a[href]');
    if (link && /^https?:/i.test(link.href) && !/#$/.test(link.href)) {
      responder('url', { req, url: link.href }); // link comum: a extensão abre sozinha, em segundo plano
      return true;
    }
    reqCaptura = req;
    document.dispatchEvent(new CustomEvent('emes-captura', { detail: true }));
    setTimeout(() => { if (reqCaptura === req) { reqCaptura = null; document.dispatchEvent(new CustomEvent('emes-captura', { detail: false })); } }, 6000);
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

  function listarDocumentos() {
    // Árvore de documentos dos autos digitais: itens no formato "12345678 - Petição Inicial".
    const docs = [];
    const vistos = new Set();
    const els = document.querySelectorAll('a, li, span, div, td');
    for (const el of els) {
      if (el.children.length > 3) continue;
      const t = limpa(txt(el));
      const m = t.match(/^(\d{5,12})\s*[-–]\s*(.{3,140})$/);
      if (!m || vistos.has(m[1])) continue;
      vistos.add(m[1]);
      const a = el.closest('a') || el.querySelector('a');
      const dm = t.match(/(\d{2})\/(\d{2})\/(\d{4})/);
      docs.push({ id: m[1], titulo: m[2].replace(/\d{2}\/\d{2}\/\d{4}.*$/, '').trim(), data: dm ? `${dm[3]}-${dm[2]}-${dm[1]}` : '', href: a && a.href && !a.href.startsWith('javascript') ? a.href : '' });
    }
    const numero = (limpa(txt(document.body)).match(CNJ1) || [])[1] || '';
    return { numero, docs, url: location.href };
  }

  async function baixarDocumento(href) {
    const r = await fetch(href, { credentials: 'include' });
    const tipo = r.headers.get('content-type') || '';
    const buf = await r.arrayBuffer();
    let bin = '';
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return { contentType: tipo, base64: btoa(bin), tamanho: bytes.length };
  }

  function clicarDownloadAutos() {
    const el = clicavelPorTexto(/download|baixar (os )?autos|baixar processo|fa-download|icon-download/i);
    if (el) { el.click(); return true; }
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
            if (abrirProcesso(msg.numero, req)) responder('ok', { req });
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
            responder('pong', { req, host: location.host, numeros: (txt.match(CNJ) || []).length, quadros, top: window === window.top });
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
