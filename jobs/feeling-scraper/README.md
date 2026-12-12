# feeling-scraper (Cloud Run Job)

Busca notícias no **Google News (RSS)** com as queries da aba **Sentimento** de
`/webmonitoramento/configuracao` e grava no Firestore. Sem navegador, sem login, sem API key.
Executa uma rodada e encerra; o intervalo é do Cloud Scheduler.

## Configuração (vem do Firestore)
`clientes/{id}` com `modulosContratados.monitoramentoWebSentimento.ativo == true`, lendo só
`webmonitoramento.config.sentimento`:

| Campo | Uso |
|---|---|
| `query[]` (`classificacao`, `expressao`) | Cada expressão vira **uma busca**. Buscas iguais de vários clientes rodam uma vez e o resultado é distribuído. |
| `keywords[]` | Procuradas no **título e no texto da matéria**; as encontradas vão para `palavras-chave`. |
| `cidadesInteresse[]` ("Recife - PE") | Cidade de interesse **mais citada** no título e no texto (título pesa 5x) vira `cidade` e `uf`. **Não filtra** nem multiplica buscas. |
| `topKeywords[]` | Não usado pelo job (é só de exibição). |

**Expressão -> Google:** `OR` agrupa e `AND` liga os grupos, como o próprio Google:
`entregador OR motoboy AND tiro OR morto` -> `(entregador OR motoboy) (tiro OR morto)`.
Termo com espaço vira frase exata. Se o cadastro foi pensado com `AND` mais forte que `OR`, o resultado muda.

## Saída
Banco **`webmonitoramento`** -> coleção **`webmonitoramento`** (a que o feed de Sentimento lê), id aleatório:
`clienteId, clienteNome, origem="google_news", chaveExterna, titulo, resumo, fonte (veículo), fonteUrl, urlNoticia,
classificacao, pesquisa, pesquisas[], palavras-chave[], cidade/uf (se achou), Texto, textoDisponivel, urlGoogle, dataPublicacao, timestampPublicacao,
recebidoEm, firstSeen, lastSeen`.

- **Sentimento (Gemini)**: cada notícia aprovada é classificada em POSITIVO/NEGATIVO/NEUTRO pela API do Gemini (REST, chave só em `GEMINI_API_KEY`). Grava `sentimento`, `sentimentoMotivo` (uma frase) e `sentimentoOrigem="gemini"`. O título e o começo do texto (6 mil caracteres) são enviados ao Gemini; o nome do cliente não. O critério é o **fato central** em relação ao assunto monitorado: crime (roubo/furto), acidente, prejuízo etc. é NEGATIVO mesmo com desfecho parcial (suspeito preso, bem recuperado). Para reclassificar o que já está gravado: `node --env-file=../../.env.local scripts/reclassify.js` (mostra) ou `--apply` (grava; ignora `sentimentoEditado`). Se a chamada falhar, a notícia é gravada sem `sentimento` e **reclassificada na rodada seguinte** (documentos existentes sem `sentimento` também são preenchidos).
- **Abre cada matéria nova**: resolve o link do Google News até o veículo (endpoint **não documentado** do Google), baixa a página e extrai o texto (`Texto`, até 15 mil caracteres; `urlNoticia` passa a ser a URL do veículo, `urlGoogle` guarda o link original). Matéria sem texto (paywall/bloqueio) é gravada só com o título e `textoDisponivel=false`. Se o Google limitar a resolução, as matérias novas **não são gravadas** naquela rodada (voltam na próxima). O texto extraído é heurístico e pode trazer trechos de menu/"leia também".
- **Filtro de relevância**: o Google News trata a query como sugestão e devolve matérias fora do assunto (achou termos em menu/"leia também"). Por isso cada matéria nova só é gravada se o **título + texto** satisfizer a expressão (mesma regra: OR agrupa, AND liga os grupos; sem acento/caixa; plural e radical em termos de 5+ letras, ex. furto casa com furtado). As reprovadas vão para `webmonitoramento_descartes` (id = chaveExterna) e não são reabertas por 3 dias; ative a política de **TTL** do Firestore no campo `expireAt` dessa coleção para limpeza automática. É co-ocorrência de palavras, não leitura de sentido: uma matéria que cita os termos em contextos diferentes ainda passa.
- **Dedup**: `chaveExterna = {clienteId}_google_news_{sha1 do guid}`. Já existente só atualiza `pesquisas`/`lastSeen`.
  Não detecta a mesma matéria vinda de outra pipeline (outra URL).

## Variáveis (opcionais)
`FEELING_JANELA` (padrão `1d`; ex. `6h`, `7d`), `MAX_ITENS_POR_QUERY` (50), `TEMPO_MAX_MIN` (12),
`GEMINI_API_KEY` (obrigatória p/ sentimento), `GEMINI_MODEL` (gemini-flash-latest), `GEMINI_MAX` (100 classificações/rodada), `SENTIMENTO=0` (desliga), `FILTRO_RELEVANCIA=0` (desliga o filtro), `ENRIQUECER=0` (não abre as matérias; só título), `ENRIQUECER_PARALELO` (1), `ENRIQUECER_MAX` (60 matérias abertas por rodada; o resto fica para a próxima), `DRY_RUN=1` (lê e imprime, **não grava**), `SEARCH_SOURCE=hardcoded` (config de teste).
Firebase: `FIREBASE_PROJECT_ID` etc., ou a service account do Job (ADC).

## Rodar local
```
cd jobs/feeling-scraper
npm install
$env:DRY_RUN="1"; npm run dev      # testa sem gravar
npm run dev                         # grava no Firestore do .env.local
npm run check-dups                  # auditoria somente leitura
```

## Deploy
```
gcloud run jobs deploy aesir-feeling-scraper --source jobs/feeling-scraper \
  --region southamerica-east1 --memory 1Gi --task-timeout 15m --max-retries 0 \
  --tasks 1 --parallelism 1 --set-env-vars FIREBASE_PROJECT_ID=SEU_PROJETO --set-secrets GEMINI_API_KEY=gemini-api-key:latest
```

Aviso: o RSS do Google News declara uso só pessoal/não comercial. Confirme se isso serve para o seu caso.
