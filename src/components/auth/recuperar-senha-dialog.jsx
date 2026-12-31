"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Loader2, Mail, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const fade = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -8 },
  transition: { duration: 0.2 },
};

// Montado a cada abertura, então os campos sempre começam do zero
function RecoveryForm({ initialEmail, formToken, onClose }) {
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);

    try {
      const response = await fetch("/api/auth/recuperar-senha", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${formToken}`,
        },
        body: JSON.stringify({ email }),
      });
      const data = await response.json().catch(() => null);

      if (response.ok) {
        setSentTo(email.trim());
        return;
      }

      const notify = response.status === 429 ? toast.warning : toast.error;
      notify(data?.title || "Não foi possível enviar", {
        description: data?.error || "Tente novamente em instantes.",
        duration: 6000,
        action:
          data?.code === "FORM_TOKEN_INVALID"
            ? { label: "Atualizar", onClick: () => window.location.reload() }
            : undefined,
      });
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível conectar ao servidor AESIR. Verifique sua rede.",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {sentTo ? (
        <motion.div key="sent" {...fade} className="space-y-4 pt-5 text-center" role="status">
          <MailCheck aria-hidden="true" className="mx-auto h-9 w-9" />
          <div className="space-y-1.5">
            <p className="text-sm font-semibold">Confira seu e-mail</p>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Se existir uma conta para <span className="break-all font-medium">{sentTo}</span>, o
              link para criar uma nova senha chega em alguns minutos. Olhe também o spam.
            </p>
          </div>
          <Button type="button" onClick={onClose} className="w-full font-semibold">
            Voltar ao login
          </Button>
        </motion.div>
      ) : (
        <motion.form key="form" {...fade} onSubmit={handleSubmit} className="space-y-4 pt-5">
          <div className="space-y-2">
            <Label htmlFor="recovery-email">E-mail</Label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
              <Input
                id="recovery-email"
                type="email"
                placeholder="nome@odeen.com"
                autoComplete="username"
                spellCheck="false"
                autoFocus
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <Button type="submit" disabled={loading} className="w-full font-semibold">
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Enviando...
              </>
            ) : (
              "Enviar link"
            )}
          </Button>
        </motion.form>
      )}
    </AnimatePresence>
  );
}

export function RecuperarSenhaDialog({ open, onOpenChange, initialEmail, formToken }) {
  const close = () => onOpenChange(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onClose={close} aria-labelledby="recovery-title" className="max-w-sm">
        <DialogHeader>
          <DialogTitle id="recovery-title">Recuperar senha</DialogTitle>
          <DialogDescription>
            Enviaremos um link para você criar uma nova senha.
          </DialogDescription>
        </DialogHeader>
        <RecoveryForm initialEmail={initialEmail} formToken={formToken} onClose={close} />
      </DialogContent>
    </Dialog>
  );
}
