// Regras de identificação das peças da guia de execução.
//
// Tudo aqui é regra fixa (palavras e expressões), sem IA.
// Cada peça recebe uma pontuação para cada documento do processo:
//   - "rot" é o título do documento: o nome dado no índice do PJe, o marcador
//     do PDF e o título que aparece no alto da primeira página;
//   - "ini" é o começo da primeira página;
//   - "txt" é o texto das duas primeiras páginas.
// Todos os textos chegam em minúsculas e sem acentos.
// O documento vai para a peça com maior pontuação (mínimo 5). Abaixo de 8,
// a tela mostra o aviso "conferir".
//
// "exige" diz, para cada tipo de guia, se a falta da peça gera alerta vermelho
// ("obrigatorio") ou só a observação "se houver" ("se_houver").
// Peça sem entrada para um tipo de guia não aparece nesse tipo.

const tem = (re, s) => re.test(s || '');

// Certidão que afirma o trânsito em julgado.
const RE_TRANSITO = /transitou em julgado|transitad[ao] em julgado|operou-se o transito|transito em julgado (para|em \d|no dia|ocorreu|ocorrido|certificad|da sentenca|do acordao|para ambas|para as partes|para o ministerio|para a defesa|para a acusacao)|certifico[^.]{0,250}transit/;

export const ITENS = [
  {
    chave: 'guia',
    nome: 'Guia de execução já expedida nos autos',
    norma: 'LEP, arts. 105 e 106',
    exige: { provisoria: 'se_houver', definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/uniao|\bgru\b|custas|darf|\bdam\b|fianca/, d.rot)) return 0;
      if (tem(/guia de (recolhimento|execucao|internacao)/, d.rot)) return 10;
      return 0;
    },
  },
  {
    chave: 'qualificacao',
    nome: 'Qualificação completa do executado (RG, CPF, filiação, endereços)',
    norma: 'LEP, art. 106, I e II; Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'obrigatorio', definitiva: 'obrigatorio' },
    avaliar: (d) => {
      if (tem(/qualificac|vida pregressa|identificacao (criminal|civil|datiloscopica)|documento de identi|carteira de identidade|\brg\b|boletim individual|ficha (de identificacao|datiloscopica)/, d.rot)) return 10;
      if (tem(/boletim de vida pregressa|auto de qualificacao|ficha datiloscopica/, d.ini)) return 6;
      return 0;
    },
  },
  {
    chave: 'interrog_policial',
    nome: 'Interrogatório na polícia',
    norma: 'Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'obrigatorio', definitiva: 'obrigatorio' },
    avaliar: (d) => {
      if (tem(/interrogatorio/, d.rot) && !tem(/audiencia|judicial|juizo/, d.rot)) return 10;
      if (tem(/interrogatorio/, d.ini) && tem(/delegad|autoridade policial|delegacia|inquerito/, d.txt)) return 7;
      if (tem(/termo de declarac/, d.rot) && tem(/conduzid|indiciad|investigad|interrogad/, d.txt) && tem(/delegad|autoridade policial/, d.txt)) return 6;
      return 0;
    },
  },
  {
    chave: 'interrog_judicial',
    nome: 'Interrogatório em juízo (termo da audiência)',
    norma: 'Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'obrigatorio', definitiva: 'obrigatorio' },
    avaliar: (d) => {
      if (tem(/custodia/, d.rot)) return 0;
      if (tem(/interrogatorio/, d.rot) && tem(/judicial|juizo|audiencia/, d.rot)) return 10;
      if (tem(/(termo|ata) d[ae] audiencia|audiencia de instrucao|assentada/, d.rot) && tem(/interrog/, d.txt)) return 9;
      if (tem(/(termo|ata) d[ae] audiencia|audiencia de instrucao|assentada/, d.rot)) return 5;
      return 0;
    },
  },
  {
    chave: 'denuncia',
    nome: 'Denúncia',
    norma: 'LEP, art. 106, III; Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'obrigatorio', definitiva: 'obrigatorio' },
    avaliar: (d) => {
      const fora = /recebimento|rejeicao|recebo|resposta|decisao|despacho|certidao|mandado|intimacao|citacao|oficio|ato ordinatorio|alegac|memoria/;
      if (tem(/\bdenuncia\b/, d.rot) && !tem(fora, d.rot)) return 10;
      if (tem(/(oferec\w*|apresent\w*|promove\w*|vem\b.{0,200}?)\s+(a presente\s+|a seguinte\s+)?denuncia/, d.ini)) return 8;
      return 0;
    },
  },
  {
    chave: 'pronuncia',
    nome: 'Pronúncia e certidão de preclusão (Júri)',
    norma: 'Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'se_houver', definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/impronuncia/, d.rot)) return 0;
      if (tem(/\bpronuncia\b|preclus/, d.rot)) return 10;
      if (tem(/pronuncio o|decisao de pronuncia/, d.ini)) return 7;
      return 0;
    },
  },
  {
    chave: 'sentenca',
    nome: 'Sentença',
    norma: 'LEP, art. 106, III; Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'obrigatorio', definitiva: 'obrigatorio' },
    avaliar: (d) => {
      const fora = /intimac|mandado|certid|embargo|oficio|publicac|transit|carta|guia|ato ordinat|aviso|expediente|ciencia|apelac|recurso/;
      let s = 0;
      if (tem(/\bsentenca\b/, d.rot) && !tem(fora, d.rot)) s = 10;
      else if (tem(/^\W*sentenca\b/, d.ti)) s = 8;
      if (s && tem(/julgo (parcialmente )?procedente|condeno o (reu|acusado|denunciado)|dosimetria/, d.txt)) s += 3;
      return s;
    },
  },
  {
    chave: 'publicacao',
    nome: 'Certidões de publicação e registro da sentença e do acórdão',
    norma: 'Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'se_houver', definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/publicacao (da|de) sentenca|registro (da|de) sentenca/, d.rot)) return 9;
      if (tem(/certid/, d.rot) && tem(/(publicad|registrad|publicacao|registro)\w*.{0,80}(sentenca|acordao)|(sentenca|acordao).{0,80}(publicad|registrad)/, d.txt)) return 7;
      return 0;
    },
  },
  {
    chave: 'intimacao_sentenca',
    nome: 'Intimação da sentença (mandado e certidão do oficial)',
    norma: 'Ato Normativo Conjunto TJES 001/2019',
    exige: { provisoria: 'se_houver', definitiva: 'obrigatorio' },
    avaliar: (d) => {
      if (!tem(/mandado|intimac|certid|aviso de recebimento|\bar\b|expediente|ciencia|carta|diligencia/, d.rot)) return 0;
      if (tem(/intim\w*.{0,200}senten|senten\w*.{0,200}intim|ciente d[ao].{0,40}senten|ciencia d[ao].{0,40}senten|deseja recorrer|termo de apelac/, d.txt)) return 8;
      return 0;
    },
  },
  {
    chave: 'recurso',
    nome: 'Recurso interposto e decisão que o recebe',
    norma: 'Res. CNJ 113/2010 (guia provisória)',
    exige: { provisoria: 'se_houver' },
    avaliar: (d) => {
      if (tem(/contrarrazo|contra-razo/, d.rot)) return 0;
      if (tem(/apelac|recurso|razoes|termo de recurso|interposic/, d.rot)) return 9;
      if (tem(/decis|despach/, d.rot) && tem(/recebo (o|a) (presente )?(recurso|apelac)/, d.txt)) return 8;
      return 0;
    },
  },
  {
    chave: 'acordao',
    nome: 'Acórdãos e votos',
    norma: 'Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'se_houver', definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/certid|intimac|mandado|oficio/, d.rot)) return 0;
      if (tem(/acordao|\bementa\b|\bvoto\b/, d.rot)) return 10;
      return 0;
    },
  },
  {
    chave: 'transito',
    nome: 'Certidão de trânsito em julgado (acusação e defesa)',
    norma: 'LEP, art. 106, III; Res. CNJ 113/2010, art. 1º',
    exige: { definitiva: 'obrigatorio' },
    avaliar: (d) => {
      if (tem(/transit/, d.rot)) return 12;
      if (tem(/certid/, d.rot) && tem(RE_TRANSITO, d.txt)) return 11;
      return 0;
    },
  },
  {
    chave: 'antecedentes',
    nome: 'Antecedentes criminais e grau de instrução',
    norma: 'LEP, art. 106, IV; Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'obrigatorio', definitiva: 'obrigatorio' },
    avaliar: (d) => {
      if (tem(/antecedente|\bfac\b|certidao criminal|certidao (de|dos) (distribuicao|feitos|registros|processos) criminais|infoseg|sinic|folha corrida|certidao judicial criminal|consulta de antecedentes/, d.rot)) return 10;
      if (tem(/certid|consult|relatorio|informac|pesquisa/, d.rot) && tem(/antecedentes criminais|folha de antecedentes|registros criminais/, d.txt)) return 6;
      return 0;
    },
  },
  {
    chave: 'procuracao',
    nome: 'Procuração ou nomeação do defensor dativo / Defensoria',
    norma: 'Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'se_houver', definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/procuracao|substabelec|nomeacao de (defensor|advogad)|defensor dativo|termo de compromisso/, d.rot)) return 9;
      if (tem(/decis|despach/, d.rot) && tem(/nomeio .{0,60}(defensor|advogad|dativ)/, d.txt)) return 6;
      return 0;
    },
  },
  {
    chave: 'apf',
    nome: 'Auto de prisão em flagrante e nota de culpa',
    norma: 'Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'se_houver', definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/prisao em flagrante|nota de culpa|\bapf\b|comunicac\w* (de|da) (prisao|flagrante)|auto de prisao/, d.rot)) return 10;
      return 0;
    },
  },
  {
    chave: 'mandado_prisao',
    nome: 'Mandados de prisão com certidão de cumprimento',
    norma: 'Res. CNJ 113/2010, art. 1º',
    // Guia provisória pressupõe réu preso: basta o mandado ou o flagrante.
    exige: { provisoria: 'obrigatorio', definitiva: 'se_houver' },
    satisfeitoPor: ['apf'],
    avaliar: (d) => {
      if (tem(/mandado de prisao|\bbnmp\b|cumprimento (do|de) mandado de prisao/, d.rot)) return 10;
      if (tem(/certid/, d.rot) && tem(/mandado de prisao.{0,200}cumpri|cumpri o mandado de prisao|dei cumprimento ao mandado de prisao|procedi a prisao/, d.txt)) return 9;
      return 0;
    },
  },
  {
    chave: 'alvara',
    nome: 'Alvarás de soltura com certidão de cumprimento',
    norma: 'Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'se_houver', definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/alvara/, d.rot)) return 10;
      if (tem(/certid/, d.rot) && tem(/alvara de soltura.{0,200}cumpri|cumpri o alvara/, d.txt)) return 9;
      return 0;
    },
  },
  {
    chave: 'fianca',
    nome: 'Termo e guia de fiança',
    norma: 'Ato Normativo Conjunto TJES 001/2019',
    exige: { provisoria: 'se_houver', definitiva: 'se_houver' },
    avaliar: (d) => (tem(/fianca/, d.rot) ? 10 : 0),
  },
  {
    chave: 'carceraria',
    nome: 'Certidão carcerária / atestado de permanência',
    norma: 'Res. CNJ 113/2010, art. 1º',
    exige: { provisoria: 'se_houver', definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/carcerari|atestado de (permanencia|conduta|recolhimento)|relatorio de (permanencia|movimentac)/, d.rot)) return 10;
      if (tem(/certidao carceraria|atestado de permanencia/, d.txt)) return 6;
      return 0;
    },
  },
  {
    chave: 'art366',
    nome: 'Decisões de suspensão do processo e da prescrição (art. 366 do CPP)',
    norma: 'Ato Normativo Conjunto TJES 001/2019',
    exige: { provisoria: 'se_houver', definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/decis|despach/, d.rot) && tem(/art(igo)?\.?\s*366/, d.txt) && tem(/suspen/, d.txt)) return 9;
      return 0;
    },
  },
  {
    chave: 'calculo',
    nome: 'Cálculo da multa e das custas',
    norma: 'CP, art. 51; LEP, arts. 164 a 170',
    exige: { definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/calculo|contador|contadoria|conta de custas|custas finais|\bgru\b|\bmulta\b/, d.rot)) return 9;
      if (tem(/calculo da (pena de )?multa|liquidacao da multa/, d.txt)) return 6;
      return 0;
    },
  },
  {
    chave: 'honorarios',
    nome: 'Certidão de honorários do defensor dativo',
    norma: 'Prática da vara',
    exige: { definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/honorario/, d.rot) && tem(/dativ/, d.rot + ' ' + d.txt)) return 10;
      if (tem(/certid/, d.rot) && tem(/honorarios.{0,100}dativ|dativ.{0,100}honorarios/, d.txt)) return 8;
      return 0;
    },
  },
  {
    chave: 'eleitoral',
    nome: 'Comunicação à Justiça Eleitoral',
    norma: 'CF, art. 15, III',
    exige: { definitiva: 'se_houver' },
    avaliar: (d) => {
      if (tem(/eleitoral|infodip|\btre\b|direitos politicos/, d.rot)) return 10;
      if (tem(/oficio|comunicac|certid/, d.rot) && tem(/justica eleitoral|infodip|direitos politicos/, d.txt)) return 8;
      return 0;
    },
  },
];

// Item livre, para as peças escolhidas à mão.
export const OUTRAS = {
  chave: 'outras',
  nome: 'Outras peças reputadas indispensáveis',
  norma: 'LEP, art. 106, VI; Res. CNJ 113/2010, art. 1º',
  exige: { provisoria: 'se_houver', definitiva: 'se_houver' },
};

// Documentos que costumam reunir várias peças num arquivo só (inquérito,
// flagrante, autos físicos digitalizados). Esses são divididos pelos títulos
// das páginas antes da classificação.
export const RE_BLOCO = /inquerito|\bip\b|procedimento (policial|investigat)|auto de prisao em flagrante|\bapf\b|documentos? diversos|outros documentos|\banexos?\b|copia (integral|dos autos)|digitaliza|volume|autos fisicos|processo fisico|peticao inicial/;

export const PONTUACAO_MINIMA = 5;
export const PONTUACAO_SEGURA = 8;

export function itensDoModo(modo) {
  return ITENS.filter((it) => it.exige[modo]);
}
