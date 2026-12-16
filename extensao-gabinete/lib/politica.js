// Política institucional: configuração definida pela área de TI do tribunal
// (Google Admin / GPO, chave "3rdparty.extensions.<id>"), lida de chrome.storage.managed.
// O que vem da política prevalece sobre a configuração local e fica travado na tela.

export const MODOS = ['assistido', 'claude', 'gemini', 'modelo'];

export async function lerPolitica() {
  try {
    // Sem política, alguns navegadores demoram a responder: não espera mais que 8 s.
    const p = await Promise.race([chrome.storage.managed.get(null), new Promise((ok) => setTimeout(() => ok({}), 8000))]);
    return p && Object.keys(p).length ? p : {};
  } catch {
    return {}; // fora de ambiente gerenciado
  }
}

/** Campos do formulário de Configurações travados pela política (name do input). */
export function camposTravados(pol) {
  const t = new Set();
  if (pol.tribunal) t.add('gabinete.tribunal');
  if (pol.assistenteURL) t.add('ia.assistente');
  if (pol.pasta) t.add('pasta');
  if (pol.claudeModelo) t.add('ia.claudeModelo');
  if (pol.claudeEsforco) t.add('ia.claudeEsforco');
  if (pol.geminiModelo) t.add('ia.geminiModelo');
  if (pol.bloquearChavePessoal || pol.claudeChave) t.add('ia.claudeChave');
  if (pol.bloquearChavePessoal || pol.geminiChave) t.add('ia.geminiChave');
  if (typeof pol.mascararDados === 'boolean') t.add('protecao.mascarar');
  if (typeof pol.bloquearSigilososAPI === 'boolean') t.add('protecao.bloquearSigilososAPI');
  if (typeof pol.exigirRevisao === 'boolean') t.add('protecao.exigirRevisao');
  if (typeof pol.registroUso === 'boolean') t.add('protecao.registroUso');
  return t;
}

/** Aplica a política sobre a configuração (não grava: é recalculada a cada abertura). */
export function aplicarPolitica(config, pol) {
  const c = structuredClone(config);
  c.ia = c.ia || {};
  c.protecao = c.protecao || {};
  if (pol.tribunal) c.gabinete.tribunal = pol.tribunal;
  if (pol.pasta) c.pasta = pol.pasta;
  if (pol.assistenteURL) c.ia.assistente = pol.assistenteURL;
  for (const k of ['claudeModelo', 'claudeEsforco', 'geminiModelo']) if (pol[k]) c.ia[k] = pol[k];
  if (pol.bloquearChavePessoal) { c.ia.claudeChave = ''; c.ia.geminiChave = ''; }
  if (pol.claudeChave) c.ia.claudeChave = pol.claudeChave;
  if (pol.proxyIA) c.ia.proxyIA = pol.proxyIA;
  if (pol.geminiChave) c.ia.geminiChave = pol.geminiChave;
  for (const [de, para] of [['mascararDados', 'mascarar'], ['bloquearSigilososAPI', 'bloquearSigilososAPI'], ['exigirRevisao', 'exigirRevisao'], ['registroUso', 'registroUso']]) {
    if (typeof pol[de] === 'boolean') c.protecao[para] = pol[de];
  }
  const permitidos = modosPermitidos(pol);
  if (pol.modoPadrao && permitidos.includes(pol.modoPadrao) && !config.ia?.modoDoUsuario) c.ia.modo = pol.modoPadrao;
  if (!permitidos.includes(c.ia.modo)) c.ia.modo = permitidos[0];
  return c;
}

export function modosPermitidos(pol) {
  const m = (pol.modosPermitidos || []).filter((x) => MODOS.includes(x));
  return m.length ? m : MODOS;
}

/** Chaves que vieram da política: nunca são gravadas no armazenamento local nem exportadas. */
export function semSegredosDaPolitica(config, pol) {
  const c = structuredClone(config);
  if (pol.claudeChave || pol.bloquearChavePessoal) c.ia.claudeChave = '';
  if (pol.geminiChave || pol.bloquearChavePessoal) c.ia.geminiChave = '';
  return c;
}

/** Biblioteca institucional de modelos (JSON {modelos:[...]}) num endereço https://*.jus.br. */
export async function baixarBiblioteca(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' || !/\.jus\.br$/i.test(u.hostname)) throw new Error('A biblioteca de modelos precisa estar num endereço https://*.jus.br.');
  const r = await fetch(u, { cache: 'no-cache', credentials: 'omit' });
  if (!r.ok) throw new Error(`Biblioteca de modelos indisponível (HTTP ${r.status}).`);
  const d = await r.json();
  const lista = Array.isArray(d) ? d : d.modelos;
  if (!Array.isArray(lista)) throw new Error('A biblioteca de modelos não tem a lista "modelos".');
  return lista
    .filter((m) => m && typeof m.id === 'string' && typeof m.nome === 'string')
    .map((m) => ({ id: 'inst-' + m.id.replace(/^inst-/, ''), nome: String(m.nome), ato: String(m.ato || ''), gatilhos: Array.isArray(m.gatilhos) ? m.gatilhos.map(String) : [], texto: String(m.texto || ''), instrucoes: String(m.instrucoes || ''), instancia: m.instancia ? String(m.instancia) : '', institucional: true }));
}
