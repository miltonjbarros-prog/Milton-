// Leitura dos autos (PDF do PJe ou documentos avulsos) e seleção das peças-chave,
// para mandar à IA só o necessário (menos tokens, resposta melhor).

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

/** Extrai o texto página a página. */
async function paginasDoPdf(doc, aoProgresso) {
  const paginas = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    const c = await p.getTextContent();
    let linha = '', ultimoY = null;
    const linhas = [];
    for (const it of c.items) {
      const y = it.transform ? Math.round(it.transform[5]) : null;
      if (ultimoY !== null && y !== null && Math.abs(y - ultimoY) > 2) { linhas.push(linha); linha = ''; }
      linha += it.str + (it.hasEOL ? '' : '');
      if (it.hasEOL) { linhas.push(linha); linha = ''; }
      ultimoY = y;
    }
    if (linha) linhas.push(linha);
    paginas.push(linhas.map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean));
    if (aoProgresso && i % 10 === 0) aoProgresso(i, doc.numPages);
  }
  return paginas;
}

/** Linhas que se repetem em muitas páginas (cabeçalho/rodapé) são ruído. */
function linhasRepetidas(paginas) {
  const cont = new Map();
  for (const p of paginas) for (const l of new Set(p)) cont.set(l, (cont.get(l) || 0) + 1);
  const lim = Math.max(3, paginas.length * 0.3);
  return new Set([...cont].filter(([l, n]) => n >= lim && l.length < 200).map(([l]) => l));
}

export function limparTexto(linhas, repetidas = new Set()) {
  return linhas
    .filter((l) => !repetidas.has(l) && !RUIDO.some((r) => r.test(l)))
    .join('\n')
    .replace(/-\n(?=[a-zà-ú])/g, '')
    .replace(/([^.:;!?\n])\n(?=[a-zà-ú])/g, '$1 ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function destinoParaPagina(doc, dest) {
  try {
    const d = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!d) return null;
    return (await doc.getPageIndex(d[0])) + 1;
  } catch (e) { return null; }
}

/**
 * Divide o PDF integral do processo em peças.
 * 1º tenta os marcadores (o PDF do PJe costuma trazer um por documento);
 * 2º agrupa pelas marcas "Num. 12345678 - Pág. N" do rodapé.
 */
export async function pecasDoPdf(arrayBuffer, aoProgresso) {
  const doc = await pdfjs.getDocument({ data: arrayBuffer, isEvalSupported: false }).promise;
  const paginas = await paginasDoPdf(doc, aoProgresso);
  const repetidas = linhasRepetidas(paginas);
  const pecas = [];

  const outline = await doc.getOutline().catch(() => null);
  const planos = [];
  const achatar = (itens) => { for (const it of itens || []) { planos.push(it); if (it.items?.length) achatar(it.items); } };
  achatar(outline);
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
      const linhas = paginas.slice(m.pg - 1, fim).flat();
      const id = (m.titulo.match(/\b(\d{6,12})\b/) || [])[1] || '';
      pecas.push({ id, titulo: m.titulo.replace(/^\d{6,12}\s*[-–]\s*/, ''), pagIni: m.pg, pagFim: fim, texto: limparTexto(linhas, repetidas) });
    });
  } else {
    let atual = null;
    paginas.forEach((linhas, i) => {
      const marca = linhas.join(' ').match(/Num\.\s*(\d{5,12})\s*-\s*P[áa]g\.\s*(\d+)/i);
      const id = marca ? marca[1] : null;
      if (!atual || (id && id !== atual.id)) {
        const primeira = linhas.find((l) => l.length > 6 && !RUIDO.some((r) => r.test(l)) && !repetidas.has(l)) || `Páginas a partir de ${i + 1}`;
        atual = { id: id || '', titulo: primeira.slice(0, 90), pagIni: i + 1, pagFim: i + 1, linhas: [] };
        pecas.push(atual);
      }
      atual.pagFim = i + 1;
      atual.linhas.push(...linhas);
    });
    for (const p of pecas) { p.texto = limparTexto(p.linhas, repetidas); delete p.linhas; }
  }
  return { pecas, paginas: paginas.length };
}

/** Documento avulso baixado da árvore do PJe (PDF ou HTML). */
export async function pecaDeDocumento({ id, titulo, data, tipo, base64 }) {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  let texto = '';
  if (/pdf/i.test(tipo) || (bytes[0] === 0x25 && bytes[1] === 0x50)) {
    const { pecas } = await pecasDoPdf(bytes.buffer);
    texto = pecas.map((p) => p.texto).join('\n\n');
  } else {
    const html = new TextDecoder('utf-8').decode(bytes);
    const d = new DOMParser().parseFromString(html, 'text/html');
    d.querySelectorAll('script, style').forEach((e) => e.remove());
    // Documento fora da tela não tem innerText com quebras: marca os blocos à mão.
    d.querySelectorAll('br').forEach((e) => e.replaceWith('\n'));
    d.querySelectorAll('p, div, li, tr, h1, h2, h3, h4, h5, h6, blockquote, table').forEach((e) => e.append('\n'));
    texto = limparTexto((d.body?.textContent || '').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean));
  }
  return { id, titulo, data, texto };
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
  [/ficha financeira|contrato|extrato|planilha|c[áa]lculo/i, 45],
  [/peti[çc][ãa]o|manifesta[çc][ãa]o|requerimento|juntada/i, 40],
  [/despacho/i, 30],
  [/of[íi]cio|informa[çc][õo]es/i, 25],
  [/certid[ãa]o/i, 15],
  [/mandado|intima[çc][ãa]o|cita[çc][ãa]o|aviso de recebimento|\bAR\b|expediente/i, 8],
  [/procura[çc][ãa]o|substabelecimento|documento de identifica|comprovante de (resid|endere)|declara[çc][ãa]o de hipossufici|guia|custas|RG|CPF|CNH/i, 2],
];

export function pesoDaPeca(p) {
  for (const [re, n] of PESOS) if (re.test(p.titulo)) return n;
  return 35;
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
    if (i >= n - 6) nota += 25;          // as mais recentes contam mais (é o que está pendente)
    if (!p.texto || p.texto.length < 80) nota -= 50;
    return { i, nota };
  });
  notas.sort((a, b) => b.nota - a.nota);
  let total = 0;
  const marcadas = new Set();
  for (const { i, nota } of notas) {
    if (nota < 20) continue;
    const tam = Math.min(pecas[i].texto.length, limitePorPeca);
    if (total + tam > limiteTotal) continue;
    total += tam;
    marcadas.add(i);
  }
  return pecas.map((p, i) => ({ ...p, peso: pesoDaPeca(p), selecionada: marcadas.has(i) }));
}

export const tokensAprox = (chars) => Math.round(chars / 4);
