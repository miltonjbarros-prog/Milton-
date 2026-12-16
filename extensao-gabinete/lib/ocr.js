// OCR local (Tesseract, português) para páginas digitalizadas. Roda inteiro no computador:
// nenhum arquivo sai para a internet. Devolve o texto e a confiança da leitura, para que
// trechos duvidosos sejam sinalizados em vez de passarem como certos.

import Tesseract from './ocr/tesseract.esm.min.js';

let trabalhador = null;

async function obterTrabalhador() {
  if (trabalhador) return trabalhador;
  const base = chrome.runtime.getURL('lib/ocr/');
  trabalhador = await Tesseract.createWorker('por', 1 /* LSTM */, {
    workerPath: base + 'worker.min.js',
    corePath: base,
    langPath: base.replace(/\/$/, ''),
    workerBlobURL: false,
    gzip: true,
    cacheMethod: 'none',
  });
  await trabalhador.setParameters({ preserve_interword_spaces: '1' });
  return trabalhador;
}

/**
 * Lê uma imagem (canvas). Retorna { texto, confianca (0-100), duvidas: [palavras com baixa confiança] }.
 * Números com confiança baixa são os mais perigosos (datas, valores, IDs) e vão sempre para "duvidas".
 */
export async function lerImagem(canvas) {
  const w = await obterTrabalhador();
  const { data } = await w.recognize(canvas, {}, { text: true, blocks: true });
  const palavras = [];
  for (const b of data.blocks || []) for (const p of b.paragraphs || []) for (const l of p.lines || []) for (const wd of l.words || []) palavras.push(wd);
  const duvidas = palavras
    .filter((wd) => wd.text.trim() && (wd.confidence < 60 || (/\d/.test(wd.text) && wd.confidence < 85)))
    .map((wd) => wd.text.trim());
  const confianca = palavras.length
    ? Math.round(palavras.reduce((s, wd) => s + wd.confidence * wd.text.length, 0) / Math.max(1, palavras.reduce((s, wd) => s + wd.text.length, 0)))
    : 0;
  return { texto: data.text || '', confianca, duvidas: [...new Set(duvidas)].slice(0, 40) };
}

export async function encerrarOCR() {
  if (trabalhador) { await trabalhador.terminate(); trabalhador = null; }
}
