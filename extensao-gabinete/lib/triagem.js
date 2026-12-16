// Triagem local (sem IA, sem gastar tokens): ato, responsável, modelo sugerido e ordem.

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const contem = (alvo, termos) => termos.some((t) => t && norm(alvo).includes(norm(t)));

export function diasDe(item) {
  if (item.desde) {
    const d = new Date(item.desde + 'T00:00:00');
    if (!isNaN(d)) return Math.max(0, Math.round((Date.now() - d.getTime()) / 864e5));
  }
  return Number(item.dias) || 0;
}

export function atoDe(item, config) {
  const fonte = `${item.tarefa} ${item.etiquetas?.join(' ')}`;
  for (const r of config.atos || []) if (contem(fonte, [r.termo])) return r.ato;
  return 'Outros';
}

function campoDe(item, campo) {
  if (campo === 'etiquetas') return (item.etiquetas || []).join(' | ');
  if (campo === 'texto') return `${item.texto} ${item.assunto} ${item.classe} ${item.tarefa}`;
  return item[campo] || '';
}

/** Distribui um lote. Mantém o responsável de quem já estava no mapa. */
export function distribuir(itens, config, mapaAtual = {}) {
  const ausentes = new Set((config.ausentes || []).map(norm));
  const equipe = (config.equipe || []).filter((p) => !ausentes.has(norm(p)));
  const carga = Object.fromEntries(equipe.map((p) => [p, 0]));
  for (const it of Object.values(mapaAtual)) if (it.responsavel in carga && it.etapa !== 'Assinado') carga[it.responsavel]++;

  return itens.map((it) => {
    const antigo = mapaAtual[it.numero];
    const ato = atoDe(it, config);
    if (antigo && antigo.responsavel && !ausentes.has(norm(antigo.responsavel))) return { ...it, ato, responsavel: antigo.responsavel, regra: antigo.regra || 'mantido' };

    // 1) etiqueta com nome de alguém da equipe
    const etq = (it.etiquetas || []).map(norm);
    let resp = equipe.find((p) => etq.some((e) => e.includes(norm(p))));
    let regra = resp ? 'etiqueta' : '';

    // 2) regras configuradas, em ordem
    if (!resp) {
      for (const r of config.regras || []) {
        const termos = Array.isArray(r.contem) ? r.contem : String(r.contem || '').split(',').map((s) => s.trim());
        const fonte = r.campo === 'ato' ? ato : campoDe(it, r.campo || 'texto');
        if (!r.responsavel || ausentes.has(norm(r.responsavel))) continue; // pessoa ausente: segue para a próxima regra
        const casou = termos.find((t) => contem(fonte, [t]));
        if (casou) { resp = r.responsavel; regra = r.nome || `${r.campo}: ${casou}`; break; }
      }
    }

    // 3) rodízio por menor carga
    const rodaCfg = (config.rodizioEntre || []).filter((p) => p && !ausentes.has(norm(p)));
    const roda = rodaCfg.length ? rodaCfg : equipe;
    if (!resp && config.rodizio && roda.length) {
      resp = roda.slice().sort((a, b) => (carga[a] || 0) - (carga[b] || 0))[0];
      regra = 'rodízio';
    }
    if (resp) carga[resp] = (carga[resp] || 0) + 1;
    return { ...it, ato, responsavel: resp || '', regra };
  });
}

export function modeloSugerido(item, modelos) {
  const fonte = `${item.tarefa} ${item.assunto} ${item.classe} ${(item.etiquetas || []).join(' ')} ${item.texto || ''}`;
  let melhor = null;
  let pontos = 0;
  for (const m of modelos) {
    if (!m.gatilhos?.length) continue;
    if (m.ato && item.ato && !['Outros', 'Urgência'].includes(item.ato) && m.ato !== item.ato) continue;
    const p = m.gatilhos.filter((g) => contem(fonte, [g])).length;
    if (p > pontos) { pontos = p; melhor = m; }
  }
  return melhor;
}

const PESO_PRIORIDADE = { 'Réu preso': 1000, 'Urgente': 800, 'Saúde': 500, 'Violência doméstica': 500, 'Criança/adolescente': 300, 'Idoso': 300, 'PcD/doença grave': 300, 'Prioridade': 200, 'Meta CNJ': 100 };

/** Ordem: mais antigos primeiro. Com "prioridadesPrimeiro", as prioridades legais sobem. */
export function ordenar(lista, prioridadesPrimeiro = false) {
  const peso = (it) => (prioridadesPrimeiro ? Math.max(0, ...(it.prioridades || []).map((p) => PESO_PRIORIDADE[p] || 0)) : 0);
  return lista.slice().sort((a, b) => (peso(b) - peso(a)) || (diasDe(b) - diasDe(a)) || a.numero.localeCompare(b.numero));
}

// ---------- CSV ----------

function parseCSV(texto) {
  const sep = (texto.split('\n')[0].match(/;/g) || []).length >= (texto.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const linhas = [];
  let campo = '', linha = [], aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n') { linha.push(campo.replace(/\r$/, '')); linhas.push(linha); linha = []; campo = ''; }
    else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas.filter((l) => l.some((x) => x.trim()));
}

/** Lê o CSV do Painel Gerencial do PJe (ou planilha parecida). Agrupa linhas do mesmo processo. */
export function importarCSV(texto) {
  const linhas = parseCSV(texto.replace(/^﻿/, ''));
  if (!linhas.length) return [];
  const cab = linhas[0].map(norm);
  const col = (...nomes) => cab.findIndex((c) => nomes.some((n) => c.includes(n)));
  const iNum = col('numero do processo', 'processo', 'numero');
  const iCls = col('classe');
  const iAt = col('polo ativo', 'autor');
  const iPa = col('polo passivo', 'reu');
  const iAss = col('assunto');
  const iTar = col('tarefa');
  const iEtq = col('etiqueta');
  const iDias = col('dias');
  const iData = col('data', 'desde');
  const porNumero = new Map();
  for (const l of linhas.slice(1)) {
    const numero = (l[iNum] || '').trim();
    if (!/\d{7}-\d{2}\.\d{4}/.test(numero)) continue;
    const tarefa = iTar >= 0 ? l[iTar].trim() : '';
    const it = {
      numero: numero.match(/\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/)?.[0] || numero,
      classe: iCls >= 0 ? l[iCls].trim() : '',
      poloAtivo: iAt >= 0 ? l[iAt].trim() : '',
      poloPassivo: iPa >= 0 ? l[iPa].trim() : '',
      assunto: iAss >= 0 ? l[iAss].trim() : '',
      tarefa,
      etiquetas: iEtq >= 0 ? l[iEtq].split(/[,;|]/).map((s) => s.trim()).filter(Boolean) : [],
      dias: iDias >= 0 ? Number(String(l[iDias]).replace(/\D/g, '')) || 0 : 0,
      prioridades: [],
      texto: l.join(' '),
    };
    if (iData >= 0) {
      const m = String(l[iData]).match(/(\d{2})\/(\d{2})\/(\d{4})/);
      if (m) it.desde = `${m[3]}-${m[2]}-${m[1]}`;
    }
    const ja = porNumero.get(it.numero);
    // Prefere a linha de tarefa do gabinete ([G]) quando houver mais de uma.
    if (!ja || (/^\[G\]/i.test(tarefa) && !/^\[G\]/i.test(ja.tarefa))) porNumero.set(it.numero, it);
  }
  return [...porNumero.values()];
}

export function exportarCSV(lista) {
  const cab = ['Número', 'Classe', 'Assunto', 'Tarefa', 'Etiquetas', 'Dias', 'Ato', 'Responsável', 'Etapa', 'Prioridades'];
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const linhas = lista.map((it) => [it.numero, it.classe, it.assunto, it.tarefa, (it.etiquetas || []).join(', '), diasDe(it), it.ato, it.responsavel, it.etapa, (it.prioridades || []).join(', ')].map(esc).join(';'));
  return '﻿' + [cab.map(esc).join(';'), ...linhas].join('\r\n');
}

/** Filtra para o que está no gabinete: se houver tarefas [G]/[S], descarta quem só tem [S]. */
export function soGabinete(itens) {
  const temMarcador = itens.some((i) => /^\[[GS]\]/i.test(i.tarefa || ''));
  return temMarcador ? itens.filter((i) => !/^\[S\]/i.test(i.tarefa || '')) : itens;
}
