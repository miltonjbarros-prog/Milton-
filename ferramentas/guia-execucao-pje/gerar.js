// Monta o PDF final no formato da guia montada pelo cartório:
//   índice ("Peças para execução penal – Índice") com a página de cada grupo,
//   e, antes de cada grupo, uma folha separadora com o número, o nome e a quantidade de páginas.
// Também põe marcadores e links no índice.

import { PDFDocument, StandardFonts, rgb, degrees, PDFName, PDFHexString } from './lib/pdf-lib.min.mjs';

const A4 = [595.28, 841.89];
const MARGEM = 56;
const PRETO = rgb(0, 0, 0);
const CINZA = rgb(0.35, 0.35, 0.35);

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
 * @param {{secoes: {titulo: string, paginas: number[]}[]}} plano  páginas (índices 0-based) de cada grupo, na ordem
 * @param {{processo?: string, reu?: string, origem?: string, classe?: string, tipoGuia: string,
 *          separadores?: boolean, numerarPaginas?: boolean}} op
 */
export async function gerarPdf(bytesOriginais, plano, op) {
  const origem = await PDFDocument.load(bytesOriginais, { ignoreEncryption: true, updateMetadata: false });
  const out = await PDFDocument.create();
  const regular = await out.embedFont(StandardFonts.TimesRoman);
  const negrito = await out.embedFont(StandardFonts.TimesRomanBold);
  const separadores = op.separadores !== false;
  const largura = A4[0] - 2 * MARGEM;
  const secoes = plano.secoes.filter((s) => s.paginas.length);

  // ---- índice (duas passagens: a 1ª só mede quantas páginas ele ocupa)
  const desenharIndice = (inicioConteudo, pintar) => {
    const paginas = [];
    const links = [];
    let pag = null;
    let y = 0;
    const nova = () => {
      pag = pintar ? out.addPage(A4) : null;
      paginas.push(pag);
      y = A4[1] - 62;
    };
    const centro = (t, f, tam) => {
      for (const l of quebrar(t, f, tam, largura)) {
        if (pintar) pag.drawText(l, { x: (A4[0] - f.widthOfTextAtSize(l, tam)) / 2, y, size: tam, font: f, color: PRETO });
        y -= tam + 5;
      }
    };
    nova();
    centro(`PROCESSO Nº ${op.processo || ''}`.trim(), negrito, 16);
    y -= 1;
    const sub = [op.classe, op.origem, op.reu && `Réu: ${op.reu}`].filter(Boolean).join(' – ');
    if (sub) centro(sub, regular, 11.5);
    y -= 20;
    centro('Peças para execução penal – Índice', negrito, 14);
    y -= 26;

    let pos = inicioConteudo;
    secoes.forEach((s, k) => {
      if (separadores) pos += 1; // folha separadora
      const numero = `${k + 1}.`;
      const ref = `pág. ${pos + 1}`;
      const xTexto = MARGEM + 26;
      const larguraTexto = largura - 26 - 70;
      const linhas = quebrar(s.titulo, regular, 12, larguraTexto);
      const altura = linhas.length * 15 + 8;
      if (y - altura < 60) nova();
      const topo = y + 12;
      if (pintar) {
        pag.drawText(numero, { x: MARGEM, y, size: 12, font: negrito, color: PRETO });
        pag.drawText(ref, { x: A4[0] - MARGEM - negrito.widthOfTextAtSize(ref, 12), y, size: 12, font: negrito, color: PRETO });
        linhas.forEach((l, i) => pag.drawText(l, { x: xTexto, y: y - i * 15, size: 12, font: regular, color: PRETO }));
      }
      y -= linhas.length * 15;
      links.push({ pagina: pag, rect: [MARGEM - 2, y + 8, A4[0] - MARGEM + 2, topo], destino: pos });
      y -= 8;
      pos += s.paginas.length;
    });
    return { paginas, links };
  };

  const nIndice = desenharIndice(0, false).paginas.length;
  const { links } = desenharIndice(nIndice, true);

  // ---- grupos
  const inicioGrupo = [];
  for (const [k, s] of secoes.entries()) {
    if (separadores) {
      const p = out.addPage(A4);
      let y = A4[1] / 2 + 60;
      const num = String(k + 1);
      p.drawText(num, { x: (A4[0] - negrito.widthOfTextAtSize(num, 40)) / 2, y, size: 40, font: negrito, color: PRETO });
      y -= 52;
      for (const l of quebrar(s.titulo, negrito, 16, largura - 40)) {
        p.drawText(l, { x: (A4[0] - negrito.widthOfTextAtSize(l, 16)) / 2, y, size: 16, font: negrito, color: PRETO });
        y -= 21;
      }
      y -= 14;
      const qtd = `${s.paginas.length} página(s)`;
      p.drawText(qtd, { x: (A4[0] - regular.widthOfTextAtSize(qtd, 12)) / 2, y, size: 12, font: regular, color: PRETO });
    }
    inicioGrupo.push(out.getPageCount());
    // A mesma página pode estar em dois grupos (ex.: certidão do oficial com o carimbo do trânsito).
    const copiadas = await out.copyPages(origem, s.paginas);
    copiadas.forEach((p) => out.addPage(p));
  }

  const paginas = out.getPages();
  const ctx = out.context;
  for (const l of links) {
    const alvo = paginas[l.destino];
    if (!alvo || !l.pagina) continue;
    const anot = ctx.obj({ Type: 'Annot', Subtype: 'Link', Rect: l.rect, Border: [0, 0, 0], Dest: [alvo.ref, 'XYZ', null, null, null] });
    l.pagina.node.addAnnot(ctx.register(anot));
  }
  criarMarcadores(out, [{ titulo: 'Índice', pagina: 0 }, ...secoes.map((s, k) => ({ titulo: `${k + 1}. ${s.titulo}`, pagina: inicioGrupo[k] }))]);

  if (op.numerarPaginas) {
    const total = paginas.length;
    paginas.forEach((p, i) => carimbar(p, `Pág. ${i + 1} de ${total}`, regular));
  }
  out.setTitle(limpar(`Peças para execução penal${op.processo ? ' – ' + op.processo : ''}`));
  out.setProducer('Extensão Guia de Execução');
  out.setCreator('Extensão Guia de Execução');
  return out.save();
}

function criarMarcadores(doc, itens) {
  const ctx = doc.context;
  const paginas = doc.getPages();
  const raiz = ctx.nextRef();
  const refs = itens.map(() => ctx.nextRef());
  itens.forEach((it, i) => {
    const dict = ctx.obj({ Title: PDFHexString.fromText(limpar(it.titulo)), Parent: raiz, Dest: [paginas[it.pagina].ref, 'XYZ', null, null, null] });
    if (i > 0) dict.set(PDFName.of('Prev'), refs[i - 1]);
    if (i < refs.length - 1) dict.set(PDFName.of('Next'), refs[i + 1]);
    ctx.assign(refs[i], dict);
  });
  ctx.assign(raiz, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: refs.length }));
  doc.catalog.set(PDFName.of('Outlines'), raiz);
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of('UseOutlines'));
}

function carimbar(pagina, texto, fonte) {
  const tam = 8;
  const caixa = pagina.getCropBox();
  const giro = (((pagina.getRotation().angle || 0) % 360) + 360) % 360;
  const lv = giro % 180 ? caixa.height : caixa.width;
  const av = giro % 180 ? caixa.width : caixa.height;
  const vx = lv - 18 - fonte.widthOfTextAtSize(texto, tam);
  const vy = av - 14;
  let x = vx;
  let y = vy;
  if (giro === 90) [x, y] = [caixa.width - vy, vx];
  else if (giro === 180) [x, y] = [caixa.width - vx, caixa.height - vy];
  else if (giro === 270) [x, y] = [vy, caixa.height - vx];
  pagina.drawText(texto, { x: caixa.x + x, y: caixa.y + y, size: tam, font: fonte, color: CINZA, rotate: degrees(giro) });
}
