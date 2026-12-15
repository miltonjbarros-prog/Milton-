# Especificação dos Cadernos — Prática Jurídica Simulada IV – Penal (UniFAMESC, 2027/1)

## Contexto
- Disciplina: Prática Jurídica Simulada IV – Penal, 9º período, Curso de Direito, UniFAMESC (Bom Jesus do Itabapoana/RJ), turno noite. Professor: Milton Barros.
- Público: alunos que estão vendo prática penal pela primeira vez. É disciplina da graduação (formação para a advocacia criminal) e, de quebra, prepara para a 2ª fase da OAB (FGV), onde a peça é manuscrita.
- Contexto regional: Estado do Rio de Janeiro. Use comarcas fluminenses nos exemplos (Bom Jesus do Itabapoana, Itaperuna, Campos dos Goytacazes, Niterói, Macaé, Capital) e o Tribunal de Justiça do Estado do Rio de Janeiro (TJRJ). Na Capital existem os 1º a 4º Tribunais do Júri; a execução penal no RJ é concentrada na Vara de Execuções Penais (VEP) da Capital.
- Data de referência: dezembro de 2026. Material "atualizado" = legislação e jurisprudência vigentes nessa data.

## O que você entrega
Um arquivo por caderno: `/home/user/Milton-/material-complementar/src/caderno-NN.html`, contendo SÓ o conteúdo do corpo (sem `<html>`, `<head>`, `<body>`, sem CSS, sem scripts). Português formal, claro, didático, sem jargão sem explicação. Extensão: 4.500 a 6.500 palavras por caderno (≈ 10 a 14 páginas A4).

Na primeira linha do arquivo, um comentário com metadados:
`<!-- titulo: Título do caderno | subtitulo: frase curta | aulas: temas -->`

## Vocabulário HTML permitido (use exatamente estas classes)
- `<h2 class="bar">TÍTULO DA SEÇÃO</h2>` — faixa azul com título em maiúsculas (padrão do papel timbrado).
- `<h3>Subtítulo</h3>` e `<h4>Sub-subtítulo</h4>`.
- `<p>` texto corrido (justificado). `<strong>`, `<em>` à vontade.
- `<ul>`, `<ol>` listas.
- `<div class="box obj"><p class="bt">Objetivos de aprendizagem</p>…</div>` — caixa de objetivos.
- `<div class="box key"><p class="bt">Ideia-chave</p>…</div>` — síntese do ponto central.
- `<div class="box oab"><p class="bt">Na prova da OAB</p>…</div>` — como a FGV cobra o tema.
- `<div class="box alert"><p class="bt">Atenção</p>…</div>` — pegadinhas, erros comuns.
- `<div class="box tip"><p class="bt">Dica de prática</p>…</div>` — dica forense.
- `<div class="juris"><p class="jh">STJ · Tema Repetitivo 1.258 · Terceira Seção · julgado em 11/06/2025</p><p>Tese ou trecho essencial, entre aspas quando literal.</p><p class="jc">Comentário: por que importa para a defesa.</p></div>` — card de jurisprudência.
- `<table class="t"><thead><tr><th>…</th></tr></thead><tbody>…</tbody></table>` — quadros comparativos (prazos, cabimento, efeitos). Máx. 4 colunas.
- `<div class="modelo">…</div>` — modelo de peça. Dentro, use `<p>` por parágrafo; `<p class="c">` centralizado (título da peça); `<p class="r">` alinhado à direita. Dados não fornecidos ficam com reticências ("Comarca de ...", "Advogado..., OAB..."). Nunca nome fictício de advogado.
- `<div class="caso"><p class="bt">Caso prático</p>…</div>` — enunciado no estilo FGV.
- `<div class="gab"><p class="bt">Roteiro de resolução</p>…</div>` — resolução/espelho. **Nunca fica no PDF do aluno**: `build/extract_roteiros.py` move o bloco para `src/roteiros/` e põe no lugar o aviso; o roteiro vai só para o banco privado da plataforma (`roteiros/cNN`) e é liberado ao aluno depois que ele entrega a peça.
- `<ol class="q">` com `<li>` para exercícios; alternativas em `<ol class="alt" type="A">`.
- `<div class="pb"></div>` — quebra de página (use antes de "Exercícios" e de "Gabarito comentado").

## Estrutura obrigatória de cada caderno (nesta ordem)
1. `<h2 class="bar">APRESENTAÇÃO</h2>` — por que o tema importa; ligação com o mapa do processo; caixa de objetivos (4–6 objetivos).
2. Conteúdo teórico em 3 a 6 seções `bar`, profundo e didático: conceitos, artigos de lei citados com precisão (indique artigo, parágrafo e inciso), quadros comparativos, exemplos concretos. Pelo menos 2 caixas `key`, 1 `alert`, 1 `oab`, 1 `tip` ao longo do texto.
3. `<h2 class="bar">JURISPRUDÊNCIA ATUALIZADA</h2>` — 6 a 10 cards `juris`, priorizando: súmulas vinculantes e súmulas do STF/STJ, temas repetitivos do STJ, repercussão geral do STF, julgados de 2024–2026. Cada card com tribunal, número, órgão e data de julgamento, e um comentário prático.
4. `<h2 class="bar">NA PRÁTICA: A PEÇA</h2>` — quando o tema tiver peça própria: cabimento, fundamento, prazo, endereçamento, estrutura e um `modelo` completo e comentado (comentários em `box tip` após o modelo). Se o caderno não tiver peça própria, faça "NA PRÁTICA" com roteiro de atuação da defesa.
5. `<h2 class="bar">CASO PRÁTICO</h2>` — um `caso` inédito, no estilo FGV, ambientado no RJ, com datas e dia da semana corretos (confira o calendário), seguido do `gab` com peça cabível, endereçamento, fundamentos, teses, pedidos e data correta, e distribuição de pontos somando 5,00.
6. `<div class="pb"></div><h2 class="bar">EXERCÍCIOS DE FIXAÇÃO</h2>` — 6 questões objetivas (estilo 1ª fase OAB, 4 alternativas A–D) + 2 questões discursivas (estilo 2ª fase, valor 1,25, com itens A e B).
7. `<h2 class="bar">GABARITO COMENTADO</h2>` — resposta de cada questão, com fundamento.
8. `<h2 class="bar">SÍNTESE E CHECKLIST</h2>` — 8 a 12 itens do que o aluno precisa dominar.
9. `<h2 class="bar">REFERÊNCIAS</h2>` — legislação; jurisprudência citada (com link oficial quando a EmentAI o fornecer); doutrina geral (apenas obras reais e conhecidas, sem número de página nem edição inventados: Aury Lopes Jr., Renato Brasileiro de Lima, Guilherme de Souza Nucci, Cezar Roberto Bitencourt, Rogério Greco, Gustavo Badaró, Eugênio Pacelli).

## Regra de ouro: jurisprudência verificada
- TODA decisão, tema, súmula ou tese citada deve ser verificada com as ferramentas EmentAI (carregue-as com ToolSearch: `select:mcp__EmentAI_jurisprud_ncia_e_legisla_o_brasileiras__pesquisar_jurisprudencia,mcp__EmentAI_jurisprud_ncia_e_legisla_o_brasileiras__pesquisar_precedentes,mcp__EmentAI_jurisprud_ncia_e_legisla_o_brasileiras__pesquisar_sumulas,mcp__EmentAI_jurisprud_ncia_e_legisla_o_brasileiras__verificar_citacao,mcp__EmentAI_jurisprud_ncia_e_legisla_o_brasileiras__obter_norma,mcp__EmentAI_jurisprud_ncia_e_legisla_o_brasileiras__pesquisar_legislacao`).
- Súmulas do STJ: `pesquisar_sumulas` (não consome cota). Súmulas do STF e súmulas vinculantes: `verificar_citacao`. Temas do STJ: `pesquisar_precedentes`. Julgados recentes: `pesquisar_jurisprudencia` com `data_inicio` 2024-01-01.
- Cota: no máximo 30 pesquisas que consomem cota por agente. Súmulas do STJ e artigos de lei não consomem.
- Não cite o que não conseguiu confirmar. Se uma súmula estiver cancelada ou superada, diga isso (é ótimo material didático).
- Fique atento a mudanças legislativas recentes: Lei 13.964/2019 (Pacote Anticrime) e ADIs 6298/6299/6300/6305 (juiz das garantias); Lei 14.843/2024 (saída temporária e exame criminológico); Lei 14.994/2024 (feminicídio autônomo, art. 121-A do CP); Lei 15.134/2025 e outras de 2025–2026 que você encontrar com `pesquisar_legislacao`. Confirme a redação vigente com `obter_norma` quando citar artigo alterado recentemente.
- Datas: use a data de julgamento que a EmentAI informar, no formato dd/mm/aaaa.

## Estilo
- Didático para iniciante, mas tecnicamente impecável. Frases curtas. Cada tese ligada a fato, regra e consequência.
- Sem emojis. Sem "Vamos lá!". Sem frases de efeito.
- Não use os casos de treino já existentes na plataforma (desodorantes, reconhecimento por foto de Lucas, 15 g de maconha de Marina, briga de bar de Carlos, fuga de José, Rafael 17 anos, Ana professora, Tiago flagrante). Crie casos novos.
- Escape `&` como `&amp;` no HTML.

## Ao terminar
Responda com: o caminho do(s) arquivo(s), número aproximado de palavras, a lista de todas as citações de jurisprudência usadas com o status da verificação (CONFIRMADO / tese conferida), e qualquer ponto em que você ficou em dúvida.
