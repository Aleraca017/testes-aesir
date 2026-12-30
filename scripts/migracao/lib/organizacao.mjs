// Traduz ids de UEN e nomes de diretoria do legado para os cadastros do AESIR (casando pelo nome).
import { chaveNome } from "./normalizar.mjs";

const UEN_APELIDOS = { fincanceiro: "financeiro" };
const DIRETORIAS = { "diretoria de inteligencia": "dips", "diretoria de operacoes": "dop" };

export async function carregarOrganizacao(legadoInterno, destino) {
  const [antigas, uens, diretorias] = await Promise.all([
    legadoInterno.collection("uens").get(),
    destino.collection("uens").get(),
    destino.collection("diretorias").get(),
  ]);
  const nomeAntigo = new Map(antigas.docs.map((d) => [d.id, chaveNome(d.data().nome)]));
  const uenPorNome = new Map(uens.docs.map((d) => [chaveNome(d.data().nome), { id: d.id, ...d.data() }]));
  const diretoriaPorId = new Map(diretorias.docs.map((d) => [d.id, { id: d.id, nome: d.data().nome }]));

  return {
    uen(idAntigo) {
      const nome = nomeAntigo.get(idAntigo);
      return nome ? uenPorNome.get(UEN_APELIDOS[nome] ?? nome) : undefined;
    },
    diretoriaPorId: (id) => diretoriaPorId.get(id),
    diretoriaPorNome(nome) {
      const chave = chaveNome(nome);
      return [...diretoriaPorId.values()].find((d) => chaveNome(d.nome) === (DIRETORIAS[chave] ?? chave));
    },
  };
}
