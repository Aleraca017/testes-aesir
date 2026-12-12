import { NextResponse } from "next/server";
import { adminDb } from "@/lib/firebase";
import { authorize } from "@/lib/authorize";
import { getRequiredRoutePermission } from "@/lib/access";
import { serializeTimestamp } from "@/lib/trocas-wfm-server";

const TIPOS_VALIDOS = ["5x2", "12x36"];

// GET /api/rh/schedule -> Lista todos os funcionários internos e sua escala ativa atual
export async function GET(request) {
  try {
    const rota = getRequiredRoutePermission("/rh/schedule");
    const auth = await authorize({ rota, request });
    if (!auth.ok) return auth.response;

    if (!adminDb) {
      return NextResponse.json(
        {
          code: "SERVER_ERROR",
          error: "Serviço de banco de dados indisponível no momento.",
        },
        { status: 503 }
      );
    }

    const [usuariosSnap, escalasSnap, diretoriasSnap, trocasAprovadasSnap] =
      await Promise.all([
        adminDb.collection("usuarios").get(),
        adminDb.collection("escalas").get(),
        adminDb.collection("diretorias").get(),
        adminDb
          .collection("trocas_wfm")
          .where("status", "==", "aprovado")
          .get(),
      ]);

    const diretoriasMap = new Map();
    const diretorias = [];
    diretoriasSnap.forEach((doc) => {
      const data = doc.data() || {};
      const nome = data.nome || "Diretoria sem nome";
      diretoriasMap.set(doc.id, nome);
      diretorias.push({ id: doc.id, nome });
    });
    diretorias.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    // Mapeia cada UID à sua escala ativa atual (vínculo único)
    const escalaAtivaPorUid = new Map();
    escalasSnap.forEach((doc) => {
      const data = doc.data() || {};
      const uidsAtivos = Array.isArray(data.usuarios) ? data.usuarios : [];
      if (uidsAtivos.length === 0) return;

      const tipo = TIPOS_VALIDOS.includes(data.tipo) ? data.tipo : "5x2";
      const diretoriaNome =
        data.diretoria ||
        diretoriasMap.get(data.diretoriaId) ||
        "Não definida";
      const vinculosRaw = Array.isArray(data.vinculos) ? data.vinculos : [];

      for (const uid of uidsAtivos) {
        if (!uid || escalaAtivaPorUid.has(uid)) continue;

        const meusVinculos = vinculosRaw
          .filter((v) => v?.uid === uid)
          .map((v) => ({
            dataInicioVinculo: serializeTimestamp(v?.dataInicioVinculo),
            dataFimVinculo: serializeTimestamp(v?.dataFimVinculo),
          }));

        escalaAtivaPorUid.set(uid, {
          id: doc.id,
          nome: data.nome || "Escala sem nome",
          tipo,
          diretoriaId: data.diretoriaId || "",
          diretoria: diretoriaNome,
          dataInicio:
            typeof data.dataInicio === "string" ? data.dataInicio : null,
          diasHomeOffice:
            tipo === "12x36"
              ? []
              : Array.isArray(data.diasHomeOffice)
              ? data.diasHomeOffice
              : [],
          entrada: data.entrada || "",
          saida: data.saida || "",
          ativoNaEscala: true,
          vinculos: meusVinculos,
        });
      }
    });

    const funcionarios = [];
    let total5x2 = 0;
    let total12x36 = 0;
    let semEscala = 0;

    usuariosSnap.forEach((doc) => {
      const data = doc.data() || {};
      const tipoUsuario = String(data.tipo || "interno").toLowerCase();
      const roleUsuario = String(data.role || "").toLowerCase();
      if (tipoUsuario === "cliente" || roleUsuario === "cliente") return;
      if (data.ativo === false || data.disabled === true) return;

      const escala = escalaAtivaPorUid.get(doc.id) || null;
      if (!escala) {
        semEscala++;
      } else if (escala.tipo === "12x36") {
        total12x36++;
      } else {
        total5x2++;
      }

      const diretoriaId = data.diretoriaId || escala?.diretoriaId || "";
      const diretoria =
        data.diretoriaNome ||
        data.diretoria ||
        diretoriasMap.get(diretoriaId) ||
        escala?.diretoria ||
        "Não definida";

      funcionarios.push({
        uid: doc.id,
        nome: data.nome || "Colaborador",
        email: data.email || "",
        cargo: data.cargo || "",
        diretoriaId,
        diretoria,
        escala,
      });
    });

    funcionarios.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));

    const trocasAprovadas = [];
    trocasAprovadasSnap.forEach((doc) => {
      const d = doc.data() || {};
      trocasAprovadas.push({
        id: doc.id,
        tipo: d.tipo || "12x36",
        status: "aprovado",
        escalaId: d.escalaId || "",
        solicitanteId: d.solicitanteId || "",
        solicitadoId: d.solicitadoId || "",
        dataFolgaSolicitante: serializeTimestamp(d.dataFolgaSolicitante),
        dataFolgaColega: serializeTimestamp(d.dataFolgaColega),
      });
    });

    return NextResponse.json({
      funcionarios,
      diretorias,
      trocasAprovadas,
      resumo: {
        total: funcionarios.length,
        comEscala: total5x2 + total12x36,
        semEscala,
        total5x2,
        total12x36,
      },
    });
  } catch (error) {
    console.error("[RH_SCHEDULE_GET]", error?.code || error?.message);
    return NextResponse.json(
      {
        code: "SERVER_ERROR",
        error: "Erro ao consultar as escalas dos funcionários.",
      },
      { status: 500 }
    );
  }
}
