// Montagem do pedido à IA e chamadas às APIs (Claude ou Gemini), com resposta em tempo real.
// No modo "assistido" nada é enviado pela extensão: o texto vai para a área de transferência
// e a pessoa cola no assistente institucional (Claude ou Gemini) que já usa.

import { encurtar } from './pecas.js';

const hoje = () => new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

export function preencherCampos(texto, item, config) {
  const g = config.gabinete || {};
  const campos = {
    numero: item?.numero || '',
    classe: item?.classe || '',
    assunto: item?.assunto || '',
    autor: item?.poloAtivo || '',
    reu: item?.poloPassivo || '',
    juiz: g.juiz || '',
    cargo: g.cargo || '',
    orgao: g.orgao || '',
    cidade: g.cidade || '',
    tribunal: g.tribunal || '',
    data: hoje(),
  };
  return String(texto || '').replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k) => (k in campos ? campos[k] : m));
}

/** Sem IA: troca os trechos [[IA: ...]] por marcadores para a equipe completar. */
export function soModelo(modelo, item, config) {
  return preencherCampos(modelo.texto || '', item, config).replace(/\[\[IA:\s*([^\]]+)\]\]/g, '[PREENCHER: $1]');
}

const SISTEMA = `Você é assessor(a) jurídico(a) experiente de um gabinete judicial brasileiro e prepara PRÉ-MINUTAS para revisão do magistrado.

Regras inegociáveis:
1. Use apenas fatos, datas, valores, nomes e IDs que estejam no material enviado. Nunca invente. O que faltar ou estiver duvidoso vai como [CONFERIR: motivo].
2. Jurisprudência: não invente julgados. Só cite precedentes que constem do material, do modelo ou das instruções, ou súmulas e temas repetitivos/repercussão geral notórios (STF/STJ), marcando [CONFERIR] ao lado de cada citação que não veio do material. Citações diretas terminam com "julgado em DD/MM/AAAA".
3. Fundamentação conforme o art. 489, § 1º, do CPC (ou o CPP, na área criminal): enfrente os argumentos relevantes das partes, sem fórmulas genéricas.
4. Siga o MODELO quando houver: preserve o texto fixo, preencha os trechos [[IA: ...]] e retire os marcadores. Siga as INSTRUÇÕES DO MODELO e as do gabinete.
5. Português jurídico claro, impessoal, sem floreios. Parágrafos objetivos.
6. Antes de enfrentar dano moral ou qualquer preliminar, inclua um parágrafo doutrinário curto explicando o instituto.

Formato da resposta (texto simples com marcações; a extensão converte para Word no padrão do gabinete):
- Cabeçalho (processo, classe, partes) em linhas simples antes do título.
- "# " antes do nome do ato (ex.: "# SENTENÇA").
- "## " antes de títulos e "### " antes de subtítulos, sempre em MAIÚSCULAS (ex.: "## II – FUNDAMENTAÇÃO", "### II.1 – DA PRESCRIÇÃO").
- "> " no início de cada linha de citação direta.
- Alíneas como "a) ...", itens numerados como "1) ...".
- Tabelas em linhas "| coluna | coluna |".
- **negrito** só onde o padrão exigir (verbos do dispositivo podem ir em MAIÚSCULAS).
- Responda SOMENTE com a minuta (ou o relatório pedido), sem comentários antes ou depois.`;

export function montarPedido({ item, modelo, pecas, extras, config }) {
  const lim = config.ia?.limitePorPeca || 14000;
  const material = pecas
    .filter((p) => p.selecionada && p.texto)
    .map((p) => `### ${p.id ? `ID ${p.id} – ` : ''}${p.titulo}${p.data ? ` (${p.data})` : ''}\n${encurtar(p.texto, lim)}`)
    .join('\n\n');

  const g = config.gabinete || {};
  const dados = [
    `Processo: ${item?.numero || '[CONFERIR]'}`,
    item?.classe && `Classe: ${item.classe}`,
    item?.assunto && `Assunto: ${item.assunto}`,
    item?.tarefa && `Tarefa no PJe: ${item.tarefa}`,
    (item?.poloAtivo || item?.poloPassivo) && `Partes: ${item.poloAtivo || '?'} x ${item.poloPassivo || '?'}`,
    g.orgao && `Juízo: ${g.orgao}${g.tribunal ? ` (${g.tribunal})` : ''}`,
    g.cidade && `Local: ${g.cidade}`,
    g.juiz && `Assinatura: ${g.juiz} – ${g.cargo || ''}`,
  ].filter(Boolean).join('\n');

  const partes = [`<dados_do_processo>\n${dados}\n</dados_do_processo>`];
  if (modelo?.texto) partes.push(`<modelo nome="${modelo.nome}">\n${preencherCampos(modelo.texto, item, config)}\n</modelo>`);
  if (modelo?.instrucoes) partes.push(`<instrucoes_do_modelo>\n${modelo.instrucoes}\n</instrucoes_do_modelo>`);
  if (extras?.trim()) partes.push(`<orientacao_do_magistrado>\n${extras.trim()}\n</orientacao_do_magistrado>`);
  partes.push(`<autos>\n${material || '[Nenhuma peça selecionada: trabalhe só com os dados acima e sinalize [CONFERIR].]'}\n</autos>`);
  const ato = modelo?.ato && modelo.ato !== 'Triagem' ? modelo.ato.toLowerCase() : null;
  partes.push(modelo?.ato === 'Triagem'
    ? 'Faça o relatório de triagem pedido nas instruções.'
    : `Redija a pré-minuta de ${ato || 'ato judicial adequado à fase do processo'}.`);
  return { sistema: SISTEMA, usuario: partes.join('\n\n') };
}

export function textoParaAssistente(pedido) {
  return `${pedido.sistema}\n\n---\n\n${pedido.usuario}`;
}

// ---------- leitura de SSE ----------

async function lerSSE(resp, aoEvento) {
  const leitor = resp.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await leitor.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let k;
    while ((k = buf.indexOf('\n\n')) >= 0) {
      const bloco = buf.slice(0, k);
      buf = buf.slice(k + 2);
      const dados = bloco.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
      if (!dados || dados === '[DONE]') continue;
      let ev;
      try { ev = JSON.parse(dados); } catch (e) { continue; /* ignora linha parcial */ }
      aoEvento(ev);
    }
  }
}

async function erroHttp(resp, quem) {
  let detalhe = '';
  try { const j = await resp.json(); detalhe = j.error?.message || JSON.stringify(j); } catch (e) { detalhe = resp.statusText; }
  if (resp.status === 401 || resp.status === 403) return new Error(`${quem}: chave de API recusada (${detalhe}). Confira a chave nas Configurações.`);
  if (resp.status === 429) return new Error(`${quem}: limite de uso atingido. Tente de novo em instantes.`);
  return new Error(`${quem}: erro ${resp.status} – ${detalhe}`);
}

const COM_FALLBACK = /^claude-(opus-5-5|sonnet-5-5|fable-5-[12]|opus-5)$/;

export async function gerarClaude(pedido, ia, aoTexto, sinal) {
  const modelo = ia.claudeModelo || 'claude-opus-5-5';
  const corpo = {
    model: modelo,
    max_tokens: 32000,
    stream: true,
    system: pedido.sistema,
    messages: [{ role: 'user', content: pedido.usuario }],
    output_config: { effort: ia.claudeEsforco || 'medium' },
  };
  const cab = {
    'content-type': 'application/json',
    'x-api-key': ia.claudeChave,
    'anthropic-version': '2026-10-21',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  if (COM_FALLBACK.test(modelo)) {
    corpo.fallbacks = 'default';
    cab['anthropic-beta'] = 'server-side-fallback-2026-07-01';
  }
  const resp = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: cab, body: JSON.stringify(corpo), signal: sinal });
  if (!resp.ok) throw await erroHttp(resp, 'Claude');
  let texto = '', parada = '', uso = {};
  await lerSSE(resp, (ev) => {
    if (ev.type === 'content_block_delta' && ev.delta?.type === 'text_delta') { texto += ev.delta.text; aoTexto(texto); }
    else if (ev.type === 'message_start') uso = { ...uso, ...(ev.message?.usage || {}) };
    else if (ev.type === 'message_delta') { parada = ev.delta?.stop_reason || parada; uso = { ...uso, ...(ev.usage || {}) }; }
    else if (ev.type === 'error') throw new Error(`Claude: ${ev.error?.message || 'erro na resposta'}`);
  });
  if (parada === 'refusal') throw new Error('Claude recusou este pedido. Tente o modo assistido ou ajuste a orientação.');
  if (parada === 'max_tokens') texto += '\n\n[CONFERIR: a resposta foi cortada por tamanho; peça a continuação.]';
  return { texto, uso: { entrada: uso.input_tokens, saida: uso.output_tokens } };
}

export async function gerarGemini(pedido, ia, aoTexto, sinal) {
  const modelo = ia.geminiModelo || 'gemini-2.5-pro';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:streamGenerateContent?alt=sse`;
  const corpo = {
    systemInstruction: { parts: [{ text: pedido.sistema }] },
    contents: [{ role: 'user', parts: [{ text: pedido.usuario }] }],
    generationConfig: { maxOutputTokens: 32000 },
  };
  const resp = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': ia.geminiChave }, body: JSON.stringify(corpo), signal: sinal });
  if (!resp.ok) throw await erroHttp(resp, 'Gemini');
  let texto = '', uso = {};
  await lerSSE(resp, (ev) => {
    const partes = ev.candidates?.[0]?.content?.parts || [];
    for (const p of partes) if (p.text && !p.thought) texto += p.text;
    if (ev.usageMetadata) uso = { entrada: ev.usageMetadata.promptTokenCount, saida: ev.usageMetadata.candidatesTokenCount };
    aoTexto(texto);
  });
  return { texto, uso };
}
