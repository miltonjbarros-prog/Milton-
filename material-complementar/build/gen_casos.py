import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from casos_data import CASOS
out = []
A = out.append
A('<!-- titulo: Casos e Espelhos no Padrão FGV | subtitulo: Oito casos simulados com enunciado, peça cabível, espelho de correção item a item e comentários — ambientados em comarcas fluminenses e atualizados com a jurisprudência de 2025 e 2026. | aulas: Encontros 15 (05/04), 34 (08/06) e 35 (14/06); use também nas oficinas -->')
A('''<h2 class="bar">APRESENTAÇÃO</h2>
<p>Este caderno reúne oito casos no formato da peça prático-profissional da 2ª fase do Exame de Ordem. Cada um cobre uma peça diferente e um momento diferente do processo: resposta à acusação, memoriais, apelação, recurso em sentido estrito, agravo em execução, revisão criminal, queixa-crime e relaxamento de prisão. Os mesmos casos estão na plataforma da disciplina, onde você pode fotografar sua peça manuscrita e receber uma correção comentada pelo espelho.</p>
<div class="box obj"><p class="bt">Objetivos</p><ul>
<li>Identificar a peça cabível a partir do momento processual e da decisão a ser atacada.</li>
<li>Contar prazos penais com segurança, incluindo prorrogação para o dia útil seguinte.</li>
<li>Organizar teses em ordem lógica: preliminares, mérito e pedidos subsidiários.</li>
<li>Autoavaliar-se com o espelho, item a item, como faz a banca.</li></ul></div>
<h2 class="bar">COMO USAR E COMO A BANCA CORRIGE</h2>
<ol>
<li><strong>Resolva antes de olhar o espelho.</strong> Leia o enunciado, sublinhe datas, decisões e dados pessoais, e escreva a peça à mão na folha pautada de 150 linhas, em até 3 horas.</li>
<li><strong>Corrija-se com o espelho.</strong> Atribua a pontuação de cada item apenas se ele estiver expressamente na sua peça, com o fundamento legal correto. Item mencionado sem fundamento recebe, em regra, pontuação parcial ou nenhuma.</li>
<li><strong>Reescreva o que faltou.</strong> O ganho de nota vem da reescrita dirigida dos itens perdidos.</li></ol>
<div class="box alert"><p class="bt">Erros que zeram ou derrubam a nota</p><ul>
<li><strong>Peça inadequada:</strong> pelo edital do Exame de Ordem, a indicação de peça inadequada leva à nota zero na peça.</li>
<li><strong>Identificação:</strong> assinar, inventar nome de advogado, número de OAB ou qualquer dado que não esteja no enunciado pode anular a prova. Use “Advogado...”, “OAB...”.</li>
<li><strong>Inventar fatos:</strong> só se trabalha com o que está no enunciado. Dados ausentes ficam com reticências.</li></ul></div>
<div class="box oab"><p class="bt">Contagem de prazo na prática</p><p>Os prazos penais são contínuos e peremptórios; exclui-se o dia do começo e inclui-se o do vencimento (art. 798, § 1º, do CPP). Se o último dia cair em sábado, domingo ou feriado, prorroga-se para o primeiro dia útil seguinte (art. 798, § 3º). O prazo conta da intimação, e não da juntada do mandado (Súmula 710 do STF).</p></div>
<table class="t"><thead><tr><th style="width:7%">Nº</th><th>Caso</th><th style="width:34%">Peça cabível</th></tr></thead><tbody>''')
for i, c in enumerate(CASOS, 1):
    A(f'<tr><td>{i:02d}</td><td>{c["t"]}</td><td><em>descubra antes de ver o espelho</em></td></tr>')
A('</tbody></table>')
for i, c in enumerate(CASOS, 1):
    A(f'<div class="pb"></div><h2 class="bar">CASO {i:02d} · {c["t"].upper()}</h2>')
    A(f'<div class="caso"><p class="bt">Enunciado</p><p>{c["enun"]}</p></div>')
    A('<div class="box tip"><p class="bt">Antes de escrever, responda</p><ol><li>Em que fase está o processo e qual foi a última decisão?</li><li>Qual peça ataca essa decisão (ou atua nesse momento)? Qual o fundamento legal?</li><li>Para quem se endereça? Há interposição e razões?</li><li>Qual o prazo e qual o último dia?</li><li>Quais teses: preliminares, mérito, subsidiárias?</li></ol></div>')
A('<div class="pb"></div><h2 class="bar">ESPELHOS DE CORREÇÃO</h2><p>Só consulte depois de redigir a peça. A distribuição de pontos segue o padrão da banca: 5,00 pontos por peça, com itens de forma (endereçamento, fundamento, prazo, fechamento) e itens de conteúdo (teses e pedidos).</p>')
for i, c in enumerate(CASOS, 1):
    tot = round(sum(v for _, v in c["esp"]), 2)
    assert abs(tot - 5.0) < 1e-6, (i, tot)
    rows = ''.join(f'<tr><td>{t}</td><td style="text-align:right">{v:0.2f}'.replace('.', ',') + '</td><td></td></tr>' for t, v in c["esp"])
    A(f'<h3>Caso {i:02d} · {c["t"]} — <span style="color:#13643a">{c["peca"]}</span></h3>')
    A(f'<div class="gab"><p class="bt">Espelho · peça cabível: {c["peca"]}</p><table class="t"><thead><tr><th>Item avaliado</th><th style="width:12%;text-align:right">Valor</th><th style="width:14%">Minha nota</th></tr></thead><tbody>{rows}<tr><td><strong>Total</strong></td><td style="text-align:right"><strong>5,00</strong></td><td></td></tr></tbody></table></div>')
    A(f'<div class="box key"><p class="bt">Comentário</p><p>{c["nota"]}</p></div>')
A('''<h2 class="bar">JURISPRUDÊNCIA ATUALIZADA USADA NOS ESPELHOS</h2>
<div class="juris"><p class="jh">STJ · Tema Repetitivo 1.258 · Terceira Seção · julgado em 11/06/2025</p><p>“As regras postas no art. 226 do CPP são de observância obrigatória tanto em sede inquisitorial quanto em juízo, sob pena de invalidade da prova destinada a demonstrar a autoria delitiva […]. O reconhecimento fotográfico e/ou pessoal inválido não poderá servir de lastro nem a condenação nem a decisões que exijam menor rigor quanto ao standard probatório, tais como a decretação de prisão preventiva, o recebimento de denúncia ou a pronúncia.” O tema também afirma que o reconhecimento é prova irrepetível e que o juiz pode se convencer por provas independentes do ato viciado.</p><p class="jc">Caso 02. É o fundamento principal da tese de nulidade do reconhecimento. Lembre-se da ressalva: se houver prova independente da autoria, a tese de nulidade, sozinha, não garante absolvição.</p></div>
<div class="juris"><p class="jh">STJ · Tema Repetitivo 1.260 · Terceira Seção · julgado em 12/08/2026 (REsp 2.048.687)</p><p>“1. A pronúncia não pode se basear, exclusivamente, em elementos informativos do inquérito, ressalvadas as exceções contidas na parte final do 155, <em>caput</em>, do CPP […]. 2. O testemunho indireto ou de ouvir dizer é prova lícita e admissível […], mas, mesmo se produzido em juízo, não é suficiente, por si só, para atingir o standard probatório exigido para a decisão de pronúncia.”</p><p class="jc">Caso 04. O item 3 da tese admite maior peso ao testemunho indireto “qualificado” em contextos de intimidação ou facções, objetivamente demonstrados; no caso, nada disso consta do enunciado.</p></div>
<div class="juris"><p class="jh">STJ · AgRg no AgRg no HC 1.089.351 · Quinta Turma · julgado em 01/10/2026</p><p>“O princípio do <em>in dubio pro societate</em> não supre a ausência de indícios suficientes de autoria exigidos pelo art. 413 do CPP para a pronúncia.”</p><p class="jc">Caso 04. Rebate diretamente o fundamento da decisão de pronúncia.</p></div>
<div class="juris"><p class="jh">STF · RE 635.659 · Tema 506 da Repercussão Geral · Plenário · julgado em 26/06/2024</p><p>Não comete infração penal quem adquire, guarda ou traz consigo cannabis sativa para consumo pessoal, sem prejuízo da ilicitude extrapenal da conduta; presume-se usuário quem porta até 40 gramas de cannabis ou seis plantas-fêmeas, presunção relativa que pode ser afastada por elementos concretos de traficância.</p><p class="jc">Caso 03. Com 15 g, sem balança, dinheiro ou anotações, prevalece a presunção de uso.</p></div>
<div class="juris"><p class="jh">STJ · Tema Repetitivo 1.139 · Terceira Seção · julgado em 10/08/2022</p><p>“É vedada a utilização de inquéritos e/ou ações penais em curso para impedir a aplicação do art. 33, § 4.º, da Lei n. 11.343/06.”</p><p class="jc">Caso 03, tese subsidiária do tráfico privilegiado.</p></div>
<div class="juris"><p class="jh">STF · HC 111.840/ES · Plenário · julgado em 27/06/2012</p><p>Declarou incidentalmente inconstitucional o § 1º do art. 2º da Lei 8.072/90, que impunha regime inicial fechado obrigatório aos crimes hediondos e equiparados, por ofensa à individualização da pena.</p><p class="jc">Caso 03: o regime deve ser fixado pelos critérios do art. 33 do CP.</p></div>
<div class="juris"><p class="jh">STF · HC 84.412/SP · Segunda Turma · julgado em 19/10/2004</p><p>Vetores da insignificância: mínima ofensividade da conduta, nenhuma periculosidade social da ação, reduzidíssimo grau de reprovabilidade do comportamento e inexpressividade da lesão jurídica provocada.</p><p class="jc">Caso 01. Aplique cada vetor aos fatos: valor de R$ 38,00, restituição, primariedade.</p></div>
<div class="juris"><p class="jh">Súmulas</p><p>Súmula 441 do STJ: “A falta grave não interrompe o prazo para obtenção de livramento condicional.” Súmula 700 do STF: “É de cinco dias o prazo para interposição de agravo contra decisão do juiz da execução penal.” Súmula 696 do STF: recusada a suspensão condicional do processo pelo Promotor, o juiz, dissentindo, remete a questão ao Procurador-Geral, aplicando por analogia o art. 28 do CPP.</p><p class="jc">Casos 01 e 05.</p></div>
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
<p>Código Penal; Código de Processo Penal; Lei 7.210/1984 (com a redação da Lei 14.843/2024); Lei 9.099/1995; Lei 11.343/2006; Constituição da República. STJ, Temas Repetitivos 1.139, 1.258 e 1.260 (processo.stj.jus.br/repetitivos); STF, Tema 506 (RE 635.659), HC 111.840/ES e HC 84.412/SP (portal.stf.jus.br); Súmulas 696, 700 e 710 do STF e 441 e 534 do STJ.</p>''')
open(os.path.join(os.path.dirname(__file__), '..', 'src', 'casos.html'), 'w').write('\n'.join(out))
print('ok')
