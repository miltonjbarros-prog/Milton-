// Leitura do PDF do processo, separação dos documentos e classificação.
// Não usa IA: só o texto das páginas, o carimbo do PJe, o índice e regras fixas.

import { ITENS, OUTRAS, RE_BLOCO, PONTUACAO_MINIMA, PONTUACAO_SEGURA, itensDoModo } from './regras.js';

export function norm(s) {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

// Carimbo que o PJe põe em toda página: "Num. 12345678 - Pág. 1".
const RE_NUM_PJE = /Num\.?\s*(\d{6,12})\s*[-–]\s*P[áa]g\.?\s*(\d{1,5})/gi;
// Variante antiga: "Número do documento: 2401101422...".
const RE_NUM_DOC = /N[úu]mero do documento:?\s*(\d{12,40})/gi;
const RE_RODAPE = /assinado eletronicamente|numero do documento|num\.? ?\d{6,} ?- ?pag|https?:\/\/|consultadocumento|este documento foi gerado|documento assinado digitalmente/;
const RE_PROCESSO = /\b\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}\b/;
const RE_DATA = /\b\d{2}\/\d{2}\/\d{4}(\s+\d{2}:\d{2}(:\d{2})?)?\b/g;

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
    if (Math.abs(b) > Math.abs(a) * 0.2) continue; // texto girado (margem)
    horizontais.push({
      x: it.transform[4],
      y: it.transform[5],
      w: it.width || 0,
      h: Math.abs(it.transform[3]) || 10,
      s: it.str,
    });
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

// Marcadores (bookmarks) do PDF: índice da página -> título.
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
        /* marcador sem destino válido */
      }
      await visitar(it.items);
    }
  };
  await visitar(outline);
  return mapa;
}

// ---------------------------------------------------------------- carimbo e títulos

export function carimbo(p) {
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

const RE_CABECALHO = /^(poder judiciario|tribunal de justica|estado d[oe]|republica federativa|comarca|juizo|vara\b|.*\bvara (unica|criminal|civel)|processo( judicial eletronico)?\s*(n|:)|pje\b|classe\s*:|assunto\s*:|autor\s*:|reu\s*:|requerente|requerido|polo (ativo|passivo)|orgao julgador|endereco|rua |av(enida)?\.? |telefone|e-?mail|cep\b|\d{7}-\d{2}\.)/;
const RE_TIPO = /^[\W_]*(sentenca|denuncia|certidao|mandado|termo\b|auto\b|alvara|decisao|despacho|acordao|oficio|ata\b|nota de culpa|procuracao|substabelecimento|guia\b|calculo|interrogatorio|boletim|folha de antecedentes|relatorio|portaria|requisicao|carta\b|edital|ato ordinatorio|atestado|comunicacao|aviso de recebimento|apelacao|razoes|contrarrazoes|alegacoes|resposta a acusacao|habeas|laudo|exame|recibo|consulta|extrato|informacao|declaracao|depoimento|qualificacao|identificacao|ficha|parecer|promocao|requerimento|peticao|ementa)/;

function maiusculo(s) {
  const letras = s.replace(/[^A-Za-zÀ-ÿ]/g, '');
  if (letras.length < 4) return false;
  const maius = letras.replace(/[^A-ZÀ-Þ]/g, '').length;
  return maius / letras.length >= 0.7;
}

// Título que aparece no alto da página ("SENTENÇA", "CERTIDÃO" etc.).
export function tituloDaPagina(linhas) {
  let corpo = 0;
  for (const original of linhas.slice(0, 18)) {
    const n = norm(original);
    if (!n || RE_CABECALHO.test(n)) continue;
    if (n.length <= 100 && RE_TIPO.test(n) && (maiusculo(original) || /^[\W_]*\w+[\W_]*$/.test(n))) {
      return original.replace(/^[\s\-–—_*]+|[\s\-–—_*:]+$/g, '');
    }
    if (n.length > 60) corpo++;
    if (corpo >= 3) break;
  }
  return '';
}

// ---------------------------------------------------------------- separação

export function montarDocumentos(paginas, marcadores) {
  paginas.forEach((p) => {
    p.carimbo = carimbo(p);
    p.titulo = tituloDaPagina(p.linhas);
    // Página digitalizada: só sobra o rodapé de assinatura que o PJe escreve.
    const util = p.linhas.filter((l) => !RE_RODAPE.test(norm(l))).join(' ');
    p.semTexto = norm(util).length < 40;
  });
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
      } else if (atual) {
        atual.paginas.push(p.indice);
      } else {
        if (!docs.length) docs.push({ id: null, paginas: [], fonte: 'capa', rotuloFixo: 'Capa e índice do PDF' });
        docs[0].paginas.push(p.indice);
      }
    }
  } else if (marcadores.size) {
    metodo = 'marcadores';
    const inicios = [...marcadores.keys()].sort((a, b) => a - b);
    if (inicios[0] !== 0) inicios.unshift(0);
    inicios.forEach((ini, k) => {
      const fim = k + 1 < inicios.length ? inicios[k + 1] : paginas.length;
      docs.push({ id: null, paginas: range(ini, fim), fonte: 'marcador' });
    });
  } else {
    metodo = 'titulos';
    let atual = null;
    for (const p of paginas) {
      if (!atual || p.titulo) {
        atual = { id: null, paginas: [], fonte: 'titulo' };
        docs.push(atual);
      }
      atual.paginas.push(p.indice);
    }
  }

  // Nome de cada documento: índice do PJe, marcador e título da 1ª página.
  const indice = lerIndice(paginas, docs);
  const vistos = new Map();
  docs.forEach((d, k) => {
    const n = (vistos.get(d.id) || 0) + 1;
    vistos.set(d.id, n);
    d.chave = d.id ? (n > 1 ? `${d.id}-${n}` : d.id) : `doc${k + 1}`;
    const primeira = paginas[d.paginas[0]];
    const doIndice = d.id ? indice.get(d.id) : null;
    d.indice = doIndice ? doIndice.rot : '';
    d.data = doIndice ? doIndice.data : '';
    d.marcador = marcadores.get(d.paginas[0]) || '';
    d.titulo = primeira.titulo;
    completarTextos(d, paginas);
  });

  return { docs, metodo, paginasSemTexto: paginas.filter((p) => p.semTexto).map((p) => p.indice) };
}

function range(a, b) {
  const r = [];
  for (let i = a; i < b; i++) r.push(i);
  return r;
}

function completarTextos(d, paginas) {
  const p0 = paginas[d.paginas[0]];
  const p1 = d.paginas[1] !== undefined ? paginas[d.paginas[1]] : null;
  d.textoIni = norm(p0.texto).slice(0, 1500);
  d.textoTxt = norm(p0.texto + ' ' + (p1 ? p1.texto : '')).slice(0, 6000);
}

// O PDF do PJe traz, antes dos documentos, uma tabela com "Id. / Data / Documento / Tipo".
function lerIndice(paginas, docs) {
  const mapa = new Map();
  const ids = new Set(docs.filter((d) => d.id).map((d) => d.id));
  if (!ids.size) return mapa;
  const candidatas = paginas.filter((p) => !p.carimbo);
  for (const p of candidatas) {
    for (const linha of p.linhas) {
      const m = linha.match(/\b(\d{6,12})\b/);
      if (!m || !ids.has(m[1]) || mapa.has(m[1])) continue;
      const data = (linha.match(RE_DATA) || [])[0] || '';
      let rot = linha.replace(m[1], ' ').replace(RE_DATA, ' ').replace(/\s+/g, ' ').trim();
      rot = rot.replace(/^[\s|;:,.\-–]+|[\s|;:,.\-–]+$/g, '');
      // "Sentença Sentença" (documento e tipo iguais) vira "Sentença".
      const pal = rot.split(' ');
      for (let k = 1; k < pal.length; k++) {
        const a = pal.slice(0, k).join(' ');
        if (norm(a) === norm(pal.slice(k).join(' '))) {
          rot = a;
          break;
        }
      }
      if (rot) mapa.set(m[1], { rot, data: data.slice(0, 10) });
    }
  }
  return mapa;
}

// Documentos que juntam várias peças (inquérito, flagrante, autos digitalizados)
// são divididos onde uma página começa com título próprio.
export function dividirBlocos(docs, paginas, modo) {
  const saida = [];
  for (const d of docs) {
    const rot = norm([d.indice, d.marcador, d.titulo].join(' '));
    const bloco = d.fonte !== 'capa' && d.paginas.length >= 2 && (RE_BLOCO.test(rot) || (!melhorItem(d, modo) && d.paginas.length >= 3));
    if (!bloco) {
      saida.push(d);
      continue;
    }
    const cortes = d.paginas.filter((i, k) => k > 0 && paginas[i].titulo);
    if (!cortes.length) {
      saida.push(d);
      continue;
    }
    let atual = null;
    let n = 0;
    d.paginas.forEach((i, k) => {
      if (k === 0 || paginas[i].titulo) {
        n++;
        atual = {
          id: d.id,
          chave: `${d.chave}.${n}`,
          paginas: [],
          fonte: 'trecho',
          pai: rotuloDoc(d),
          indice: k === 0 ? d.indice : '',
          data: d.data,
          marcador: k === 0 ? d.marcador : '',
          titulo: paginas[i].titulo,
        };
        saida.push(atual);
      }
      atual.paginas.push(i);
    });
    saida.filter((s) => s.chave.startsWith(d.chave + '.')).forEach((s) => completarTextos(s, paginas));
  }
  return saida;
}

export function rotuloDoc(d) {
  if (d.rotuloFixo) return d.rotuloFixo;
  const base = d.indice || d.marcador || d.titulo || 'Documento sem título';
  if (d.fonte === 'trecho') return `${d.titulo || base} (trecho de: ${d.pai})`;
  return base;
}

// ---------------------------------------------------------------- classificação

function dadosParaRegras(d) {
  const rot = norm([d.indice, d.marcador, d.titulo].filter(Boolean).join(' | '));
  return { rot, ti: norm(d.titulo), ini: d.textoIni || '', txt: d.textoTxt || '' };
}

export function pontuar(d, modo) {
  if (d.fonte === 'capa') return [];
  const dados = dadosParaRegras(d);
  return itensDoModo(modo)
    .map((it) => ({ chave: it.chave, pontos: it.avaliar(dados) }))
    .filter((x) => x.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos);
}

export function melhorItem(d, modo) {
  const p = pontuar(d, modo);
  return p.length && p[0].pontos >= PONTUACAO_MINIMA ? p[0] : null;
}

export function classificarTodos(docs, modo) {
  for (const d of docs) {
    d.pontuacao = pontuar(d, modo);
    const m = d.pontuacao[0];
    d.sugestao = m && m.pontos >= PONTUACAO_MINIMA ? m.chave : '';
    d.confianca = m ? (m.pontos >= PONTUACAO_SEGURA ? 'alta' : 'baixa') : '';
  }
}

// Monta a lista de conferência: cada peça, os documentos atribuídos e o que falta.
export function montarChecklist(docs, atribuicao, modo) {
  const itens = [...itensDoModo(modo), OUTRAS];
  const lista = itens.map((it) => ({
    item: it,
    exige: it.exige[modo],
    docs: docs.filter((d) => atribuicao.get(d.chave) === it.chave),
    contidoEm: null,
  }));
  const porChave = new Map(lista.map((l) => [l.item.chave, l]));
  for (const l of lista) {
    if (l.docs.length || l.item.chave === 'outras') continue;
    // Já está dentro de documento atribuído a outra peça? ("Auto de qualificação e interrogatório")
    const dono = docs.find((d) => {
      const a = atribuicao.get(d.chave);
      return a && a !== l.item.chave && d.pontuacao.some((p) => p.chave === l.item.chave && p.pontos >= PONTUACAO_SEGURA);
    });
    if (dono) l.contidoEm = dono;
    else if (l.item.satisfeitoPor) {
      const outro = l.item.satisfeitoPor.map((c) => porChave.get(c)).find((x) => x && x.docs.length);
      if (outro) l.supridoPor = outro.item;
    }
  }
  for (const l of lista) {
    if (l.docs.length) l.situacao = 'ok';
    else if (l.contidoEm || l.supridoPor) l.situacao = 'contido';
    else if (l.item.chave === 'outras') l.situacao = 'vazio';
    else l.situacao = l.exige === 'obrigatorio' ? 'falta' : 'se_houver';
  }
  return lista;
}

export function numeroDoProcesso(paginas) {
  for (const p of paginas.slice(0, 15)) {
    const m = p.texto.match(RE_PROCESSO);
    if (m) return m[0];
  }
  return '';
}

export function nomeDoReu(paginas) {
  const re = /(?:^|\n)\s*(?:[Rr][ÉEée][Uu]|[Aa]cusad[oa]|ACUSAD[OA]|[Dd]enunciad[oa]|DENUNCIAD[OA]|[Ee]xecutad[oa]|EXECUTAD[OA]|[Pp]olo passivo|POLO PASSIVO)\s*(?:\(s\))?\s*[:\-–]\s*([A-ZÀ-Ý][A-ZÀ-Ý .'-]{4,80})/;
  for (const p of paginas.slice(0, 40)) {
    const m = p.texto.match(re);
    if (m) return m[1].replace(/\s+(CPF|RG|ADVOGAD|REPRESENTANTE).*$/, '').trim();
  }
  return '';
}

export function faixas(indices) {
  const ord = [...indices].sort((a, b) => a - b);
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

export { ITENS, OUTRAS };
