# EMES GAB — extensão para o PJe

Painel lateral do Chrome/Edge com três ferramentas para o gabinete:

1. **Triagem**: lê a lista de conclusos do PJe, ou o CSV do Painel Gerencial. Coloca os mais antigos primeiro, sugere o ato e o modelo e distribui pela equipe conforme as regras do gabinete.
2. **Mapa do gabinete**: quadro estilo Trello. Pode ser visto por responsável, por etapa (A triar → Minutando → Revisão → Pronto p/ assinar → Assinado) ou por ato. Os cartões se arrastam entre as colunas, e processos com 100 dias ou mais ficam em vermelho.
3. **Minuta**: lê as peças dos autos (da tela do processo ou do PDF baixado do PJe) e escolhe sozinha as peças-chave para gastar menos tokens. Gera a pré-minuta com o modelo do gabinete e entrega:
   - em .docx no padrão de formatação;
   - copiada com formatação;
   - ou inserida direto no editor do PJe.

## Instalar (1 minuto)

1. Baixe `instalar/emes-gab.zip` deste repositório e descompacte.
2. No Chrome, abra `chrome://extensions` (no Edge, `edge://extensions`).
3. Ligue o **Modo do desenvolvedor**, no canto superior direito.
4. Clique em **Carregar sem compactação** e escolha a pasta `emes-gab`.
5. Fixe o ícone na barra. Clicar nele abre o painel lateral.

**Para atualizar:** substitua a pasta pela nova versão e clique em **Recarregar** (⟳) no cartão da extensão.

> Se o modo do desenvolvedor estiver bloqueado (computador do tribunal), peça à STI que libere ou instale a extensão.

## Primeiro uso

**Em qualquer unidade do tribunal:** em **Config. → Tipo de unidade**, escolha:
- 1º grau – Vara;
- Juizado Especial;
- 2º grau – Gabinete de Desembargador(a);
- Turma Recursal.

Depois clique em **Aplicar padrão da unidade**. Isso ajusta o cargo, as colunas do fluxo, os atos e os modelos.

**No gabinete de Bom Jesus do Norte:**

1. Abra **Config. → Importar perfil** e escolha `modelos/perfil-gabinete-bjn.json`, que está dentro da pasta da extensão. O perfil já traz:
   - a equipe;
   - as regras de distribuição;
   - a formatação do gabinete;
   - os modelos de ANPP e FGTS.
2. Revise o nome do(a) magistrado(a) e o modo de IA. Clique em **Salvar configurações**.

## Rotina diária

1. No PJe, abra a tarefa de conclusos (ou o Painel do usuário).
2. Na aba **Triagem**, clique em **Ler conclusos desta tela**. Se quiser, marque "todas as páginas".
3. Ajuste o ato ou o responsável onde quiser e clique em **Enviar ao mapa**.
4. Clique em **Minutar ★** no processo. O ★ indica que há modelo sugerido. Depois:
   - **Peças:** abra os autos do processo no PJe e clique em **Ler da tela do processo**, ou clique em **Baixar autos** e em seguida em **Abrir PDF dos autos**.
   - **Geração:** clique em **Gerar pré-minuta**.
   - **Entrega:** clique em **Baixar .docx** ou em **Inserir no editor do PJe**.
5. No mapa, mova o cartão de etapa até **Assinado**.

## Baixar autos em lote

### Primeiro, ensine o caminho (uma vez)

Cada PJe abre os autos de um jeito: janela nova, mesma tela, ícone de pasta, número do processo. Por isso, a extensão aprende com você:

1. No PJe, abra a tarefa com os processos.
2. No painel, clique em **Baixar autos em lote** e depois em **Ensinar o caminho**.
3. No PJe, com **um** processo, faça o que você faz à mão:
   - clique no ícone ou no link que abre os autos;
   - se quiser o PDF completo, clique no download até o arquivo começar a baixar.
4. Volte ao painel e clique em **Concluir**. Os passos gravados aparecem na tela. Dá para tirar um passo com ×.
5. Clique em **Iniciar**. A extensão repete os seus cliques em cada processo do lote.

O caminho fica guardado. Se o PJe mudar, clique em **Apagar caminho** e ensine de novo. Ao concluir, a extensão salva na pasta um `caminho-ensinado ….txt`, sem nomes, que ajuda o suporte a calibrar a leitura.


1. Na **Triagem** (ou no **Mapa**), clique em **Baixar autos em lote**.
2. Escolha o que baixar:
   - **Peças principais** (padrão);
   - **Todos os documentos**;
   - **PDF completo pelo botão do PJe**.
3. Clique em **Iniciar**.

A extensão abre cada processo a partir da lista da tarefa no PJe, baixa as peças para `Downloads/Gabinete PJe/<data>/<processo>/` e fecha a aba. Ela também guarda uma cópia interna no computador. Depois, ao abrir o processo na aba **Minuta**, as peças já aparecem carregadas, sem precisar do PJe.

Deixe o PJe aberto no Painel do usuário e não feche o painel da extensão até terminar. Processos já baixados são pulados.

A extensão clica no processo como você faria, e o próprio PJe abre a janela dos autos com o seu login. Para isso, ela libera janelas (pop-ups) só nos sites do PJe. Por segurança, ela só grava as peças se o número do processo aparecer na tela dos autos.

**Baixar das abas abertas:** se a abertura automática não funcionar no seu PJe, abra você mesmo os autos de vários processos, cada um numa aba ou janela. Depois clique em **Baixar das abas abertas** (na Triagem ou na caixa do lote). A extensão baixa as peças de todos de uma vez.

Quando algum processo falha, a extensão salva na pasta um `registro-lote ….txt` com os passos, sem nomes e com os números mascarados. Envie esse arquivo para o suporte calibrar a leitura.

## Documentos digitalizados (escaneados)

O PJe tem muitas peças escaneadas, e a extensão trata cada página de um jeito:
- **Página digital:** o texto vem direto do PDF, exato.
- **Página digitalizada:** é a imagem de um papel, reconhecida pela imagem que cobre a página. Nesse caso:
  1. **A camada de texto que vem junto é descartada.** O OCR do scanner costuma trocar 0 por O, 1 por l e 8 por B, e isso é inaceitável em valores e datas.
  2. **O próprio computador faz OCR** em português, a 300 dpi, sem mandar nada para a internet. A tela mostra a confiança da leitura e um **⚠ conferir** quando algum número ou palavra ficou duvidoso. Clique no título da peça (▸) para ver o texto lido.
  3. **Na geração da minuta, a IA lê o original, não o OCR:**
     - **Modo API:** as páginas vão como imagem, até 30 por minuta (ajustável em Config.).
     - **Modo assistido:** a extensão separa as páginas digitalizadas num PDF `... - ANEXAR (paginas digitalizadas).pdf`, salvo na pasta do processo, para você anexar no Claude. Se o anexo faltar, o Claude responde "FALTA O ANEXO" em vez de inventar.
  4. A IA é instruída a marcar **[CONFERIR]** qualquer número, data, valor, nome ou ID que não estiver nítido. Ela não completa trecho ilegível.

> Nenhuma leitura de máquina é 100%. A extensão não esconde dúvida: tudo que é incerto aparece marcado para conferência humana.

## Organização do gabinete (pode mudar a qualquer hora)

No **Mapa → ⚙ Organização**:
- **Equipe:** adicionar, renomear (os cartões e as regras acompanham) e tirar pessoas.
- **Presente:** desmarque para férias ou licença. A pessoa não recebe processo novo, e a coluna dela aparece como "(ausente)".
- **Rodízio:** quem entra na divisão do que não cai em nenhuma regra.
- **Regras de distribuição:** campo, termos e responsável. Valem na ordem da lista (↑ para subir).
- **Colunas do fluxo:** as etapas, uma por linha. Os cartões das colunas renomeadas acompanham.
- **Salvar e redistribuir:** aplica as regras de novo a todos os processos em aberto. Se "manter os cartões movidos à mão" estiver marcado, os ajustes manuais ficam onde estão.

## Proteção de dados e governança

Em **Config. → Proteção de dados e governança**:
- **Mascarar dados pessoais** (ligado por padrão): CPF, CNPJ, e-mail, telefone e CEP vão para a IA como [CPF-1], [TELEFONE-1] etc. Na resposta, voltam ao valor real. Os nomes das partes ficam, porque a minuta precisa deles.
- **Segredo de justiça:** o processo sigiloso aparece com 🔒 na triagem. Pela API, a extensão pede confirmação, ou bloqueia o envio, se assim estiver configurado.
- **Revisão humana:** se ativada, a pré-minuta só vai para o PJe ou para o .docx depois de marcado "Li e revisei".
- **Registro de uso da IA:** cada geração fica anotada neste computador. Exporte em **Ferramentas → Registro de uso da IA (CSV)**.

Quando a extensão é instalada pelo tribunal, parte dessas opções vem **definida pela STI**. Elas aparecem esmaecidas e não podem ser alteradas. Detalhes em `IMPLANTACAO-TJES.md`.

## Modos de IA

| Modo | Como funciona | Custo |
|---|---|---|
| **Assistido** (padrão) | Veja o passo a passo abaixo. | Nenhum além da assinatura institucional. Nada sai pela extensão. |
| **API do Claude** | Gera direto no painel, em tempo real. Precisa de chave da API (console da Anthropic). | Pago por uso; a tela mostra os tokens gastos. |
| **API do Gemini** | Igual, com chave do Google AI Studio ou Vertex. | Pago por uso. Planos gratuitos podem usar os dados para treino. |
| **Só modelo** | Preenche o modelo sem IA e marca os trechos `[PREENCHER]`. | Zero. |

### Passo a passo do modo assistido

1. No painel, clique em **Gerar pré-minuta**. A extensão monta o pedido completo e já o **copia sozinha** para a área de transferência. Depois abre o Claude numa aba. O pedido junta:
   - as instruções do gabinete;
   - o modelo;
   - os dados do processo;
   - o texto das peças marcadas.
2. No Claude, clique na caixa de mensagem e aperte **Ctrl+V**. Não é preciso digitar nada.
3. Se o painel indicar um **PDF para anexar** (páginas digitalizadas), anexe-o pelo clipe 📎. Ele está na pasta do processo.
4. Aperte **Enter** e espere a resposta terminar.
5. Clique no botão **Copiar** que aparece embaixo da resposta do Claude.
6. Volte ao painel. A resposta **entra sozinha** na caixa; se não entrar, clique em **Colar resposta**. Por fim, clique em **Usar esta resposta**. A pré-minuta aparece formatada, pronta para o .docx ou para o PJe.

Por que gasta menos tokens:
- A triagem é feita por regras, sem IA.
- Da minuta só vão as peças marcadas (inicial, contestação, réplica, laudos, parecer e as mais recentes). Procurações, ARs, guias e certidões ficam de fora.
- Cada peça longa é cortada ao meio, mantendo o começo e o fim.
- O limite vem em **Config.**: 60 mil caracteres, cerca de 15 mil tokens.
- A tela mostra a estimativa antes de gerar.

## Salvar no Google Drive

A extensão salva tudo em `Downloads/Gabinete PJe/AAAA-MM-DD/<número do processo>/`, com os autos e as pré-minutas de cada processo juntos. Para o conteúdo ir para o Drive sem abrir nenhum programa:

1. Instale o **Google Drive para computador**, uma vez só.
2. Em Preferências → **Meu computador** → **Adicionar pasta**, escolha `Downloads/Gabinete PJe` e marque "Sincronizar com o Google Drive".

Daí em diante, cada arquivo vai sozinho para o Drive. Prefira o Drive institucional.

## Modelos

Na aba **Modelos** dá para criar, editar, importar e exportar (JSON).
- Campos automáticos: `{{numero}} {{classe}} {{assunto}} {{autor}} {{reu}} {{juiz}} {{cargo}} {{orgao}} {{cidade}} {{data}}`.
- Trechos para a IA redigir: `[[IA: o que escrever]]`.
- Marcações: `# ` antes do nome do ato (sai em tamanho 26), `## ` em títulos, `### ` em subtítulos (sempre em MAIÚSCULAS, com parágrafo em branco depois) e `> ` em citações (recuo de 4 cm).
- **Palavras-gatilho** fazem o modelo ser sugerido (★) na triagem.
- **Instruções para a IA** guardam as teses do gabinete, regras de decisão e precedentes já conferidos.

## Se a leitura da tela falhar

O PJe muda de layout entre tribunais e versões. Se o botão **Ler** não achar os processos:
1. Use **Importar CSV do Painel Gerencial**, que funciona sempre.
2. Gere o **Diagnóstico da tela** em Config. O arquivo traz só a estrutura da página, sem nomes nem números, e serve para ajustar a leitura na próxima versão.

## Limites desta versão (0.3)

- A leitura das telas foi testada numa simulação do PJe, não no PJe real do TJES. O primeiro uso real pode pedir ajustes, que é para isso que serve o diagnóstico.
- O mapa fica guardado em cada computador. Para passar o mapa a outra pessoa, use **Salvar cópia** e **Restaurar**. A sincronização da equipe fica para uma próxima versão.
- A extensão nunca assina, nunca movimenta e nunca salva no PJe por conta própria. Inserir no editor só cola o texto, e a pessoa confere e salva.

## Desenvolvimento

- Sem etapa de build: é JavaScript puro (Manifest V3). Bibliotecas, todas dentro do pacote, em `lib/`:
  - pdf.js 4.10 (Apache 2.0);
  - pdf-lib 1.17 (MIT);
  - Tesseract.js 7 com o modelo português `best_int` (Apache 2.0).
- `python3 empacotar.py` gera o zip de instalação.
- `python3 empacotar.py --loja` gera o pacote da Chrome Web Store, sem o perfil do gabinete.
- Os textos da loja e as justificativas de permissão estão em `LOJA.md`.
