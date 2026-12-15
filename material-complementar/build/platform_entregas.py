# Executado por platform.py (usa s, js, HERE). Injeta as entregas semanais (NT),
# a área de correções do professor e o texto justificado.
SEMANAS = [
 ('s01', 'N1', 'Ação penal e inquérito', '2027-02-22', 'Caderno 01'),
 ('s02', 'N1', 'Ação penal privada', '2027-03-01', 'Caderno 01'),
 ('s03', 'N1', 'Competência e endereçamento', '2027-03-08', 'Caderno 02'),
 ('s04', 'N1', 'Procedimento comum', '2027-03-15', 'Caderno 03'),
 ('s05', 'N1', 'Resposta à acusação', '2027-03-22', 'Caderno 03'),
 ('s06', 'N1', 'Provas e nulidades', '2027-03-29', 'Caderno 04'),
 ('s07', 'N1', 'Revisão integrada da N1', '2027-04-05', 'Cadernos 01 a 04'),
 ('s08', 'N2', 'Teoria do crime para a defesa', '2027-04-12', 'Caderno 05'),
 ('s09', 'N2', 'Sentença, dosimetria e memoriais', '2027-04-19', 'Caderno 06'),
 ('s10', 'N2', 'Prisão em flagrante', '2027-04-26', 'Caderno 07'),
 ('s11', 'N2', 'Preventiva, cautelares e habeas corpus', '2027-05-03', 'Caderno 07'),
 ('s12', 'N2', 'Júri: primeira fase', '2027-05-10', 'Caderno 08'),
 ('s13', 'N2', 'Júri e recursos', '2027-05-17', 'Cadernos 08 e 09'),
 ('s14', 'N2', 'Recursos criminais', '2027-05-24', 'Caderno 09'),
 ('s15', 'N2', 'Execução penal', '2027-05-31', 'Caderno 10'),
 ('s16', 'N2', 'Ações autônomas de impugnação', '2027-06-07', 'Caderno 10'),
 ('s17', 'N2', 'Revisão geral', '2027-06-14', 'Cadernos 01 a 10'),
]
PRAT = json.load(open(os.path.join(HERE, '.cache', 'praticos.json'), encoding='utf-8'))
SJS = 'const PRATICOS=' + js(PRAT).replace('<', '\\u003c') + ';\n' + 'const SEMANAS=' + js([{'id': i, 'n': k + 1, 'etapa': e, 'tema': t, 'seg': d, 'leitura': l}
                             for k, (i, e, t, d, l) in enumerate(SEMANAS)]) + ';\n'
ENT = open(os.path.join(HERE, 'entregas.js'), encoding='utf-8').read()
BLOCK = '\n/* ---------- entregas: dados ---------- */\n' + SJS + ENT
a = s.find('\n/* ---------- entregas: dados ---------- */')
if a >= 0:
    b = s.index('/* ---------- fim entregas ---------- */', a)
    s = s[:a] + BLOCK + s[b:]
else:
    s = s.replace('\n/* ---------- rotas ---------- */', BLOCK + '/* ---------- fim entregas ---------- */\n\n/* ---------- rotas ---------- */', 1)

VIEWS = '''<section class="view" id="v-entregas"><div class="page">
<div class="ph"><h1>Entregas semanais</h1><p>Toda segunda-feira abre um caso novo. Escreva a peça à mão na folha de resposta, digitalize e envie até domingo, 23h59. Na terça-feira seguinte, às 18h, você recebe o PDF corrigido, a nota e o espelho.</p></div>
<div class="grid2 ntbox"><div class="card pad"><span class="mute small">NT da N1 · entregas 01 a 07</span><div class="score"><b id="ntN1">0,00</b><span class="mute">/ 3,0</span></div></div><div class="card pad"><span class="mute small">NT da N2 · entregas 08 a 17</span><div class="score"><b id="ntN2">0,00</b><span class="mute">/ 3,0</span></div></div></div>
<div class="info">A NT de cada etapa é a média das notas das entregas da etapa (cada peça vale de 0 a 5, como na FGV) × 0,6. Entrega não enviada vale zero. Enquanto a etapa está em curso, a NT mostra só as entregas já devolvidas. Os casos não ficam disponíveis antes da data.</div>
<div class="ents" id="entList"></div>
</div></section>
<section class="view" id="v-praticos"><div class="page">
<div class="ph"><h1>Casos dos cadernos</h1><p>Um caso prático por caderno, para treinar a peça. Primeiro você resolve e entrega; só depois a plataforma libera o roteiro de resolução e a distribuição dos pontos. Estes casos não valem nota.</p></div>
<div class="ents" id="prList"></div>
</div></section>
<section class="view" id="v-correcoes"><div class="page">
<div class="ph"><h1>Correções das entregas</h1><p>Área do professor. A plataforma não tem um servidor próprio: é esta página, aberta por você, que publica os casos e lança as correções. Abra-a toda segunda-feira (de preferência entre sexta e segunda): ela deixa pronto o caso da semana, que os alunos só veem na segunda, e libera a correção das peças da semana anterior. Clique em <b>Corrigir pendentes com IA</b>, revise as notas e salve. Nota, espelho e PDF corrigido aparecem para o aluno na terça-feira, às 18h.</p></div>
<div class="row" id="cpResumo" style="flex-wrap:wrap;gap:8px"></div>
<div class="row" style="margin:14px 0;flex-wrap:wrap;gap:10px"><button class="btn pri" id="cpGo">Corrigir pendentes com IA</button><button class="btn" id="cpCsv">Exportar notas (CSV)</button><span class="msg" id="cpStatus"></span></div>
<div id="cpBox"></div>
<div id="cpDet" style="margin-top:18px"></div>
<div class="card pad" id="tsBox" style="margin-top:24px"><h2>Testar a correção com um PDF seu</h2><p class="mute">Envie qualquer peça manuscrita digitalizada e escolha o caso. A IA corrige pelo espelho, como faria com um aluno, e você baixa o PDF corrigido que o aluno receberia. Nada é salvo e nenhum aluno vê o teste.</p>
<div class="row" style="gap:10px;margin-top:10px"><select id="tsCaso" style="max-width:420px"></select><label class="btn"><svg class="i" viewBox="0 0 24 24"><path d="M12 15V3m-5 5 5-5 5 5M5 21h14"/></svg>Escolher PDF ou fotos<input type="file" id="tsFile" accept="application/pdf,image/*" multiple hidden></label><button class="btn pri" id="tsGo" disabled>Corrigir teste</button><button class="btn" id="tsPdf" hidden>Baixar PDF corrigido</button></div>
<p class="msg small" id="tsMsg" style="margin-top:10px"></p><div id="tsRes"></div></div>
</div></section>
'''
if 'id="v-entregas"' not in s:
    s = s.replace('<!-- SIMULADO -->', VIEWS + '\n<!-- SIMULADO -->', 1)
else:
    a = s.index('<section class="view" id="v-entregas">')
    b = s.index('</div></section>', s.index('<section class="view" id="v-correcoes">')) + len('</div></section>\n')
    s = s[:a] + VIEWS + s[b:]

if "['entregas','Entregas semanais'" not in s:
    s = s.replace("['Praticar'],", "['Praticar'],['entregas','Entregas semanais','upload'],['praticos','Casos dos cadernos','file'],", 1)
    s = s.replace("['Gestão'],['turma','Turma','users'],", "['Gestão'],['turma','Turma','users'],['correcoes','Correções','check'],", 1)
if "['praticos','Casos dos cadernos'" not in s:
    s = s.replace("['entregas','Entregas semanais','upload'],", "['entregas','Entregas semanais','upload'],['praticos','Casos dos cadernos','file'],", 1)
if "\nupload:'" not in s:
    s = s.replace("\ncal:'", "\nupload:'<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><path d=\"M17 8l-5-5-5 5M12 3v12\"/>',\ncal:'", 1)

CSS = ('/* entregas */.ntbox{margin-bottom:4px}.ntbox .score{margin-top:4px}.ents{display:flex;flex-direction:column;gap:14px;margin-top:8px}'
       '.ent{padding:18px 20px}.ent.off{opacity:.72;background:var(--bg)}.ent h3{margin:6px 0 8px;font-size:18px}'
       '.eh{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}.eh .k{font-size:12.5px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--brand)}'
       '.enun{margin:8px 0}.enun summary,.ent details summary{cursor:pointer;font-weight:600;font-size:14.5px;padding:4px 0}.enun .tx{font:16px/1.7 var(--serif);white-space:pre-wrap;padding:10px 0}'
       '.up{border:1.5px dashed var(--line2);border-radius:10px;padding:14px 16px;background:var(--bg);margin-top:8px}.up .row{gap:10px;flex-wrap:wrap;align-items:center}'
       '.res{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:6px 0}.score{display:flex;align-items:baseline;gap:6px}.score b{font-size:30px;font-variant-numeric:tabular-nums}'
       '.msg{font-size:13px;color:var(--mute)}.lk{background:none;border:0;color:var(--brand);font-weight:700;cursor:pointer;text-decoration:underline;padding:0;font-variant-numeric:tabular-nums}'
       '.rot summary{cursor:pointer;font-weight:600;font-size:14.5px;padding:4px 0}.rotx{padding:6px 0}.rotx p.rli{padding-left:1.2em;text-indent:-1.2em}'
       'table.cp th,table.cp td{padding:8px 6px}pre.tr{white-space:pre-wrap;font:14px/1.6 var(--serif);max-height:360px;overflow:auto}'
       '\n/* texto justificado */.page p,.page li,.info,.tx,.exam .tx,.card p{text-align:justify;text-justify:inter-word;hyphens:auto;-webkit-hyphens:auto}'
       '.ph p,.tag,.msg,.mat .card p,.btn{text-align:left;hyphens:manual;-webkit-hyphens:manual}\n')
a = s.find('/* entregas */')
if a >= 0:
    b = s.index('\n', s.index('/* texto justificado */', a)) + 1
    s = s[:a] + CSS + s[b:]
else:
    s = s.replace('</style>\n</head>', CSS + '</style>\n</head>', 1)

# simulados: só casos já devolvidos
if 'id="simVazio"' not in s:
    s = s.replace('<div class="cases" id="cases"></div>\n<p class="mute small" style="margin-top:10px">Casos de treino escritos para esta plataforma, no estilo da banca; não são enunciados oficiais.</p>',
                  '<div class="info" id="simVazio">Os casos aparecem aqui depois que a entrega da semana é corrigida e devolvida, com o espelho. Use-os para reescrever a peça e treinar com cronômetro.</div>\n<div class="cases" id="cases"></div>\n<p class="mute small" style="margin-top:10px">Casos escritos para esta disciplina, no estilo da banca; não são enunciados oficiais.</p>', 1)
    s = s.replace("function renderCases(){\n", "function renderCases(){\n const sv=$('#simVazio');if(sv)sv.style.display=CASOS.length?'none':'block';\n", 1)

# inicialização
if 'entregasInit();' not in s:
    s = s.replace("renderHist();renderMe();route();", "renderHist();renderMe();route();renderEntregas();renderCorrecoes();", 1)
    s = s.replace("if(!window.claude||!claude.use){$('#lbStatus').textContent=", "if(!window.claude||!claude.use){renderEntregas();$('#lbStatus').textContent=", 1)
    s = s.replace("if(!db||!userCap){$('#lbStatus').textContent=", "if(!db||!userCap){renderEntregas();$('#lbStatus').textContent=", 1)
    s = s.replace("try{uid=await userCap.id();isOwner=!!(await userCap.isOwner())}catch(e){}", "try{uid=await userCap.id();isOwner=!!(await userCap.isOwner())}catch(e){}\n entregasInit();", 1)
    assert s.count('entregasInit();') == 1

s = s.replace('material complementar em PDF para download, glossário,', 'material complementar em PDF para download, entregas semanais de peças manuscritas digitalizadas com correção por IA e devolução em PDF, glossário,')
