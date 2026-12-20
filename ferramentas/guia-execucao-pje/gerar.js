// Monta o PDF final: sumário + peças na ordem da lista, com marcadores,
// links no sumário e numeração das páginas.

import { PDFDocument, StandardFonts, rgb, degrees, PDFName, PDFHexString } from './lib/pdf-lib.min.mjs';

const A4 = [595.28, 841.89];
const MARGEM = 62;
const PRETO = rgb(0, 0, 0);
const CINZA = rgb(0.35, 0.35, 0.35);

// A fonte padrão do PDF (WinAnsi) não tem todos os caracteres.
const EXTRAS = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
function limpar(s) {
  return [...(s || '').normalize('NFC')]
    .map((c) => {
      const n = c.codePointAt(0);
      if (c === '\n' || c === '\t') return ' ';
      if ((n >= 32 && n < 127) || (n >= 160 && n <= 255) || EXTRAS.includes(c)) return c;
      return '?';
    })
    .join('');
}

function quebrar(texto, fonte, tamanho, largura) {
  const palavras = limpar(texto).split(/\s+/).filter(Boolean);
  const linhas = [];
  let atual = '';
  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p;
    if (fonte.widthOfTextAtSize(teste, tamanho) <= largura || !atual) atual = teste;
    else {
      linhas.push(atual);
      atual = p;
    }
  }
  if (atual) linhas.push(atual);
  return linhas.length ? linhas : [''];
}

/**
 * @param {ArrayBuffer|Uint8Array} bytesOriginais PDF completo do processo
 * @param {{secoes: {titulo: string, docs: {rotulo: string, id?: string, paginas: number[]}[]}[],
 *          faltando: string[]}} plano
 * @param {{processo?: string, executado?: string, origem?: string, tipoGuia: 'provisoria'|'definitiva',
 *          listarFaltantes?: boolean, numerarPaginas?: boolean}} op
 */
export async function gerarPdf(bytesOriginais, plano, op) {
  const origem = await PDFDocument.load(bytesOriginais, { ignoreEncryption: true, updateMetadata: false });
  const out = await PDFDocument.create();
  const fonte = await out.embedFont(StandardFonts.TimesRoman);
  const negrito = await out.embedFont(StandardFonts.TimesRomanBold);
  const largura = A4[0] - 2 * MARGEM;

  // Linhas do sumário.
  const linhas = [];
  let n = 0;
  for (const sec of plano.secoes) {
    linhas.push({ tipo: 'secao', texto: sec.titulo.toUpperCase() });
    for (const d of sec.docs) {
      n++;
      const extra = [d.id ? `ID ${d.id}` : '', d.data ? `de ${d.data}` : ''].filter(Boolean).join(', ');
      const desc = `${n}. ${d.rotulo}${extra ? ` (${extra})` : ''}`;
      linhas.push({ tipo: 'doc', texto: desc, doc: d });
    }
  }
  if (op.listarFaltantes && plano.faltando.length) {
    linhas.push({ tipo: 'secao', texto: 'PEÇAS NÃO LOCALIZADAS NOS AUTOS' });
    for (const f of plano.faltando) linhas.push({ tipo: 'falta', texto: `– ${f}` });
  }

  // 1ª passagem: quantas páginas o sumário ocupa.
  const desenhar = (paginaInicialDocs, pintar) => {
    const paginas = [];
    let pag = null;
    let y = 0;
    const novaPagina = () => {
      pag = pintar ? out.addPage(A4) : {};
      paginas.push(pag);
      y = A4[1] - MARGEM;
    };
    const texto = (t, f, tam, opt = {}) => {
      if (!pintar) return;
      const s = limpar(t);
      const w = f.widthOfTextAtSize(s, tam);
      const x = opt.centro ? (A4[0] - w) / 2 : opt.direita ? A4[0] - MARGEM - w : MARGEM + (opt.recuo || 0);
      pag.drawText(s, { x, y, size: tam, font: f, color: opt.cor || PRETO });
    };
    novaPagina();
    y -= 4;
    texto('PEÇAS PARA O JUÍZO DA EXECUÇÃO PENAL', negrito, 15, { centro: true });
    y -= 22;
    texto(op.tipoGuia === 'provisoria' ? 'GUIA DE EXECUÇÃO PROVISÓRIA' : 'GUIA DE EXECUÇÃO DEFINITIVA', negrito, 12.5, { centro: true });
    y -= 30;
    const dados = [
      ['Processo nº', op.processo],
      ['Executado(a)', op.executado],
      ['Juízo de origem', op.origem],
      ['Gerado em', new Date().toLocaleDateString('pt-BR')],
    ].filter(([, v]) => v);
    for (const [k, v] of dados) {
      for (const [i, l] of quebrar(`${k}: ${v}`, fonte, 12, largura).entries()) {
        texto(l, i === 0 ? fonte : fonte, 12);
        y -= 16;
      }
    }
    y -= 14;
    texto('SUMÁRIO', negrito, 13, { centro: true });
    y -= 26;

    let pagDoc = paginaInicialDocs;
    const links = [];
    const larguraDesc = largura - 70;
    for (const l of linhas) {
      const tam = l.tipo === 'secao' ? 11.5 : 11.5;
      const f = l.tipo === 'secao' ? negrito : fonte;
      const recuo = l.tipo === 'secao' ? 0 : 14;
      const partes = quebrar(l.texto, f, tam, larguraDesc - recuo);
      const altura = partes.length * 14.5 + (l.tipo === 'secao' ? 6 : 3);
      if (y - altura < MARGEM) novaPagina();
      if (l.tipo === 'secao') y -= 6;
      const topo = y + 11;
      partes.forEach((p, i) => {
        texto(p, f, tam, { recuo, cor: l.tipo === 'falta' ? CINZA : PRETO });
        if (i === 0 && l.tipo === 'doc') {
          const ini = pagDoc + 1;
          const fim = pagDoc + l.doc.paginas.length;
          texto(ini === fim ? `pág. ${ini}` : `págs. ${ini}–${fim}`, fonte, tam, { direita: true });
        }
        y -= 14.5;
      });
      if (l.tipo === 'doc') {
        links.push({ pagina: pag, rect: [MARGEM, y + 10, A4[0] - MARGEM, topo], destino: pagDoc });
        pagDoc += l.doc.paginas.length;
      }
      y -= 3;
    }
    return { paginas, links };
  };

  const ensaio = desenhar(0, false);
  const nSumario = ensaio.paginas.length;
  const { links } = desenhar(nSumario, true);

  // Peças, na ordem do sumário (cópia única, que reaproveita fontes e imagens).
  const ordem = plano.secoes.flatMap((s) => s.docs.flatMap((d) => d.paginas));
  const copiadas = await out.copyPages(origem, ordem);
  copiadas.forEach((p) => out.addPage(p));

  const paginas = out.getPages();
  const ctx = out.context;

  // Links do sumário.
  for (const l of links) {
    const alvo = paginas[l.destino];
    if (!alvo) continue;
    const anot = ctx.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: l.rect,
      Border: [0, 0, 0],
      Dest: [alvo.ref, 'XYZ', null, null, null],
    });
    l.pagina.node.addAnnot(ctx.register(anot));
  }

  // Marcadores (painel lateral do leitor de PDF).
  const marcadores = [{ titulo: 'Sumário', pagina: 0 }];
  let pos = nSumario;
  let k = 0;
  for (const sec of plano.secoes) {
    for (const d of sec.docs) {
      k++;
      marcadores.push({ titulo: `${k}. ${sec.titulo} – ${d.rotulo}`, pagina: pos });
      pos += d.paginas.length;
    }
  }
  criarMarcadores(out, marcadores);

  if (op.numerarPaginas !== false) {
    const total = paginas.length;
    paginas.forEach((p, i) => carimbar(p, `Pág. ${i + 1} de ${total}`, fonte));
  }

  out.setTitle(limpar(`Peças para a execução penal${op.processo ? ' – ' + op.processo : ''}`));
  out.setProducer('Extensão Guia de Execução (PJe)');
  out.setCreator('Extensão Guia de Execução (PJe)');
  return out.save();
}

function criarMarcadores(doc, itens) {
  if (!itens.length) return;
  const ctx = doc.context;
  const paginas = doc.getPages();
  const raiz = ctx.nextRef();
  const refs = itens.map(() => ctx.nextRef());
  itens.forEach((it, i) => {
    const dict = ctx.obj({
      Title: PDFHexString.fromText(limpar(it.titulo)),
      Parent: raiz,
      Dest: [paginas[it.pagina].ref, 'XYZ', null, null, null],
    });
    if (i > 0) dict.set(PDFName.of('Prev'), refs[i - 1]);
    if (i < refs.length - 1) dict.set(PDFName.of('Next'), refs[i + 1]);
    ctx.assign(refs[i], dict);
  });
  ctx.assign(raiz, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: refs.length }));
  doc.catalog.set(PDFName.of('Outlines'), raiz);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
}

// Escreve no canto superior direito como a página aparece na tela,
// mesmo quando ela está girada.
function carimbar(pagina, texto, fonte) {
  const tam = 8;
  const caixa = pagina.getCropBox();
  const giro = (((pagina.getRotation().angle || 0) % 360) + 360) % 360;
  const larguraVisivel = giro % 180 ? caixa.height : caixa.width;
  const alturaVisivel = giro % 180 ? caixa.width : caixa.height;
  const w = fonte.widthOfTextAtSize(texto, tam);
  const vx = larguraVisivel - 18 - w;
  const vy = alturaVisivel - 14;
  let x;
  let y;
  if (giro === 90) {
    x = caixa.width - vy;
    y = vx;
  } else if (giro === 180) {
    x = caixa.width - vx;
    y = caixa.height - vy;
  } else if (giro === 270) {
    x = vy;
    y = caixa.height - vx;
  } else {
    x = vx;
    y = vy;
  }
  pagina.drawText(texto, { x: caixa.x + x, y: caixa.y + y, size: tam, font: fonte, color: CINZA, rotate: degrees(giro) });
}
