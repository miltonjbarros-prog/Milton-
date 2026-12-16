// Leitura dos autos (PDF do PJe ou documentos avulsos) e seleção das peças-chave.
//
// Cuidado com documentos digitalizados: cada página é classificada.
//  - "texto": página nascida digital; o texto vem direto do PDF (exato).
//  - "digitalizada": página que é uma imagem (escaneada/fotografada). A camada de texto
//    que às vezes vem junto (OCR do scanner) não é confiável e é descartada.
//    Essas páginas são lidas por OCR local (com nota de confiança) e, na hora de gerar
//    a minuta, vão como IMAGEM para a IA ler o original — ou como PDF anexo no modo
//    assistido. Assim o texto da minuta nunca depende só de um OCR que pode ter errado.

import * as pdfjs from './pdf.min.mjs';

pdfjs.GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('lib/pdf.worker.min.mjs');

const RUIDO = [
  /assinado eletronicamente por/i,
  /^num\.\s*\d+\s*-\s*p[áa]g\.\s*\d+/i,
  /n[úu]mero do documento\s*:/i,
  /https?:\/\/\S+/i,
  /este documento foi gerado pelo usu[áa]rio/i,
  /documento assinado digitalmente/i,
  /c[óo]digo de verifica[çc][ãa]o|validar este documento|autenticidade/i,
  /^p[áa]gina \d+ de \d+$/i,
  /^\d{1,4}$/,
];

// ---------- fontes (PDFs abertos) ----------

const fontes = new Map(); // chave -> { bytes: Uint8Array, doc }
let contador = 0;

export async function registrarPdf(bytes) {
  const copia = new Uint8Array(bytes); // o pdf.js "consome" o buffer; guardamos uma cópia para o pdf-lib
  const doc = await pdfjs.getDocument({ data: new Uint8Array(copia), isEvalSupported: false }).promise;
  const chave = 'pdf' + ++contador;
  fontes.set(chave, { bytes: copia, doc });
  return { chave, doc };
}
export const fonte = (chave) => fontes.get(chave);
export function limparFontes() { for (const f of fontes.values()) f.doc.destroy?.(); fontes.clear(); }

// ---------- análise de página ----------

const mult = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

/** Fração da página coberta pela maior imagem (0 a 1). */
async function coberturaDeImagem(page) {
  const ops = await page.getOperatorList();
  const O = pdfjs.OPS;
  const pinta = new Set([O.paintImageXObject, O.paintInlineImageXObject, O.paintImageXObjectRepeat, O.paintImageMaskXObject].filter((x) => x !== undefined));
  let ctm = [1, 0, 0, 1, 0, 0];
  const pilha = [];
  let maior = 0;
  for (let k = 0; k < ops.fnArray.length; k++) {
    const fn = ops.fnArray[k], a = ops.argsArray[k];
    if (fn === O.save) pilha.push(ctm);
    else if (fn === O.restore) ctm = pilha.pop() || [1, 0, 0, 1, 0, 0];
    else if (fn === O.transform) ctm = mult(ctm, a);
    else if (fn === O.paintFormXObjectBegin) { pilha.push(ctm); if (a?.[0]?.length === 6) ctm = mult(ctm, a[0]); }
    else if (fn === O.paintFormXObjectEnd) ctm = pilha.pop() || [1, 0, 0, 1, 0, 0];
    else if (pinta.has(fn)) maior = Math.max(maior, Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2]));
  }
  const [x0, y0, x1, y1] = page.view;
  return Math.min(1, maior / Math.max(1, (x1 - x0) * (y1 - y0)));
}

async function linhasDaPagina(page) {
  const c = await page.getTextContent();
  let linha = '', ultimoY = null;
  const linhas = [];
  for (const it of c.items) {
    const y = it.transform ? Math.round(it.transform[5]) : null;
    if (ultimoY !== null && y !== null && Math.abs(y - ultimoY) > 2) { linhas.push(linha); linha = ''; }
    linha += it.str;
    if (it.hasEOL) { linhas.push(linha); linha = ''; }
    ultimoY = y;
  }
  if (linha) linhas.push(linha);
  return linhas.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/** Texto "estragado" (fonte sem mapeamento, OCR ruim do scanner): poucas palavras reconhecíveis. */
function textoSuspeito(linhas) {
  const palavras = linhas.join(' ').split(/\s+/).filter((p) => p.length >= 2);
  if (palavras.length < 15) return false;
  const boas = palavras.filter((p) => /^[A-Za-zÀ-ÿ]{2,}[.,;:)]?$|^\d[\d.,/-]*$/.test(p)).length;
  return boas / palavras.length < 0.55;
}

async function analisarPagina(doc, n, confiarCamada) {
  const page = await doc.getPage(n);
  const linhas = await linhasDaPagina(page);
  const cobertura = await coberturaDeImagem(page);
  const chars = linhas.join('').length;
  let tipo = 'texto';
  if (cobertura >= 0.45 && !(confiarCamada && chars > 600 && !textoSuspeito(linhas))) tipo = 'digitalizada';
  else if (chars < 40 && cobertura > 0.1) tipo = 'digitalizada';
  else if (textoSuspeito(linhas)) tipo = 'digitalizada';
  // Mesmo na página digitalizada guardamos as linhas que o PJe carimba (Num. ... - Pág. ...), úteis para agrupar.
  return { n, tipo, linhas };
}

// ---------- montagem das peças ----------

export function limparTexto(linhas, repetidas = new Set()) {
  return linhas
    .filter((l) => !repetidas.has(l) && !RUIDO.some((r) => r.test(l)))
    .join('\n')
    .replace(/-\n(?=[a-zà-ú])/g, '')
    .replace(/([^.:;!?\n])\n(?=[a-zà-ú])/g, '$1 ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function linhasRepetidas(paginas) {
  const cont = new Map();
  for (const p of paginas) for (const l of new Set(p.linhas)) cont.set(l, (cont.get(l) || 0) + 1);
  const lim = Math.max(3, paginas.length * 0.3);
  return new Set([...cont].filter(([l, n]) => n >= lim && l.length < 200).map(([l]) => l));
}

async function destinoParaPagina(doc, dest) {
  try {
    const d = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!d) return null;
    return (await doc.getPageIndex(d[0])) + 1;
  } catch (e) { return null; }
}

/** Texto final da peça. Páginas digitalizadas entram com marcação explícita de origem e confiança. */
export function textoDaPeca(p) {
  if (!p.paginas) return p.texto || '';
  return p.paginas.map((pg) => {
    if (pg.tipo === 'texto') return pg.texto;
    if (!pg.ocr) return `[Pág. ${pg.n} digitalizada – ainda não lida]`;
    const aviso = pg.ocr.confianca < 80 || pg.ocr.duvidas.length
      ? ` [CONFERIR: leitura incerta${pg.ocr.duvidas.length ? ` em: ${pg.ocr.duvidas.slice(0, 12).join(', ')}` : ''}]`
      : '';
    return `[Pág. ${pg.n} digitalizada – lida por OCR, confiança ${pg.ocr.confianca}%${aviso}]\n${pg.ocr.texto}`;
  }).filter(Boolean).join('\n\n');
}

export const digitalizadas = (p) => (p.paginas || []).filter((pg) => pg.tipo === 'digitalizada');

/**
 * Divide o PDF em peças: 1º pelos marcadores do PDF do PJe; 2º pelas marcas "Num. 123 - Pág. N".
 * opcoes: { confiarCamada, titulo (para PDF de um documento só), id, data }
 */
export async function pecasDoPdf(bytes, aoProgresso, opcoes = {}) {
  const { chave, doc } = await registrarPdf(bytes);
  const paginas = [];
  for (let i = 1; i <= doc.numPages; i++) {
    paginas.push(await analisarPagina(doc, i, opcoes.confiarCamada));
    if (aoProgresso && i % 5 === 0) aoProgresso(`Analisando página ${i} de ${doc.numPages}...`);
  }
  const repetidas = linhasRepetidas(paginas);
  const pagina = (pg) => ({ n: pg.n, tipo: pg.tipo, texto: pg.tipo === 'texto' ? limparTexto(pg.linhas, repetidas) : '', ocr: null });
  const pecas = [];

  if (opcoes.titulo) {
    pecas.push({ id: opcoes.id || '', titulo: opcoes.titulo, data: opcoes.data || '', fonte: chave, paginas: paginas.map(pagina) });
  } else {
    const planos = [];
    const achatar = (itens) => { for (const it of itens || []) { planos.push(it); if (it.items?.length) achatar(it.items); } };
    achatar(await doc.getOutline().catch(() => null));
    const marcos = [];
    for (const it of planos) {
      const pg = await destinoParaPagina(doc, it.dest);
      if (pg) marcos.push({ titulo: it.title.trim(), pg });
    }
    marcos.sort((a, b) => a.pg - b.pg);
    const unicos = marcos.filter((m, i) => i === 0 || m.pg !== marcos[i - 1].pg);

    if (unicos.length >= 2) {
      unicos.forEach((m, i) => {
        const fim = (unicos[i + 1]?.pg || paginas.length + 1) - 1;
        const id = (m.titulo.match(/\b(\d{6,12})\b/) || [])[1] || '';
        pecas.push({ id, titulo: m.titulo.replace(/^\d{6,12}\s*[-–]\s*/, ''), fonte: chave, paginas: paginas.slice(m.pg - 1, fim).map(pagina) });
      });
    } else {
      let atual = null;
      for (const pg of paginas) {
        const marca = pg.linhas.join(' ').match(/Num\.\s*(\d{5,12})\s*-\s*P[áa]g\.\s*(\d+)/i);
        const id = marca ? marca[1] : null;
        if (!atual || (id && id !== atual.id)) {
          const primeira = pg.tipo === 'texto'
            ? pg.linhas.find((l) => l.length > 6 && !RUIDO.some((r) => r.test(l)) && !repetidas.has(l))
            : null;
          atual = { id: id || '', titulo: (primeira || `Documento digitalizado (pág. ${pg.n})`).slice(0, 90), fonte: chave, paginas: [] };
          pecas.push(atual);
        }
        atual.paginas.push(pagina(pg));
      }
    }
  }
  for (const p of pecas) p.texto = textoDaPeca(p);
  return { pecas, paginas: paginas.length, digitalizadas: paginas.filter((p) => p.tipo === 'digitalizada').length };
}

/** Documento avulso baixado da árvore do PJe (PDF ou HTML). */
export async function pecaDeDocumento({ id, titulo, data, tipo, base64, bytes: brutos }, opcoes = {}) {
  let bytes;
  if (brutos) bytes = new Uint8Array(brutos.slice ? brutos.slice(0) : brutos);
  else {
    const bin = atob(base64);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  }
  if (/pdf/i.test(tipo) || (bytes[0] === 0x25 && bytes[1] === 0x50)) {
    const { pecas } = await pecasDoPdf(bytes, null, { ...opcoes, titulo, id, data });
    return pecas[0];
  }
  if (/^image\//i.test(tipo)) {
    // Imagem solta (foto de documento): vira uma "página digitalizada".
    const url = URL.createObjectURL(new Blob([bytes], { type: tipo }));
    const p = { id, titulo, data, imagem: url, paginas: [{ n: 1, tipo: 'digitalizada', texto: '', ocr: null }] };
    p.texto = textoDaPeca(p);
    return p;
  }
  const html = new TextDecoder('utf-8').decode(bytes);
  const d = new DOMParser().parseFromString(html, 'text/html');
  d.querySelectorAll('script, style').forEach((e) => e.remove());
  // Documento fora da tela não tem innerText com quebras: marca os blocos à mão.
  d.querySelectorAll('br').forEach((e) => e.replaceWith('\n'));
  d.querySelectorAll('p, div, li, tr, h1, h2, h3, h4, h5, h6, blockquote, table').forEach((e) => e.append('\n'));
  const texto = limparTexto((d.body?.textContent || '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean));
  return { id, titulo, data, paginas: [{ n: 1, tipo: 'texto', texto, ocr: null }], texto };
}

// ---------- imagens das páginas ----------

async function desenhar(p, n, escalaAlvo) {
  if (p.imagem) {
    const img = new Image();
    img.src = p.imagem;
    await img.decode();
    const canvas = document.createElement('canvas');
    const k = escalaAlvo.maxLado ? Math.min(1, escalaAlvo.maxLado / Math.max(img.width, img.height)) : 1;
    canvas.width = Math.round(img.width * k); canvas.height = Math.round(img.height * k);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  const f = fontes.get(p.fonte);
  const page = await f.doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const escala = escalaAlvo.dpi ? escalaAlvo.dpi / 72 : escalaAlvo.maxLado / Math.max(base.width, base.height);
  const vp = page.getViewport({ scale: escala });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return canvas;
}

/** Imagem JPEG (base64, sem prefixo) da página, no tamanho que a IA lê sem reduzir (lado maior 1568 px). */
export async function imagemDaPagina(p, n, maxLado = 1568) {
  const canvas = await desenhar(p, n, { maxLado });
  return canvas.toDataURL('image/jpeg', 0.88).split(',')[1];
}

/** OCR das páginas digitalizadas da peça (300 dpi). */
export async function lerDigitalizadas(p, aoProgresso) {
  const { lerImagem } = await import('./ocr.js');
  const pend = digitalizadas(p).filter((pg) => !pg.ocr);
  for (let k = 0; k < pend.length; k++) {
    const pg = pend[k];
    aoProgresso?.(`OCR: ${p.titulo} – página ${k + 1} de ${pend.length}...`);
    const canvas = await desenhar(p, pg.n, { dpi: 300, maxLado: 3500 });
    pg.ocr = await lerImagem(canvas);
  }
  p.texto = textoDaPeca(p);
}

/** PDF só com as páginas digitalizadas das peças marcadas (anexo para o modo assistido). */
export async function pdfDasDigitalizadas(pecas) {
  const { PDFDocument } = await import('./pdf-lib.esm.min.js');
  const saida = await PDFDocument.create();
  const cache = new Map();
  for (const p of pecas) {
    const pags = digitalizadas(p);
    if (!pags.length) continue;
    if (p.imagem) {
      const bytes = new Uint8Array(await (await fetch(p.imagem)).arrayBuffer());
      const img = await saida.embedJpg(bytes).catch(() => saida.embedPng(bytes));
      saida.addPage([img.width, img.height]).drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      continue;
    }
    if (!cache.has(p.fonte)) cache.set(p.fonte, await PDFDocument.load(fontes.get(p.fonte).bytes, { ignoreEncryption: true }));
    const copiadas = await saida.copyPages(cache.get(p.fonte), pags.map((pg) => pg.n - 1));
    copiadas.forEach((pg) => saida.addPage(pg));
  }
  return saida.getPageCount() ? await saida.save() : null;
}

// ---------- seleção das peças-chave ----------

const PESOS = [
  [/peti[çc][ãa]o inicial|^inicial|exordial|den[úu]ncia|queixa/i, 100],
  [/contesta[çc][ãa]o|resposta [àa] acusa[çc][ãa]o|defesa pr[ée]via/i, 90],
  [/acordo|transa[çc][ãa]o|termo de anpp|n[ãa]o persecu/i, 85],
  [/senten[çc]a|ac[óo]rd[ãa]o/i, 80],
  [/laudo|per[íi]cia|parecer t[ée]cnico|estudo (psico)?social/i, 75],
  [/r[ée]plica|impugna[çc][ãa]o/i, 70],
  [/parecer|minist[ée]rio p[úu]blico|promo[çc][ãa]o/i, 65],
  [/alega[çc][õo]es finais|memoriais/i, 65],
  [/ata de audi[êe]ncia|termo de audi[êe]ncia|depoimento|interrogat[óo]rio/i, 60],
  [/decis[ãa]o|tutela|liminar/i, 55],
  [/embargos|recurso|apela[çc][ãa]o|agravo/i, 55],
  [/relat[óo]rio|inqu[ée]rito|boletim de ocorr|portaria/i, 50],
  [/ficha financeira|contrato|extrato|planilha|c[áa]lculo|folha de antecedentes|\bFAC\b/i, 45],
  [/peti[çc][ãa]o|manifesta[çc][ãa]o|requerimento|juntada/i, 40],
  [/despacho/i, 30],
  [/of[íi]cio|informa[çc][õo]es/i, 25],
  [/certid[ãa]o/i, 15],
  [/mandado|intima[çc][ãa]o|cita[çc][ãa]o|aviso de recebimento|\bAR\b|expediente/i, 8],
  [/procura[çc][ãa]o|substabelecimento|documento de identifica|comprovante de (resid|endere)|declara[çc][ãa]o de hipossufici|guia|custas|\bRG\b|\bCPF\b|\bCNH\b/i, 2],
];

export function pesoDaPeca(p) {
  for (const [re, n] of PESOS) if (re.test(p.titulo)) return n;
  return 35;
}

/** Tamanho estimado em caracteres (página digitalizada ainda não lida conta como 2.500). */
export function tamanhoDaPeca(p) {
  if (!p.paginas) return (p.texto || '').length;
  return p.paginas.reduce((s, pg) => s + (pg.tipo === 'texto' ? pg.texto.length : pg.ocr ? pg.ocr.texto.length : 2500), 0);
}

/** Corta mantendo começo e fim (onde ficam os pedidos e as conclusões). */
export function encurtar(texto, max) {
  if (texto.length <= max) return texto;
  const ini = Math.floor(max * 0.65);
  const fim = max - ini;
  return `${texto.slice(0, ini)}\n[... trecho omitido para economizar tokens ...]\n${texto.slice(-fim)}`;
}

/** Marca automaticamente as peças mais relevantes até o limite de caracteres. */
export function selecionarPecas(pecas, limiteTotal, limitePorPeca) {
  const n = pecas.length;
  const notas = pecas.map((p, i) => {
    let nota = pesoDaPeca(p);
    if (i >= n - 6) nota += 25; // as mais recentes contam mais (é o que está pendente)
    if (tamanhoDaPeca(p) < 80) nota -= 50;
    return { i, nota };
  });
  notas.sort((a, b) => b.nota - a.nota);
  let total = 0;
  const marcadas = new Set();
  for (const { i, nota } of notas) {
    if (nota < 20) continue;
    const tam = Math.min(tamanhoDaPeca(pecas[i]), limitePorPeca);
    if (total + tam > limiteTotal) continue;
    total += tam;
    marcadas.add(i);
  }
  return pecas.map((p, i) => Object.assign(p, { peso: pesoDaPeca(p), selecionada: marcadas.has(i) }));
}

export const tokensAprox = (chars) => Math.round(chars / 4);
export const TOKENS_POR_IMAGEM = 1600;
