import { runOnce } from "./runner.js";

/**
 * Entrypoint do Cloud Run Job. Executa uma rodada e encerra (o agendamento de 2h
 * é do Cloud Scheduler, não do processo).
 */
try {
  const s = await runOnce();
  console.log("[job] resumo:", JSON.stringify(s));
  // falha o Job só se nada funcionou; assim o Cloud Run registra a execução como erro
  process.exit(s.ok === 0 && s.failures > 0 ? 1 : 0);
} catch (err) {
  console.error("[job] erro fatal:", err);
  process.exit(1);
}
