/**
 * Salva uma sessão do Instagram para o scraper reutilizar (Playwright storageState).
 *
 * VOCÊ faz o login manualmente na janela que abrir (usuário, senha, 2FA). Este script nunca
 * lê nem digita credenciais: só grava os cookies da sessão depois que você confirmar.
 *
 *   npm run login            -> grava .ig-session.json (ou o caminho em IG_STORAGE_STATE)
 *
 * Use uma conta DEDICADA de teste, não a conta principal da empresa/pessoa.
 * O arquivo contém cookies de sessão (equivale a estar logado): não commitar, não compartilhar.
 */
import { chromium } from "playwright";
import readline from "node:readline/promises";

const out = process.env.IG_STORAGE_STATE || ".ig-session.json";

const browser = await chromium.launch({ headless: false });
const context = await browser.newContext({ locale: "pt-BR", viewport: { width: 1200, height: 850 } });
const page = await context.newPage();
await page.goto("https://www.instagram.com/accounts/login/");

console.log("\nFaça o login na janela aberta (inclusive 2FA, se pedir).");
console.log("Quando estiver vendo o feed do Instagram, volte aqui e pressione Enter.");
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
await rl.question("");
rl.close();

if (/\/accounts\/login|\/challenge/.test(page.url())) {
  console.error("Ainda na tela de login/verificação; sessão NÃO salva. Rode de novo.");
  await browser.close();
  process.exit(1);
}

await context.storageState({ path: out });
await browser.close();
console.log(`Sessão salva em ${out}. Não commite este arquivo.`);
