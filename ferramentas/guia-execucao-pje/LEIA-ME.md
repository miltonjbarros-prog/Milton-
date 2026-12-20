# Extensão "Guia de Execução – peças do PJe"

Extensão do Google Chrome que recebe o **PDF completo do processo** baixado do PJe,
separa as peças que acompanham a guia de execução penal, avisa o que não encontrou
e gera **um PDF único, com sumário**, para enviar ao juízo da execução.

Funciona sem IA e sem internet: tudo é feito no próprio computador, por regras fixas.

## Instalação (uma vez só)

1. Baixe e descompacte o arquivo `guia-execucao-pje.zip` numa pasta fixa (ex.: `Documentos\guia-execucao-pje`).
   Não apague essa pasta depois: o Chrome usa a extensão a partir dela.
2. No Chrome, abra o endereço `chrome://extensions`.
3. Ligue o **Modo do desenvolvedor** (canto superior direito).
4. Clique em **Carregar sem compactação** e escolha a pasta descompactada (a que tem o arquivo `manifest.json`).
5. Fixe o ícone da extensão na barra (ícone de quebra-cabeça → alfinete).

## Uso

1. No PJe, baixe o processo completo em PDF.
2. Clique no ícone da extensão. Abre uma aba com a tela de montagem.
3. Escolha o tipo de guia:
   - **Definitiva**: com trânsito em julgado. Exige a certidão de trânsito.
   - **Provisória**: após a sentença, sem trânsito. Não exige o trânsito e passa a exigir o mandado de prisão ou o flagrante (réu preso).
4. Arraste o PDF para a tela ou clique para escolhê-lo.
5. Confira a lista:
   - ✔ verde: peça localizada (desmarque o documento para tirá-lo do PDF);
   - ✔ âmbar: a peça está dentro de outro documento (ex.: interrogatório dentro do "Auto de qualificação e interrogatório");
   - ✖ vermelho: **peça obrigatória não localizada**;
   - ○ cinza: peça eventual não localizada ("se houver").
   - "conferir": a regra achou o documento, mas com pouca segurança.
   - Clique em **ver** para olhar as páginas do documento.
6. Para corrigir:
   - **Todos os documentos do processo**: mude a coluna "Incluir como" para pôr o documento em outra peça ou tirá-lo do PDF;
   - **Incluir páginas à mão**: escolha a peça e digite as páginas do PDF (ex.: `120-125, 130`). Serve para peça escaneada, certidão em carimbo, PDF sem carimbo do PJe.
7. Preencha o juízo de origem (fica salvo para a próxima vez) e clique em **Gerar PDF para o juízo da execução**.
   Se faltar peça obrigatória, a extensão pergunta se quer gerar assim mesmo. Não bloqueia.

O PDF gerado tem:
- **sumário** na primeira página, com as peças agrupadas, o ID do PJe e as páginas (cada linha é um link);
- **marcadores** no painel lateral do leitor de PDF;
- numeração "Pág. X de N" no canto superior direito (opcional);
- opcionalmente, a lista das peças não localizadas no fim do sumário.

## Como a extensão separa os documentos

1. **Carimbo do PJe.** Toda página do PDF do PJe traz "Num. 12345678 - Pág. 1". Páginas seguidas com o mesmo número são um documento.
2. **Índice do PJe.** A tabela do início do PDF ("Id. / Data / Documento / Tipo") dá o nome de cada documento.
3. **Título da página.** O título no alto da primeira página ("SENTENÇA", "CERTIDÃO", "MANDADO DE PRISÃO"…).
4. **Documentos que juntam várias peças** (inquérito, flagrante, autos físicos digitalizados com texto) são divididos onde uma página começa com título próprio (ex.: "NOTA DE CULPA", "BOLETIM DE VIDA PREGRESSA", "FOLHA DE ANTECEDENTES").
5. Se o PDF não tiver carimbo do PJe, a separação usa os marcadores do PDF ou, em último caso, os títulos das páginas. A tela avisa quando isso acontece.

## Limites

- **Página escaneada sem texto** (imagem pura) não é lida. A tela lista essas páginas e pede inclusão à mão. Para ler esse tipo de página seria preciso OCR, e isso não está incluído.
- Certidões com redação incomum podem não ser reconhecidas. Nesse caso, use "Incluir como" ou "Incluir páginas à mão".
- A numeração dos incisos da Res. CNJ 113/2010 e do Ato Normativo Conjunto TJES 001/2019 não foi conferida no texto oficial. Por isso, a tela mostra só o artigo dessas normas. Os incisos da LEP (art. 106) foram conferidos.

## Ajustar as regras

As regras ficam no arquivo `regras.js`, uma peça por bloco:
- `nome`: como a peça aparece na tela e no sumário;
- `exige`: se a falta gera alerta vermelho (`obrigatorio`) ou cinza (`se_houver`), para cada tipo de guia. Peça sem entrada para um tipo de guia não aparece nele;
- `avaliar`: as palavras procuradas (sem acentos, em minúsculas) e os pontos de cada acerto.

A ordem dos blocos é a ordem das peças no PDF final. Depois de editar, clique em "Recarregar" na extensão, em `chrome://extensions`.

## Arquivos

- `manifest.json`, `background.js`: configuração da extensão;
- `app.html`, `app.css`, `app.js`: tela;
- `motor.js`: leitura do PDF, separação e classificação;
- `regras.js`: lista de peças e regras;
- `gerar.js`: montagem do PDF final;
- `lib/`: pdf.js (Mozilla, licença Apache 2.0) e pdf-lib (licença MIT), incluídas na extensão para funcionar sem internet;
- `package.json`: só para testes em Node; o Chrome ignora.
