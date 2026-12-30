"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  Shield,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ArrowRight,
  Loader2,
  Radio,
  FileText,
  Search,
  Activity,
  Compass,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";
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
};

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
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

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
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

        if (data.code === "TOO_MANY_REQUESTS" || response.status === 429) {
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
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-zinc-50 text-zinc-900 dark:bg-black dark:text-zinc-50 transition-colors duration-200">
      {/* 
        Aba da Esquerda: Maioridade das informações do sistema
        - Oculta no mobile (hidden)
        - Visível e ocupando o espaço principal em desktop (lg:flex lg:flex-1)
      */}
      <div className="hidden lg:flex lg:flex-1 relative flex-col justify-between p-12 xl:p-20 border-r border-zinc-200 dark:border-zinc-800/80 bg-zinc-100/70 dark:bg-zinc-950 overflow-hidden">
        {/* Efeito sutil de iluminação no fundo */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_25%,rgba(161,161,170,0.14),transparent_55%)] dark:bg-[radial-gradient(circle_at_25%_25%,rgba(63,63,70,0.25),transparent_60%)]"
        />

        {/* Topo Esquerdo */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="relative z-10 flex items-center gap-3"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-300 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <Shield className="h-6 w-6 text-zinc-900 dark:text-zinc-100" />
          </div>
          <div className="flex flex-col">
            <span className="text-xs font-semibold tracking-widest uppercase text-zinc-500 dark:text-zinc-400">
              Plataforma Corporativa
            </span>
            <span className="text-sm font-bold tracking-wide text-zinc-800 dark:text-zinc-200">
              Odeen company
            </span>
          </div>
        </motion.div>

        {/* Centro Esquerdo: Identidade do Sistema e Detalhes */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.1 }}
          className="relative z-10 my-auto py-12 max-w-2xl space-y-8"
        >
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-zinc-300/80 bg-white/60 px-3 py-1 text-xs font-medium text-zinc-700 shadow-xs backdrop-blur-xs dark:border-zinc-800 dark:bg-zinc-900/60 dark:text-zinc-300">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              Sistemas Operacionais Integrados
            </div>
            <h1 className="text-6xl xl:text-7xl 2xl:text-8xl font-black tracking-tight text-zinc-950 dark:text-zinc-50">
              AESIR
            </h1>
            <div className="h-1.5 w-24 rounded-full bg-zinc-900 dark:bg-zinc-200" />
          </div>

          <p className="text-base xl:text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
            Ambiente unificado para gestão tática, apuração e monitoramento.
            Espaço reservado para visualização de métricas, comunicados internos e
            informações institucionais da empresa.
          </p>

          {/* Módulos do Sistema e Padrão Cromático do Projeto */}
          <div data-tour="login-modulos" className="grid grid-cols-2 gap-4 pt-4">
            <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 transition-colors hover:border-blue-500/40">
              <div className="flex items-center gap-2.5 text-blue-700 dark:text-blue-400 font-semibold text-sm mb-1">
                <Radio className="h-4 w-4" />
                Telecomunicações
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Canais de rádio, frequências e enlaces operacionais.
              </p>
            </div>

            <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 transition-colors hover:border-red-500/40">
              <div className="flex items-center gap-2.5 text-red-700 dark:text-red-400 font-semibold text-sm mb-1">
                <FileText className="h-4 w-4" />
                Sindicâncias
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Procedimentos disciplinares e processos administrativos.
              </p>
            </div>

            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 transition-colors hover:border-emerald-500/40">
              <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-400 font-semibold text-sm mb-1">
                <Search className="h-4 w-4" />
                Investigações
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Dossiês analíticos, inteligência e perícias.
              </p>
            </div>

            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 transition-colors hover:border-amber-500/40">
              <div className="flex items-center gap-2.5 text-amber-700 dark:text-amber-400 font-semibold text-sm mb-1">
                <Activity className="h-4 w-4" />
                Operação
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Coordenação de campo, despacho e monitoramento em tempo real.
              </p>
            </div>
          </div>
        </motion.div>

        {/* Rodapé Esquerdo: Copyright Odeen company */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 0.25 }}
          className="relative z-10 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-6"
        >
          <span>&copy; {new Date().getFullYear()} Odeen company. Todos os direitos reservados.</span>
          <span className="font-mono text-[11px] tracking-wider uppercase">AESIR v0.1</span>
        </motion.div>
      </div>

      {/* 
        Aba da Direita: Login bem à direita
        - No desktop: doca na direita com largura fixa equilibrada (lg:w-[450px] xl:w-[480px])
        - No mobile: tela inteira, centralizado (min-h-screen w-full items-center justify-center)
      */}
      <div className="relative flex min-h-screen w-full lg:min-h-0 lg:w-[450px] xl:w-[480px] lg:shrink-0 flex-col items-center justify-center p-6 sm:p-10 lg:p-12 bg-white dark:bg-black">
        {/* Alterador de Tema e Guia no topo */}
        <div
          data-tour="login-acoes-topo"
          className="absolute top-5 right-5 sm:top-6 sm:right-6 z-20 flex items-center gap-2"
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

        {/* Em telas menores (mobile), exibição sucinta do nome do sistema */}
        <div className="lg:hidden flex flex-col items-center gap-2 mb-6 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-zinc-300 bg-zinc-100 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <Shield className="h-5 w-5 text-zinc-900 dark:text-zinc-100" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
            AESIR
          </h1>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            Odeen company
          </span>
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.98, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className="w-full max-w-sm sm:max-w-md"
        >
          <Card
            data-tour="login-formulario"
            className="border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/40 backdrop-blur-xs shadow-lg"
          >
            <CardHeader className="space-y-1">
              <CardTitle className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
                Acesso ao Sistema
              </CardTitle>
              <CardDescription className="text-zinc-600 dark:text-zinc-400">
                Insira suas credenciais corporativas para continuar.
              </CardDescription>
            </CardHeader>

            <CardContent>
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
                    <a
                      href="#recuperar-senha"
                      onClick={(e) => {
                        e.preventDefault();
                        toast.info("Recuperação de senha", {
                          description:
                            "Solicite a redefinição junto ao suporte de TI da Odeen company.",
                        });
                      }}
                      className="text-xs font-medium text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-200 underline-offset-4 hover:underline"
                    >
                      Esqueceu a senha?
                    </a>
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
                      Autenticando...
                    </>
                  ) : (
                    <>
                      Entrar no AESIR
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>
            </CardContent>

            <CardFooter className="flex flex-col items-center justify-center border-t border-zinc-200/60 dark:border-zinc-800/60 pt-4 text-center">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Ambiente monitorado &bull; Odeen company
              </p>
            </CardFooter>
          </Card>
        </motion.div>

        {/* Rodapé exclusivo do mobile */}
        <div className="lg:hidden mt-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
          &copy; {new Date().getFullYear()} Odeen company.
        </div>
      </div>
    </div>
  );
}
