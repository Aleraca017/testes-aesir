import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const FORUM_MAX_PAYLOAD_BYTES = 20_480; // 20 KB (seção 2.3)
export const FORUM_MAX_WEBHOOK_BYTES = 65_536; // 64 KB (seção 3.3)
export const FORUM_TIMESTAMP_WINDOW_SECONDS = 300; // 5 minutos (seções 2.2 e 3.8)
export const FORUM_DEFAULT_TIMEOUT_MS = 10_000;

export const FORUM_EVENTOS_VALIDOS = [
  "virou_demanda",
  "recusada",
  "duplicada",
  "entregue",
  "nao_vai_seguir",
];

export const FORUM_EVENTO_ESTADOS = {
  virou_demanda: "Virou demanda",
  recusada: "Recusada",
  duplicada: "Duplicada",
  entregue: "Entregue",
  nao_vai_seguir: "Não vai seguir",
};

// Espera crescente recomendada na seção 2.5: 30s, 1m, 2m, 5m, 10m (e 10m depois)
const FORUM_BACKOFF_SEGUNDOS = [30, 60, 120, 300, 600];

const TIPO_DEMANDA_LABELS = {
  nova_funcionalidade: "Nova Funcionalidade",
  melhoria: "Melhoria",
  correcao_bug: "Correção de Bug",
  ajuste_layout: "Interface / Layout",
  integracao_automacao: "Integração / Automação",
};

const PRIORIDADE_LABELS = {
  baixa: "Baixa",
  media: "Média",
  alta: "Alta",
  urgente: "Urgente",
};

function normalizeEnvValue(value) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/^["']|["']$/g, "").trim();
}

function isPlaceholder(value) {
  if (!value) return true;
  return /<[^>]+>/.test(value);
}

/**
 * Remove caracteres invisíveis (controle, direção de texto, largura zero),
 * mantendo quebras de linha (\n), tabulações (\t) e emojis comuns (seção 2.3).
 */
export function removerCaracteresInvisiveis(texto) {
  if (typeof texto !== "string") return "";
  return texto
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/g, "");
}

/**
 * Valida URL para o campo tela_ou_link (seção 2.3):
 * http ou https, até 500 caracteres, sem usuário e senha.
 */
export function validarTelaOuLinkForum(rawUrl) {
  if (rawUrl === null || rawUrl === undefined || rawUrl === "") {
    return { ok: true, value: "" };
  }
  if (typeof rawUrl !== "string") {
    return { ok: false, error: "Link informado em formato inválido." };
  }

  const trimmed = removerCaracteresInvisiveis(rawUrl).trim();
  if (!trimmed) {
    return { ok: true, value: "" };
  }
  if (trimmed.length > 500) {
    return {
      ok: false,
      error: "O link de referência deve ter no máximo 500 caracteres.",
    };
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: "Informe um link válido começando com http:// ou https://.",
    };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return {
      ok: false,
      error: "O link de referência deve usar protocolo http:// ou https://.",
    };
  }

  if (parsed.username || parsed.password) {
    return {
      ok: false,
      error: "O link de referência não pode conter usuário ou senha.",
    };
  }

  return { ok: true, value: trimmed };
}

function validarEmailForum(rawEmail) {
  if (typeof rawEmail !== "string") return "";
  const trimmed = removerCaracteresInvisiveis(rawEmail).trim();
  if (!trimmed || trimmed.length > 120) return "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return "";
  return trimmed;
}

/**
 * Lê e valida a configuração do Fórum nas variáveis de ambiente do servidor.
 * Nunca retorna nem loga a chave em respostas ao frontend.
 */
export function getForumConfig() {
  const rawHost = normalizeEnvValue(process.env.FORUM_DEMANDAS_HOST);
  const rawCanal = normalizeEnvValue(process.env.FORUM_DEMANDAS_CANAL).toLowerCase();
  const chave = normalizeEnvValue(process.env.FORUM_DEMANDAS_CHAVE);
  const chaveAnterior = normalizeEnvValue(process.env.FORUM_DEMANDAS_CHAVE_ANTERIOR);
  const retornoRota =
    normalizeEnvValue(process.env.FORUM_DEMANDAS_RETORNO_ROTA) ||
    "/api/webhooks/forum";

  const missing = [];
  let endpointUrl = "";
  let hostValido = false;

  if (!rawHost || isPlaceholder(rawHost)) {
    missing.push("FORUM_DEMANDAS_HOST");
  } else {
    try {
      const candidate = /^https?:\/\//i.test(rawHost)
        ? rawHost
        : `https://${rawHost}`;
      const parsed = new URL(candidate);
      if (
        (parsed.protocol === "https:" || parsed.protocol === "http:") &&
        !parsed.username &&
        !parsed.password
      ) {
        hostValido = true;
        const cleanOrigin = `${parsed.protocol}//${parsed.host}`;
        const cleanPath = parsed.pathname.replace(/\/+$/, "");

        if (cleanPath.includes("/api/forum/entradas/")) {
          endpointUrl = `${cleanOrigin}${cleanPath}`;
        } else if (rawCanal && /^[a-z0-9-]+$/.test(rawCanal)) {
          endpointUrl = `${cleanOrigin}${cleanPath}/api/forum/entradas/${rawCanal}`;
        }
      } else {
        missing.push("FORUM_DEMANDAS_HOST");
      }
    } catch {
      missing.push("FORUM_DEMANDAS_HOST");
    }
  }

  const canalValido = Boolean(rawCanal) && /^[a-z0-9-]+$/.test(rawCanal);
  if (!canalValido && !endpointUrl) {
    missing.push("FORUM_DEMANDAS_CANAL");
  }

  const chaveValida = Boolean(chave) && !/\s/.test(chave);
  if (!chaveValida) {
    missing.push("FORUM_DEMANDAS_CHAVE");
  }

  const chavesRetorno = [];
  if (chaveValida) chavesRetorno.push(chave);
  if (chaveAnterior && !/\s/.test(chaveAnterior) && chaveAnterior !== chave) {
    chavesRetorno.push(chaveAnterior);
  }

  return {
    configured: Boolean(hostValido && endpointUrl && chaveValida),
    webhookConfigured: chavesRetorno.length > 0,
    endpointUrl,
    canal: canalValido ? rawCanal : "",
    chave: chaveValida ? chave : "",
    chavesRetorno,
    retornoRota,
    missing,
  };
}

/**
 * Calcula HMAC-SHA256 em hexadecimal sobre `<timestamp>.<corpo>` (seção 2.2).
 */
export function assinarRequisicaoForum(chave, timestamp, corpo) {
  return createHmac("sha256", chave)
    .update(`${timestamp}.`)
    .update(corpo)
    .digest("hex");
}

/**
 * Valida assinatura HMAC-SHA256 e janela de 5 minutos de um retorno do Fórum (seção 3.3).
 * Suporta rotação de chave aceitando chave atual e opcionalmente FORUM_DEMANDAS_CHAVE_ANTERIOR.
 */
export function verificarAssinaturaForum({
  timestamp,
  assinatura,
  corpoCru,
  chaves = null,
  agoraSegundos = null,
}) {
  const tsStr = String(timestamp ?? "").trim();
  if (!/^\d{1,11}$/.test(tsStr)) {
    return { ok: false, reason: "invalid_timestamp_format" };
  }

  const recebidaHex = String(assinatura ?? "")
    .trim()
    .replace(/^sha256=/i, "")
    .toLowerCase();

  if (!/^[0-9a-f]{64}$/.test(recebidaHex)) {
    return { ok: false, reason: "invalid_signature_format" };
  }

  const chavesAtivas = Array.isArray(chaves)
    ? chaves.filter((k) => typeof k === "string" && k.length > 0)
    : getForumConfig().chavesRetorno;

  if (chavesAtivas.length === 0) {
    return { ok: false, reason: "missing_secret" };
  }

  const recebidaBuf = Buffer.from(recebidaHex, "hex");
  let assinaturaConfere = false;

  for (const chave of chavesAtivas) {
    const esperadaBuf = createHmac("sha256", chave)
      .update(`${tsStr}.`)
      .update(corpoCru)
      .digest();

    if (
      esperadaBuf.length === recebidaBuf.length &&
      timingSafeEqual(esperadaBuf, recebidaBuf)
    ) {
      assinaturaConfere = true;
      break;
    }
  }

  if (!assinaturaConfere) {
    return { ok: false, reason: "signature_mismatch" };
  }

  const nowSec =
    typeof agoraSegundos === "number" ? agoraSegundos : Date.now() / 1000;
  if (Math.abs(nowSec - Number(tsStr)) > FORUM_TIMESTAMP_WINDOW_SECONDS) {
    return { ok: false, reason: "timestamp_out_of_window" };
  }

  return { ok: true };
}

/**
 * Gera identificador seguro de documento para deduplicação de X-Forum-Retorno-Id no Firestore.
 */
export function gerarChaveDeduplicacaoRetorno(retornoId) {
  return createHash("sha256")
    .update(String(retornoId ?? "").trim())
    .digest("hex");
}

/**
 * Monta o payload estritamente no contrato da seção 2.3 (máx. 20 KB, sem campos proibidos).
 */
export function montarPayloadEntradaForum(demanda = {}) {
  const idExternoRaw = removerCaracteresInvisiveis(
    String(demanda?.forum?.idExterno || demanda?.protocolo || demanda?.id || "")
  ).trim();
  const idExterno = idExternoRaw.slice(0, 100);

  if (!idExterno) {
    throw new Error("Demanda sem identificador externo estável para envio ao Fórum.");
  }

  let titulo = removerCaracteresInvisiveis(String(demanda?.titulo || "")).trim();
  if (titulo.length < 5) {
    titulo = `Demanda ${idExterno}${titulo ? `: ${titulo}` : ""}`.trim();
  }
  titulo = titulo.slice(0, 200);

  const descricaoBase = removerCaracteresInvisiveis(
    String(demanda?.descricao || "")
  ).trim();

  const detalhes = [];
  if (demanda?.modulo) {
    detalhes.push(`Módulo: ${removerCaracteresInvisiveis(String(demanda.modulo)).trim()}`);
  }
  if (demanda?.tipoDemanda) {
    const labelTipo = TIPO_DEMANDA_LABELS[demanda.tipoDemanda] || demanda.tipoDemanda;
    detalhes.push(`Classificação: ${labelTipo}`);
  }
  if (demanda?.prioridade) {
    const labelPrio = PRIORIDADE_LABELS[demanda.prioridade] || demanda.prioridade;
    detalhes.push(`Prioridade: ${labelPrio}`);
  }

  const sufixoContexto =
    detalhes.length > 0 ? `\n\n---\n${detalhes.join(" | ")}` : "";

  let descricao = `${descricaoBase || titulo}${sufixoContexto}`.slice(0, 10_000);

  const nomeSolicitante =
    removerCaracteresInvisiveis(String(demanda?.nomeSolicitante || ""))
      .trim()
      .slice(0, 80) || "Colaborador";

  const emailSolicitante = validarEmailForum(demanda?.emailSolicitante || "");

  const uen = removerCaracteresInvisiveis(
    String(demanda?.uenSolicitanteNome || "")
  ).trim();
  const diretoria = removerCaracteresInvisiveis(
    String(demanda?.diretoriaSolicitanteNome || "")
  ).trim();
  const cargo = removerCaracteresInvisiveis(
    String(demanda?.cargoSolicitante || "")
  ).trim();

  let setor = "";
  if (uen && diretoria && uen.toLowerCase() !== diretoria.toLowerCase()) {
    const combinado = `${uen} / ${diretoria}`;
    setor = combinado.length <= 60 ? combinado : uen.slice(0, 60);
  } else {
    setor = (uen || diretoria || cargo).slice(0, 60);
  }

  const solicitante = { nome: nomeSolicitante };
  if (emailSolicitante) solicitante.email = emailSolicitante;
  if (setor) solicitante.setor = setor;

  let criadoEmIso = new Date().toISOString();
  if (demanda?.dataAbertura) {
    const parsedDate = new Date(demanda.dataAbertura);
    if (!Number.isNaN(parsedDate.getTime())) {
      criadoEmIso = parsedDate.toISOString();
    }
  }

  const payload = {
    id_externo: idExterno,
    titulo,
    descricao,
    solicitante,
    criado_em: criadoEmIso,
  };

  const linkCheck = validarTelaOuLinkForum(demanda?.telaOuLink);
  if (linkCheck.ok && linkCheck.value) {
    payload.tela_ou_link = linkCheck.value;
  }

  if (typeof demanda?.siglaModulo === "string" && demanda.siglaModulo.trim()) {
    const sigla = removerCaracteresInvisiveis(demanda.siglaModulo)
      .trim()
      .toUpperCase()
      .slice(0, 20);
    if (sigla) payload.sigla = sigla;
  }

  // Garante respeito estrito ao limite de 20 KB (20.480 bytes em UTF-8), inclusive com emojis/escapes JSON
  let corpo = JSON.stringify(payload);
  while (
    Buffer.byteLength(corpo, "utf8") > FORUM_MAX_PAYLOAD_BYTES &&
    payload.descricao.length > 32
  ) {
    const atualBytes = Buffer.byteLength(corpo, "utf8");
    const excessoBytes = atualBytes - FORUM_MAX_PAYLOAD_BYTES;
    const reducao = Math.max(32, Math.ceil(excessoBytes / 2));
    const proximoTamanho = Math.max(16, payload.descricao.length - reducao);
    let cortado = payload.descricao.slice(0, proximoTamanho);
    // Evita quebrar par substituto UTF-16 (emoji) no corte
    const ultimoCode = cortado.charCodeAt(cortado.length - 1);
    if (ultimoCode >= 0xd800 && ultimoCode <= 0xdbff) {
      cortado = cortado.slice(0, -1);
    }
    payload.descricao = `${cortado}...`;
    corpo = JSON.stringify(payload);
  }

  return { payload, corpo };
}

function calcularProximoBackoffSegundos(tentativas) {
  const idx = Math.max(0, Math.min(tentativas - 1, FORUM_BACKOFF_SEGUNDOS.length - 1));
  return FORUM_BACKOFF_SEGUNDOS[idx];
}

function parseErroResposta(rawText) {
  if (!rawText || typeof rawText !== "string") return "";
  const trimmed = rawText.trim();
  if (!trimmed) return "";

  try {
    const parsed = JSON.parse(trimmed);
    if (typeof parsed?.erro === "string" && parsed.erro.trim()) {
      return parsed.erro.trim().slice(0, 400);
    }
    if (typeof parsed?.error === "string" && parsed.error.trim()) {
      return parsed.error.trim().slice(0, 400);
    }
    if (typeof parsed?.message === "string" && parsed.message.trim()) {
      return parsed.message.trim().slice(0, 400);
    }
  } catch {
    // Corpo não é JSON
  }

  // Evita exibir páginas HTML brutas (ex.: 404 de frontend/proxy) na UI
  if (/^<!doctype\s+html|^<html\b/i.test(trimmed)) {
    return "";
  }

  return trimmed.slice(0, 300);
}

/**
 * Envia uma demanda do Planner como entrada assinada ao Fórum (seção 2).
 * Não segue redirecionamento (3xx é tratado como erro de configuração).
 * Cada tentativa usa timestamp novo e assinatura nova sobre os bytes exatos enviados.
 */
export async function enviarEntradaAoForum(
  demanda,
  { tentativasAnteriores = 0 } = {}
) {
  const config = getForumConfig();
  const idExterno =
    demanda?.forum?.idExterno || demanda?.protocolo || demanda?.id || "";
  const agoraIso = new Date().toISOString();

  if (!config.configured) {
    return {
      ok: false,
      idExterno,
      statusEnvio: "nao_configurado",
      httpStatus: null,
      retryable: true,
      tentativasEnvio: tentativasAnteriores,
      ultimaTentativaEm: agoraIso,
      proximaTentativaEm: null,
      erro: `Integração com o Fórum ainda não configurada (${config.missing.join(", ")}).`,
    };
  }

  let corpo;
  let payload;
  try {
    const built = montarPayloadEntradaForum(demanda);
    payload = built.payload;
    corpo = built.corpo;
  } catch (error) {
    return {
      ok: false,
      idExterno,
      statusEnvio: "erro_formato",
      httpStatus: null,
      retryable: false,
      tentativasEnvio: tentativasAnteriores + 1,
      ultimaTentativaEm: agoraIso,
      proximaTentativaEm: null,
      erro: error?.message || "Não foi possível montar o payload para o Fórum.",
    };
  }

  if (Buffer.byteLength(corpo, "utf8") > FORUM_MAX_PAYLOAD_BYTES) {
    return {
      ok: false,
      idExterno: payload.id_externo,
      statusEnvio: "erro_tamanho",
      httpStatus: 413,
      retryable: false,
      tentativasEnvio: tentativasAnteriores + 1,
      ultimaTentativaEm: agoraIso,
      proximaTentativaEm: null,
      erro: "O conteúdo da demanda excedeu o limite de 20 KB exigido pelo Fórum.",
    };
  }

  const timestamp = String(Math.floor(Date.now() / 1000));
  const assinatura = assinarRequisicaoForum(config.chave, timestamp, corpo);
  const tentativasEnvio = tentativasAnteriores + 1;

  try {
    const response = await fetch(config.endpointUrl, {
      method: "POST",
      redirect: "manual",
      headers: {
        "Content-Type": "application/json",
        "X-Forum-Timestamp": timestamp,
        "X-Forum-Assinatura": `sha256=${assinatura}`,
      },
      body: corpo,
      signal: AbortSignal.timeout(FORUM_DEFAULT_TIMEOUT_MS),
    });

    const rawText = await response.text().catch(() => "");
    const status = response.status;

    if (status === 202) {
      let data = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        data = {};
      }
      return {
        ok: true,
        idExterno: payload.id_externo,
        statusEnvio: "enviado",
        httpStatus: 202,
        retryable: false,
        entradaNumero:
          typeof data?.numero === "number" ? data.numero : null,
        estado: typeof data?.estado === "string" && data.estado.trim()
          ? data.estado.trim()
          : "Nova",
        repetida: Boolean(data?.repetida),
        tentativasEnvio,
        enviadoEm: agoraIso,
        ultimaTentativaEm: agoraIso,
        proximaTentativaEm: null,
        erro: "",
      };
    }

    // Seção 2.5: qualquer 3xx é erro de configuração, nunca seguir redirecionamento
    if (status >= 300 && status < 400) {
      return {
        ok: false,
        idExterno: payload.id_externo,
        statusEnvio: "erro_configuracao",
        httpStatus: status,
        retryable: false,
        tentativasEnvio,
        ultimaTentativaEm: agoraIso,
        proximaTentativaEm: null,
        erro: `O endereço do Fórum respondeu com redirecionamento HTTP ${status}. Verifique a URL configurada.`,
      };
    }

    const mensagemErro = parseErroResposta(rawText);

    if (status === 400) {
      return {
        ok: false,
        idExterno: payload.id_externo,
        statusEnvio: "erro_formato",
        httpStatus: 400,
        retryable: false,
        tentativasEnvio,
        ultimaTentativaEm: agoraIso,
        proximaTentativaEm: null,
        erro: mensagemErro || "Erro de formato no envio ao Fórum (400).",
      };
    }

    if (status === 401) {
      // Seção 2.5: não descartar o ticket em 401; manter na fila para reenvio após ajuste
      return {
        ok: false,
        idExterno: payload.id_externo,
        statusEnvio: "erro_autenticacao",
        httpStatus: 401,
        retryable: true,
        tentativasEnvio,
        ultimaTentativaEm: agoraIso,
        proximaTentativaEm: null,
        erro:
          "Autenticação recusada pelo Fórum (401). Verifique chave do canal, nome do canal e relógio do servidor.",
      };
    }

    if (status === 404) {
      return {
        ok: false,
        idExterno: payload.id_externo,
        statusEnvio: "erro_configuracao",
        httpStatus: 404,
        retryable: false,
        tentativasEnvio,
        ultimaTentativaEm: agoraIso,
        proximaTentativaEm: null,
        erro:
          mensagemErro ||
          `Endpoint do Fórum não encontrado (HTTP 404). Verifique se FORUM_DEMANDAS_HOST aponta para o servidor da API do Fórum.`,
      };
    }

    if (status === 413) {
      return {
        ok: false,
        idExterno: payload.id_externo,
        statusEnvio: "erro_tamanho",
        httpStatus: 413,
        retryable: false,
        tentativasEnvio,
        ultimaTentativaEm: agoraIso,
        proximaTentativaEm: null,
        erro:
          mensagemErro ||
          "Conteúdo acima de 20 KB recusado pelo Fórum (413). Encurte a descrição e use links para anexos.",
      };
    }

    if (status === 422) {
      return {
        ok: false,
        idExterno: payload.id_externo,
        statusEnvio: "erro_validacao",
        httpStatus: 422,
        retryable: false,
        tentativasEnvio,
        ultimaTentativaEm: agoraIso,
        proximaTentativaEm: null,
        erro:
          mensagemErro ||
          "Conteúdo recusado pelas regras de validação do Fórum (422). Verifique campos, links ou dados sensíveis.",
      };
    }

    if (status === 429) {
      const retryAfterHeader = Number(response.headers.get("retry-after"));
      const esperaSegundos =
        Number.isFinite(retryAfterHeader) && retryAfterHeader > 0
          ? Math.max(60, Math.ceil(retryAfterHeader))
          : 60;
      const proximaTentativaEm = new Date(
        Date.now() + esperaSegundos * 1000
      ).toISOString();

      return {
        ok: false,
        idExterno: payload.id_externo,
        statusEnvio: "aguardando_reenvio",
        httpStatus: 429,
        retryable: true,
        retryAfterSeconds: esperaSegundos,
        tentativasEnvio,
        ultimaTentativaEm: agoraIso,
        proximaTentativaEm,
        erro:
          mensagemErro ||
          `Limite de envios por minuto do Fórum atingido (429). Aguarde ${esperaSegundos}s para reenviar.`,
      };
    }

    // 503 e outros 5xx: manter na fila com espera crescente (idempotente por id_externo)
    const backoffSeg = calcularProximoBackoffSegundos(tentativasEnvio);
    const proximaTentativaEm = new Date(
      Date.now() + backoffSeg * 1000
    ).toISOString();

    return {
      ok: false,
      idExterno: payload.id_externo,
      statusEnvio: "aguardando_reenvio",
      httpStatus: status,
      retryable: true,
      tentativasEnvio,
      ultimaTentativaEm: agoraIso,
      proximaTentativaEm,
      erro:
        status === 503
          ? "O Fórum está temporariamente indisponível (503). A demanda permanece na fila para reenvio."
          : mensagemErro ||
            `Falha temporária no Fórum (HTTP ${status}). É seguro reenviar mantendo o mesmo protocolo.`,
    };
  } catch (error) {
    console.error(
      "[FORUM_ENVIO] Erro de rede ao enviar entrada ao Fórum:",
      error?.name || error?.message || "desconhecido"
    );
    const backoffSeg = calcularProximoBackoffSegundos(tentativasEnvio);
    const proximaTentativaEm = new Date(
      Date.now() + backoffSeg * 1000
    ).toISOString();

    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";

    return {
      ok: false,
      idExterno: payload.id_externo,
      statusEnvio: "aguardando_reenvio",
      httpStatus: null,
      retryable: true,
      tentativasEnvio,
      ultimaTentativaEm: agoraIso,
      proximaTentativaEm,
      erro: isTimeout
        ? "Tempo limite esgotado ao conectar no Fórum. É seguro reenviar (idempotente)."
        : "Falha de rede ao conectar no Fórum. É seguro reenviar (idempotente).",
    };
  }
}
