// Regras de identificação das peças da guia de execução (versão 2).
//
// Tudo é regra fixa, sem IA. Funciona com o PDF nativo do PJe e com autos
// físicos digitalizados (texto de OCR, com erros).
//
// Cada documento (ou trecho de documento) chega às regras com:
//   rot   – nome dado pelo PJe (índice ou marcador), em minúsculas e sem acentos
//   topo  – texto do alto da 1ª página (primeiras linhas)
//   txt   – texto das duas primeiras páginas
//   ini   – primeiros 900 caracteres de txt
//   c*    – as mesmas coisas "compactadas": só letras e números, sem espaços
//           (o OCR costuma juntar ou separar palavras: "NOTADECULPA", "MAN DADO")
// A regra devolve uma pontuação. Vence a maior; mínimo 6 para entrar.

const t = (re, s) => re.test(s || '');

// Palavra "sentença" tolerante a OCR ("SENTENA", "5entena"), sem casar "presente".
const SENT = /\b[s5]ent[e3]n[cç]?a\b/;
const MANDADO = /mandado|centraldemandados/;
const POLICIAL = /delegacia|delegad\w{0,4}depolicia|autoridadepolicial|pces|ipapf|policiajudiciaria/;
const MULTA_PAGAR = /pagamento\s+d[ae]\s+(pena\s+de\s+)?multa|multa\s+criminal|recolhimento\s+da\s+multa|pagar\s+a\s+multa/;

// Tipos de documento. "secao" diz em que grupo do PDF final o documento entra.
// "identidade":
//   'estrita'    – descarta se for de outro processo ou de outra pessoa
//   'pessoa'     – pode citar outro processo (antecedentes), mas tem de ser do réu
export const TIPOS = [
  {
    chave: 'guia', secao: 'guia', nome: 'guia de recolhimento', identidade: 'estrita',
    testar: (d) => {
      if (t(/guiaparadeposito|depositojudicial|dauniao|\bgru\b|custas|darf/, d.ctopo)) return 0;
      if (t(/guiade(recolhimento|execucao|internacao)/, d.ctopo) || t(/guia de (recolhimento|execucao|internacao)/, d.rot)) return 13;
      return 0;
    },
  },
  {
    chave: 'denuncia', secao: 'denuncia', nome: 'denúncia', identidade: 'estrita',
    testar: (d) => {
      if (t(/\bdenuncia\b/, d.rot) && !t(/recebimento|rejeicao|resposta|decisao|despacho|certidao|mandado|intimacao|citacao|aditamento/, d.rot)) return 11;
      if (t(/oferec\w*\s+(a\s+presente\s+|a\s+seguinte\s+)?denuncia|denuncia\s+em\s+face\s+d/, d.txt.slice(0, 3000))) return 11;
      if (t(/^denuncia$/, d.titulo)) return 9;
      return 0;
    },
  },
  {
    chave: 'pronuncia', secao: 'pronuncia', nome: 'pronúncia', identidade: 'estrita',
    testar: (d) => {
      if (t(/impronuncia/, d.rot + d.ctopo)) return 0;
      if (t(/\bpronuncia\b|preclusao/, d.rot)) return 11;
      if (t(/pronuncio\s+o|decisao\s+de\s+pronuncia/, d.ini)) return 9;
      return 0;
    },
  },
  {
    chave: 'sentenca', secao: 'sentenca', nome: 'sentença', identidade: 'estrita',
    testar: (d) => {
      if (t(/mandado|intimacao|certid|publicacao|visualizacao|primeirainstancia|movimento|consulta|oficio|carta|guiade/, d.ctopo)) return 0;
      if (t(/\bsentenca\b/, d.rot) && !t(/intimac|mandado|certid|embargo|oficio|publicac|transit|carta|guia|ato ordinat/, d.rot)) return 12;
      if (t(SENT, d.topo) || t(/^\W*[s5]ent[e3]n/, d.titulo)) {
        return t(/vistos|relatorio|denunciou|trata-se|julgo|condeno|absolvo|dosimetria|e o relatorio/, d.txt) ? 12 : 9;
      }
      return 0;
    },
  },
  {
    chave: 'publicacao', secao: 'sentenca', nome: 'certidões de publicação/registro', identidade: 'estrita',
    testar: (d) => {
      if (t(/publicacao (da|de) sentenca|registro (da|de) sentenca/, d.rot)) return 10;
      if (t(/tornopublico|livroderegistrodesentenc|registreiaresp|registreiar\w{0,3}sent|publicadaemcartorio|sentencapublicada/, d.ctxt.slice(0, 1500))) return 10;
      return 0;
    },
  },
  {
    chave: 'acordao', secao: 'acordao', nome: 'acórdão', identidade: 'estrita',
    testar: (d) => {
      if (t(/certid|intimac|mandado|oficio/, d.rot)) return 0;
      if (t(/acordao|\bementa\b|\bvoto\b/, d.rot)) return 11;
      if (t(/^\W*(acordao|ementa)\b/, d.titulo)) return 10;
      return 0;
    },
  },
  {
    chave: 'mandado_intimacao', secao: 'intimacao', nome: 'mandado de intimação', identidade: 'estrita',
    testar: (d) => {
      const mand = t(MANDADO, d.ctopo + d.ctxt.slice(0, 1500)) || t(/capadomandado/, d.ctxt);
      if (!mand) return 0;
      // Certidão do oficial sobre o mandado: fica com a regra da certidão.
      if (t(/cert\w{0,3}d[aã]?o/, d.ctopo) && t(/oficial\w{0,4}dejusti|intimei|cumprimentoaorespeitavel/, d.ctxt)) return 0;
      if (t(MULTA_PAGAR, d.txt)) return 0;
      if (t(/prisao|alvara|citacao|citar/, d.ctopo) && !t(SENT, d.txt)) return 0;
      if (t(SENT, d.txt)) return 10;
      if (t(/capadomandado/, d.ctxt) && t(/intimacao/, d.ctxt)) return 7;
      return 0;
    },
  },
  {
    chave: 'certidao_intimacao', secao: 'intimacao', nome: 'certidão do oficial', identidade: 'estrita',
    testar: (d) => {
      const oficial = t(/oficial\w{0,4}dejusti|certida\w{0,2}mandado|cumprimentoaorespeitavelmandado/, d.ctxt) || (t(/cert\w{0,3}d[aã]?o|certifico/, d.ctopo) && t(/\bintimei\b/, d.txt));
      if (!oficial || !t(/intime|intimad|cientifiquei|dei ciencia/, d.txt)) return 0;
      if (t(MULTA_PAGAR, d.txt)) return 0;
      return t(SENT, d.txt) ? 10 : 7;
    },
  },
  {
    chave: 'recurso', secao: 'recurso', nome: 'recurso', identidade: 'estrita',
    testar: (d) => {
      if (t(/contrarraz|contra-raz/, d.rot + d.ctopo)) return 0;
      if (t(/apelac|recurso|razoes|termo de recurso|interposic/, d.rot)) return 10;
      if (t(/termodeapelacao|termoderecurso|razoesdeapelacao/, d.ctopo)) return 10;
      if (t(/recebo\s+(o|a)\s+(presente\s+)?(recurso|apelac)/, d.txt)) return 8;
      return 0;
    },
  },
  {
    chave: 'transito', secao: 'transito', nome: 'certidão de trânsito em julgado', identidade: 'estrita',
    testar: (d) => {
      if (t(/primeirainstancia|movimentos?doprocesso|listamovimentos|consultaprocessual/, d.ctopo)) return 0;
      if (t(/transit/, d.rot)) return 13;
      if (t(/cert\w{0,3}d[aã]?o|certifico/, d.ctopo + d.ctxt.slice(0, 400)) && RE_TRANSITO_CLARO.test(d.txt)) return 12;
      return 0;
    },
  },
  // ---- fase policial (vão juntos para o grupo do flagrante)
  {
    chave: 'apf', secao: 'apf', nome: 'auto de prisão em flagrante', identidade: 'estrita',
    testar: (d) => {
      if (t(/prisao em flagrante|\bapf\b|auto de prisao/, d.rot)) return 11;
      if (t(/autodeprisaoemflagrante|autodeprisao\w{0,3}flagrante|prisaoemflagrantedelito/, d.ctopo)) return 11;
      return 0;
    },
  },
  {
    chave: 'interrog_policial', secao: 'apf', nome: 'interrogatório policial', identidade: 'estrita',
    testar: (d) => {
      if (t(/interrogatorio/, d.rot) && !t(/audiencia|judicial|juizo/, d.rot)) return 11;
      if (t(/autodequalificacaoeinterrogatorio|termodeinterrogatorio|autodeinterrogatorio|termodequalificacaoeinterrogatorio/, d.ctopo)) return 11;
      return 0;
    },
  },
  {
    chave: 'nota_culpa', secao: 'apf', nome: 'nota de culpa', identidade: 'estrita',
    testar: (d) => (t(/nota de culpa/, d.rot) || t(/notadeculpa/, d.ctopo + d.ctxt.slice(0, 600)) ? 11 : 0),
  },
  {
    chave: 'fianca', secao: 'apf', nome: 'termo de fiança', identidade: 'estrita',
    testar: (d) => {
      if (t(/fianca/, d.rot)) return 11;
      if (t(/termo\w{0,4}certidaodefian|termodefian|arbitramentodefian|certidaodefian/, d.ctopo)) return 11;
      return 0;
    },
  },
  {
    chave: 'guia_fianca', secao: 'apf', nome: 'guia de fiança', identidade: 'estrita',
    testar: (d) => (t(/guiaparadeposito|depositojudicial/, d.ctopo + d.ctxt.slice(0, 600)) && t(/fian[cç]?a/, d.txt) ? 10 : 0),
  },
  {
    chave: 'bvp', secao: 'apf', nome: 'boletim de vida pregressa', identidade: 'estrita',
    testar: (d) => (t(/vida pregressa|boletim individual/, d.rot) || t(/boletimdevidapregressa|boletimindividual/, d.ctopo) ? 10 : 0),
  },
  {
    chave: 'declaracao_policial', secao: 'apf', nome: 'termos de declaração', identidade: 'livre',
    testar: (d) => (t(POLICIAL, d.ctopo + d.ctxt.slice(0, 900)) && t(/termodedeclarac|termodedepoimento|oitivadocondutor|termodeoitiva/, d.ctopo) ? 9 : 0),
  },
  {
    chave: 'despacho_policial', secao: 'apf', nome: 'despacho da autoridade policial', identidade: 'livre',
    testar: (d) => (t(POLICIAL, d.ctopo + d.ctxt.slice(0, 600)) && t(/tomeiconhecimento|ratifico|julgocompetente|despachodaautoridade/, d.ctxt) ? 7 : 0),
  },
  // ---- mandados de prisão e alvarás
  {
    chave: 'mandado_prisao', secao: 'mandados', nome: 'mandado de prisão', identidade: 'estrita',
    testar: (d) => {
      if (t(/bnmp|banconacional|policiacivil|naoforamencontrados/, d.ctopo + d.ctxt.slice(0, 800))) return 0;
      if (t(/mandado de prisao/, d.rot) || t(/mandadodeprisao/, d.ctopo)) return 11;
      if (t(/cert\w{0,3}dao|certifico/, d.ctopo) && t(/mandado de prisao.{0,200}cumpri|cumpri o mandado de prisao|dei cumprimento ao mandado de prisao/, d.txt)) return 10;
      return 0;
    },
  },
  {
    chave: 'alvara', secao: 'mandados', nome: 'alvará de soltura', identidade: 'estrita',
    testar: (d) => (t(/alvara/, d.rot) || t(/alvaradesoltura/, d.ctopo) ? 11 : 0),
  },
  // ---- audiência
  {
    chave: 'ata_aij', secao: 'aij', nome: 'ata da audiência de instrução e julgamento', identidade: 'estrita',
    testar: (d) => {
      if (t(/custodia/, d.rot + d.ctopo)) return 0;
      if (t(/(termo|ata) d[ae] audiencia|audiencia de instrucao|assentada/, d.rot)) return 11;
      if (t(/(termo|ata)d[ae]audiencia|audienciadeinstrucao|assentada/, d.ctopo)) return 11;
      if (RE_ATA_FORTE.test(d.ini)) return 11;
      return 0;
    },
  },
  {
    chave: 'art366', secao: 'art366', nome: 'decisão do art. 366 do CPP', identidade: 'estrita',
    testar: (d) => (t(/decisao|despacho/, d.ctopo + d.rot) && t(/art(igo)?\.?\s*366/, d.txt) && t(/suspen/, d.txt) ? 9 : 0),
  },
  // ---- defesa
  {
    chave: 'dativo_nomeacao', secao: 'defesa', nome: 'nomeação do dativo', identidade: 'estrita',
    testar: (d) => (t(/nomeio\w{0,8}advogad\w{0,3}dativ|nomeio\w{0,8}defensordativ|advogad\w{0,3}dativ\w{0,3}nomead|nomeacaodedefensor|nomeacaodeadvogad/, d.ctxt) ? 9 : 0),
  },
  {
    chave: 'dativo_honorarios', secao: 'defesa', nome: 'certidão de honorários', identidade: 'estrita',
    testar: (d) => (t(/honorari\w{0,6}dativ|certidaodeatuacao|dativ\w{0,40}honorari/, d.ctxt.slice(0, 1500)) && t(/cert\w{0,3}d[aã]?o|certifico/, d.ctopo + d.ctxt.slice(0, 800)) ? 10 : 0),
  },
  {
    chave: 'procuracao', secao: 'defesa', nome: 'procuração', identidade: 'estrita',
    testar: (d) => (t(/procuracao|substabelec/, d.rot) || t(/^\W*(procuracao|substabelecimento)\b/, d.titulo) ? 10 : 0),
  },
  // ---- antecedentes (podem citar outros processos, mas têm de ser do réu)
  {
    chave: 'ant_ficha', secao: 'antecedentes', nome: 'ficha', identidade: 'pessoa',
    testar: (d) => (t(/policiacivil/, d.ctopo.slice(0, 40)) && t(/prontuario|numerodocontrole|individuo|filiacao|antecedent|mae/, d.ctxt) ? 10 : 0),
  },
  {
    chave: 'ant_bnmp', secao: 'antecedentes', nome: 'BNMP', identidade: 'pessoa',
    testar: (d) => (t(/banconacionaldemonitoramento|bnmp/, d.ctopo + d.ctxt.slice(0, 600)) && t(/pesquisa|resultado|encontrad/, d.ctxt) ? 10 : 0),
  },
  {
    chave: 'ant_certidao', secao: 'antecedentes', nome: 'certidão de antecedentes', identidade: 'pessoa',
    testar: (d) => {
      if (t(/antecedente|\bfac\b|certidao criminal|folha corrida|infoseg|sinic/, d.rot)) return 10;
      if (t(/certidaodeantecedentes|folhadeantecedentes|antecedentescriminais|certidaojudicialcriminal|certidaonegativacriminal|infopen|sinic|infoseg/, d.ctopo + d.ctxt.slice(0, 800))) return 10;
      return 0;
    },
  },
  {
    chave: 'ant_processo', secao: 'antecedentes', nome: 'processo', identidade: 'pessoa',
    // Consulta de outro processo do réu (o motor só aceita se o número for diferente do processo da guia).
    testar: (d) => (d.outroProcesso && t(/primeirainstancia|movimentos?doprocesso|listamovimentos|consultaprocessual|foramencontrados|consultadeprocessos/, d.ctopo + d.ctxt.slice(0, 900)) ? 10 : 0),
  },
  {
    chave: 'carceraria', secao: 'carceraria', nome: 'certidão carcerária', identidade: 'estrita',
    testar: (d) => (t(/carcerari|atestado de (permanencia|conduta)/, d.rot) || t(/certidaocarcerari|atestadodepermanencia|atestadodeconduta|relatoriodepermanencia/, d.ctopo + d.ctxt.slice(0, 600)) ? 10 : 0),
  },
  // ---- multa e comunicações
  {
    chave: 'calculo', secao: 'calculo', nome: 'cálculo da multa', identidade: 'estrita',
    testar: (d) => {
      if (t(/calculo|contador|contadoria|custas finais|\bmulta\b/, d.rot)) return 10;
      if (t(/calculon[o0]?\d{4}|calculodamulta|calculodapenademulta|dadosinformadosparaocalculo|demonstrativodecalculo/, d.ctopo + d.ctxt.slice(0, 800))) return 10;
      return 0;
    },
  },
  {
    chave: 'mandado_multa', secao: 'calculo', nome: 'mandado de intimação', identidade: 'estrita',
    testar: (d) => (t(MANDADO, d.ctxt) && t(MULTA_PAGAR, d.txt) ? 10 : 0),
  },
  {
    chave: 'tse', secao: 'tse', nome: 'comunicação ao TSE', identidade: 'estrita',
    testar: (d) => (t(/eleitoral|infodip|direitos politicos/, d.rot) || t(/tribunalsuperioreleitoral|comunicacaoajusti\w{0,3}eleitoral|comprovantedecomun\w{0,6}ajusti|infodip/, d.ctopo + d.ctxt.slice(0, 900)) ? 10 : 0),
  },
];

// Certidão que afirma o trânsito, escrita por extenso.
export const RE_TRANSITO_CLARO = /transitou\s*em\s*julgado|transitad[ao]\s*em\s*julgado|certidao\s*de\s*transito|operou-se\s*o\s*transito|passou\s*em\s*julgado/;
// O mesmo, com tolerância ao OCR de carimbos ("pessOtJ em juigado"), no texto compactado.
export const RE_TRANSITO_OCR = /(transit\w{0,6}|pass\w{0,4}|pess\w{0,4}|autos\w{0,14})em\w{0,2}j[uv][il1|]?g?[a-z]?ado/;
// Abertura típica de ata: "Aos 17 dias de agosto de 2021, às 9h40min, na sala de audiências".
export const RE_ATA_FORTE = /dia\s+\d{1,2}.{0,40}\d{4}.{0,15}\d{1,2}\s?h\s?\d{0,2}.{0,60}sala de audiencia|abertos? os trabalhos da audiencia|trabalhos da audiencia/;

// Grupos do PDF final, na ordem em que aparecem (modelo: guia montada pelo cartório).
// "exige": por tipo de guia, 'obrigatorio' (alerta vermelho) ou 'se_houver'.
export const SECOES = [
  { chave: 'guia', exige: { definitiva: 'obrigatorio', provisoria: 'obrigatorio' } },
  { chave: 'denuncia', exige: { definitiva: 'obrigatorio', provisoria: 'obrigatorio' } },
  { chave: 'pronuncia', exige: { definitiva: 'se_houver', provisoria: 'se_houver' } },
  { chave: 'sentenca', exige: { definitiva: 'obrigatorio', provisoria: 'obrigatorio' }, precisa: 'sentenca' },
  { chave: 'acordao', exige: { definitiva: 'se_houver', provisoria: 'se_houver' } },
  { chave: 'intimacao', exige: { definitiva: 'obrigatorio', provisoria: 'se_houver' } },
  { chave: 'recurso', exige: { provisoria: 'se_houver' } },
  { chave: 'transito', exige: { definitiva: 'obrigatorio' } },
  { chave: 'apf', exige: { definitiva: 'se_houver', provisoria: 'se_houver' } },
  { chave: 'mandados', exige: { definitiva: 'se_houver', provisoria: 'obrigatorio' }, supridoPor: 'apf' },
  { chave: 'aij', exige: { definitiva: 'obrigatorio', provisoria: 'obrigatorio' } },
  { chave: 'art366', exige: { definitiva: 'se_houver', provisoria: 'se_houver' } },
  { chave: 'defesa', exige: { definitiva: 'se_houver', provisoria: 'se_houver' } },
  { chave: 'antecedentes', exige: { definitiva: 'obrigatorio', provisoria: 'obrigatorio' } },
  { chave: 'carceraria', exige: { definitiva: 'se_houver', provisoria: 'se_houver' } },
  { chave: 'calculo', exige: { definitiva: 'se_houver' } },
  { chave: 'tse', exige: { definitiva: 'se_houver' } },
  { chave: 'outras', exige: { definitiva: 'se_houver', provisoria: 'se_houver' } },
];

// Nome de cada grupo na tela e no índice. "info" traz o que foi achado no processo.
export function tituloSecao(chave, info, modo) {
  const tem = (k) => info.tipos.has(k);
  switch (chave) {
    case 'guia': return `Guia de Recolhimento ${modo === 'provisoria' ? 'Provisória' : 'Definitiva'}`;
    case 'denuncia': return 'Denúncia';
    case 'pronuncia': return 'Pronúncia e certidão de preclusão';
    case 'sentenca': return tem('publicacao') ? 'Sentença + certidões de publicação/registro' : 'Sentença';
    case 'acordao': return 'Acórdão';
    case 'intimacao': {
      const p = [tem('mandado_intimacao') && 'mandado', tem('certidao_intimacao') && 'certidão do oficial'].filter(Boolean);
      return p.length ? `Intimação da sentença (${p.join(' e ')})` : 'Intimação da sentença';
    }
    case 'recurso': return 'Recurso e decisão que o recebe';
    case 'transito': {
      const nota = [info.carimbo && 'carimbo', info.dataTransito && `sentença transitou em ${info.dataTransito}`].filter(Boolean).join(' – ');
      return `Certidão de trânsito em julgado${nota ? ` (${nota})` : ''}`;
    }
    case 'apf': {
      const p = [];
      if (tem('apf')) p.push('auto de prisão em flagrante');
      if (tem('interrog_policial')) p.push('interrogatório policial');
      if (tem('nota_culpa')) p.push('nota de culpa');
      if (tem('fianca') && tem('guia_fianca')) p.push('termo e guia de fiança');
      else if (tem('fianca')) p.push('termo de fiança');
      else if (tem('guia_fianca')) p.push('guia de fiança');
      if (!p.length) p.push('peças da fase policial');
      const s = p.join(', ');
      return s[0].toUpperCase() + s.slice(1);
    }
    case 'mandados': {
      const p = [tem('mandado_prisao') && 'Mandados de prisão', tem('alvara') && 'alvarás de soltura'].filter(Boolean);
      return p.length ? p.join(' e ') : 'Mandados de prisão e alvarás';
    }
    case 'aij': return info.datasAudiencia.length === 1 ? `Ata da AIJ de ${info.datasAudiencia[0]}` : 'Atas das audiências de instrução e julgamento';
    case 'art366': return 'Decisões de suspensão (art. 366 do CPP)';
    case 'defesa': {
      const p = [];
      if (tem('procuracao')) p.push('procuração');
      if (tem('dativo_nomeacao')) p.push('nomeação do dativo');
      if (tem('dativo_honorarios')) p.push('certidão de honorários');
      const s = p.length ? p.join(' e ') : 'defesa constituída ou dativa';
      return s[0].toUpperCase() + s.slice(1);
    }
    case 'antecedentes': {
      const p = [tem('ant_ficha') && 'ficha', tem('ant_bnmp') && 'BNMP', tem('ant_certidao') && 'certidões',
        info.outrosProcessos.length && `processo${info.outrosProcessos.length > 1 ? 's' : ''} ${info.outrosProcessos.join(', ')}`].filter(Boolean);
      return p.length ? `Antecedentes (${p.join(', ')})` : 'Antecedentes';
    }
    case 'carceraria': return 'Certidão carcerária';
    case 'calculo': return tem('mandado_multa') ? 'Cálculo da multa e mandado de intimação' : 'Cálculo da multa';
    case 'tse': return 'Comunicação ao TSE';
    case 'outras': return 'Outras peças';
    default: return chave;
  }
}

// Nome da peça na lista de conferência, quando nada foi achado.
export const NOME_FALTA = {
  guia: 'Guia de recolhimento (do processo e do réu)',
  denuncia: 'Denúncia',
  sentenca: 'Sentença',
  intimacao: 'Intimação da sentença',
  transito: 'Certidão de trânsito em julgado',
  mandados: 'Mandado de prisão cumprido ou auto de flagrante (réu preso)',
  aij: 'Ata da audiência (interrogatório em juízo)',
  antecedentes: 'Antecedentes',
};

export const NORMA = {
  guia: 'LEP, arts. 105 e 106',
  denuncia: 'LEP, art. 106, III',
  sentenca: 'LEP, art. 106, III',
  intimacao: 'comprova a ciência do réu',
  transito: 'LEP, art. 106, III',
  apf: 'Res. CNJ 113/2010, art. 1º',
  mandados: 'Res. CNJ 113/2010, art. 1º',
  aij: 'Res. CNJ 113/2010, art. 1º',
  defesa: 'Res. CNJ 113/2010, art. 1º',
  antecedentes: 'LEP, art. 106, IV',
  carceraria: 'Res. CNJ 113/2010, art. 1º',
  art366: 'Ato Normativo Conjunto TJES 001/2019',
  calculo: 'CP, art. 51',
  tse: 'CF, art. 15, III',
  pronuncia: 'Res. CNJ 113/2010, art. 1º',
  acordao: 'Res. CNJ 113/2010, art. 1º',
  recurso: 'Res. CNJ 113/2010 (guia provisória)',
  outras: 'LEP, art. 106, VI',
};

// Palavras que, sozinhas numa linha curta do alto da página, indicam começo de documento.
export const ABERTURAS_LINHA = [
  'senten', 'despacho', 'decisao', 'certidao', 'certifico', 'mandado', 'capadomandado', 'termode', 'termoe', 'autode',
  'notadeculpa', 'oficio', 'atade', 'calculo', 'comprovante', 'alvara', 'publicacao', 'relatorio', 'laudo',
  'procuracao', 'substabelecimento', 'excelentissim', 'exmo', 'guiade', 'guiapara', 'boletim', 'juntada', 'conclus',
  'remessa', 'recebiment', 'intimacao', 'edital', 'cartaprecatoria', 'peticao', 'policiacivil', 'acordao', 'ementa',
  'interrogatorio', 'alegacoes', 'memoriais', 'respostaaacusacao', 'defesaprevia', 'atoordinatorio',
  'portaria', 'requisicao', 'assentada', 'folhadeantecedentes', 'atestado',
];
// Expressões que, em qualquer lugar do alto da página, indicam começo de documento.
export const ABERTURAS_TOPO = /capadomandado|visua\w{2,14}(documento|docurnento|ducumento)|primeirainstancia|banconacionaldemonitoramento|tribunalsuperioreleitoral|comprovantedecomun|guiade(recolhimento|execucao|internacao)|notadeculpa|autodeprisao|autodequalificacao|termodedeclarac|termo\w{0,4}certidaodefian|guiaparadeposito|calculon[o0]?\d{4}|conselhonacionaldejustica\w{0,40}guia/;

// Documentos do PJe que juntam várias peças num arquivo só: são divididos pelas aberturas das páginas.
export const RE_BLOCO = /inquerito|\bip\b|procedimento (policial|investigat)|auto de prisao em flagrante|\bapf\b|documentos? diversos|outros documentos|\banexos?\b|copia (integral|dos autos)|digitaliza|volume|autos fisicos|processo fisico|migrad/;

export const PONTUACAO_MINIMA = 6;
export const PONTUACAO_SEGURA = 9;

export function secoesDoModo(modo) {
  return SECOES.filter((s) => s.exige[modo]);
}
