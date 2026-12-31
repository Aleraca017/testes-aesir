import "server-only";
import { adminDb, FieldValue, GeoPoint } from "@/lib/firebase";

// Registro de acesso: só existem os eventos abaixo. Nenhuma outra ação do sistema grava aqui.
export const EVENTO_LOGIN = "login_sucesso";
export const EVENTO_TROCA_SENHA = "conta_senha_alterada";

const texto = (valor) => (typeof valor === "string" && valor.trim() ? valor.trim() : null);

const dentroDoLimite = (valor, limite) => Number.isFinite(valor) && Math.abs(valor) <= limite;

// A localização vem do navegador, então só vale com coordenadas no formato esperado.
// Login e troca de senha são recusados sem ela, antes de qualquer registro.
export const temLocalizacao = (entrada) =>
  entrada?.concedida === true &&
  dentroDoLimite(entrada.latitude, 90) &&
  dentroDoLimite(entrada.longitude, 180);

const formatarLocalizacao = ({ latitude, longitude, precisaoMetros }) => ({
  concedida: true,
  coordenadas: new GeoPoint(latitude, longitude),
  precisaoMetros: Number.isFinite(precisaoMetros) ? Math.round(precisaoMetros) : null,
});

export const dadosDoUsuario = ({ uid, nome, email, cargo, role } = {}) => ({
  uid: texto(uid),
  nome: texto(nome),
  email: texto(email),
  cargo: texto(cargo),
  role: texto(role),
});

/**
 * Grava um evento de acesso. Falha na gravação não derruba o login nem a troca de senha.
 * `detalhes` complementa o registro (ex.: quem redefiniu a senha de outra pessoa).
 */
export async function registrarAcesso(evento, { usuario, ip, localizacao, detalhes = {} }) {
  if (!adminDb) return;

  try {
    await adminDb.collection("auditoria_auth").add({
      event: evento,
      criadoEm: FieldValue.serverTimestamp(),
      usuario: dadosDoUsuario(usuario),
      ip: texto(ip),
      localizacao: formatarLocalizacao(localizacao),
      ...detalhes,
    });
  } catch (error) {
    console.error("[AUDIT] Falha ao gravar registro de acesso:", error?.code || error?.message);
  }
}
