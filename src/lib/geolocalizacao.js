// Pede a localização ao navegador. Nunca rejeita: sem permissão, devolve o motivo.

const MOTIVOS_POR_CODIGO = { 1: "negada", 2: "indisponivel", 3: "sem_resposta" };

// Só para a tela não ficar presa se o pedido de permissão for ignorado. É folgado
// porque o relógio já corre enquanto a pessoa ainda está lendo o pedido.
const ESPERA_MAXIMA_MS = 60000;

// Primeiro a posição rápida (rede); se não vier, uma segunda tentativa em alta precisão
const TENTATIVAS = [
  { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
  { enableHighAccuracy: true, timeout: 20000, maximumAge: 300000 },
];

const semLocalizacao = (motivo) => ({ concedida: false, motivo });

// O que a pessoa precisa fazer, conforme o motivo de a localização não ter vindo
const AJUDA_POR_MOTIVO = {
  negada:
    "O navegador está bloqueando a localização deste endereço, por isso nem pergunta. Clique no ícone ao lado do endereço, mude Localização para Permitir e recarregue a página.",
  negada_pelo_sistema:
    "O site está liberado, mas o computador nega a localização ao navegador. No Windows, ative em Configurações > Privacidade e segurança > Localização, inclusive para aplicativos da área de trabalho.",
  sem_resposta:
    "O navegador não respondeu a tempo. Permita a localização no aviso do navegador e tente novamente.",
  indisponivel:
    "Não foi possível obter sua posição. Confira se a localização do aparelho está ativada e tente novamente.",
  nao_suportada: "Este navegador não fornece localização. Use outro navegador.",
  contexto_inseguro: "A localização só funciona em endereço seguro. Acesse o AESIR por HTTPS.",
};

export const ajudaLocalizacao = (motivo) =>
  AJUDA_POR_MOTIVO[motivo] || "Permita a localização no navegador e tente novamente.";

const pedirPosicao = (opcoes) =>
  new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, opcoes)
  );

async function estadoDaPermissao() {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state;
  } catch {
    return "desconhecido";
  }
}

async function localizar() {
  let codigo;
  for (const opcoes of TENTATIVAS) {
    try {
      const { coords } = await pedirPosicao(opcoes);
      return {
        concedida: true,
        latitude: coords.latitude,
        longitude: coords.longitude,
        precisaoMetros: coords.accuracy,
      };
    } catch (error) {
      codigo = error?.code;
      if (codigo === 1) {
        // Negada: insistir não muda. Com o site liberado, quem nega é o sistema operacional
        const permissao = await estadoDaPermissao();
        console.warn("[LOCALIZACAO] Negada. Permissão do site:", permissao, error?.message);
        return semLocalizacao(permissao === "granted" ? "negada_pelo_sistema" : "negada");
      }
      console.warn("[LOCALIZACAO] Posição não obtida:", codigo, error?.message);
    }
  }
  return semLocalizacao(MOTIVOS_POR_CODIGO[codigo] || "indisponivel");
}

/**
 * Chame direto do clique/submit, antes de qualquer await: alguns navegadores
 * só mostram o pedido de permissão em resposta a um gesto do usuário.
 */
export function obterLocalizacao() {
  if (!window.isSecureContext) {
    return Promise.resolve(semLocalizacao("contexto_inseguro"));
  }
  if (!navigator.geolocation) {
    return Promise.resolve(semLocalizacao("nao_suportada"));
  }

  return new Promise((resolve) => {
    const teto = setTimeout(() => resolve(semLocalizacao("sem_resposta")), ESPERA_MAXIMA_MS);
    localizar().then((resultado) => {
      clearTimeout(teto);
      resolve(resultado);
    });
  });
}
