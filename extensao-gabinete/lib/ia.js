// Montagem do pedido à IA e chamadas às APIs (Claude ou Gemini), com resposta em tempo real.
// No modo "assistido" nada é enviado pela extensão: o texto vai para a área de transferência
// e a pessoa cola no assistente institucional (Claude ou Gemini) que já usa.

import { encurtar, textoDaPeca, digitalizadas } from './pecas.js';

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
7. Documentos digitalizados: leia-os diretamente das IMAGENS ou do PDF ANEXO indicados, nunca de suposições. Releia com atenção números, datas, valores, nomes, CPFs e IDs extraídos de imagem. Trecho ilegível ou duvidoso não se completa: escreva [CONFERIR: leitura da pág. X – motivo]. Texto marcado como "lido por OCR" pode conter erros: só o use se confirmado no contexto, e sinalize [CONFERIR] o que vier de leitura incerta.

Formato da resposta (texto simples com marcações; a extensão converte para Word no padrão do gabinete):
- Cabeçalho (processo, classe, partes) em linhas simples antes do título.
- "# " antes do nome do ato (ex.: "# SENTENÇA").
- "## " antes de títulos e "### " antes de subtítulos, sempre em MAIÚSCULAS (ex.: "## II – FUNDAMENTAÇÃO", "### II.1 – DA PRESCRIÇÃO").
- "> " no início de cada linha de citação direta.
- Alíneas como "a) ...", itens numerados como "1) ...".
- Tabelas em linhas "| coluna | coluna |".
- **negrito** só onde o padrão exigir (verbos do dispositivo podem ir em MAIÚSCULAS).
- Responda SOMENTE com a minuta (ou o relatório pedido), sem comentários antes ou depois.`;

/**
 * digitalizadas: como tratar páginas escaneadas
 *   'imagens' – vão como imagem para a IA (modo API; mais fiel)
 *   'anexo'   – a pessoa anexa o PDF gerado ao assistente (modo assistido)
 *   'ocr'     – usa o texto do OCR local, com as marcações de confiança
 */
export function montarPedido({ item, modelo, pecas, extras, config, digitalizadas: modoDig = 'ocr', nomeAnexo = '' }) {
  const lim = config.ia?.limitePorPeca || 14000;
  const maxImg = config.ia?.maxImagens ?? 30;
  const imagens = [];
  let foraDoLimite = 0;

  const blocos = pecas.filter((p) => p.selecionada).map((p) => {
    const cab = `### ${p.id ? `ID ${p.id} – ` : ''}${p.titulo}${p.data ? ` (${p.data})` : ''}`;
    if (!p.paginas || !digitalizadas(p).length || modoDig === 'ocr') return `${cab}\n${encurtar(textoDaPeca(p), lim)}`;
    const partes = p.paginas.map((pg) => {
      if (pg.tipo === 'texto') return pg.texto;
      if (modoDig === 'anexo') return `[Pág. ${pg.n} desta peça é digitalizada: leia no PDF anexo "${nomeAnexo}".]`;
      if (imagens.length < maxImg) {
        const rotulo = `${p.id ? `ID ${p.id} – ` : ''}${p.titulo} – pág. ${pg.n}`;
        imagens.push({ peca: p, n: pg.n, rotulo });
        return `[Pág. ${pg.n} digitalizada: ver a imagem "${rotulo}".]`;
      }
      foraDoLimite++;
      return pg.ocr
        ? `[Pág. ${pg.n} digitalizada – lida por OCR, confiança ${pg.ocr.confianca}% – CONFERIR]\n${pg.ocr.texto}`
        : `[Pág. ${pg.n} digitalizada – não enviada (limite de imagens); CONFERIR nos autos.]`;
    });
    return `${cab}\n${encurtar(partes.filter(Boolean).join('\n\n'), lim + imagens.length * 120)}`;
  });
  const material = blocos.join('\n\n');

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
  if (modoDig === 'anexo' && nomeAnexo) {
    partes.push(`<anexo>O arquivo "${nomeAnexo}" anexado a esta conversa contém as páginas digitalizadas das peças acima. Leia-as no anexo. Se o anexo NÃO estiver presente nesta conversa, não redija nada: responda apenas "FALTA O ANEXO ${nomeAnexo}".</anexo>`);
  }
  if (imagens.length) partes.push(`<imagens>Seguem ${imagens.length} imagens de páginas digitalizadas, cada uma precedida do seu rótulo. Elas são a fonte oficial dessas páginas.</imagens>`);
  if (foraDoLimite) partes.push(`<aviso>${foraDoLimite} páginas digitalizadas passaram do limite de imagens e foram enviadas como texto de OCR ou omitidas: sinalize [CONFERIR] o que depender delas.</aviso>`);
  const ato = modelo?.ato && modelo.ato !== 'Triagem' ? modelo.ato.toLowerCase() : null;
  partes.push(modelo?.ato === 'Triagem'
    ? 'Faça o relatório de triagem pedido nas instruções.'
    : `Redija a pré-minuta de ${ato || 'ato judicial adequado à fase do processo'}.`);
  return { sistema: SISTEMA, usuario: partes.join('\n\n'), imagens, foraDoLimite };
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

function conteudoClaude(pedido) {
  const imgs = pedido.imagensB64 || [];
  if (!imgs.length) return pedido.usuario;
  const blocos = [{ type: 'text', text: pedido.usuario }];
  for (const im of imgs) {
    blocos.push({ type: 'text', text: `Imagem: ${im.rotulo}` });
    blocos.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: im.data } });
  }
  return blocos;
}

function partesGemini(pedido) {
  const partes = [{ text: pedido.usuario }];
  for (const im of pedido.imagensB64 || []) {
    partes.push({ text: `Imagem: ${im.rotulo}` });
    partes.push({ inlineData: { mimeType: 'image/jpeg', data: im.data } });
  }
  return partes;
}

const COM_FALLBACK = /^claude-(opus-5-5|sonnet-5-5|fable-5-[12]|opus-5)$/;

/** Só aceita proxy em https://*.jus.br (o único domínio, além das APIs, que a extensão pode acessar). */
export function proxyValido(u) {
  if (!u) return '';
  try { const x = new URL(u); return x.protocol === 'https:' && /\.jus\.br$/i.test(x.hostname) ? x.href : ''; } catch { return ''; }
}

export async function gerarClaude(pedido, ia, aoTexto, sinal) {
  const modelo = ia.claudeModelo || 'claude-opus-5-5';
  const corpo = {
    model: modelo,
    max_tokens: 32000,
    stream: true,
    system: pedido.sistema,
    messages: [{ role: 'user', content: conteudoClaude(pedido) }],
    output_config: { effort: ia.claudeEsforco || 'medium' },
  };
  // Proxy institucional (https://*.jus.br): guarda a chave e registra o uso de forma central.
  const proxy = proxyValido(ia.proxyIA);
  const cab = {
    'content-type': 'application/json',
    ...(ia.claudeChave ? { 'x-api-key': ia.claudeChave } : {}),
    'anthropic-version': '2026-10-21',
    'anthropic-dangerous-direct-browser-access': 'true',
  };
  if (COM_FALLBACK.test(modelo)) {
    corpo.fallbacks = 'default';
    cab['anthropic-beta'] = 'server-side-fallback-2026-07-01';
  }
  const url = proxy ? proxy.replace(/\/+$/, '') + '/v1/messages' : 'https://api.anthropic.com/v1/messages';
  const resp = await fetch(url, { method: 'POST', headers: cab, body: JSON.stringify(corpo), signal: sinal, credentials: proxy ? 'include' : 'omit' });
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
    contents: [{ role: 'user', parts: partesGemini(pedido) }],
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
