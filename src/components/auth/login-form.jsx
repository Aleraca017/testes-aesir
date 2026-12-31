"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Lock, Mail, Eye, EyeOff, Loader2, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ThemeToggle } from "@/components/theme-toggle";
import { AesirLockup } from "@/components/auth/aesir-lockup";
import { IntroTrail, IntroWelcome, LoginServices } from "@/components/auth/login-services";
import { RecuperarSenhaDialog } from "@/components/auth/recuperar-senha-dialog";
import { useLoginIntro } from "@/hooks/use-login-intro";
import { ajudaLocalizacao, obterLocalizacao } from "@/lib/geolocalizacao";
import { launchAesirTour } from "@/lib/tour-engine";
import { GERAL_PAGE_TOURS } from "@/constants/page-tours/geral";

// Dicionário personalizável de mensagens de erro de autenticação
const AUTH_ERROR_MESSAGES = {
  INVALID_CREDENTIALS: {
    title: "Credenciais inválidas",
    description: "E-mail ou senha incorretos. Verifique os dados informados e tente novamente.",
  },
  TOO_MANY_REQUESTS: {
    title: "Muitas tentativas de acesso",
    description: "Conta temporariamente bloqueada por excesso de tentativas. Aguarde alguns minutos antes de tentar novamente.",
  },
  USER_DISABLED: {
    title: "Conta desativada",
    description: "Seu acesso ao sistema AESIR está suspenso. Contate o administrador da Odeen company.",
  },
  INTERNAL_ACCESS_DENIED: {
    title: "Acesso restrito a colaboradores internos",
    description:
      "Contas de cliente não têm acesso à plataforma interna do AESIR. Utilize o Portal do Cliente.",
  },
  INVALID_EMAIL: {
    title: "E-mail inválido",
    description: "Verifique o formato do endereço de e-mail digitado.",
  },
  MISSING_CREDENTIALS: {
    title: "Campos obrigatórios",
    description: "Preencha tanto o e-mail quanto a senha para autenticar.",
  },
  SERVER_ERROR: {
    title: "Erro no servidor",
    description: "Falha interna ao comunicar com o servidor de autenticação. Tente novamente em instantes.",
  },
  NETWORK_ERROR: {
    title: "Falha de conexão",
    description: "Não foi possível conectar ao servidor AESIR. Verifique sua conexão de rede.",
  },
  LOCATION_REQUIRED: {
    title: "Localização obrigatória",
    description: "Permita a localização no navegador para entrar no AESIR.",
  },
};

const subscribeNothing = () => () => {};

// Saudação pelo horário do navegador (o servidor pode estar em outro fuso)
function getGreeting() {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return "Bom dia";
  if (hour >= 12 && hour < 18) return "Boa tarde";
  return "Boa noite";
}

export function LoginForm({ formToken }) {
  const { variant, step, instant } = useLoginIntro();
  const introRunning = step !== "done";
  const greeting = useSyncExternalStore(subscribeNothing, getGreeting, () => "Boas-vindas");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const tourDriverRef = useRef(null);

  useEffect(() => {
    return () => {
      if (tourDriverRef.current) {
        try {
          tourDriverRef.current.destroy();
        } catch {
          // ignora erro no cleanup
        }
        tourDriverRef.current = null;
      }
    };
  }, []);

  const handleStartTour = () => {
    if (tourDriverRef.current) {
      try {
        tourDriverRef.current.destroy();
      } catch {
        // ignora erro no cleanup
      }
      tourDriverRef.current = null;
    }

    const instance = launchAesirTour({
      ...GERAL_PAGE_TOURS["/"],
      onDestroyed: () => {
        if (tourDriverRef.current === instance) {
          tourDriverRef.current = null;
        }
      },
    });
    tourDriverRef.current = instance;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setLocating(true);

    try {
      const localizacao = await obterLocalizacao();
      setLocating(false);

      if (!localizacao.concedida) {
        toast.error(AUTH_ERROR_MESSAGES.LOCATION_REQUIRED.title, {
          description: ajudaLocalizacao(localizacao.motivo),
          duration: 8000,
        });
        setLoading(false);
        return;
      }

      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password, localizacao }),
      });

      let data = null;
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        data = await response.json().catch(() => null);
      } else {
        const rawText = await response.text().catch(() => "");
        console.error("[LOGIN] Resposta não-JSON da API:", response.status, rawText.slice(0, 200));
      }

      if (!response.ok || !data) {
        const customError = data?.code ? AUTH_ERROR_MESSAGES[data.code] : null;
        const title =
          customError?.title ||
          data?.title ||
          `Falha no acesso (HTTP ${response.status})`;
        const description =
          customError?.description ||
          data?.error ||
          "O servidor retornou uma resposta inesperada ao processar o login.";

        if (data?.code === "TOO_MANY_REQUESTS" || response.status === 429) {
          toast.warning(title, {
            description,
            duration: 6000,
          });
        } else {
          toast.error(title, {
            description,
            duration: 4500,
          });
        }

        setLoading(false);
        return;
      }

      toast.success("Autenticação concluída", {
        description: `Bem-vindo ao AESIR, ${data.user?.displayName || email}.`,
        duration: 3000,
      });

      window.location.assign("/home");
    } catch {
      const netErr = AUTH_ERROR_MESSAGES.NETWORK_ERROR;
      toast.error(netErr.title, {
        description: netErr.description,
        duration: 5000,
      });
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen w-full flex-col overflow-clip bg-zinc-50 text-zinc-900 transition-colors duration-200 dark:bg-black dark:text-zinc-50 lg:flex-row">
      {/* Fundo da intro: cobre a tela enquanto o logo é montado */}
      <AnimatePresence>
        {introRunning && (
          <motion.div
            key="intro"
            exit={{ opacity: 0, transition: { duration: 0.9, ease: "easeInOut" } }}
            className="fixed inset-0 z-20 bg-zinc-50 dark:bg-black"
          >
            <AnimatePresence>
              {variant === "long" && (step === "letters" || step === "spell") && (
                <IntroTrail key="trail" spelling={step === "spell"} />
              )}
            </AnimatePresence>
            {step === "welcome" && <IntroWelcome />}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Alterador de Tema e Guia no topo */}
      <div
        data-tour="login-acoes-topo"
        inert={introRunning}
        className="absolute right-5 top-5 z-10 flex items-center gap-2 sm:right-6 sm:top-6"
      >
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={handleStartTour}
          aria-label="Abrir guia da página"
          title="Guia da página"
        >
          <Compass className="h-4 w-4" />
        </Button>
        <ThemeToggle />
      </div>

      {/* Esquerda: identidade, boas-vindas e serviços (serviços só no desktop) */}
      <section className="flex flex-col items-center px-4 pb-4 pt-20 lg:flex-1 lg:items-start lg:border-r lg:border-zinc-200 lg:bg-zinc-100/70 lg:p-10 dark:lg:border-zinc-800/80 dark:lg:bg-zinc-950 xl:p-16">
        <div className="flex w-full flex-col items-center gap-6 lg:my-auto lg:items-start lg:gap-10">
          <AesirLockup variant={variant} step={step} instant={instant} />

          <div className="max-w-xl space-y-2 text-center lg:text-left">
            <h2 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50 lg:text-3xl">
              Bem-vindo ao AESIR
            </h2>
            <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400 lg:text-base">
              Avaliação, inteligência e resposta da Odeen reunidas em um só sistema.
            </p>
          </div>

          <LoginServices className="hidden lg:flex" />
        </div>

        <p className="hidden pt-6 text-xs text-zinc-500 dark:text-zinc-400 lg:block">
          &copy; {new Date().getFullYear()} Odeen company. Todos os direitos reservados.
        </p>
      </section>

      {/* Direita: login */}
      <section
        inert={introRunning}
        className="flex w-full flex-1 flex-col items-center justify-center px-6 pb-8 pt-4 lg:w-[420px] lg:flex-none lg:bg-white lg:p-12 dark:lg:bg-black xl:w-[480px]"
      >
        <div className="w-full max-w-sm">
          <div className="mb-8 hidden justify-center lg:flex">
            <Image
              src="/logos/default.png"
              alt="Odeen"
              width={1000}
              height={483}
              loading="eager"
              sizes="160px"
              className="h-16 w-auto invert dark:invert-0"
            />
          </div>

          <div data-tour="login-formulario" className="space-y-6">
            <div className="space-y-1 text-center">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                {greeting}
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400">
                Entre com sua conta corporativa para continuar.
              </p>
            </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 dark:text-zinc-500" />
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="nome@odeen.com"
                  autoComplete="username"
                  spellCheck="false"
                  enterKeyHint="next"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="current-password">Senha</Label>
                <button
                  type="button"
                  data-tour="login-recuperar"
                  onClick={() => setRecoveryOpen(true)}
                  className="cursor-pointer text-xs font-medium text-zinc-600 underline-offset-4 hover:text-zinc-950 hover:underline dark:text-zinc-400 dark:hover:text-zinc-200"
                >
                  Esqueceu a senha?
                </button>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400 dark:text-zinc-500" />
                <Input
                  id="current-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  enterKeyHint="done"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-9 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              data-tour="login-entrar"
              className="w-full font-semibold"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {locating ? "Aguardando localização..." : "Entrando..."}
                </>
              ) : (
                "Entrar no AESIR"
              )}
            </Button>
          </form>
          </div>

          <p className="mt-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            Ambiente monitorado pela Odeen company. Para entrar, permita a localização.
          </p>
        </div>
      </section>

      <RecuperarSenhaDialog
        open={recoveryOpen}
        onOpenChange={setRecoveryOpen}
        initialEmail={email}
        formToken={formToken}
      />
    </div>
  );
}
