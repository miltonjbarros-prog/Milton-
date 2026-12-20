# Extensão "Guia de Execução – peças do PJe" (versão 2)

Extensão do Google Chrome que recebe o **PDF completo do processo** e separa as peças
que acompanham a guia de execução penal. O PDF pode vir de duas fontes:
- baixado do PJe;
- **autos físicos digitalizados** com OCR (EJUD, escaneados).

A extensão confere o processo e o réu, descarta o que for de outro processo ou de outra
pessoa e avisa o que não encontrou. No fim, gera **um PDF único, com índice**, para o
juízo da execução.

Funciona sem IA e sem internet: tudo é feito no próprio computador, por regras fixas.

## O que mudou na versão 2

A versão 1 errava em autos digitalizados. Ela juntava a guia e os documentos de quem não
era do processo. A versão 2 foi refeita a partir de uma guia montada pelo cartório
(processo 0000236-74.2019, Vara Única de Apiacá):

- **Conferência de identidade.** A extensão descobre o número do processo e o nome do réu e
  mostra os dois para você confirmar. Um documento é descartado nestes casos:
  - é de **outro processo**, como uma sentença ou guia de outro feito juntada por engano;
  - é de **outra pessoa**, como o interrogatório do corréu ou a guia de outro condenado;
  - é uma guia que não traz o nome do réu escolhido;
  - é uma guia de outro tipo (provisória no lugar de definitiva, ou o contrário).

  Os antecedentes são a exceção: neles, outro número de processo é normal.
- **Descartados à vista.** Tudo o que foi descartado aparece numa lista própria, com o
  motivo. Você pode incluir o documento de volta com um clique.
- **Autos digitalizados.** Sem o carimbo do PJe, a extensão separa o PDF página a página
  pelos títulos. Ela tolera os erros comuns do OCR ("5entença", "Visualizaçao öe Documento",
  "transitado em julgado" quebrado).
- **Carimbo de trânsito.** A página da certidão do oficial que traz o carimbo de trânsito
  entra nas duas peças: na intimação e no trânsito. A data do trânsito vai para o título.
- **Índice no formato do cartório:**
  - cabeçalho "PROCESSO Nº …", com "Ação Penal – juízo – Réu: nome";
  - lista numerada das peças, com a página de cada uma;
  - antes de cada peça, uma folha separadora (número, nome e quantidade de páginas).
- **Trocar o réu refaz tudo.** Se o processo tem corréu, escolha o nome no campo "Réu" e a
  análise é refeita para ele.

## Instalação (uma vez só)

1. Baixe e descompacte o arquivo `guia-execucao-pje.zip` numa pasta fixa (ex.: `Documentos\guia-execucao-pje`).
   Não apague essa pasta depois: o Chrome usa a extensão a partir dela.
2. No Chrome, abra o endereço `chrome://extensions`.
3. Ligue o **Modo do desenvolvedor** (canto superior direito).
4. Clique em **Carregar sem compactação** e escolha a pasta descompactada (a que tem o arquivo `manifest.json`).
5. Fixe o ícone da extensão na barra (ícone de quebra-cabeça → alfinete).

**Para atualizar da versão 1:** substitua os arquivos da pasta pelos do novo zip. Depois, em
`chrome://extensions`, clique no botão de recarregar da extensão.

## Uso

1. Clique no ícone da extensão. Abre uma aba com a tela de montagem.
2. Arraste o PDF completo do processo para a tela.
3. Escolha o tipo de guia:
   - **Definitiva**: com trânsito em julgado. Exige a certidão de trânsito.
   - **Provisória**: após a sentença, sem trânsito. Não exige o trânsito e passa a exigir o
     mandado de prisão ou o flagrante (réu preso).
4. **Confira o processo e o réu** (seção 2). Os nomes de outras pessoas achadas nos autos
   aparecem logo abaixo. Se o réu certo for outro, escolha-o no campo.
5. Confira a lista:
   - ✔ verde: peça localizada (desmarque o documento para tirá-lo do PDF);
   - ✔ âmbar: peça suprida por outra (ex.: mandado de prisão suprido pelo auto de flagrante);
   - ✖ vermelho: **peça obrigatória não localizada**;
   - ○ cinza: peça eventual não localizada ("se houver");
   - "conferir": a regra achou o documento, mas com pouca segurança;
   - "conferir: nome do réu não lido": o nome não foi achado no texto (OCR ruim ou peça sem nome).
   - Clique em **ver** para olhar as páginas.
6. Abra **Descartados** e confira os motivos. Se algum for mesmo do réu, use "Incluir como".
7. Para corrigir:
   - **Todos os documentos do processo**: mude "Incluir como" para pôr um documento em outra peça ou tirá-lo do PDF;
   - **Incluir páginas à mão**: escolha a peça e digite as páginas do PDF (ex.: `120-125, 130`).
8. Preencha o juízo de origem (fica salvo) e clique em **Gerar PDF para o juízo da execução**.
   Se faltar peça obrigatória, a extensão pergunta se quer gerar assim mesmo.

## Limites

- **Página escaneada sem texto** (imagem sem OCR) não é lida. A tela lista essas páginas para inclusão à mão.
- O OCR muito ruim pode esconder o nome do réu ou o título da peça. Por isso, a peça fica
  marcada "conferir" ou não é reconhecida.
- A identificação de "outra pessoa" depende de o nome dela vir rotulado no documento, por
  exemplo "réu:", "conduzido:", "nome:" ou "em face de".
- A numeração dos incisos da Res. CNJ 113/2010 e do Ato Normativo Conjunto TJES 001/2019 não
  foi conferida no texto oficial. Por isso, a tela mostra só o artigo dessas normas. Os incisos
  da LEP (art. 106) foram conferidos.

## Ajustar as regras

As regras ficam no arquivo `regras.js`:
- `TIPOS`: cada tipo de documento, com a seção em que entra, a exigência de identidade
  (`estrita` = processo e pessoa, `pessoa` = só pessoa, `livre`) e o teste que dá a pontuação;
- `SECOES`: as peças do índice, na ordem do PDF final, com a exigência em cada tipo de guia;
- `ABERTURAS_LINHA` e `ABERTURAS_TOPO`: os títulos que marcam o início de uma peça nos autos digitalizados.

Depois de editar, clique em "Recarregar" na extensão, em `chrome://extensions`.

## Arquivos

- `manifest.json`, `background.js`: configuração da extensão;
- `app.html`, `app.css`, `app.js`: tela;
- `motor.js`: leitura do PDF, separação, identidade e classificação;
- `regras.js`: tipos de documento, peças e regras;
- `gerar.js`: montagem do PDF final (índice, folhas separadoras, marcadores);
- `lib/`: pdf.js (Mozilla, licença Apache 2.0) e pdf-lib (licença MIT), incluídas para funcionar sem internet.
