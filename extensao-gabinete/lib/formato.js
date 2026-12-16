// Converte a minuta (texto com marcações simples) para HTML e para .docx
// no padrão de formatação do gabinete: título do ato em 26, títulos em MAIÚSCULAS
// seguidos de parágrafo em branco, corpo justificado, citações com recuo de 4 cm.

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const maiusc = (s) => s.toLocaleUpperCase('pt-BR');

/** Texto marcado -> blocos. */
export function analisar(texto) {
  const linhas = String(texto || '').replace(/\r/g, '').split('\n');
  const blocos = [];
  let viuTitulo = false;
  let tabela = null;
  const fechaTabela = () => { if (tabela) { blocos.push({ tipo: 'tabela', linhas: tabela }); tabela = null; } };

  // Fecho (local/data e assinatura): a partir da última linha "data da assinatura" ou "Cidade, 1º de ... de 2026".
  let iFecho = -1;
  linhas.forEach((l, i) => { if (/data da assinatura|assinado eletronicamente|^[^.]{2,60},\s*\d{1,2}º? de [a-zç]+ de \d{4}\.?$/i.test(l.trim())) iFecho = i; });

  linhas.forEach((bruta, i) => {
    const l = bruta.trim();
    if (/^\|.*\|$/.test(l)) {
      if (/^\|[\s:|-]+\|$/.test(l)) return; // linha separadora
      tabela = tabela || [];
      tabela.push(l.slice(1, -1).split('|').map((c) => c.trim()));
      return;
    }
    fechaTabela();
    if (!l) return;
    let m;
    if ((m = l.match(/^#\s+(.+)/))) { blocos.push({ tipo: 'titulo', texto: maiusc(m[1].replace(/\*\*/g, '').replace(/^-+|-+$/g, '').trim()) }); viuTitulo = true; }
    else if ((m = l.match(/^#{2,4}\s+(.+)/))) blocos.push({ tipo: 'h', texto: maiusc(m[1].replace(/\*\*/g, '')) });
    else if ((m = l.match(/^>\s?(.*)/))) blocos.push({ tipo: 'cit', texto: m[1] });
    else if (!viuTitulo && blocos.every((b) => b.tipo === 'cab')) blocos.push({ tipo: 'cab', texto: l });
    else if (iFecho >= 0 && i >= iFecho) blocos.push({ tipo: 'fecho', texto: l });
    else if (/^([a-z]|\d{1,2}|[ivx]{1,4})\)\s/i.test(l) || /^[-•]\s/.test(l)) blocos.push({ tipo: 'alinea', texto: l.replace(/^[-•]\s/, '– ') });
    else blocos.push({ tipo: 'p', texto: l });
  });
  fechaTabela();
  // Sem "# ": não havia cabeçalho de verdade.
  if (!viuTitulo) blocos.forEach((b) => { if (b.tipo === 'cab') b.tipo = 'p'; });
  return blocos;
}

/** Trechos inline: **negrito** e marcadores [CONFERIR ...] / [PREENCHER ...]. */
function trechos(texto) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|\[(?:CONFERIR|PREENCHER)[^\]]*\])/g;
  let pos = 0, m;
  while ((m = re.exec(texto))) {
    if (m.index > pos) out.push({ t: texto.slice(pos, m.index) });
    if (m[0].startsWith('**')) out.push({ t: m[0].slice(2, -2), b: true });
    else out.push({ t: m[0], b: true, marca: true });
    pos = m.index + m[0].length;
  }
  if (pos < texto.length) out.push({ t: texto.slice(pos) });
  return out;
}

// ---------- HTML (prévia, copiar e colar no editor do PJe) ----------

export function paraHTML(texto, f) {
  const base = `font-family:'${f.fonte}',serif;font-size:${f.tamanho}pt;line-height:${f.entrelinha};margin:0;`;
  const inl = (t) => trechos(t).map((x) => {
    const s = esc(x.t);
    if (x.marca) return `<b style="background:#fff200">${s}</b>`;
    return x.b ? `<b>${s}</b>` : s;
  }).join('');
  const vazio = `<p style="${base}">&nbsp;</p>`;
  return analisar(texto).map((b) => {
    switch (b.tipo) {
      case 'titulo': return `<p style="${base}text-align:center;font-size:${f.tamanhoTitulo}pt;font-weight:bold;">${inl(b.texto)}</p>${vazio}`;
      case 'h': return `<p style="${base}text-align:justify;font-weight:bold;">${inl(b.texto)}</p>${vazio}`;
      case 'cab': return `<p style="${base}">${inl(b.texto)}</p>`;
      case 'cit': return `<p style="${base}line-height:1;text-align:justify;margin-left:${f.recuoCitacaoCm}cm;margin-bottom:8pt;">${inl(b.texto)}</p>`;
      case 'alinea': return `<p style="${base}text-align:justify;margin-left:${f.recuoAlineaCm}cm;margin-bottom:6pt;">${inl(b.texto)}</p>`;
      case 'fecho': return `<p style="${base}text-align:center;">${inl(b.texto)}</p>`;
      case 'tabela': return `<table style="border-collapse:collapse;margin:6pt 0;">${b.linhas.map((ln, i) => `<tr>${ln.map((c) => `<td style="${base}border:1px solid #000;padding:2pt 5pt;${i === 0 ? 'font-weight:bold;' : ''}">${inl(c)}</td>`).join('')}</tr>`).join('')}</table>`;
      default: return `<p style="${base}text-align:justify;text-indent:${f.recuoPrimeiraLinhaCm}cm;margin-bottom:6pt;">${inl(b.texto)}</p>`;
    }
  }).join('\n');
}

// ---------- DOCX ----------

const cm = (v) => Math.round(Number(v) * 567);

function runsXML(texto, f, extra = '') {
  return trechos(texto).map((x) => {
    const rpr = `<w:rPr><w:rFonts w:ascii="${esc(f.fonte)}" w:hAnsi="${esc(f.fonte)}" w:cs="${esc(f.fonte)}"/>${x.b ? '<w:b/><w:bCs/>' : ''}${x.marca ? '<w:highlight w:val="yellow"/>' : ''}${extra}</w:rPr>`;
    return `<w:r>${rpr}<w:t xml:space="preserve">${esc(x.t)}</w:t></w:r>`;
  }).join('');
}

function pXML(texto, f, { jc = 'both', ind = '', linha = f.entrelinha, depois = 120, tam = f.tamanho, negrito = false } = {}) {
  const sz = `<w:sz w:val="${tam * 2}"/><w:szCs w:val="${tam * 2}"/>`;
  const ppr = `<w:pPr><w:spacing w:before="0" w:after="${depois}" w:line="${Math.round(240 * linha)}" w:lineRule="auto"/>${ind}<w:jc w:val="${jc}"/><w:rPr>${sz}</w:rPr></w:pPr>`;
  return `<w:p>${ppr}${runsXML(texto, f, (negrito ? '<w:b/><w:bCs/>' : '') + sz)}</w:p>`;
}

const vazioXML = (f) => pXML('', f, { depois: 0 });

export function documentXML(texto, f) {
  const corpo = analisar(texto).map((b) => {
    switch (b.tipo) {
      case 'titulo': return pXML(b.texto, f, { jc: 'center', tam: f.tamanhoTitulo, negrito: true, depois: 0 }) + vazioXML(f);
      case 'h': return pXML(b.texto, f, { negrito: true, depois: 0 }) + vazioXML(f);
      case 'cab': return pXML(b.texto, f, { jc: 'left', depois: 0 });
      case 'cit': return pXML(b.texto, f, { ind: `<w:ind w:left="${cm(f.recuoCitacaoCm)}"/>`, linha: 1, depois: 160 });
      case 'alinea': return pXML(b.texto, f, { ind: `<w:ind w:left="${cm(f.recuoAlineaCm)}"/>` });
      case 'fecho': return pXML(b.texto, f, { jc: 'center', depois: 0 });
      case 'tabela': {
        const borda = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((l) => `<w:${l} w:val="single" w:sz="4" w:space="0" w:color="000000"/>`).join('');
        const ncol = Math.max(...b.linhas.map((l) => l.length));
        const larg = Math.floor(9071 / ncol); // largura útil da página A4 com as margens do gabinete
        const grade = `<w:tblGrid>${Array.from({ length: ncol }, () => `<w:gridCol w:w="${larg}"/>`).join('')}</w:tblGrid>`;
        const linhas = b.linhas.map((ln, i) => `<w:tr>${Array.from({ length: ncol }, (_, k) => `<w:tc><w:tcPr><w:tcW w:w="${larg}" w:type="dxa"/></w:tcPr>${pXML(ln[k] ?? '', f, { jc: 'left', linha: 1, depois: 0, negrito: i === 0 })}</w:tc>`).join('')}</w:tr>`).join('');
        return `<w:tbl><w:tblPr><w:tblW w:w="${larg * ncol}" w:type="dxa"/><w:tblBorders>${borda}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr>${grade}${linhas}</w:tbl>${vazioXML(f)}`;
      }
      default: return pXML(b.texto, f, { ind: `<w:ind w:firstLine="${cm(f.recuoPrimeiraLinhaCm)}"/>` });
    }
  }).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${corpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1701" w:right="1134" w:bottom="1134" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}

function stylesXML(f) {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${esc(f.fonte)}" w:hAnsi="${esc(f.fonte)}" w:cs="${esc(f.fonte)}" w:eastAsia="${esc(f.fonte)}"/><w:sz w:val="${f.tamanho * 2}"/><w:szCs w:val="${f.tamanho * 2}"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
}

// ZIP sem compressão (suficiente para .docx).
const TABELA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABELA_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export function zip(arquivos) {
  const enc = new TextEncoder();
  const partes = [], central = [];
  let pos = 0;
  for (const [nome, conteudo] of arquivos) {
    const n = enc.encode(nome);
    const d = typeof conteudo === 'string' ? enc.encode(conteudo) : conteudo;
    const crc = crc32(d);
    const loc = new DataView(new ArrayBuffer(30));
    loc.setUint32(0, 0x04034b50, true); loc.setUint16(4, 20, true); loc.setUint16(6, 0x0800, true);
    loc.setUint32(14, crc, true); loc.setUint32(18, d.length, true); loc.setUint32(22, d.length, true); loc.setUint16(26, n.length, true);
    partes.push(new Uint8Array(loc.buffer), n, d);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, d.length, true); cen.setUint32(24, d.length, true); cen.setUint16(28, n.length, true);
    cen.setUint32(42, pos, true);
    central.push(new Uint8Array(cen.buffer), n);
    pos += 30 + n.length + d.length;
  }
  const tamCentral = central.reduce((s, p) => s + p.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamCentral, true); fim.setUint32(16, pos, true);
  return new Blob([...partes, ...central, new Uint8Array(fim.buffer)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

export function paraDocx(texto, f) {
  return zip([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['word/document.xml', documentXML(texto, f)],
    ['word/styles.xml', stylesXML(f)],
  ]);
}
