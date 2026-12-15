// Gera os PDFs do material complementar (capa + conteúdo sobre papel timbrado UniFAMESC).
// Uso: node build/build.js [id ...]   (sem argumentos: todos)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src'), OUT = path.join(ROOT, 'pdf'), TMP = path.join(__dirname, '.cache');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });

const DISC = 'Prática Jurídica Simulada IV – Penal';
const DOCS = [
  { id: 'plano', file: '00-Plano-de-Ensino-e-Cronograma-2027-1', label: 'Documento 00', short: 'Plano de Ensino' },
  ...Array.from({ length: 10 }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return { id: 'caderno-' + n, label: 'Caderno ' + n, short: 'Caderno ' + n };
  }),
  { id: 'casos', file: '11-Banco-de-Casos-e-Espelhos-USO-DO-PROFESSOR', label: 'Uso do professor', short: 'Banco de Casos', prof: true },
  { id: 'folha', file: '12-Folha-de-Resposta-Manuscrita', label: 'Folha de resposta', short: 'Folha de Resposta', noToc: true },
];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const slug = s => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');

function meta(html) {
  const m = html.match(/<!--([\s\S]*?)-->/); const o = {};
  if (m) m[1].split('|').forEach(kv => { const i = kv.indexOf(':'); if (i > 0) o[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); });
  return o;
}

function openingPage(d, m, heads, pages) {
  if (d.noToc) return '';
  const items = heads.map((h, i) => `<li><span class="tt">${esc(h.charAt(0) + h.slice(1).toLowerCase())}</span><span class="pg">${pages && pages[i] ? pages[i] : ''}</span></li>`).join('');
  return `<section class="open">
  <p class="kick">${d.prof ? 'Documento reservado ao professor · não distribuir' : esc(d.label) + ' · Material complementar obrigatório'}</p>
  <h1>${esc(m.titulo || d.short)}</h1>
  ${m.subtitulo ? `<p class="sub">${esc(m.subtitulo)}</p>` : ''}
  <div class="meta">
    <div><b>Disciplina</b>${DISC}<br>Curso de Direito · 9º período · noite · 2027/1</div>
    <div><b>Professor</b>Milton Barros<br>UniFAMESC · Campus Bom Jesus do Itabapoana/RJ</div>
    ${m.aulas ? `<div style="grid-column:1/3"><b>Encontros relacionados</b>${esc(m.aulas)}</div>` : ''}
  </div>
  <div class="toc${heads.length > 11 ? ' two' : ''}"><p class="th">SUMÁRIO</p><ol>${items}</ol></div>
  ${d.prof ? '' : `<div class="box tip"><p class="bt">Como estudar este material</p>
    <p>Leia o caderno antes do encontro indicado no cronograma e traga suas dúvidas anotadas. Resolva os exercícios sem consultar o gabarito e, depois, corrija-se com ele. Toda peça prática deve ser redigida à mão, na folha de resposta pautada (150 linhas), como no Exame de Ordem. Este material é leitura obrigatória e integra o conteúdo avaliado nas etapas N1 e N2.</p></div>`}
</section>`;
}

function page(d, m, body, heads, pages) {
  const css = (fs.readFileSync(path.join(__dirname, 'fonts.css'), 'utf8') + fs.readFileSync(path.join(__dirname, 'doc.css'), 'utf8')).replace(/\.\.\/assets/g, 'file://' + ROOT + '/assets');
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(m.titulo || d.short)}</title><style>${css}</style></head>
<body>${openingPage(d, m, heads, pages)}${body}</body></html>`;
}

function coverHtml(d, m) {
  const bg = 'file://' + ROOT + '/assets/capa.jpg';
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>
${fs.readFileSync(path.join(__dirname, 'fonts.css'), 'utf8').replace(/\.\.\/assets/g, 'file://' + ROOT + '/assets')}
@page{size:A4;margin:0}html,body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.c{width:210mm;height:297mm;position:relative;background:url(${bg}) center/100% 100% no-repeat;font-family:IN,Arial,sans-serif;color:#fff;overflow:hidden}
.blk{position:absolute;left:31mm;right:28mm;top:188mm}
.k{font-size:8.2pt;font-weight:700;letter-spacing:.2em;color:#29b3ea;margin:0 0 4mm}
.d{font-family:SSerif,serif;font-size:24pt;font-weight:650;line-height:1.05;margin:0}
.d span{color:#29b3ea}
.r{width:22mm;height:1.1mm;background:#29b3ea;margin:6mm 0 5mm}
.m{font-size:8pt;font-weight:800;letter-spacing:.22em;margin:0 0 2.5mm;color:#cfe6f7}
.n{font-size:10pt;font-weight:600;color:#29b3ea;letter-spacing:.08em;margin:0 0 1mm;text-transform:uppercase}
.t{font-family:SSerif,serif;font-size:19pt;font-weight:600;line-height:1.15;margin:0 0 2.5mm}
.s{font-size:10pt;line-height:1.45;color:#d6e4f0;margin:0;max-width:150mm}
.f{position:absolute;left:31mm;right:28mm;bottom:20mm;display:flex;justify-content:space-between;font-size:8.4pt;color:#d6e4f0;letter-spacing:.03em}
.f b{color:#fff;font-weight:650}
</style></head><body><div class="c">
<div class="blk">
 <p class="k">CURSO DE DIREITO · 9º PERÍODO · SEMESTRE 2027/1</p>
 <p class="d">Prática Jurídica Simulada IV <span>– Penal</span></p>
 <div class="r"></div>
 <p class="m">${d.prof ? 'DOCUMENTO RESERVADO AO PROFESSOR' : 'MATERIAL COMPLEMENTAR OBRIGATÓRIO'}</p>
 <p class="n">${esc(d.label)}</p>
 <p class="t">${esc(m.titulo || d.short)}</p>
 ${m.subtitulo ? `<p class="s">${esc(m.subtitulo)}</p>` : ''}
</div>
<div class="f"><span><b>Prof. Milton Barros</b> · Campus Bom Jesus do Itabapoana/RJ</span><span>Atualizado em dezembro de 2026</span></div>
</div></body></html>`;
}

const footer = short => `<div style="width:100%;font-family:Inter,Arial,sans-serif;font-size:7.2pt;color:#5b6577;padding:0 22mm 0 25mm;display:flex;justify-content:space-between;align-items:flex-start;height:100%;-webkit-print-color-adjust:exact">
<span style="padding-top:2.2mm">${DISC} · ${short}</span><span style="padding-top:2.2mm;color:#004181;font-weight:600">Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>`;

const pdfOpts = (short, extra = {}) => ({
  format: 'A4', printBackground: true, preferCSSPageSize: false, outline: true, tagged: true,
  margin: { top: '37mm', bottom: '42mm', left: '25mm', right: '22mm' },
  ...extra,
});

(async () => {
  const want = process.argv.slice(2);
  const browser = await chromium.launch();
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  for (const d of DOCS) {
    if (want.length && !want.includes(d.id)) continue;
    const srcFile = path.join(SRC, d.id + '.html');
    if (!fs.existsSync(srcFile)) { console.log('-- sem fonte:', d.id); continue; }
    const body = fs.readFileSync(srcFile, 'utf8');
    const m = meta(body);
    const heads = [...body.matchAll(/<h2 class="bar">([\s\S]*?)<\/h2>/g)].map(x => x[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').trim());
    const tmpHtml = path.join(TMP, d.id + '.html'), tmpPdf = path.join(TMP, d.id + '.pdf');
    // 1ª passada (números provisórios no sumário) -> localiza títulos -> 2ª passada
    fs.writeFileSync(tmpHtml, page(d, m, body, heads, d.noToc ? null : heads.map(() => '00')));
    await pg.goto('file://' + tmpHtml); await pg.evaluate(() => document.fonts.ready);
    await pg.pdf({ path: tmpPdf, ...pdfOpts(d.short) });
    let pages = null;
    if (!d.noToc) {
      pages = JSON.parse(execFileSync('python3', [path.join(__dirname, 'find_pages.py'), tmpPdf, JSON.stringify(heads), '1']).toString()).pages;
      fs.writeFileSync(tmpHtml, page(d, m, body, heads, pages));
      await pg.goto('file://' + tmpHtml); await pg.evaluate(() => document.fonts.ready);
      await pg.pdf({ path: tmpPdf, ...pdfOpts(d.short) });
    }
    // capa
    const cHtml = path.join(TMP, d.id + '-capa.html'), cPdf = path.join(TMP, d.id + '-capa.pdf');
    fs.writeFileSync(cHtml, coverHtml(d, m));
    await pg.goto('file://' + cHtml); await pg.evaluate(() => document.fonts.ready);
    await pg.pdf({ path: cPdf, width: '210mm', height: '297mm', printBackground: true, margin: { top: 0, bottom: 0, left: 0, right: 0 } });
    const name = (d.file || (d.label.replace(' ', '-') + '-' + slug(m.titulo || d.short))) + '.pdf';
    const title = `${DISC} — ${d.label}: ${m.titulo || d.short}`;
    console.log(execFileSync('python3', [path.join(__dirname, 'finish.py'), tmpPdf, cPdf, path.join(OUT, name), title, d.prof ? 'Documento reservado ao professor · UniFAMESC 2027/1' : 'Material complementar obrigatório · UniFAMESC 2027/1', `${DISC} · ${d.short}`]).toString().trim(), pages ? JSON.stringify(pages) : '');
  }
  await browser.close();
})();
