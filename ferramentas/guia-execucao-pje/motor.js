// Leitura do PDF do processo, separação dos documentos, conferência de identidade
// (processo e réu) e classificação. Sem IA: texto das páginas e regras fixas.
// Serve para o PDF nativo do PJe e para autos físicos digitalizados (OCR).

import {
  TIPOS, SECOES, tituloSecao, secoesDoModo, RE_TRANSITO_CLARO, RE_TRANSITO_OCR, ABERTURAS_LINHA, ABERTURAS_TOPO,
  RE_BLOCO, PONTUACAO_MINIMA, PONTUACAO_SEGURA, NOME_FALTA, NORMA,
} from './regras.js';

// ---------------------------------------------------------------- texto

export function norm(s) {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
export const compactar = (s) => norm(s).replace(/[^a-z0-9]/g, '');

const RE_NUM_PJE = /Num\.?\s*(\d{6,12})\s*[-–]\s*P[áa]g\.?\s*(\d{1,5})/gi;
const RE_NUM_DOC = /N[úu]mero do documento:?\s*(\d{12,40})/gi;
const RE_CNJ = /(\d{7})\s?[-–.]\s?(\d{2})\s?[.,]\s?(\d{4})\s?[.,]\s?(\d)\s?[.,]\s?(\d{2})\s?[.,]\s?(\d{4})/g;
const RE_CNJ_CORRIDO = /(?<!\d)(\d{20})(?!\d)/g;
const RE_DATA = /\b(\d{2})\/(\d{2})\/(\d{4})\b/;
const RE_RODAPE = /assinado eletronicamente|numero do documento|num\.? ?\d{6,} ?- ?pag|https?:\/\/|consultadocumento|este documento foi gerado|documento assinado digitalmente|autenticidade deste documento/;

// ---------------------------------------------------------------- leitura

export async function lerPaginas(pdf, aoProgredir) {
  const paginas = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const tc = await page.getTextContent();
    const { linhas, bruto } = montarLinhas(tc.items);
    paginas.push({ indice: i - 1, linhas, texto: linhas.join('\n'), bruto });
    page.cleanup();
    if (aoProgredir) await aoProgredir(i, pdf.numPages);
  }
  return paginas;
}

function montarLinhas(items) {
  const horizontais = [];
  const partes = [];
  for (const it of items) {
    if (!it.str) continue;
    partes.push(it.str);
    const [a, b] = it.transform;
    if (Math.abs(b) > Math.abs(a) * 0.2) continue;
    horizontais.push({ x: it.transform[4], y: it.transform[5], w: it.width || 0, h: Math.abs(it.transform[3]) || 10, s: it.str });
  }
  horizontais.sort((p, q) => q.y - p.y || p.x - q.x);
  const grupos = [];
  for (const it of horizontais) {
    const g = grupos[grupos.length - 1];
    if (g && Math.abs(g.y - it.y) <= Math.max(2, it.h * 0.35)) g.itens.push(it);
    else grupos.push({ y: it.y, itens: [it] });
  }
  const linhas = grupos
    .map((g) => {
      g.itens.sort((p, q) => p.x - q.x);
      let s = '';
      let fim = null;
      for (const it of g.itens) {
        if (fim !== null && it.x - fim > 1.5 && !s.endsWith(' ') && !it.s.startsWith(' ')) s += ' ';
        s += it.s;
        fim = it.x + it.w;
      }
      return s.replace(/\s+/g, ' ').trim();
    })
    .filter(Boolean);
  return { linhas, bruto: partes.join(' ') };
}

export async function lerMarcadores(pdf) {
  const mapa = new Map();
  let outline = null;
  try {
    outline = await pdf.getOutline();
  } catch {
    return mapa;
  }
  const visitar = async (itens) => {
    for (const it of itens || []) {
      try {
        let dest = it.dest;
        if (typeof dest === 'string') dest = await pdf.getDestination(dest);
        if (Array.isArray(dest) && dest[0]) {
          const idx = typeof dest[0] === 'number' ? dest[0] : await pdf.getPageIndex(dest[0]);
          if (!mapa.has(idx)) mapa.set(idx, (it.title || '').trim());
        }
      } catch {
        /* marcador sem destino */
      }
      await visitar(it.items);
    }
  };
  await visitar(outline);
  return mapa;
}

// ---------------------------------------------------------------- preparo das páginas

export function prepararPaginas(paginas) {
  for (const p of paginas) {
    p.n = norm(p.texto);
    p.nl = p.linhas.map(norm).join('\n');
    p.c = p.n.replace(/[^a-z0-9]/g, '');
    // Alto da página: até 25 linhas ou 700 caracteres (o OCR quebra o cabeçalho em muitas linhas curtas).
    let topo = '';
    for (const l of p.linhas.slice(0, 25)) {
      if (topo.length > 700) break;
      topo += ' ' + l;
    }
    p.topo = norm(topo);
    p.ctopo = p.topo.replace(/[^a-z0-9]/g, '');
    p.carimbo = carimboPje(p);
    p.titulo = tituloDaPagina(p.linhas);
    p.abertura = temAbertura(p);
    p.processos = processosDoTexto(p.texto + ' ' + p.bruto);
    const util = p.linhas.filter((l) => !RE_RODAPE.test(norm(l))).join(' ');
    p.semTexto = norm(util).replace(/[^a-z]/g, '').length < 60;
  }
  return paginas;
}

function carimboPje(p) {
  const fontes = [p.texto, p.bruto, p.bruto.replace(/\s+/g, '')];
  for (const f of fontes) {
    const ms = [...f.matchAll(RE_NUM_PJE)];
    if (ms.length) {
      const m = ms[ms.length - 1];
      return { id: m[1], pag: Number(m[2]) };
    }
  }
  for (const f of fontes) {
    const ms = [...f.matchAll(RE_NUM_DOC)];
    if (ms.length) return { id: ms[ms.length - 1][1], pag: null };
  }
  return null;
}

function linhaDeAbertura(linha) {
  const cl = compactar(linha);
  if (!cl || cl.length > 70) return false;
  // Linha que começa com a palavra; em linha bem curta e palavra longa, admite até 3 caracteres de sujeira do OCR antes ("oiz PUBLICAÇÃO").
  return ABERTURAS_LINHA.some((a) => cl.startsWith(a) || (a.length >= 7 && cl.length <= 40 && cl.slice(0, a.length + 3).includes(a)));
}

export function tituloDaPagina(linhas) {
  for (const l of linhas.slice(0, 20)) if (linhaDeAbertura(l)) return l.replace(/^[\W_]+|[\W_]+$/g, '');
  return '';
}

function temAbertura(p) {
  return p.linhas.slice(0, 20).some(linhaDeAbertura) || ABERTURAS_TOPO.test(p.ctopo) || p.ctopo.slice(0, 60).includes('ejud');
}

export function processosDoTexto(texto) {
  const s = new Set();
  for (const m of texto.matchAll(RE_CNJ)) s.add(m.slice(1, 7).join(''));
  for (const m of texto.matchAll(RE_CNJ_CORRIDO)) if (/^\d{7}\d{2}(19|20)\d{2}8/.test(m[1])) s.add(m[1]);
  return s;
}

export function formatarProcesso(d) {
  if (!d || d.length !== 20) return d || '';
  return `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}.${d[13]}.${d.slice(14, 16)}.${d.slice(16)}`;
}
const processoCurto = (d) => `${d.slice(0, 7)}-${d.slice(7, 9)}.${d.slice(9, 13)}`;

// ---------------------------------------------------------------- nomes

const PARTICULAS = new Set(['de', 'da', 'do', 'dos', 'das', 'e', 'di', 'du']);
const PARA_NOME = new Set(('brasileiro brasileira nacionalidade filho filha advogado advogada cpf rg ci mae pai tipo portador portadora ' +
  'natural solteiro solteira casado casada nascido nascida residente endereco data art artigo alcunha vulgo nome sexo ministerio ' +
  'tendo para pela pelo como incurso incursa documento documentos qualificado qualificada devidamente ja que nos autos menor ' +
  'conforme representado representada assistido assistida acima abaixo neste nesta deste desta seu sua os as ao aos foi ' +
  'vistos etc o a acao processo autos classe assunto por pelos pelas em no na com sem procedimento certidao certifico ' +
  'sentenca mandado decisao despacho termo auto oficio intimacao cpf rg filiacao').split(' '));

function tokensNome(nome) {
  return norm(nome).replace(/[^a-z ]/g, ' ').split(' ').filter((w) => w.length >= 2 && !PARTICULAS.has(w));
}

function levenshtein(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let menor = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (cur[j] < menor) menor = cur[j];
    }
    if (menor > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

function parecido(a, b) {
  if (a === b) return true;
  const max = a.length >= 8 ? 2 : a.length >= 4 ? 1 : 0;
  return max > 0 && levenshtein(a, b, max) <= max;
}

export function semelhancaNomes(a, b) {
  const ta = tokensNome(a);
  const tb = tokensNome(b);
  if (!ta.length || !tb.length) return 0;
  const [curto, longo] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  const usados = new Set();
  let ok = 0;
  for (const w of curto) {
    const k = longo.findIndex((x, i) => !usados.has(i) && parecido(w, x));
    if (k >= 0) {
      usados.add(k);
      ok++;
    }
  }
  return ok / longo.length;
}

// O nome do réu aparece neste texto? (tolerante a OCR: "jo4o", "antopixo")
export function nomePresente(textoNorm, nome) {
  const tk = tokensNome(nome).filter((w) => w.length >= 3);
  if (tk.length < 2) return false;
  const palavras = new Set(textoNorm.match(/[a-z]{3,}/g) || []);
  let ok = 0;
  for (const w of tk) {
    if (palavras.has(w)) ok++;
    else for (const p of palavras) if (parecido(w, p)) { ok++; break; }
  }
  return ok >= 2 && ok / tk.length >= 0.6;
}

const ROTULOS_PESSOA = ['reu', 're', 'reus', 'acusad[oa]s?', 'denunciad[oa]s?', 'requerid[oa]', 'condenad[oa]', 'executad[oa]', 'conduzid[oa]',
  'afiancad[oa]', 'indiciad[oa]s?', 'autuad[oa]', 'interrogad[oa]', 'sentenciad[oa]', 'apenad[oa]', 'custodiad[oa]', 'preso', 'presa'];
const FRASES_PESSOA = ['faz saber a', 'em face de', 'intimei o\\s?\\(?a?\\)?\\s?(?:sr|sra|senhor|senhora)\\.?', 'intimei a\\s?(?:sr|sra|senhora)\\.?',
  'auto de qualificacao e interrogatorio(?: de)?', 'interrogatorio d[oa]'];

function regexNomes(incluirNome) {
  const rot = incluirNome ? [...ROTULOS_PESSOA, 'nome(?! d[ao] (?:mae|pai|genitor))(?! social)'] : ROTULOS_PESSOA;
  return new RegExp(`(?:\\b(?:${rot.join('|')})(?:\\(s\\))?\\s*:\\s*|\\b(?:${FRASES_PESSOA.join('|')})\\s*:?\\s*)((?:[a-z]{2,}[ ]){0,8}[a-z]{2,})`, 'g');
}

export function nomesRotulados(textoNorm, incluirNome = false) {
  const out = [];
  for (const m of textoNorm.matchAll(regexNomes(incluirNome))) {
    const ws = [];
    for (const w of m[1].split(' ')) {
      if (PARA_NOME.has(w)) break;
      ws.push(w);
      if (ws.length >= 7) break;
    }
    while (ws.length && PARTICULAS.has(ws[ws.length - 1])) ws.pop();
    const fortes = ws.filter((w) => !PARTICULAS.has(w) && w.length >= 3);
    if (fortes.length >= 2) out.push(ws.join(' '));
  }
  return out;
}

function nomeBonito(nome, paginas) {
  const alvo = tokensNome(nome);
  const re = /(?:[A-ZÀ-Ý][a-zà-ÿ]+(?:\s+(?:de|da|do|dos|das|e)\b)?\s*){2,8}/g;
  const particulasMinusculas = (x) => x.split(/\s+/).map((w) => (PARTICULAS.has(w.toLowerCase()) ? w.toLowerCase() : w)).join(' ');
  // Prefere a grafia com acentos ("João"), que o OCR em maiúsculas costuma perder.
  let melhor = null;
  for (const p of paginas) {
    for (const m of p.texto.matchAll(re)) {
      const cand = m[0].trim();
      if (tokensNome(cand).length !== alvo.length || semelhancaNomes(cand, nome) < 0.99) continue;
      const pontos = (/[à-ÿ]/.test(cand) ? 2 : 0) + (/\s(de|da|do|dos|das|e)\s/.test(cand) ? 1 : 0);
      if (!melhor || pontos > melhor.pontos) melhor = { cand, pontos };
    }
  }
  if (melhor) return particulasMinusculas(melhor.cand);
  return norm(nome).split(' ').map((w) => (PARTICULAS.has(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ');
}

// ---------------------------------------------------------------- identidade do processo

export function identificar(paginas, nomeArquivo = '') {
  const cont = new Map();
  for (const p of paginas) for (const n of p.processos) cont.set(n, (cont.get(n) || 0) + 1);
  const arq = (nomeArquivo || '').replace(/[^\d]/g, ' ');
  const doArquivo = (nomeArquivo || '').match(/(\d{7})\D?(\d{2})\D?(\d{4})/);
  for (const [n, k] of cont) {
    if (arq.includes(n)) cont.set(n, k + 1000);
    else if (doArquivo && n.startsWith(doArquivo[1] + doArquivo[2] + doArquivo[3])) cont.set(n, k + 500);
  }
  const processos = [...cont.entries()].sort((a, b) => b[1] - a[1]).map(([n]) => n);

  const grupos = [];
  for (const p of paginas) {
    for (const nome of nomesRotulados(p.nl, /guiaderecolhimento|identificacaodocondenado/.test(p.ctopo))) {
      const g = grupos.find((x) => semelhancaNomes(x.nome, nome) >= 0.6);
      if (g) {
        g.contagem++;
        g.variantes.set(nome, (g.variantes.get(nome) || 0) + 1);
      } else grupos.push({ nome, contagem: 1, variantes: new Map([[nome, 1]]) });
    }
  }
  for (const g of grupos) {
    // Variante mais frequente; empate: a mais longa.
    g.nome = [...g.variantes.entries()].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)[0][0];
    g.exibir = nomeBonito(g.nome, paginas);
  }
  grupos.sort((a, b) => b.contagem - a.contagem);
  return {
    processo: processos[0] || '',
    outrosProcessos: processos.slice(1),
    reus: grupos.slice(0, 8).map((g) => ({ nome: g.exibir, contagem: g.contagem })),
    classe: paginas.slice(0, 60).some((p) => /acao penal/.test(p.n)) ? 'Ação Penal' : '',
  };
}

// ---------------------------------------------------------------- separação

export function montarUnidades(paginas, marcadores) {
  const comCarimbo = paginas.filter((p) => p.carimbo).length;
  let docs = [];
  let metodo;
  if (comCarimbo > 0 && comCarimbo >= paginas.length * 0.3) {
    metodo = 'pje';
    let atual = null;
    for (const p of paginas) {
      const c = p.carimbo;
      if (c) {
        const novo = !atual || atual.id !== c.id || (c.pag !== null && atual.ultimaPag !== null && c.pag <= atual.ultimaPag);
        if (novo) {
          atual = { id: c.id, paginas: [], fonte: 'pje', ultimaPag: null };
          docs.push(atual);
        }
        atual.paginas.push(p.indice);
        atual.ultimaPag = c.pag;
      } else if (atual) atual.paginas.push(p.indice);
      else {
        if (!docs.length) docs.push({ id: null, paginas: [], fonte: 'capa', rotuloFixo: 'Capa e índice do PDF' });
        docs[0].paginas.push(p.indice);
      }
    }
    const indice = lerIndice(paginas, docs);
    for (const d of docs) if (d.id && indice.has(d.id)) Object.assign(d, indice.get(d.id));
  } else if (marcadores.size >= 3) {
    metodo = 'marcadores';
    const inicios = [...marcadores.keys()].sort((a, b) => a - b);
    if (inicios[0] !== 0) inicios.unshift(0);
    inicios.forEach((ini, k) => {
      const fim = k + 1 < inicios.length ? inicios[k + 1] : paginas.length;
      docs.push({ id: null, paginas: range(ini, fim), fonte: 'marcador', marcador: marcadores.get(ini) || '' });
    });
  } else {
    metodo = 'digitalizado';
    docs = [{ id: null, paginas: range(0, paginas.length), fonte: 'bloco', bloco: true }];
  }

  const unidades = [];
  for (const d of docs) {
    d.indice = d.indice || '';
    d.marcador = d.marcador || '';
    if (d.fonte === 'capa') {
      unidades.push(d);
      continue;
    }
    const rot = norm(d.indice + ' ' + d.marcador);
    const dividir = d.bloco || (d.paginas.length >= 2 && RE_BLOCO.test(rot)) || (d.paginas.length >= 3 && !melhorTipo(dadosDe(d, paginas)));
    if (dividir) unidades.push(...segmentar(d, paginas));
    else unidades.push(d);
  }
  const vistos = new Map();
  unidades.forEach((u, k) => {
    const base = u.id || `p${u.paginas[0] + 1}`;
    const n = (vistos.get(base) || 0) + 1;
    vistos.set(base, n);
    u.chave = n > 1 ? `${base}-${n}` : base;
    u.ordem = k;
  });
  return { unidades, metodo };
}

function range(a, b) {
  const r = [];
  for (let i = a; i < b; i++) r.push(i);
  return r;
}

// Divide um bloco de páginas (autos digitalizados, inquérito) em documentos:
// começa documento novo onde a página tem abertura ("SENTENÇA", "CERTIDÃO", "NOTA DE CULPA"…)
// ou onde o texto é, sem dúvida, de outra peça.
function segmentar(d, paginas) {
  const out = [];
  let atual = null;
  let secaoAtual = null;
  for (const i of d.paginas) {
    const p = paginas[i];
    let novo = !atual || p.abertura;
    if (!novo) {
      const sozinha = melhorTipo(dadosDe({ paginas: [i] }, paginas));
      if (sozinha && sozinha.pontos >= 11 && sozinha.tipo.secao !== secaoAtual) novo = true;
    }
    if (novo) {
      atual = { id: d.id, paginas: [], fonte: d.fonte === 'pje' ? 'trecho' : 'pagina', pai: d.indice || d.marcador || '', indice: '', marcador: '' };
      if (!out.length) Object.assign(atual, { indice: d.indice, marcador: d.marcador });
      out.push(atual);
      atual.paginas.push(i);
      const m = melhorTipo(dadosDe(atual, paginas));
      secaoAtual = m ? m.tipo.secao : null;
    } else atual.paginas.push(i);
  }
  return out;
}

function lerIndice(paginas, docs) {
  const mapa = new Map();
  const ids = new Set(docs.filter((d) => d.id).map((d) => d.id));
  for (const p of paginas.filter((x) => !x.carimbo)) {
    for (const linha of p.linhas) {
      const m = linha.match(/\b(\d{6,12})\b/);
      if (!m || !ids.has(m[1]) || mapa.has(m[1])) continue;
      const data = (linha.match(RE_DATA) || [])[0] || '';
      let rot = linha.replace(m[1], ' ').replace(/\b\d{2}\/\d{2}\/\d{4}(\s+\d{2}:\d{2}(:\d{2})?)?/g, ' ').replace(/\s+/g, ' ').trim();
      rot = rot.replace(/^[\s|;:,.\-–]+|[\s|;:,.\-–]+$/g, '');
      const pal = rot.split(' ');
      for (let k = 1; k < pal.length; k++) {
        const a = pal.slice(0, k).join(' ');
        if (norm(a) === norm(pal.slice(k).join(' '))) {
          rot = a;
          break;
        }
      }
      if (rot) mapa.set(m[1], { indice: rot, data });
    }
  }
  return mapa;
}

// ---------------------------------------------------------------- classificação

function dadosDe(u, paginas) {
  const p0 = paginas[u.paginas[0]];
  const p1 = u.paginas[1] !== undefined ? paginas[u.paginas[1]] : null;
  const txt = (p0.n + ' ' + (p1 ? p1.n : '')).slice(0, 9000);
  return {
    rot: norm([u.indice, u.marcador].filter(Boolean).join(' | ')),
    titulo: norm(p0.titulo),
    topo: p0.topo,
    ctopo: p0.ctopo,
    txt,
    ctxt: txt.replace(/[^a-z0-9]/g, ''),
    ini: txt.slice(0, 900),
    outroProcesso: !!u.outroProcesso,
  };
}

function melhorTipo(dados) {
  let melhor = null;
  for (const tipo of TIPOS) {
    const pontos = tipo.testar(dados);
    if (pontos >= PONTUACAO_MINIMA && (!melhor || pontos > melhor.pontos)) melhor = { tipo, pontos };
  }
  return melhor;
}

/**
 * Classifica as unidades e confere a identidade (processo e réu).
 * @returns as unidades, com: tipo, secao, pontos, confianca, descartado (motivo) e extras (páginas com mais de uma peça)
 */
export function analisar(paginas, unidades, { modo, processo, reu }) {
  const alvo = (processo || '').replace(/\D/g, '');
  const tiposPorChave = new Map(TIPOS.map((t) => [t.chave, t]));
  const secoesValidas = new Set(secoesDoModo(modo).map((s) => s.chave));
  const saida = [];

  for (const u of unidades) {
    delete u.tipo; delete u.secao; delete u.descartado; delete u.pontos; delete u.confianca; delete u.aviso;
    if (u.fonte === 'capa') {
      saida.push(u);
      continue;
    }
    const textoTodo = u.paginas.map((i) => paginas[i].n).join(' ');
    const textoLinhas = u.paginas.map((i) => paginas[i].nl).join('\n');
    const procs = new Set();
    u.paginas.forEach((i) => paginas[i].processos.forEach((n) => procs.add(n)));
    u.processos = [...procs];
    u.outroProcesso = alvo.length === 20 && procs.size > 0 && !procs.has(alvo) ? u.processos : null;

    const m = melhorTipo(dadosDe(u, paginas));
    if (m) {
      u.tipo = m.tipo.chave;
      u.secao = m.tipo.secao;
      u.pontos = m.pontos;
      u.confianca = m.pontos >= PONTUACAO_SEGURA ? 'alta' : 'baixa';
    }

    // Identidade.
    if (u.tipo) {
      const t = tiposPorChave.get(u.tipo);
      const incluirNome = ['guia', 'tse', 'calculo', 'ant_ficha', 'ant_bnmp', 'ant_certidao'].includes(u.tipo);
      const presente = reu ? nomePresente(textoTodo, reu) : false;
      const outros = reu ? nomesRotulados(textoLinhas, incluirNome).filter((n) => semelhancaNomes(n, reu) < 0.5) : [];
      u.reuPresente = presente;
      if (t.identidade !== 'pessoa' && u.outroProcesso) {
        u.descartado = `é de outro processo (${u.outroProcesso.map(formatarProcesso).join(', ')})`;
      } else if (outros.length && !presente) {
        u.descartado = `é de outra pessoa (${nomeBonito(outros[0], [])})`;
      } else if (u.tipo === 'guia') {
        const provisoria = /provisori/.test(paginas[u.paginas[0]].ctopo + paginas[u.paginas[0]].c.slice(0, 600));
        if (modo === 'definitiva' && provisoria) u.descartado = 'é guia provisória (o tipo escolhido é definitiva)';
        else if (modo === 'provisoria' && /definitiva/.test(paginas[u.paginas[0]].ctopo)) u.descartado = 'é guia definitiva (o tipo escolhido é provisória)';
        else if (!procs.has(alvo) && reu && !presente) u.descartado = 'não confirma o processo nem o réu';
        else if (reu && !presente) u.descartado = 'a guia não traz o nome do réu escolhido';
      }
    }
    // Sem nome de ninguém no documento (ou OCR ilegível): fica, mas para conferir.
    if (u.tipo && reu && !u.descartado && !u.reuPresente && ['estrita', 'pessoa'].includes(tiposPorChave.get(u.tipo).identidade)) {
      u.confianca = 'baixa';
      u.semNome = true;
    }
    if (u.secao && !secoesValidas.has(u.secao)) u.secao = 'outras';
    saida.push(u);

    // Página que, além do seu documento, traz a certidão de trânsito (ex.: carimbo
    // no pé da certidão do oficial).
    if (u.tipo !== 'transito' && !['sentenca', 'acordao', 'denuncia', 'guia'].includes(u.tipo) && !(u.tipo || '').startsWith('ant_') && secoesValidas.has('transito')) {
      for (const i of u.paginas) {
        const p = paginas[i];
        if (!/cert\w{0,3}d[aã]?o/.test(p.c)) continue;
        const claro = RE_TRANSITO_CLARO.test(p.n);
        if (!claro && !RE_TRANSITO_OCR.test(p.c)) continue;
        const extra = {
          chave: `${u.chave}~t${i + 1}`, id: u.id, paginas: [i], fonte: 'extra', indice: '', marcador: '',
          tipo: 'transito', secao: 'transito', pontos: claro ? 12 : 9, confianca: claro ? 'alta' : 'baixa', carimbo: !claro,
          processos: [...p.processos], ordem: u.ordem + 0.5, pai: rotuloUnidade(u),
        };
        if (u.descartado) extra.descartado = u.descartado;
        saida.push(extra);
      }
    } else if (u.tipo === 'transito') {
      u.carimbo = !u.paginas.some((i) => RE_TRANSITO_CLARO.test(paginas[i].n));
    }
  }

  // Páginas sem tipo que continuam um mandado (capa, juntada) ficam com o mandado anterior.
  let anterior = null;
  for (const u of saida) {
    if (u.fonte === 'capa' || u.fonte === 'extra') continue;
    if (!u.tipo && anterior && ['intimacao', 'calculo'].includes(anterior.secao) && !anterior.descartado) {
      const d = dadosDe(u, paginas);
      if (/capadomandado|centraldemandados|mandado/.test(d.ctopo + d.ctxt.slice(0, 600)) && !u.outroProcesso) {
        Object.assign(u, { tipo: anterior.tipo, secao: anterior.secao, pontos: 6, confianca: 'baixa' });
      }
    }
    if (u.tipo) anterior = u;
  }
  return saida;
}

export function rotuloUnidade(u) {
  if (u.rotuloFixo) return u.rotuloFixo;
  if (u.indice) return u.indice;
  const t = TIPOS.find((x) => x.chave === u.tipo);
  if (u.fonte === 'extra') return `Certidão de trânsito ${u.carimbo ? '(carimbo) ' : ''}na página de: ${u.pai}`;
  if (t) return t.nome[0].toUpperCase() + t.nome.slice(1);
  return u.marcador || (u.titulo ? u.titulo : 'Documento sem classificação');
}

// ---------------------------------------------------------------- conferência

export function montarChecklist(unidades, atribuicao, paginas, modo) {
  const secoes = secoesDoModo(modo);
  const lista = secoes.map((s) => {
    const docs = unidades.filter((u) => atribuicao.get(u.chave) === s.chave).sort((a, b) => a.paginas[0] - b.paginas[0] || a.ordem - b.ordem);
    const info = infoSecao(s.chave, docs, unidades, paginas);
    return { secao: s, exige: s.exige[modo], docs, info, titulo: tituloSecao(s.chave, info, modo), norma: NORMA[s.chave] || '' };
  });
  const porChave = new Map(lista.map((l) => [l.secao.chave, l]));
  for (const l of lista) {
    const precisa = l.secao.precisa;
    const temDocs = precisa ? l.docs.some((d) => d.tipo === precisa) : l.docs.length > 0;
    if (temDocs) l.situacao = 'ok';
    else if (l.secao.supridoPor && porChave.get(l.secao.supridoPor)?.docs.length) l.situacao = 'contido';
    else if (l.secao.chave === 'outras') l.situacao = 'vazio';
    else l.situacao = l.exige === 'obrigatorio' ? 'falta' : 'se_houver';
    l.nomeFalta = NOME_FALTA[l.secao.chave] || l.titulo;
  }
  // Alertas finos.
  const avisos = [];
  const apf = porChave.get('apf');
  if (apf && apf.docs.length && !apf.info.tipos.has('interrog_policial')) avisos.push('Interrogatório policial não localizado no flagrante/inquérito.');
  const tr = porChave.get('transito');
  if (tr && tr.docs.length && tr.info.carimbo) avisos.push(`Trânsito em julgado comprovado por carimbo lido com dificuldade (OCR). Confira a página${tr.info.dataTransito ? ` e a data (${tr.info.dataTransito})` : ''}.`);
  if (modo === 'provisoria' && unidades.some((u) => u.tipo === 'transito' && !u.descartado)) {
    avisos.push('Há certidão de trânsito em julgado neste PDF: confira se não é caso de guia definitiva.');
  }
  return { lista, avisos };
}

function infoSecao(chave, docs, unidades, paginas) {
  const info = { tipos: new Set(docs.map((d) => d.tipo).filter(Boolean)), carimbo: false, dataTransito: '', datasAudiencia: [], outrosProcessos: [] };
  if (chave === 'transito') {
    info.carimbo = docs.length > 0 && docs.every((d) => d.carimbo);
    info.dataTransito = dataDoTransito(docs, unidades, paginas);
  }
  if (chave === 'aij') {
    for (const d of docs) {
      const m = (paginas[d.paginas[0]].topo + ' ' + paginas[d.paginas[0]].n.slice(0, 600)).match(RE_DATA);
      if (m && !info.datasAudiencia.includes(m[0])) info.datasAudiencia.push(m[0]);
    }
  }
  if (chave === 'antecedentes') {
    const s = new Set();
    for (const d of docs.filter((x) => x.tipo === 'ant_processo')) for (const n of d.processos || []) s.add(processoCurto(n));
    info.outrosProcessos = [...s];
  }
  return info;
}

// Data do trânsito: maior data entre defesa e MP na guia; senão, a data escrita na certidão.
function dataDoTransito(docs, unidades, paginas) {
  const datas = [];
  for (const u of unidades.filter((x) => x.tipo === 'guia' && !x.descartado)) {
    const txt = u.paginas.map((i) => paginas[i].n).join(' ');
    for (const m of txt.matchAll(/transito em julgado para (?:a |o )?(?:defesa|ministerio publico|acusacao|mp)\s*:?\s*(\d{2}\/\d{2}\/\d{4})/g)) datas.push(m[1]);
  }
  if (!datas.length) {
    for (const d of docs) {
      for (const i of d.paginas) {
        for (const m of paginas[i].n.matchAll(/julgado\s+(?:em|no dia|na data de)\s+(\d{1,2}\/\d{1,2}\/\d{4})/g)) datas.push(m[1]);
      }
    }
  }
  if (!datas.length) return '';
  const chave = (s) => {
    const [d, m, a] = s.split('/').map(Number);
    return a * 10000 + m * 100 + d;
  };
  return datas.sort((a, b) => chave(b) - chave(a))[0].split('/').map((x, k) => (k < 2 ? x.padStart(2, '0') : x)).join('/');
}

// ---------------------------------------------------------------- utilidades

export function faixas(indices) {
  const ord = [...new Set(indices)].sort((a, b) => a - b);
  const out = [];
  for (const i of ord) {
    const ult = out[out.length - 1];
    if (ult && i === ult[1] + 1) ult[1] = i;
    else out.push([i, i]);
  }
  return out.map(([a, b]) => (a === b ? `${a + 1}` : `${a + 1}–${b + 1}`)).join(', ');
}

export function lerFaixas(texto, total) {
  const indices = [];
  for (const parte of (texto || '').split(/[,;\s]+/).filter(Boolean)) {
    const m = parte.match(/^(\d+)(?:[-–](\d+))?$/);
    if (!m) throw new Error(`Páginas inválidas: "${parte}"`);
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b > total || b < a) throw new Error(`Páginas fora do PDF: "${parte}" (o PDF tem ${total} páginas)`);
    for (let i = a; i <= b; i++) indices.push(i - 1);
  }
  return indices;
}

export { SECOES, TIPOS };
