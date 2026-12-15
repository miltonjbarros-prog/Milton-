"""Atualiza a plataforma (pratica-penal-oab/index.html) com:
- seção "Material complementar" (download dos PDFs);
- plano de ensino real 2027/1 (calendário, avaliação do art. 208 do Regimento);
- casos ambientados no RJ e teses atualizadas (Temas 1.258 e 1.260 do STJ, Lei 14.843/2024).
Uso: python3 platform.py"""
import os, re, json, html
from pypdf import PdfReader

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
IDX = os.path.join(os.path.dirname(ROOT), 'pratica-penal-oab', 'index.html')
s = open(IDX, encoding='utf-8').read()

def strip(t):
    t = t.replace('<br><br>', '\n\n').replace('<br>', '\n')
    return html.unescape(re.sub(r'<[^>]+>', '', t))

def js(v):
    return json.dumps(v, ensure_ascii=False)

# ---------- 1. casos ----------
# Os casos avaliados ficam no banco do professor (db "banco/") e são liberados semana a semana;
# nada de enunciado ou espelho avaliado no código da página.
if 'let CASOS=[];' not in s:
    a = s.index('const CASOS=[')
    b = s.index('\n];', a) + 3
    s = s[:a] + 'let CASOS=[];' + s[b:]

# ---------- 2. teses ----------
def rep_tese(title, new):
    global s
    m = re.search(r"\['" + re.escape(title) + r"','[^\n]*?'\],?\n", s)
    assert m, title
    end = ',\n' if m.group(0).endswith(',\n') else '\n'
    s = s[:m.start()] + new + end + s[m.end():]

rep_tese('Reconhecimento pessoal sem o art. 226', "['Reconhecimento pessoal sem o art. 226','STJ, Tema Repetitivo 1.258 (Terceira Seção, 11/06/2025): o art. 226 do CPP é obrigatório no inquérito e em juízo. Reconhecimento inválido não serve para condenar, nem para receber denúncia, decretar preventiva ou pronunciar; é prova irrepetível. A autoria só se sustenta por provas independentes do ato viciado.','Prova']")
rep_tese('Pronúncia exige indícios suficientes', "['Pronúncia exige indícios suficientes','Arts. 413 e 414 do CPP. STJ, Tema Repetitivo 1.260 (Terceira Seção, 12/08/2026): a pronúncia não pode se basear só no inquérito, e o testemunho de ouvir dizer, ainda que colhido em juízo, não basta por si só. O in dubio pro societate não supre a falta de indícios.','Júri']")
if 'Saída temporária após a Lei 14.843' not in s:
    rep_tese('Prazo do agravo em execução', "['Prazo do agravo em execução','Súmula 700 do STF: 5 dias.','Execução'],\n['Saída temporária após a Lei 14.843/2024','Art. 122 da LEP: só para frequência a curso supletivo profissionalizante, de ensino médio ou superior, no regime semiaberto; vedada a quem cumpre pena por crime hediondo ou com violência ou grave ameaça (§ 2º).','Execução']")

# ---------- 3. cronograma real ----------
ENC = [
 ('Seg 15/02', 'Apresentação da disciplina, do plano, da plataforma e da avaliação. Diagnóstico', 'Documento 00'),
 ('Ter 16/02', 'Sistema acusatório, juiz das garantias e inquérito policial', 'Caderno 01'),
 ('Seg 22/02', 'Ação penal: espécies, condições, decadência; queixa-crime', 'Caderno 01'),
 ('Ter 23/02', 'Aula Magna do Direito e Cerimônia do Terno. Estudo dirigido: ANPP, transação e sursis processual', 'Caderno 01'),
 ('Seg 01/03', 'Oficina 1 · queixa-crime manuscrita', 'Caderno 01'),
 ('Ter 02/03', 'Competência', 'Caderno 02'),
 ('Seg 08/03', 'Endereçamento e prazos penais', 'Caderno 02'),
 ('Ter 09/03', 'Técnica da peça manuscrita e espelho de correção', 'Caderno 02'),
 ('Seg 15/03', 'Procedimento comum, rejeição da denúncia e citação', 'Caderno 03'),
 ('Ter 16/03', 'Resposta à acusação e absolvição sumária', 'Caderno 03'),
 ('Seg 22/03', 'Oficina 2 · resposta à acusação manuscrita', 'Caderno 03'),
 ('Ter 23/03', 'Provas: ilicitude, cadeia de custódia, reconhecimento de pessoas', 'Caderno 04'),
 ('Seg 29/03', 'Buscas, celular, confissão informal; nulidades', 'Caderno 04'),
 ('Ter 30/03', 'Oficina 3 · preliminares de nulidade', 'Caderno 04'),
 ('Seg 05/04', 'Revisão integrada para a N1 com casos FGV', 'Cadernos 01–04'),
 ('Ter 06/04', 'Teoria do crime para a defesa I', 'Caderno 05'),
 ('Seg 12/04', 'PROVA N1 (janela institucional: 05 a 16/04)', 'Cadernos 01–04'),
 ('Ter 13/04', 'Teoria do crime para a defesa II: desclassificação e prescrição', 'Caderno 05'),
 ('Seg 19/04', 'Vista da prova N1 e correção comentada. Sentença penal', 'Caderno 06'),
 ('Ter 20/04', 'Dosimetria, regime e substituição', 'Caderno 06'),
 ('Seg 26/04', 'Oficina 4 · memoriais manuscritos', 'Caderno 06'),
 ('Ter 27/04', 'Flagrante, audiência de custódia, relaxamento e liberdade provisória', 'Caderno 07'),
 ('Seg 03/05', 'Preventiva, temporária, cautelares e habeas corpus', 'Caderno 07'),
 ('Ter 04/05', 'Oficina 5 · habeas corpus ou relaxamento', 'Caderno 07'),
 ('Seg 10/05', 'Júri: primeira fase e pronúncia', 'Caderno 08'),
 ('Ter 11/05', 'Plenário, quesitos e RESE (semana da XIV Semana Acadêmica)', 'Caderno 08'),
 ('Seg 17/05', 'IX Semana de Sustentação Oral: recursos e apelação', 'Caderno 09'),
 ('Ter 18/05', 'IX Semana de Sustentação Oral: sustentação oral simulada', 'Caderno 09'),
 ('Seg 24/05', 'Contrarrazões, embargos, REsp e RE', 'Caderno 09'),
 ('Ter 25/05', 'Oficina 6 · apelação manuscrita', 'Caderno 09'),
 ('Seg 31/05', 'Execução penal: progressão, saída temporária, remição, faltas', 'Caderno 10'),
 ('Ter 01/06', 'Oficina 7 · agravo em execução manuscrito', 'Caderno 10'),
 ('Seg 07/06', 'Revisão criminal e habeas corpus na execução', 'Caderno 10'),
 ('Ter 08/06', 'Maratona “Qual é a peça?” na plataforma', 'Cadernos 01–10'),
 ('Seg 14/06', 'Revisão geral: peças, prazos e teses', 'Cadernos 01–10'),
 ('Ter 15/06', 'Simulado do Curso de Direito (calendário institucional)', '—'),
 ('Seg 21/06', 'PROVA N2 (janela institucional: 21/06 a 02/07)', 'Cadernos 01–10'),
 ('Ter 22/06', 'Correção comentada do simulado e plantão de dúvidas', '—'),
 ('Seg 28/06', 'Fechamento da NT das entregas; orientação para 2ª chamada e prova final', '—'),
 ('Ter 29/06', 'Encerramento e plano de estudos para a 2ª fase da OAB', '—'),
]
a = s.index('const WEEKS=[')
b = s.index('];', a) + 2
s = s[:a] + 'const WEEKS=' + js([list(e) for e in ENC]) + ';' + s[b:]
s = re.sub(r"\$\('#weeks'\)\.innerHTML=WEEKS\.map\(.*?\.join\(''\);",
           "$('#weeks').innerHTML=WEEKS.map((w,i)=>`<div class=\"wk\"><span>${String(i+1).padStart(2,'0')} · ${esc(w[0])}</span><div><b>${esc(w[1])}</b><p>${esc(w[2])}</p></div></div>`).join('');", s, flags=re.S)

PLANO = '''<section class="view" id="v-plano"><div class="page">
<div class="ph"><h1>Plano de ensino 2027/1</h1><p>Prática Jurídica Simulada IV – Penal · Curso de Direito · 9º período · noite · UniFAMESC, Campus Bom Jesus do Itabapoana/RJ · Prof. Milton Barros.</p></div>
<div class="grid2" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);align-items:start">
<div class="card pad">
<h4 class="mute small" style="margin-bottom:6px">Horários</h4>
<p>Segunda-feira, 20h20 às 22h00 · Terça-feira, 18h30 às 20h10. Aulas de 15/02 a 29/06/2027; 40 encontros de 2 horas-aula.</p>
<h4 class="mute small" style="margin:18px 0 6px">Objetivo geral</h4>
<p>Tornar o aluno capaz de reconhecer o momento processual, escolher a medida cabível e redigir, à mão, a peça penal tecnicamente correta, no padrão exigido na advocacia e no Exame de Ordem.</p>
<h4 class="mute small" style="margin:18px 0 6px">Metodologia</h4>
<p>Cada unidade segue quatro passos: leitura prévia do caderno e da lição; encontro teórico a partir de um caso; oficina de peça manuscrita em tempo controlado; entrega semanal da peça manuscrita digitalizada, corrigida pelo espelho e devolvida em PDF.</p>
<h4 class="mute small" style="margin:18px 0 6px">Entregas semanais</h4>
<p>Toda segunda-feira abre o caso da semana em <a href="#entregas">Entregas semanais</a>. O aluno escreve a peça à mão, digitaliza e envia até domingo, 23h59. Na terça-feira seguinte, às 18h, recebe o PDF corrigido, a nota e o espelho. Os casos não ficam disponíveis antes da data.</p>
<h4 class="mute small" style="margin:18px 0 6px">Datas do calendário acadêmico</h4>
<ul class="l"><li>Provas N1: 05 a 16/04 · prova desta disciplina em 12/04.</li><li>IX Semana de Sustentação Oral: 17 a 20/05.</li><li>Simulado do Direito: 15/06.</li><li>Provas N2: 21/06 a 02/07 · prova desta disciplina em 21/06.</li><li>Segunda chamada: 05 a 09/07 · Prova final: 12 a 16/07 · Resultado: até 16/07.</li></ul>
</div>
<div>
<div class="card pad"><h3 style="margin-bottom:12px">Avaliação (Regimento, art. 208)</h3>
<div class="bar"><span>Prova escrita (peça + 2 discursivas)</span><i style="width:100%"></i><b>7,0</b></div>
<div class="bar"><span>NT · entregas semanais de peças</span><i style="width:43%"></i><b>3,0</b></div>
<p class="mute small" style="margin-top:10px">NT = média das notas das entregas da etapa (cada uma de 0 a 5) × 0,6. Entrega não enviada vale zero. N1: entregas 01 a 07. N2: entregas 08 a 17. Vale para a N1 e para a N2. Aprovação com média 7,0 e 75% de frequência. Prova final para média entre 4,0 e 6,9; aprova com (média + NF) ÷ 2 ≥ 6,0.</p></div>
<div class="info"><b>Material obrigatório:</b> os cadernos em PDF estão em <a href="#material">Material complementar</a> e também no Portal do Professor.</div>
<div class="card pad"><h3 style="margin-bottom:8px">Bibliografia básica</h3><ul class="l small"><li>Renato Brasileiro de Lima. Manual de Processo Penal.</li><li>Aury Lopes Jr. Direito Processual Penal.</li><li>Guilherme de Souza Nucci. Prática Forense Penal.</li><li>CP, CPP e LEP atualizados, sem anotações.</li></ul></div>
</div>
</div>
<div class="sec"><h2>Cronograma dos 40 encontros</h2><div class="card pad" style="padding-top:6px;padding-bottom:6px" id="weeks"></div></div>
</div></section>
'''
a = s.index('<section class="view" id="v-plano">')
b = s.index('</div></section>', a) + len('</div></section>\n')
s = s[:a] + PLANO + s[b:]

# ---------- 4. material complementar ----------
DOCS = [('plano', '00-Plano-de-Ensino-e-Cronograma-2027-1.pdf', 'Documento 00')]
pdfs = sorted(os.listdir(os.path.join(ROOT, 'pdf')))
for n in range(1, 11):
    f = next((p for p in pdfs if p.startswith('Caderno-%02d-' % n)), None)
    if f: DOCS.append(('caderno-%02d' % n, f, 'Caderno %02d' % n))
DOCS += [('folha', '12-Folha-de-Resposta-Manuscrita.pdf', 'Folha de resposta')]
MAT = []
for sid, f, lab in DOCS:
    p = os.path.join(ROOT, 'pdf', f)
    if not os.path.exists(p): continue
    src = open(os.path.join(ROOT, 'src', sid + '.html'), encoding='utf-8').read()
    m = re.search(r'<!--(.*?)-->', src, re.S)
    meta = {}
    for kv in m.group(1).split('|'):
        if ':' in kv:
            k, v = kv.split(':', 1); meta[k.strip()] = v.strip()
    MAT.append({'f': f, 'n': lab, 't': meta.get('titulo', lab), 's': meta.get('subtitulo', ''), 'a': meta.get('aulas', ''),
                'p': len(PdfReader(p).pages), 'kb': round(os.path.getsize(p) / 1024)})

MATV = '''<section class="view" id="v-material"><div class="page">
<div class="ph"><h1>Material complementar obrigatório</h1><p>Cadernos em PDF no papel timbrado da UniFAMESC: conteúdo explicado do zero, jurisprudência atualizada até dezembro de 2026, modelos de peça, exercícios com gabarito e um caso prático por caderno, cujo roteiro de resolução é liberado em <a href="#praticos">Casos dos cadernos</a> depois que você entrega a peça. Baixe, imprima e leia antes de cada encontro.</p></div>
<div class="info" id="matInfo">Toda peça é escrita à mão: imprima a <b>Folha de resposta</b> (150 linhas) para as oficinas e simulados.</div>
<div class="mat" id="mat"></div>
</div></section>
'''
if 'id="v-material"' not in s:
    s = s.replace('<section class="view" id="v-plano">', MATV + '<section class="view" id="v-plano">', 1)
s = s.replace("['trilha','Trilha de lições','book'],['glossario'", "['trilha','Trilha de lições','book'],['material','Material complementar','down'],['glossario'", 1)
if "\ndown:'" not in s:
    s = s.replace("\ncal:'", "\ndown:'<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><path d=\"M7 10l5 5 5-5M12 15V3\"/>',\ncal:'", 1)
CSS = '.mat{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px;margin-top:8px}.mat .card{padding:18px 20px;display:flex;flex-direction:column;gap:6px}.mat .card .k{font-size:12.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--brand)}.mat .card h3{font-size:18px;margin:0;line-height:1.3}.mat .card p{margin:0;color:var(--mute);font-size:14px}.mat .card .row{margin-top:auto;padding-top:10px;gap:8px;flex-wrap:wrap}.mat .msg{font-size:13px;color:var(--mute);min-height:1em}\n'
if '.mat{' not in s:
    s = s.replace('</style>\n</head>', CSS + '</style>\n</head>', 1)
MATJS = '''
/* ---------- material complementar ---------- */
const MAT=%s;
let dlCap;
function renderMat(){
 $('#mat').innerHTML=MAT.map((m,i)=>`<div class="card"><span class="k">${esc(m.n)}</span><h3>${esc(m.t)}</h3><p>${esc(m.s)}</p>${m.a?`<p class="small"><b>Quando ler:</b> ${esc(m.a)}</p>`:''}<div class="row"><button class="btn sm pri" data-dl="${i}">${ic('down')}Baixar PDF</button><a class="btn sm" href="material/${encodeURIComponent(m.f)}" target="_blank" rel="noopener">Abrir</a><span class="tag">${m.p} páginas · ${(m.kb/1024).toFixed(1).replace('.',',')} MB</span></div><span class="msg" id="dlm${i}"></span></div>`).join('');
 $('#mat').querySelectorAll('[data-dl]').forEach(b=>b.onclick=()=>baixar(+b.dataset.dl,b));
}
async function baixar(i,b){
 const m=MAT[i],msg=$('#dlm'+i);
 b.disabled=true;msg.textContent='Preparando o arquivo…';
 try{
  const r=await fetch('material/'+encodeURIComponent(m.f));if(!r.ok)throw new Error('http');
  const blob=await r.blob();
  if(dlCap===undefined){try{dlCap=window.claude&&claude.use?await claude.use('downloads'):null}catch(e){dlCap=null}}
  if(dlCap){await dlCap.save({filename:m.f,data:blob});msg.textContent='Arquivo salvo.'}
  else{const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=m.f;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);msg.textContent='Se o download não começar, use o botão Abrir.'}
 }catch(e){const c=e&&e.code;msg.textContent=c==='declined'?'Download cancelado.':c==='rate_limited'?'Aguarde um instante e tente de novo.':c==='host_unavailable'?'Este aplicativo não salva arquivos: abra a plataforma no navegador ou no computador.':'Não foi possível baixar aqui. Use o botão Abrir ou o Portal do Professor.'}
 b.disabled=false;
}
''' % js(MAT)
a = s.find('\n/* ---------- material complementar ---------- */')
if a >= 0:
    b = s.index('\n}\n', s.index('async function baixar', a)) + 3
    s = s[:a] + MATJS + s[b:]
else:
    s = s.replace('\n/* ---------- rotas ---------- */', MATJS + '\n/* ---------- rotas ---------- */', 1)
if 'renderMat();' not in s:
    s = s.replace('renderTL();renderGloss();', 'renderTL();renderGloss();renderMat();', 1)
s = s.replace('trilha de 13 lições com testes, glossário,', 'trilha de 13 lições com testes, material complementar em PDF para download, glossário,')
import subprocess, sys
subprocess.run([sys.executable, os.path.join(HERE, 'gen_roteiros.py')], check=True)
exec(open(os.path.join(HERE, 'platform_entregas.py'), encoding='utf-8').read())
exec(open(os.path.join(HERE, 'platform_tema.py'), encoding='utf-8').read())
open(IDX, 'w', encoding='utf-8').write(s)
print('ok', len(MAT), 'arquivos', [m['f'] for m in MAT])
