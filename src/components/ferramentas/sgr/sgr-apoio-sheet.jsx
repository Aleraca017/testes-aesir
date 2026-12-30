"use client";

import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  Clock,
  Flame,
  Loader2,
  MapPin,
  Send,
  Siren,
  Tag,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { UfCidadeSelect } from "@/components/ui/uf-cidade-select";
import { Tooltip } from "@/components/ui/tooltip";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  CATEGORIAS_RECRUTAMENTO,
  CRITICIDADES_RECRUTAMENTO,
} from "@/constants/recrutamento";
import { getItemDisplayTitle } from "@/lib/sgr-cadastros";
import { cn } from "@/lib/utils";

const PRAZO_SUGESTOES = [
  "Imediato (até 2h)",
  "Hoje (até 6h)",
  "24 horas",
  "48 horas",
];

function SgrApoioFormBody({ target, onClose }) {
  const { apiFetch } = useApiAuth();

  const item = target?.item || null;
  const initUf = item?.uf ? String(item.uf).trim().toUpperCase() : "";
  const initCidade = item?.cidade ? String(item.cidade).trim() : "";
  const initAddr = item?.endereco ? String(item.endereco).trim() : "";
  const initRef = item
    ? `${item.fonteLabel || item.fonte}: ${getItemDisplayTitle(item)}`
    : "";

  const [uf, setUf] = useState(initUf);
  const [cidade, setCidade] = useState(initCidade);
  const [enderecoReferencia, setEnderecoReferencia] = useState(initAddr);
  const [criticidade, setCriticidade] = useState("media");
  const [categorias, setCategorias] = useState(["pronta_resposta"]);
  const [prazoDesejado, setPrazoDesejado] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [resolvingGeo, setResolvingGeo] = useState(
    Boolean(target && (!initUf || !initCidade))
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!target || (initUf && initCidade)) return;

    let cancelled = false;
    const params = new URLSearchParams({
      lat: String(target.latitude),
      lng: String(target.longitude),
    });

    apiFetch(`/api/localizacao/coordenadas?${params.toString()}`, {
      method: "GET",
      cache: "no-store",
    })
      .then((res) =>
        res.json().catch(() => null).then((d) => ({ ok: res.ok, d }))
      )
      .then(({ ok, d }) => {
        if (cancelled) return;
        const r = ok ? d?.resultado : null;
        if (!r) return;

        if (!initUf && r.uf) setUf(r.uf);
        if (!initCidade && r.cidade) setCidade(r.cidade);
        if (!initAddr) {
          const composed = [r.address, r.district, r.cep ? `CEP ${r.cep}` : ""]
            .filter(Boolean)
            .join(" • ");
          if (composed) setEnderecoReferencia(composed);
        }
      })
      .catch(() => {
        // Usuário pode preencher UF/Cidade manualmente
      })
      .finally(() => {
        if (!cancelled) {
          setResolvingGeo(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [target, initUf, initCidade, initAddr, apiFetch]);

  const toggleCategoria = (catId) => {
    setCategorias((prev) =>
      prev.includes(catId)
        ? prev.length > 1
          ? prev.filter((id) => id !== catId)
          : prev
        : [...prev, catId]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!target) return;

    setSubmitting(true);
    try {
      const response = await apiFetch("/api/ferramentas/sgr/apoio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          latitude: target.latitude,
          longitude: target.longitude,
          uf,
          cidade,
          enderecoReferencia: enderecoReferencia.trim(),
          referenciaItem: initRef.trim(),
          criticidade,
          categorias,
          prazoDesejado: prazoDesejado.trim(),
          observacoes: observacoes.trim(),
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        toast.error(data?.title || "Erro ao solicitar apoio", {
          description:
            data?.error || "Não foi possível registrar a solicitação.",
        });
        return;
      }

      toast.success("Solicitação enviada ao Recrutamento!", {
        description: `Protocolo ${data?.solicitacao?.protocolo || ""} aberto para ${
          [cidade, uf].filter(Boolean).join("/") || "a localidade selecionada"
        }.`,
      });
      onClose();
    } catch {
      toast.error("Falha de conexão", {
        description: "Não foi possível enviar a solicitação de apoio.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="space-y-5">
        <SheetHeader>
          <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-amber-600 dark:text-amber-400">
            <Siren className="h-3.5 w-3.5" />
            SGR • Apoio Operacional
          </span>
          <SheetTitle>Solicitar Apoio ao Recrutamento</SheetTitle>
          <SheetDescription>
            Abra uma solicitação para que a equipe de recrutamento busque um
            agente disponível nesta localidade.
          </SheetDescription>
        </SheetHeader>

        {target && (
          <form
            id="sgr-apoio-form"
            onSubmit={handleSubmit}
            className="space-y-4 pt-1"
          >
            {/* Coordenadas e referência */}
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/50 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  <MapPin className="h-3.5 w-3.5 text-amber-500" />
                  Ponto selecionado no mapa
                </span>
                {resolvingGeo && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Identificando cidade...
                  </span>
                )}
              </div>

              <p className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {target.latitude.toFixed(6)}, {target.longitude.toFixed(6)}
              </p>

              {initRef && (
                <Tooltip
                  content={initRef}
                  onlyWhenTruncated
                  hideFromScreenReader
                  className="min-w-0"
                >
                  <p className="text-[11px] font-medium text-blue-600 dark:text-blue-400 truncate">
                    Referência: {initRef}
                  </p>
                </Tooltip>
              )}
            </div>

            {/* UF e Cidade */}
            <UfCidadeSelect
              uf={uf}
              cidade={cidade}
              onUfChange={setUf}
              onCidadeChange={setCidade}
              ufLabel="UF (opcional)"
              cidadeLabel="Cidade (opcional)"
            />

            {/* Endereço / Referência */}
            <div className="space-y-1.5">
              <Label htmlFor="apoio-endereco">
                Endereço / Ponto de referência
              </Label>
              <Input
                id="apoio-endereco"
                type="text"
                value={enderecoReferencia}
                onChange={(e) => setEnderecoReferencia(e.target.value)}
                placeholder="Rua, rodovia, km, bairro ou site próximo..."
              />
            </div>

            {/* Categorias necessárias */}
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Tag className="h-3.5 w-3.5 text-zinc-400" />
                Tipo de apoio / Categoria necessária
              </Label>
              <div className="flex flex-wrap gap-2">
                {CATEGORIAS_RECRUTAMENTO.map((cat) => {
                  const selected = categorias.includes(cat.id);
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => toggleCategoria(cat.id)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                        selected
                          ? "border-zinc-900 bg-zinc-900 text-zinc-50 dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950"
                          : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      )}
                    >
                      {selected && <Check className="h-3 w-3" />}
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Criticidade */}
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-zinc-400" />
                Criticidade
              </Label>
              <div className="grid grid-cols-3 gap-2">
                {CRITICIDADES_RECRUTAMENTO.map((crit) => {
                  const active = criticidade === crit.id;
                  return (
                    <button
                      key={crit.id}
                      type="button"
                      onClick={() => setCriticidade(crit.id)}
                      className={cn(
                        "rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer",
                        active
                          ? crit.badgeClass
                          : "border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                      )}
                    >
                      {crit.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Prazo desejado */}
            <div className="space-y-1.5">
              <Label htmlFor="apoio-prazo" className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-zinc-400" />
                Prazo desejado (opcional)
              </Label>
              <Input
                id="apoio-prazo"
                type="text"
                value={prazoDesejado}
                onChange={(e) => setPrazoDesejado(e.target.value)}
                placeholder="Ex.: Até 18:00, Imediato, 24h..."
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {PRAZO_SUGESTOES.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => setPrazoDesejado(sug)}
                    className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>

            {/* Observações */}
            <div className="space-y-1.5">
              <Label htmlFor="apoio-observacoes">
                Contexto / Observações para o Recrutamento
              </Label>
              <textarea
                id="apoio-observacoes"
                rows={3}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Descreva a necessidade operacional, horário de acionamento, requisitos de veículo/equipamento..."
                className="flex w-full rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm transition-colors placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus-visible:ring-zinc-300 resize-none"
              />
            </div>
          </form>
        )}
      </div>

      <SheetFooter className="gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={submitting}
          onClick={onClose}
        >
          Cancelar
        </Button>
        <Button type="submit" form="sgr-apoio-form" disabled={submitting}>
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Enviando...
            </>
          ) : (
            <>
              <Send className="h-4 w-4" />
              Enviar Solicitação
            </>
          )}
        </Button>
      </SheetFooter>
    </>
  );
}

export function SgrApoioSheet({ open, target, onOpenChange }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent onClose={() => onOpenChange(false)}>
        {target && (
          <SgrApoioFormBody
            key={target.openSeq || `${target.latitude}-${target.longitude}`}
            target={target}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}
