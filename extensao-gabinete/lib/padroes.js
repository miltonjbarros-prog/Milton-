// Configuração e modelos padrão (genéricos, servem para qualquer gabinete).

export const CONFIG_PADRAO = {
  gabinete: {
    juiz: '',
    cargo: 'Juiz(a) de Direito',
    orgao: '',            // ex.: "Vara Única de ..."
    cidade: '',           // ex.: "Bom Jesus do Norte/ES"
    tribunal: '',         // ex.: "TJES"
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
