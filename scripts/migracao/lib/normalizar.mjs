// Tratamento de dados reaproveitável entre as migrações (funções puras).

export const UFS = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará",
  DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão",
  MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará",
  PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima",
  SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

// \p{Cf}: caracteres invisíveis (ex.: marca de direção colada junto do texto).
export const texto = (valor) =>
  typeof valor === "string" ? valor.replace(/\p{Cf}/gu, "").replace(/\s+/g, " ").trim() : "";

export const chaveNome = (valor) =>
  String(valor ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[-'’`.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const UF_POR_ESTADO = new Map(Object.entries(UFS).map(([uf, nome]) => [chaveNome(nome), uf]));

/** Telefone como inteiro (padrão do AESIR). Inválido ou ausente vira 0. */
export function normalizarTelefone(bruto) {
  const original = String(bruto ?? "").trim();
  if (!original) return { valor: 0, aviso: "sem_telefone" };

  const digitos = original.replace(/\D/g, "");
  const notacaoCientifica = /^\d+([.,]\d+)?e\+?\d+$/i.test(original);
  if (notacaoCientifica || digitos.length < 8 || digitos.length > 15 || Number(digitos) <= 0) {
    return { valor: 0, aviso: "telefone_invalido" };
  }

  const pareceCpf = /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(original);
  const suspeito = pareceCpf || digitos.length < 10 || digitos.length > 11;
  return { valor: Number(digitos), aviso: suspeito ? "telefone_suspeito" : null };
}

/** Separa "Cidade/UF", "Cidade - UF" e "Cidade, Estado". */
export function separarCidade(bruto) {
  const valor = texto(bruto);
  const m = valor.match(/^(.*?)\s*(?:\/|\s-\s)\s*([A-Za-z]{2})$/) || valor.match(/^(.*?)\s*,\s*(.+)$/);
  if (!m) return { nome: valor, sufixo: "" };
  return { nome: m[1].trim(), sufixo: m[2].trim() };
}

function ufDoSufixo(sufixo) {
  if (UFS[sufixo.toUpperCase()]) return sufixo.toUpperCase();
  return UF_POR_ESTADO.get(chaveNome(sufixo)) || "";
}

export function distanciaKm(a, b) {
  const rad = Math.PI / 180;
  const x = (b.longitude - a.longitude) * rad * Math.cos(((a.latitude + b.latitude) / 2) * rad);
  const y = (b.latitude - a.latitude) * rad;
  return Math.hypot(x, y) * 6371;
}

function referenciaMaisProxima(ponto, referencias) {
  let melhor = null;
  for (const ref of referencias) {
    const km = distanciaKm(ponto, ref.ponto);
    if (!melhor || km < melhor.km) melhor = { uf: ref.uf, km };
  }
  return melhor;
}

/** UF confiável de um documento: campo `uf` ou sufixo da própria cidade. */
export function ufDeclarada(cidadeBruta, ufCampo) {
  const campo = texto(ufCampo).toUpperCase();
  if (UFS[campo]) return campo;
  return ufDoSufixo(separarCidade(cidadeBruta).sufixo);
}

/**
 * Devolve cidade com a grafia oficial do IBGE e a UF.
 * `municipios`: Map<UF, Map<chaveNome, nomeOficial>>
 * `referencias`: [{ uf, ponto }] de registros com UF declarada, usadas para inferir UF.
 */
export function resolverLocal({ cidadeBruta, ufCampo, ponto, municipios, referencias }) {
  const avisos = [];
  const { nome, sufixo } = separarCidade(cidadeBruta);
  const campo = texto(ufCampo).toUpperCase();
  const doSufixo = sufixo ? ufDoSufixo(sufixo) : "";

  if (sufixo && !doSufixo) avisos.push("cidade_com_sufixo_estranho");
  if (UFS[campo] && doSufixo && campo !== doSufixo) avisos.push("uf_conflitante");

  let uf = UFS[campo] ? campo : doSufixo;
  let cidade = nome;
  const chave = chaveNome(nome);

  // Nome de estado no campo cidade (ex.: "BAHIA"). "São Paulo" é cidade também e não entra aqui.
  const ufDoNome = UF_POR_ESTADO.get(chave);
  if (ufDoNome && !municipios.get(ufDoNome)?.has(chave)) {
    avisos.push("cidade_era_nome_de_estado");
    uf = uf || ufDoNome;
    cidade = "";
  }

  if (!uf) {
    const candidatas = cidade
      ? [...municipios].filter(([, lista]) => lista.has(chave)).map(([sigla]) => sigla)
      : [];
    const proxima = ponto ? referenciaMaisProxima(ponto, referencias) : null;

    if (proxima && proxima.km <= 100 && candidatas.includes(proxima.uf)) {
      uf = proxima.uf;
      avisos.push("uf_inferida_por_coordenada");
    } else if (candidatas.length === 1 && (!proxima || proxima.km > 50)) {
      uf = candidatas[0];
      avisos.push("uf_inferida_pelo_nome_da_cidade");
    } else if (!candidatas.length && proxima && proxima.km <= 30) {
      uf = proxima.uf;
      avisos.push("uf_inferida_por_coordenada");
    } else {
      avisos.push("sem_uf");
    }
  }

  // UF cadastrada não tem essa cidade: corrige só com confirmação do sufixo ou da coordenada.
  const chaveCidade = chaveNome(cidade);
  if (cidade && uf && !municipios.get(uf)?.has(chaveCidade)) {
    const proxima = ponto ? referenciaMaisProxima(ponto, referencias) : null;
    let correta = "";
    if (municipios.get(doSufixo)?.has(chaveCidade)) correta = doSufixo;
    else if (proxima && proxima.km <= 100 && municipios.get(proxima.uf)?.has(chaveCidade)) {
      correta = proxima.uf;
    }
    if (correta) {
      uf = correta;
      avisos.push("uf_corrigida");
    }
  }

  if (cidade) {
    const oficial = municipios.get(uf)?.get(chaveNome(cidade));
    if (oficial) cidade = oficial;
    else if (uf) avisos.push("cidade_nao_reconhecida");
  } else {
    avisos.push("sem_cidade");
  }

  return { cidade, uf, avisos };
}

/** Mesma fonte usada pela rota /api/localizacao/cidades. */
export async function carregarMunicipios() {
  const base = String(process.env.BUSCA_CIDADES_URL || "").trim().replace(/\/+$/, "");
  if (!base) throw new Error("BUSCA_CIDADES_URL não configurada no .env.local");

  const pares = await Promise.all(
    Object.keys(UFS).map(async (uf) => {
      const resposta = await fetch(`${base}/${uf.toLowerCase()}/municipios`, {
        signal: AbortSignal.timeout(20000),
      });
      if (!resposta.ok) throw new Error(`Falha ao buscar municípios de ${uf}: ${resposta.status}`);
      const lista = await resposta.json();
      return [uf, new Map(lista.map((m) => [chaveNome(m.nome), m.nome]))];
    })
  );
  return new Map(pares);
}
