# Gabinete Inteligente: implantação no TJES

Este documento é para a **Secretaria de Tecnologia da Informação (STI)**, o **Comitê/Laboratório de IA** e a **Corregedoria**. Ele explica como implantar a extensão em todos os gabinetes do tribunal, com a configuração travada pela instituição.

## 1. O que a ferramenta faz e o que ela não faz

| Faz | Não faz |
|---|---|
| Lê a lista de conclusos na tela do PJe que o usuário já tem aberta, com o login dele. | Não usa outro login, robô ou acesso paralelo ao PJe. |
| Ordena os processos do mais antigo ao mais novo e distribui entre a equipe por regras. | Não movimenta processo, não assina e não junta nada sozinha. |
| Lê as peças, inclusive as digitalizadas (OCR feito no próprio computador). | Não envia dados a servidores da extensão: ela não tem servidor. |
| Gera uma **pré-minuta** com a IA institucional, marcando [CONFERIR] o que precisa de conferência. | Não decide: o texto só vai ao PJe depois de revisado por quem assina. |

Arquitetura: tudo roda no navegador do usuário. Os dados saem do computador só para a IA escolhida pelo tribunal, e só quando o usuário clica em "Gerar".

## 2. Instalação em massa (sem o usuário fazer nada)

### Opção A: Chrome Web Store (recomendada)
1. A extensão é publicada na Chrome Web Store como **não listada**, ou como privada, restrita ao domínio do tribunal no Google Workspace.
2. A STI força a instalação por política.

**Google Admin (Chrome gerenciado):** Dispositivos → Chrome → Apps e extensões → Usuários e navegadores → adicionar pelo ID → "Forçar instalação".

**Windows (GPO / registro):**
```
HKLM\Software\Policies\Google\Chrome\ExtensionInstallForcelist
  1 = <ID-DA-EXTENSAO>;https://clients2.google.com/service/update2/crx
```
Para o Edge, use a chave `HKLM\Software\Policies\Microsoft\Edge\ExtensionInstallForcelist`, com o mesmo valor.

### Opção B: hospedagem própria (rede interna)
O pacote `.crx` e um `update.xml` ficam num servidor do tribunal, e a política aponta para esse `update.xml`. O Chrome no Windows só aceita isso em máquinas ingressadas no domínio.

## 3. Configuração institucional (travada)

A extensão lê a política gerenciada (`chrome.storage.managed`). O que a STI definir **prevalece** sobre a configuração local e aparece esmaecido na tela, com a dica "Definido pelo tribunal". O esquema completo está em `politica-schema.json`.

**Exemplo (JSON de política do Google Admin, ou `3rdparty` no GPO):**
```json
{
  "tribunal": "TJES",
  "avisoInstitucional": "Uso de IA conforme o Ato Normativo TJES 161/2024 e a Res. CNJ 615/2025: revisão humana obrigatória.",
  "modosPermitidos": ["assistido", "claude", "modelo"],
  "modoPadrao": "assistido",
  "assistenteURL": "https://claude.ai/new",
  "bloquearChavePessoal": true,
  "claudeChave": "<chave institucional, opcional>",
  "claudeModelo": "claude-opus-5-5",
  "mascararDados": true,
  "bloquearSigilososAPI": true,
  "exigirRevisao": true,
  "registroUso": true,
  "bibliotecaModelos": "https://www.tjes.jus.br/<caminho>/modelos-gabinete.json",
  "pasta": "Gabinete PJe"
}
```

No Windows, a política vai em
`HKLM\Software\Policies\Google\Chrome\3rdparty\extensions\<ID>\policy`, com um valor do registro para cada campo.

| Campo | Efeito |
|---|---|
| `modosPermitidos` | Esconde os modos não autorizados. Ex.: só `assistido` impede qualquer envio pela API. |
| `bloquearChavePessoal` | Ninguém usa chave de API pessoal. Vale só a institucional, se houver. |
| `proxyIA` | Proxy institucional da API do Claude (`https://*.jus.br`). Com ele, não é preciso distribuir chave nenhuma. |
| `claudeChave` / `geminiChave` | Chave institucional. Ela fica na política e **nunca é gravada** no armazenamento local nem nos backups. |
| `mascararDados` | CPF, CNPJ, e-mail, telefone e CEP viram marcadores ([CPF-1]) no pedido à IA e voltam ao valor real na resposta. |
| `bloquearSigilososAPI` | Processos em segredo de justiça não vão pela API. Eles são detectados pelo ícone ou rótulo do PJe e pelo texto das peças. |
| `exigirRevisao` | Antes de inserir no PJe, copiar ou salvar o .docx, o usuário marca "Li e revisei". |
| `registroUso` | Registro local de cada uso da IA: data, processo, modo, modelo, tokens, máscara, sigilo e revisão. Pode ser exportado em CSV. |
| `bibliotecaModelos` | Modelos oficiais do tribunal num JSON em `https://*.jus.br`. Eles aparecem com 🏛 e são atualizados a cada abertura. |

**Sobre a chave institucional na política:** ela fica protegida contra cópia casual, mas um usuário avançado consegue lê-la no próprio navegador. Para o tribunal todo, o ideal é um **proxy interno** (ex.: `ia.tjes.jus.br`) que guarde a chave, autentique pelo login da rede e registre o uso de forma central. A extensão já aceita isso pelo campo `proxyIA` da política (ex.: `https://ia.tjes.jus.br/claude`). Os pedidos vão para `<proxy>/v1/messages`, no formato da API da Anthropic, com o cookie de login do tribunal e sem chave no navegador. Só são aceitos endereços `https://*.jus.br`.

## 4. Formato da biblioteca de modelos

```json
{ "modelos": [
  { "id": "sent-fgts-temporario", "nome": "Sentença – FGTS contrato temporário", "ato": "Sentença",
    "instancia": "1grau", "gatilhos": ["FGTS", "contrato temporário"],
    "texto": "# SENTENÇA\n\n...{{juiz}}...[[IA: ...]]", "instrucoes": "..." }
]}
```
- `{{campos}}` são preenchidos pela extensão: processo, partes, juiz, cargo, cidade e outros.
- `[[IA: ...]]` marca os trechos que a IA redige.
- `instancia` pode ser `1grau`, `jec`, `2grau` ou `turma`.

## 5. Tipos de unidade

Em Configurações → **Tipo de unidade** → "Aplicar padrão da unidade", a extensão ajusta o cargo, as colunas do fluxo, os atos e os modelos:

| Unidade | Modelos próprios |
|---|---|
| **1º grau – Vara** | despachos, saneamento e sentenças |
| **Juizado Especial** | sentença sem relatório (art. 38 da Lei 9.099/95) |
| **2º grau – Gabinete de Desembargador(a)** | voto em recurso, ementa no padrão da Recomendação CNJ 154/2024, decisão monocrática (art. 932 do CPC), efeito suspensivo / tutela recursal, embargos de declaração |
| **Turma Recursal** | voto / súmula de julgamento (art. 46 da Lei 9.099/95), embargos |

Equipe, regras de distribuição e modelos próprios continuam sendo de cada gabinete, que os altera em Mapa → ⚙ Organização.

## 6. Aderência às normas

| Exigência | Como a ferramenta atende |
|---|---|
| Supervisão humana efetiva (Res. CNJ 615/2025; Ato TJES 161/2024, alterado pelo 324/2025) | Só produz pré-minuta. Marca [CONFERIR] o que não está certo e não completa trecho ilegível. Revisão confirmada antes do uso (`exigirRevisao`). |
| Uso de solução contratada/institucional | Modo assistido na ferramenta institucional (Claude/Gemini do tribunal). Chave pessoal bloqueável. |
| Proteção de dados (LGPD) | Máscara de identificadores; bloqueio de sigilosos na API; OCR local; nenhum servidor próprio; backups sem chaves. |
| Transparência e monitoramento | Registro de uso local, exportável em CSV, e política central auditável. |
| Segurança | Manifest V3; todo o código vai dentro do pacote (sem código remoto); CSP restrita; leitura do PJe só quando o usuário clica. |

> Antes da implantação, o Comitê de IA deve validar a classificação de risco e o registro da solução, conforme a Res. CNJ 615/2025.

## 7. Plano de implantação sugerido

1. **Piloto (30 dias):** 3 a 5 unidades: 1 vara única, 1 vara especializada, 1 juizado, 1 gabinete de 2º grau e 1 turma recursal. Em cada uma, coletar o arquivo do **Diagnóstico da tela** para calibrar a leitura do PJe 1º e 2º graus.
2. **Ajustes:** seletores do PJe, biblioteca oficial de modelos, política definitiva.
3. **Publicação** na Web Store (não listada) e **forçar instalação** por grupos de unidades.
4. **Capacitação:** vídeo de 10 minutos e o LEIA-ME. Suporte de 1º nível pela Central de Serviços.
5. **Acompanhamento:** consolidar mensalmente os registros de uso (CSV) e as métricas de acervo e de tempo dos conclusos.
