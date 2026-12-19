# Publicação na Chrome Web Store

## Passo a passo

1. Gere o pacote: `python3 empacotar.py --loja`. O arquivo sai em `dist/emes-gab-loja.zip`, sem o perfil do gabinete.
2. Acesse https://chrome.google.com/webstore/devconsole com a conta Google que será a "editora". Pague a taxa única de US$ 5.
3. Clique em **Novo item** e envie o zip.
4. Preencha a ficha com os textos abaixo.
5. Imagens exigidas:
   - ícone 128×128 (já está em `icons/icon128.png`);
   - de 1 a 5 capturas de tela de 1280×800;
   - imagem promocional de 440×280.
6. **Privacidade:**
   - cole o link de `PRIVACIDADE.md` publicado;
   - marque que a extensão não coleta dados de usuários;
   - preencha as justificativas de permissão abaixo.
7. **Visibilidade:** comece como "Não listado" para o teste com a equipe. Depois, passe para "Público".

## Ficha

**Nome:** EMES GAB

**Resumo (até 132 caracteres):**
Triagem dos conclusos, mapa do gabinete estilo Kanban e pré-minutas com IA para quem trabalha no PJe.

**Descrição:**
Ferramenta de produtividade para gabinetes judiciais que usam o PJe.

• Triagem: lê a lista de conclusos (ou o CSV do Painel Gerencial), ordena pelos mais antigos, destaca prioridades legais (réu preso, saúde, idoso etc.), sugere o ato e o modelo e distribui pela equipe conforme regras configuráveis.
• Mapa do gabinete: quadro estilo Kanban por responsável, por etapa ou por ato, com alerta de processos parados há muito tempo.
• Pré-minutas: seleciona as peças-chave dos autos para economizar tokens e gera a minuta a partir dos modelos do gabinete. Exporta em Word já formatado, copia com formatação ou cola no editor do PJe.
• Funciona com o assistente de IA institucional (Claude ou Gemini) sem chave de API, ou com a API do Claude ou do Gemini.
• Sem servidor: tudo fica no seu computador. A extensão nunca assina, movimenta ou salva atos no PJe por conta própria.

Extensão independente, sem vínculo oficial com o CNJ ou com os tribunais. PJe é o sistema de processo judicial eletrônico do Poder Judiciário.

**Categoria:** Produtividade (Ferramentas)
**Idioma:** Português (Brasil)

## Justificativas de permissão

- **storage / unlimitedStorage:** guardar localmente as configurações, os modelos de minuta e o mapa de processos do gabinete. Textos de modelos e minutas podem passar do limite padrão.
- **sidePanel:** a interface da extensão é um painel lateral usado ao lado do PJe.
- **downloads:** salvar as pré-minutas (.docx) e os autos baixados numa pasta organizada por dia e processo.
- **clipboardWrite / clipboardRead:** copiar a pré-minuta formatada e o pedido para o assistente de IA institucional, e ler a resposta que o usuário copiou do assistente.
- **wasm-unsafe-eval (CSP):** necessário para o OCR local (Tesseract, WebAssembly incluído no pacote).
- **Acesso ao host \*.jus.br:** ler, quando o usuário clica, a lista de processos e os documentos dos autos nas telas do PJe, que fica em domínios .jus.br que variam por tribunal.
- **Acesso aos hosts api.anthropic.com e generativelanguage.googleapis.com:** gerar a pré-minuta quando o usuário configura a própria chave de API e clica em "Gerar".
- **scripting:** ler as telas do PJe (inclusive em abas abertas pelo download em lote) e obter o PDF exibido no visualizador de documentos do PJe.
- **contentSettings:** liberar janelas (pop-ups) apenas em \*.jus.br e \*.cnj.cloud, para que o PJe abra a janela dos autos durante o download em lote; nenhuma outra configuração do navegador é alterada.
- **Código remoto:** não usa. Todo o código, inclusive o pdf.js, vai dentro do pacote.

## Antes de publicar para todos

- Testar no PJe de pelo menos dois tribunais e ajustar a leitura com o "Diagnóstico da tela".
- Rever a descrição para não sugerir vínculo oficial com CNJ ou tribunais.
- Publicar `PRIVACIDADE.md` numa URL pública, por exemplo no GitHub Pages.
