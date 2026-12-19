# Política de privacidade — EMES GAB

Última atualização: 16/12/2026.

**Resumo:** a extensão não tem servidor. Ela não coleta, não armazena fora do seu computador e não vende nem compartilha dados.

## O que a extensão lê

- Nas páginas dos sistemas do Judiciário (`*.jus.br`), e só quando você clica num botão do painel:
  - a lista de processos da tela aberta;
  - a árvore de documentos dos autos;
  - o conteúdo das peças que você escolher.
- Arquivos que você mesmo abrir no painel (PDF dos autos ou CSV do Painel Gerencial).

## Onde os dados ficam

- **No seu computador:** configurações, modelos, mapa do gabinete e chaves de API ficam no armazenamento local do navegador (`chrome.storage.local`).
- **Registro de uso da IA:** data, número do processo, modo, modelo e tokens de cada geração, guardados localmente para auditoria. Ele só sai do computador se você o exportar.
- **Configuração institucional:** se o tribunal gerencia a extensão, ela lê a política definida pela TI (`chrome.storage.managed`). Chaves recebidas por política não são gravadas no armazenamento local.
- **Na sua pasta de Downloads:** os arquivos gerados (pré-minutas em .docx, autos baixados, planilhas). Se você sincronizar essa pasta com o Google Drive, a guarda passa a seguir a política do Drive que você escolher.

## Quando algo sai do computador

Só no modo de API, e só quando você clica em "Gerar pré-minuta". Nesse caso, o texto das peças marcadas e as instruções vão diretamente do seu navegador para o provedor de IA que você configurou, com a sua chave:
- **Anthropic** (api.anthropic.com);
- ou **Google** (generativelanguage.googleapis.com).

Se o tribunal configurar um **proxy institucional** (`https://*.jus.br`), o envio vai para ele, e não direto ao provedor. Antes de enviar, CPF, CNPJ, e-mail, telefone e CEP são trocados por marcadores, se a máscara estiver ligada. As imagens de páginas digitalizadas vão como estão.

Esse envio segue os termos do seu contrato com o provedor. Para processos reais, use chave institucional, contratada com retenção e uso de dados compatíveis com a LGPD e com as normas do tribunal.

No **modo assistido**, a extensão não envia nada: ela só copia o texto para a área de transferência, e você decide onde colar.

## Permissões

- `storage`, `unlimitedStorage`: guardar configurações, modelos e o mapa no seu computador.
- `sidePanel`: exibir o painel lateral.
- `downloads`: salvar pré-minutas e autos na pasta do dia.
- `clipboardWrite` / `clipboardRead`: copiar a pré-minuta e o pedido para o assistente; ler a resposta que você copiou do assistente.
- OCR: feito inteiramente no computador (Tesseract, incluído no pacote); as imagens das páginas não saem dele, exceto no modo de API, quando você gera a minuta.
- `scripting`: ler as telas do PJe e as peças abertas no visualizador de PDF do PJe quando você pede.
- `contentSettings`: permitir janelas (pop-ups) só nos sites `*.jus.br` e `*.cnj.cloud`, para que o PJe abra a janela dos autos durante o download em lote, como já ocorre no uso normal do PJe.
- Acesso a `*.jus.br`: ler as telas do PJe quando você pede.
- Acesso a `api.anthropic.com` e `generativelanguage.googleapis.com`: usado só no modo de API.

## Contato

Dúvidas: abra uma issue no repositório da extensão.
