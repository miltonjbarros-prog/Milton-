# Gabinete Inteligente — extensão para o PJe

Painel lateral do Chrome/Edge com três ferramentas para o gabinete:

1. **Triagem**: lê a lista de conclusos do PJe, ou o CSV do Painel Gerencial. Coloca os mais antigos primeiro, sugere o ato e o modelo e distribui pela equipe conforme as regras do gabinete.
2. **Mapa do gabinete**: quadro estilo Trello. Pode ser visto por responsável, por etapa (A triar → Minutando → Revisão → Pronto p/ assinar → Assinado) ou por ato. Os cartões se arrastam entre as colunas, e processos com 100 dias ou mais ficam em vermelho.
3. **Minuta**: lê as peças dos autos (da tela do processo ou do PDF baixado do PJe) e escolhe sozinha as peças-chave para gastar menos tokens. Gera a pré-minuta com o modelo do gabinete e entrega:
   - em .docx no padrão de formatação;
   - copiada com formatação;
   - ou inserida direto no editor do PJe.

## Instalar (1 minuto)

1. Baixe `instalar/gabinete-inteligente.zip` deste repositório e descompacte.
2. No Chrome, abra `chrome://extensions` (no Edge, `edge://extensions`).
3. Ligue o **Modo do desenvolvedor**, no canto superior direito.
4. Clique em **Carregar sem compactação** e escolha a pasta `gabinete-inteligente`.
5. Fixe o ícone na barra. Clicar nele abre o painel lateral.

**Para atualizar:** substitua a pasta pela nova versão e clique em **Recarregar** (⟳) no cartão da extensão.

> Se o modo do desenvolvedor estiver bloqueado (computador do tribunal), peça à STI que libere ou instale a extensão.

## Primeiro uso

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

## Modos de IA

| Modo | Como funciona | Custo |
|---|---|---|
| **Assistido** (padrão) | A extensão monta o pedido, copia e abre o Claude (ou o Gemini) institucional. Você cola (Ctrl+V), copia a resposta e cola de volta no painel. | Nenhum além da assinatura institucional. Nada sai pela extensão. |
| **API do Claude** | Gera direto no painel, em tempo real. Precisa de chave da API (console da Anthropic). | Pago por uso; a tela mostra os tokens gastos. |
| **API do Gemini** | Igual, com chave do Google AI Studio ou Vertex. | Pago por uso. Planos gratuitos podem usar os dados para treino. |
| **Só modelo** | Preenche o modelo sem IA e marca os trechos `[PREENCHER]`. | Zero. |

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

## Limites desta versão (0.1)

- A leitura das telas foi testada numa simulação do PJe, não no PJe real do TJES. O primeiro uso real pode pedir ajustes, que é para isso que serve o diagnóstico.
- O mapa fica guardado em cada computador. Para passar o mapa a outra pessoa, use **Salvar cópia** e **Restaurar**. A sincronização da equipe fica para uma próxima versão.
- A extensão nunca assina, nunca movimenta e nunca salva no PJe por conta própria. Inserir no editor só cola o texto, e a pessoa confere e salva.

## Desenvolvimento

- Sem etapa de build: é JavaScript puro (Manifest V3) e usa o pdf.js 4.10 (licença Apache 2.0, em `lib/`).
- `python3 empacotar.py` gera o zip de instalação.
- `python3 empacotar.py --loja` gera o pacote da Chrome Web Store, sem o perfil do gabinete.
- Os textos da loja e as justificativas de permissão estão em `LOJA.md`.
