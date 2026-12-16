// Configuração e modelos padrão (genéricos, servem para qualquer gabinete).

export const CONFIG_PADRAO = {
  gabinete: {
    juiz: '',
    cargo: 'Juiz(a) de Direito',
    orgao: '',            // ex.: "Vara Única de ..."
    cidade: '',           // ex.: "Bom Jesus do Norte/ES"
    tribunal: '',         // ex.: "TJES"
    instancia: '1grau',   // 1grau | jec | 2grau | turma
  },
  equipe: [],             // nomes, ex.: ["ANA", "JOÃO"]
  // Regras de distribuição, aplicadas em ordem. A primeira que casar define o responsável.
  // campo: etiquetas | assunto | classe | tarefa | texto ; contem: lista de termos (sem diferenciar maiúsculas)
  regras: [],
  rodizio: true,          // quem não casar com nenhuma regra vai em rodízio...
  rodizioEntre: [],       // ...entre estas pessoas (vazio = toda a equipe)
  ausentes: [],           // férias, licença etc.: não recebem processos novos
  etapas: ['A triar', 'Minutando', 'Revisão', 'Pronto p/ assinar', 'Assinado'], // colunas do fluxo (a última = concluído)
  // Tarefa do PJe -> ato (coluna/etapa). Avaliadas em ordem.
  atos: [
    { termo: 'urgência', ato: 'Urgência' },
    { termo: 'urgente', ato: 'Urgência' },
    { termo: 'sentença', ato: 'Sentença' },
    { termo: 'julgamento', ato: 'Sentença' },
    { termo: 'decisão', ato: 'Decisão' },
    { termo: 'despacho', ato: 'Despacho' },
    { termo: 'audiência', ato: 'Audiência' },
  ],
  diasAlerta: 100,        // processos com mais dias que isso ficam em vermelho
  pasta: 'Gabinete PJe',  // subpasta de Downloads (aponte o Google Drive para ela)
  ia: {
    modo: 'assistido',    // assistido | claude | gemini | modelo
    claudeChave: '',
    claudeModelo: 'claude-opus-5-5',
    claudeEsforco: 'medium',
    geminiChave: '',
    geminiModelo: 'gemini-2.5-pro',
    assistente: 'https://claude.ai/new', // aberto no modo assistido
    limiteCaracteres: 60000,             // teto do material enviado (≈ 15 mil tokens)
    limitePorPeca: 14000,
    maxImagens: 30,                      // páginas digitalizadas enviadas como imagem à IA
    confiarCamada: false,                // usar o texto embutido em páginas escaneadas (não recomendado)
  },
  protecao: {
    mascarar: true,              // CPF, CNPJ, e-mail, telefone e CEP viram marcadores no pedido à IA
    bloquearSigilososAPI: false, // processos em segredo de justiça não vão pela API (só assistido/modelo)
    exigirRevisao: false,        // pedir confirmação de revisão humana antes de inserir/salvar
    registroUso: true,           // registro local de uso da IA (auditoria)
  },
  formatacao: {
    fonte: 'Times New Roman',
    tamanho: 14,
    tamanhoTitulo: 26,
    recuoPrimeiraLinhaCm: 2.5,
    recuoCitacaoCm: 4,
    recuoAlineaCm: 1.5,
    entrelinha: 1.5,
  },
  seletores: { linha: '', etiquetas: '' },
};

// Etapas do fluxo do gabinete (visão "por etapa" do mapa).
export const ETAPAS = ['A triar', 'Minutando', 'Revisão', 'Pronto p/ assinar', 'Assinado'];

// Modelos genéricos. {{campos}} são preenchidos pela extensão; [[IA: ...]] são trechos que a IA redige.
export const MODELOS_PADRAO = [
  {
    id: 'desp-cite-se',
    nome: 'Despacho – cite-se',
    ato: 'Despacho',
    gatilhos: ['inicial', 'citação', 'cite-se'],
    texto: `# DESPACHO

Recebo a petição inicial.

Cite-se a parte requerida para, querendo, apresentar contestação no prazo legal, sob pena de revelia (arts. 335 e 344 do CPC).

Apresentada contestação com preliminares ou documentos, intime-se a parte autora para réplica em 15 (quinze) dias.

Diligencie-se.

{{cidade}}, data da assinatura eletrônica.

{{juiz}}
{{cargo}}`,
    instrucoes: 'Só ajuste se houver pedido de tutela de urgência ou gratuidade a apreciar; nesse caso, sinalize [CONFERIR].',
  },
  {
    id: 'desp-manifestacao',
    nome: 'Despacho – intimação para manifestação',
    ato: 'Despacho',
    gatilhos: ['manifestação', 'manifestar', 'juntada'],
    texto: `# DESPACHO

Intime-se a parte [[IA: indicar qual parte deve se manifestar]] para se manifestar, no prazo de 15 (quinze) dias, sobre [[IA: indicar o documento ou a petição, com o ID]].

Após, conclusos.

{{cidade}}, data da assinatura eletrônica.

{{juiz}}
{{cargo}}`,
    instrucoes: '',
  },
  {
    id: 'dec-saneamento',
    nome: 'Decisão – saneamento e organização',
    ato: 'Decisão',
    gatilhos: ['saneamento', 'especificação de provas', 'provas'],
    texto: `# DECISÃO

## I – RELATÓRIO

[[IA: relatório sucinto da inicial, da contestação e da réplica, com IDs]]

## II – QUESTÕES PROCESSUAIS PENDENTES

[[IA: analisar preliminares e questões processuais pendentes, uma a uma, com subtítulos]]

## III – PONTOS CONTROVERTIDOS E PROVAS

[[IA: fixar pontos controvertidos (art. 357, II, do CPC), distribuir o ônus da prova e deferir/indeferir as provas requeridas]]

## IV – DISPOSITIVO

[[IA: comandos finais: declarar saneado o processo, prazos de 5 dias para esclarecimentos (art. 357, § 1º), audiência se houver prova oral]]

{{cidade}}, data da assinatura eletrônica.

{{juiz}}
{{cargo}}`,
    instrucoes: '',
  },
  {
    id: 'sent-merito',
    nome: 'Sentença – mérito (estrutura completa)',
    ato: 'Sentença',
    gatilhos: ['julgamento', 'sentença', 'mérito'],
    texto: `# SENTENÇA

## I – RELATÓRIO

[[IA: relatório completo e objetivo (art. 489, I, do CPC), com IDs das peças]]

## II – FUNDAMENTAÇÃO

[[IA: preliminares e prejudiciais primeiro (cada uma com subtítulo e parágrafo doutrinário explicando o instituto), depois o mérito, enfrentando todos os argumentos capazes de infirmar a conclusão (art. 489, § 1º, do CPC). Se houver dano moral, abrir com um parágrafo doutrinário sobre o instituto.]]

## III – DISPOSITIVO

[[IA: dispositivo com os verbos em maiúsculas (JULGO PROCEDENTE etc.), correção monetária e juros conforme a lei vigente, custas e honorários (art. 85 do CPC), e comandos finais]]

Publique-se. Registre-se. Intimem-se.

{{cidade}}, data da assinatura eletrônica.

{{juiz}}
{{cargo}}`,
    instrucoes: '',
  },
  {
    id: 'sent-homologa-acordo',
    nome: 'Sentença – homologação de acordo',
    ato: 'Sentença',
    gatilhos: ['acordo', 'homologação', 'composição'],
    texto: `# SENTENÇA

Trata-se de [[IA: classe da ação e partes]], em que as partes noticiaram a celebração de acordo (ID [[IA: ID do termo]]) e requereram a sua homologação.

É o breve relatório. Decido.

O acordo foi firmado por partes capazes, devidamente representadas, versa sobre direito disponível e observa a forma legal, razão pela qual não há óbice à sua homologação.

Ante o exposto, HOMOLOGO o acordo de ID [[IA: ID]], para que produza seus jurídicos e legais efeitos, e JULGO EXTINTO o processo, com resolução do mérito, nos termos do art. 487, III, "b", do Código de Processo Civil.

[[IA: custas e honorários conforme o acordo; se omisso, aplicar o art. 90, §§ 2º e 3º, do CPC]]

Homologada a transação antes da sentença, dispensam-se as custas remanescentes, se houver (art. 90, § 3º, do CPC).

Publique-se. Registre-se. Intimem-se. Transitada em julgado, arquivem-se.

{{cidade}}, data da assinatura eletrônica.

{{juiz}}
{{cargo}}`,
    instrucoes: '',
  },
  {
    id: 'sent-desistencia',
    nome: 'Sentença – extinção por desistência',
    ato: 'Sentença',
    gatilhos: ['desistência', 'desiste'],
    texto: `# SENTENÇA

Trata-se de [[IA: classe e partes]]. A parte autora requereu a desistência da ação (ID [[IA: ID]]).

[[IA: se já houve contestação, registrar a concordância (ou não) da parte ré, art. 485, § 4º, do CPC]]

Ante o exposto, HOMOLOGO o pedido de desistência e JULGO EXTINTO o processo, sem resolução do mérito, com fundamento no art. 485, VIII, do Código de Processo Civil.

[[IA: custas e honorários (art. 90 do CPC), observada a gratuidade, se houver]]

Publique-se. Registre-se. Intimem-se. Transitada em julgado, arquivem-se.

{{cidade}}, data da assinatura eletrônica.

{{juiz}}
{{cargo}}`,
    instrucoes: '',
  },
  {
    id: 'triagem-resumo',
    nome: 'Relatório de triagem (resumo do caso)',
    ato: 'Triagem',
    gatilhos: [],
    texto: '',
    instrucoes: `Não redija ato judicial. Produza um relatório de triagem para o gabinete, em tópicos curtos:
- Do que trata o processo (1 a 2 frases)
- Fase atual e o que está pendente de decisão agora
- Ato sugerido (despacho, decisão ou sentença) e o sentido provável
- Urgências, prazos e prioridades legais
- Peças-chave com IDs
- Pontos de atenção [CONFERIR]`,
  },
];

// ---------------- tipos de unidade ----------------
// Cada unidade tem fluxo, atos e modelos próprios. "Aplicar padrão da unidade" (Config.) usa isto.
export const INSTANCIAS = {
  '1grau': {
    nome: '1º grau – Vara',
    cargo: 'Juiz(a) de Direito',
    etapas: ['A triar', 'Minutando', 'Revisão', 'Pronto p/ assinar', 'Assinado'],
    atos: CONFIG_PADRAO.atos,
    modelos: ['desp-cite-se', 'desp-manifestacao', 'dec-saneamento', 'sent-merito', 'sent-homologa-acordo', 'sent-desistencia', 'triagem-resumo'],
  },
  jec: {
    nome: '1º grau – Juizado Especial',
    cargo: 'Juiz(a) de Direito',
    etapas: ['A triar', 'Minutando', 'Revisão', 'Pronto p/ assinar', 'Assinado'],
    atos: CONFIG_PADRAO.atos,
    modelos: ['sent-jec', 'sent-homologa-acordo', 'sent-desistencia', 'desp-manifestacao', 'triagem-resumo'],
  },
  '2grau': {
    nome: '2º grau – Gabinete de Desembargador(a)',
    cargo: 'Desembargador(a) Relator(a)',
    etapas: ['A triar', 'Minutando', 'Revisão', 'Revisão do(a) Relator(a)', 'Pauta / sessão', 'Concluído'],
    atos: [
      { termo: 'urgência', ato: 'Urgência' },
      { termo: 'efeito suspensivo', ato: 'Decisão liminar' },
      { termo: 'tutela recursal', ato: 'Decisão liminar' },
      { termo: 'liminar', ato: 'Decisão liminar' },
      { termo: 'monocrática', ato: 'Decisão monocrática' },
      { termo: 'embargos de declaração', ato: 'Voto' },
      { termo: 'voto', ato: 'Voto' },
      { termo: 'relatório', ato: 'Voto' },
      { termo: 'julgamento', ato: 'Voto' },
      { termo: 'pauta', ato: 'Pauta' },
      { termo: 'despacho', ato: 'Despacho' },
      { termo: 'decisão', ato: 'Decisão monocrática' },
    ],
    modelos: ['voto-recurso', 'ementa-cnj', 'dec-monocratica', 'dec-liminar-recursal', 'voto-embargos', 'desp-manifestacao', 'triagem-resumo'],
  },
  turma: {
    nome: 'Turma Recursal',
    cargo: 'Juiz(a) Relator(a)',
    etapas: ['A triar', 'Minutando', 'Revisão', 'Pauta / sessão', 'Concluído'],
    atos: [
      { termo: 'urgência', ato: 'Urgência' },
      { termo: 'embargos de declaração', ato: 'Voto' },
      { termo: 'voto', ato: 'Voto' },
      { termo: 'julgamento', ato: 'Voto' },
      { termo: 'pauta', ato: 'Pauta' },
      { termo: 'monocrática', ato: 'Decisão monocrática' },
      { termo: 'despacho', ato: 'Despacho' },
    ],
    modelos: ['voto-turma', 'voto-embargos', 'dec-monocratica', 'desp-manifestacao', 'triagem-resumo'],
  },
};

const FECHO = `{{cidade}}, data da assinatura eletrônica.

{{juiz}}
{{cargo}}`;

MODELOS_PADRAO.push(
  {
    id: 'sent-jec',
    nome: 'Juizado – sentença (art. 38 da Lei 9.099/95)',
    ato: 'Sentença',
    instancia: 'jec',
    gatilhos: ['juizado', 'jec', 'procedimento do juizado'],
    texto: `# SENTENÇA

Dispensado o relatório, nos termos do art. 38 da Lei nº 9.099/95.

## FUNDAMENTAÇÃO

[[IA: preliminares, se houver; depois o mérito, com os fatos provados e os IDs das provas]]

## DISPOSITIVO

Ante o exposto, [[IA: JULGO PROCEDENTE / IMPROCEDENTE / PARCIALMENTE PROCEDENTE o pedido, com resolução do mérito (art. 487, I, do CPC), especificando condenações, correção monetária e juros]].

Sem custas e honorários advocatícios nesta instância (art. 55 da Lei nº 9.099/95).

Publique-se. Registre-se. Intimem-se.

${FECHO}`,
    instrucoes: 'Rito sumaríssimo: linguagem objetiva. Não há condenação em custas e honorários em 1º grau, salvo litigância de má-fé.',
  },
  {
    id: 'voto-recurso',
    nome: '2º grau – voto em recurso (apelação/agravo)',
    ato: 'Voto',
    instancia: '2grau',
    gatilhos: ['apelação', 'agravo', 'recurso', 'voto'],
    texto: `# VOTO

## RELATÓRIO

[[IA: recurso, recorrente e recorrido, sentença/decisão recorrida (ID) e o que decidiu; razões recursais (ID); contrarrazões (ID); parecer ministerial, se houver]]

É o relatório.

## ADMISSIBILIDADE

[[IA: tempestividade, preparo ou gratuidade, cabimento e interesse. Conclua: "Presentes os pressupostos de admissibilidade, conheço do recurso." ou aponte o óbice]]

## PRELIMINARES

[[IA: só se houver; senão, omita este título]]

## MÉRITO

[[IA: questões devolvidas, uma a uma, com as provas (IDs) e a fundamentação]]

## DISPOSITIVO

Ante o exposto, CONHEÇO do recurso e [[IA: DOU PROVIMENTO / NEGO PROVIMENTO / DOU PARCIAL PROVIMENTO]] [[IA: para ...]].

[[IA: honorários recursais (art. 85, § 11, do CPC), se cabíveis]]

É como voto.

${FECHO}`,
    instrucoes: 'Respeite o efeito devolutivo (art. 1.013 do CPC): só aprecie o que foi impugnado, salvo matéria de ordem pública. Não invente precedentes; se citar, marque [CONFERIR].',
  },
  {
    id: 'ementa-cnj',
    nome: '2º grau – ementa (padrão da Recomendação CNJ 154/2024)',
    ato: 'Ementa',
    instancia: '2grau',
    gatilhos: ['ementa'],
    texto: `EMENTA: [[IA: RAMO DO DIREITO. CLASSE. TEMA EM CAIXA ALTA. RESULTADO.]]

I. CASO EM EXAME

1. [[IA: recurso, decisão recorrida e pedido, em até 3 frases]]

II. QUESTÃO EM DISCUSSÃO

2. [[IA: "A questão em discussão consiste em saber se..."]]

III. RAZÕES DE DECIDIR

3. [[IA: fundamentos determinantes, um por item numerado]]

IV. DISPOSITIVO E TESE

[[IA: número]]. [[IA: Recurso provido / desprovido / parcialmente provido.]]

Tese de julgamento: [[IA: enunciado objetivo, se houver tese]].

Dispositivos relevantes citados: [[IA: lista]].
Jurisprudência relevante citada: [[IA: lista, cada item marcado [CONFERIR]]].`,
    instrucoes: 'Produza só a ementa, a partir do voto marcado nas peças ou da orientação. Frases curtas, sem adjetivos.',
  },
  {
    id: 'dec-monocratica',
    nome: '2º grau – decisão monocrática (art. 932 do CPC)',
    ato: 'Decisão monocrática',
    instancia: '2grau',
    gatilhos: ['monocrática', 'não conheço', '932'],
    texto: `# DECISÃO MONOCRÁTICA

[[IA: recurso, partes e decisão recorrida (ID), em síntese]]

É o relatório. Decido.

[[IA: fundamento do julgamento monocrático (art. 932, III, IV ou V, do CPC): inadmissibilidade, prejudicialidade ou súmula/tese vinculante aplicável, indicando qual]]

[[IA: fundamentação]]

Ante o exposto, com fundamento no art. 932, [[IA: inciso]], do CPC, [[IA: NÃO CONHEÇO do recurso / NEGO PROVIMENTO / DOU PROVIMENTO]].

[[IA: honorários recursais, se cabíveis]]

Intimem-se. Preclusas as vias impugnativas, remetam-se os autos à origem.

${FECHO}`,
    instrucoes: 'Antes de não conhecer por vício sanável, verifique se foi dada a oportunidade do art. 932, parágrafo único, do CPC; se não, sinalize [CONFERIR]. Provimento monocrático (inciso V) exige contrarrazões.',
  },
  {
    id: 'dec-liminar-recursal',
    nome: '2º grau – efeito suspensivo / tutela recursal (art. 1.019, I, do CPC)',
    ato: 'Decisão liminar',
    instancia: '2grau',
    gatilhos: ['efeito suspensivo', 'tutela recursal', 'antecipação da tutela recursal', 'liminar'],
    texto: `# DECISÃO

[[IA: agravo de instrumento/recurso, partes, decisão agravada (ID) e pedido liminar]]

É o relatório. Decido.

[[IA: probabilidade do direito e risco de dano grave, de difícil ou impossível reparação (art. 995, parágrafo único, e art. 1.019, I, do CPC), com base nos documentos (IDs)]]

Ante o exposto, [[IA: DEFIRO / INDEFIRO]] o pedido de [[IA: efeito suspensivo / antecipação da tutela recursal]].

Comunique-se ao juízo de origem. Intime-se a parte agravada para contrarrazões (art. 1.019, II, do CPC). [[IA: vista ao Ministério Público, se for o caso]].

${FECHO}`,
    instrucoes: 'Cognição sumária: não antecipe o mérito do recurso além do necessário.',
  },
  {
    id: 'voto-embargos',
    nome: '2º grau / Turma – voto em embargos de declaração',
    ato: 'Voto',
    instancia: '2grau',
    gatilhos: ['embargos de declaração', 'aclaratórios'],
    texto: `# VOTO

## RELATÓRIO

[[IA: embargante, acórdão embargado (ID) e vícios alegados (omissão, contradição, obscuridade ou erro material)]]

É o relatório.

## VOTO

Conheço dos embargos, porque tempestivos (art. 1.023 do CPC).

[[IA: analise cada vício alegado à luz do art. 1.022 do CPC. Se o embargante só quer rediscutir o mérito, diga isso]]

Ante o exposto, [[IA: ACOLHO / REJEITO / ACOLHO PARCIALMENTE]] os embargos de declaração[[IA: , com/sem efeitos infringentes]].

É como voto.

${FECHO}`,
    instrucoes: 'Se houver possível efeito infringente, verifique se a parte contrária foi intimada (art. 1.023, § 2º, do CPC); se não, [CONFERIR].',
  },
  {
    id: 'voto-turma',
    nome: 'Turma Recursal – voto / súmula de julgamento (art. 46 da Lei 9.099/95)',
    ato: 'Voto',
    instancia: 'turma',
    gatilhos: ['recurso inominado', 'turma recursal'],
    texto: `# VOTO

[[IA: recurso inominado, recorrente, sentença recorrida (ID) e síntese do pedido recursal]]

Presentes os pressupostos de admissibilidade, conheço do recurso.

[[IA: fundamentação objetiva das questões devolvidas, com as provas (IDs)]]

Ante o exposto, CONHEÇO do recurso e [[IA: DOU / NEGO / DOU PARCIAL]] PROVIMENTO[[IA: para ...]].

[[IA: custas e honorários: recorrente vencido paga custas e honorários de 10% a 20% (art. 55 da Lei nº 9.099/95), observada a gratuidade]]

[[IA: se a sentença for mantida por seus próprios fundamentos, registre que a súmula do julgamento servirá de acórdão (art. 46 da Lei nº 9.099/95)]]

É como voto.

${FECHO}`,
    instrucoes: 'Linguagem concisa, própria dos Juizados.',
  },
);
