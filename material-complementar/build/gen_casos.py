import sys, os, json, html
from datetime import date, timedelta
sys.path.insert(0, os.path.dirname(__file__))
import gen_banco  # gera .cache/banco.json
B = json.load(open(os.path.join(os.path.dirname(__file__), '.cache', 'banco.json')))
PN = {'resposta': 'Resposta à acusação', 'memoriais': 'Memoriais', 'apelacao': 'Apelação (interposição e razões)', 'rese': 'Recurso em sentido estrito', 'agravo': 'Agravo em execução', 'revisao': 'Revisão criminal', 'queixa': 'Queixa-crime', 'relaxamento': 'Relaxamento de prisão', 'hc': 'Habeas corpus', 'defesaprevia': 'Defesa prévia (art. 55 da Lei 11.343/06)', 'infringentes': 'Embargos infringentes e de nulidade', 'liberdade': 'Liberdade provisória', 'contrarrazoes': 'Contrarrazões'}
SEG = ['2027-02-22', '2027-03-01', '2027-03-08', '2027-03-15', '2027-03-22', '2027-03-29', '2027-04-05', '2027-04-12', '2027-04-19', '2027-04-26', '2027-05-03', '2027-05-10', '2027-05-17', '2027-05-24', '2027-05-31', '2027-06-07', '2027-06-14']
E = lambda t: html.escape(t, quote=False)
f = lambda d: d.strftime('%d/%m')
CASOS = []
for i, sid in enumerate(sorted(B), 1):
    c = B[sid]; a = date.fromisoformat(SEG[i - 1])
    CASOS.append({'t': c['t'], 'peca': PN[c['pid']], 'enun': E(c['enun']).replace('\n\n', '</p><p>'), 'esp': c['esp'], 'nota': E(c['nota']),
                  'et': 'N1' if i <= 7 else 'N2', 'ab': f(a), 'pz': f(a + timedelta(6)), 'lib': f(a + timedelta(8))})
out = []
A = out.append
A('<!-- titulo: Banco de Casos e Espelhos das Entregas Semanais | subtitulo: Os 17 casos avaliados da NT, com enunciado, peça cabível, espelho item a item e comentários. -->')
A('''<div class="box alert"><p class="bt">Documento reservado ao professor</p><p>Este caderno é o gabarito das entregas semanais que compõem a NT (3,0 pontos) da N1 e da N2. Não o publique no Portal do Professor nem o envie à turma: os casos ficam guardados no banco privado da plataforma e são liberados um por semana, na segunda-feira; o espelho só aparece para o aluno na terça-feira seguinte, às 18h, com a devolução da peça corrigida.</p></div>
<h2 class="bar">APRESENTAÇÃO</h2>
<p>São 17 casos no formato da peça prático-profissional da 2ª fase do Exame de Ordem, um por semana: entregas 01 a 07 na N1 e 08 a 17 na N2. Os casos seguem a ordem dos cadernos e cobrem treze peças diferentes. Todos são ambientados em comarcas fluminenses e atualizados com a legislação e a jurisprudência até dezembro de 2026, inclusive a Lei 15.397/2026, com atenção à irretroatividade da lei penal mais grave.</p>
<div class="box obj"><p class="bt">Como a nota é calculada</p><ul>
<li>Cada entrega vale de 0,00 a 5,00, pelo espelho, como na FGV; entrega não enviada vale zero.</li>
<li>NT da etapa = média das entregas da etapa × 0,6 (de 0,00 a 3,00).</li>
<li>A plataforma faz a primeira correção com IA a partir deste espelho; o professor revisa e pode alterar a nota e escrever observação antes da devolução.</li></ul></div>
<h2 class="bar">COMO A BANCA CORRIGE</h2>
<div class="box alert"><p class="bt">Erros que zeram ou derrubam a nota</p><ul>
<li><strong>Peça inadequada:</strong> pelo edital do Exame de Ordem, a indicação de peça inadequada leva à nota zero na peça.</li>
<li><strong>Identificação:</strong> assinar, inventar nome de advogado, número de OAB ou qualquer dado que não esteja no enunciado pode anular a prova. Use “Advogado...”, “OAB...”.</li>
<li><strong>Inventar fatos:</strong> só se trabalha com o que está no enunciado. Dados ausentes ficam com reticências.</li></ul></div>
<div class="box oab"><p class="bt">Contagem de prazo na prática</p><p>Os prazos penais são contínuos e peremptórios; exclui-se o dia do começo e inclui-se o do vencimento (art. 798, § 1º, do CPP). Se o último dia cair em sábado, domingo ou feriado, prorroga-se para o primeiro dia útil seguinte (art. 798, § 3º). O prazo conta da intimação, e não da juntada do mandado (Súmula 710 do STF).</p></div>
<h2 class="bar">CALENDÁRIO DAS ENTREGAS</h2>
''')
A('<table class="t"><thead><tr><th style="width:6%">Nº</th><th style="width:7%">Etapa</th><th>Caso</th><th style="width:27%">Peça cabível</th><th style="width:9%">Abre</th><th style="width:9%">Prazo</th><th style="width:11%">Devolução</th></tr></thead><tbody>')
for i, c in enumerate(CASOS, 1):
    A(f'<tr><td>{i:02d}</td><td>{c["et"]}</td><td>{c["t"]}</td><td>{c["peca"]}</td><td>{c["ab"]}</td><td>{c["pz"]}</td><td>{c["lib"]}</td></tr>')
A('</tbody></table>')
for i, c in enumerate(CASOS, 1):
    A(f'<div class="pb"></div><h2 class="bar">ENTREGA {i:02d} · {c["t"].upper()}</h2>')
    A(f'<div class="caso"><p class="bt">Enunciado · {c["et"]} · abre {c["ab"]}, prazo {c["pz"]} às 23h59</p><p>{c["enun"]}</p></div>')
A('<div class="pb"></div><h2 class="bar">ESPELHOS DE CORREÇÃO</h2><p>A distribuição de pontos segue o padrão da banca: 5,00 pontos por peça, com itens de forma (endereçamento, fundamento, prazo, fechamento) e itens de conteúdo (teses e pedidos).</p>')
for i, c in enumerate(CASOS, 1):
    tot = round(sum(v for _, v in c["esp"]), 2)
    assert abs(tot - 5.0) < 1e-6, (i, tot)
    rows = ''.join(f'<tr><td>{t}</td><td style="text-align:right">{v:0.2f}'.replace('.', ',') + '</td></tr>' for t, v in c["esp"])
    A(f'<h3>Entrega {i:02d} · {c["t"]} — <span style="color:#13643a">{c["peca"]}</span></h3>')
    A(f'<div class="gab"><p class="bt">Espelho · peça cabível: {c["peca"]}</p><table class="t"><thead><tr><th>Item avaliado</th><th style="width:12%;text-align:right">Valor</th></tr></thead><tbody>{rows}<tr><td><strong>Total</strong></td><td style="text-align:right"><strong>5,00</strong></td></tr></tbody></table></div>')
    A(f'<div class="box key"><p class="bt">Comentário</p><p>{c["nota"]}</p></div>')
A('''<h2 class="bar">JURISPRUDÊNCIA ATUALIZADA USADA NOS ESPELHOS</h2>
<div class="juris"><p class="jh">STJ · Tema Repetitivo 1.258 · Terceira Seção · julgado em 11/06/2025</p><p>“As regras postas no art. 226 do CPP são de observância obrigatória tanto em sede inquisitorial quanto em juízo, sob pena de invalidade da prova destinada a demonstrar a autoria delitiva […]. O reconhecimento fotográfico e/ou pessoal inválido não poderá servir de lastro nem a condenação nem a decisões que exijam menor rigor quanto ao standard probatório, tais como a decretação de prisão preventiva, o recebimento de denúncia ou a pronúncia.” O tema também afirma que o reconhecimento é prova irrepetível e que o juiz pode se convencer por provas independentes do ato viciado.</p><p class="jc">Entrega 07. É o fundamento principal da tese de nulidade do reconhecimento. Lembre-se da ressalva: se houver prova independente da autoria, a tese de nulidade, sozinha, não garante absolvição.</p></div>
<div class="juris"><p class="jh">STJ · Tema Repetitivo 1.260 · Terceira Seção · julgado em 12/08/2026 (REsp 2.048.687)</p><p>“1. A pronúncia não pode se basear, exclusivamente, em elementos informativos do inquérito, ressalvadas as exceções contidas na parte final do 155, <em>caput</em>, do CPP […]. 2. O testemunho indireto ou de ouvir dizer é prova lícita e admissível […], mas, mesmo se produzido em juízo, não é suficiente, por si só, para atingir o standard probatório exigido para a decisão de pronúncia.”</p><p class="jc">Entrega 13. O item 3 da tese admite maior peso ao testemunho indireto “qualificado” em contextos de intimidação ou facções, objetivamente demonstrados; no caso, nada disso consta do enunciado.</p></div>
<div class="juris"><p class="jh">STJ · AgRg no AgRg no HC 1.089.351 · Quinta Turma · julgado em 01/10/2026</p><p>“O princípio do <em>in dubio pro societate</em> não supre a ausência de indícios suficientes de autoria exigidos pelo art. 413 do CPP para a pronúncia.”</p><p class="jc">Entrega 13. Rebate diretamente o fundamento da decisão de pronúncia.</p></div>
<div class="juris"><p class="jh">STF · RE 635.659 · Tema 506 da Repercussão Geral · Plenário · julgado em 26/06/2024</p><p>Não comete infração penal quem adquire, guarda ou traz consigo cannabis sativa para consumo pessoal, sem prejuízo da ilicitude extrapenal da conduta; presume-se usuário quem porta até 40 gramas de cannabis ou seis plantas-fêmeas, presunção relativa que pode ser afastada por elementos concretos de traficância.</p><p class="jc">Entrega 17. Com 15 g, sem balança, dinheiro ou anotações, prevalece a presunção de uso.</p></div>
<div class="juris"><p class="jh">STJ · Tema Repetitivo 1.139 · Terceira Seção · julgado em 10/08/2022</p><p>“É vedada a utilização de inquéritos e/ou ações penais em curso para impedir a aplicação do art. 33, § 4.º, da Lei n. 11.343/06.”</p><p class="jc">Entrega 17, tese subsidiária do tráfico privilegiado.</p></div>
<div class="juris"><p class="jh">STF · HC 111.840/ES · Plenário · julgado em 27/06/2012</p><p>Declarou incidentalmente inconstitucional o § 1º do art. 2º da Lei 8.072/90, que impunha regime inicial fechado obrigatório aos crimes hediondos e equiparados, por ofensa à individualização da pena.</p><p class="jc">Entrega 17: o regime deve ser fixado pelos critérios do art. 33 do CP.</p></div>
<div class="juris"><p class="jh">STF · HC 84.412/SP · Segunda Turma · julgado em 19/10/2004</p><p>Vetores da insignificância: mínima ofensividade da conduta, nenhuma periculosidade social da ação, reduzidíssimo grau de reprovabilidade do comportamento e inexpressividade da lesão jurídica provocada.</p><p class="jc">Entrega 05. Aplique cada vetor aos fatos: valor de R$ 38,00, restituição, primariedade.</p></div>
<div class="juris"><p class="jh">Súmulas</p><p>Súmula 441 do STJ: “A falta grave não interrompe o prazo para obtenção de livramento condicional.” Súmula 700 do STF: “É de cinco dias o prazo para interposição de agravo contra decisão do juiz da execução penal.” Súmula 696 do STF: recusada a suspensão condicional do processo pelo Promotor, o juiz, dissentindo, remete a questão ao Procurador-Geral, aplicando por analogia o art. 28 do CPP.</p><p class="jc">Entregas 05 e 15.</p></div>
<h2 class="bar">SÍNTESE E CHECKLIST</h2>
<ul>
<li>Identifiquei a fase do processo e a última decisão antes de escolher a peça.</li>
<li>Fiz interposição e razões quando o recurso exige (apelação, RESE, agravo em execução).</li>
<li>Pedi juízo de retratação no RESE e no agravo em execução.</li>
<li>Contei o prazo da intimação e prorroguei para o dia útil seguinte quando necessário.</li>
<li>Citei o artigo de cada tese, e não só o nome da tese.</li>
<li>Coloquei a tese principal primeiro e as subsidiárias depois, com “subsidiariamente”.</li>
<li>Repeti nos pedidos cada tese desenvolvida.</li>
<li>Fechei com “Local..., data...”, “Advogado...”, “OAB...”, sem me identificar.</li>
</ul>
<h2 class="bar">REFERÊNCIAS</h2>
<p>Código Penal; Código de Processo Penal; Lei 7.210/1984 (com a redação da Lei 14.843/2024); Lei 9.099/1995; Lei 10.826/2003; Lei 11.343/2006; Lei 15.272/2025; Lei 15.397/2026; Constituição da República. STJ, Temas Repetitivos 1.139, 1.258 e 1.260 (processo.stj.jus.br/repetitivos); STF, Tema 506 (RE 635.659), HC 111.840/ES e HC 84.412/SP (portal.stf.jus.br); Súmulas 310, 696, 700, 710, 718 e 719 do STF e 440, 441, 444, 534 e 546 do STJ.</p>''')
open(os.path.join(os.path.dirname(__file__), '..', 'src', 'casos.html'), 'w').write('\n'.join(out))
print('ok')
