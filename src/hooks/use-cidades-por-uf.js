"use client";

import { useState, useEffect, useCallback } from "react";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import { normalizeUf } from "@/constants/brasil-ufs";

const clientCidadesCache = new Map();

/**
 * Hook reutilizável para carregar municípios brasileiros a partir da UF selecionada
 * utilizando a rota autenticada /api/localizacao/cidades.
 */
export function useCidadesPorUf(uf, { enabled = true } = {}) {
  const { apiFetch } = useApiAuth();
  const normalizedUf = normalizeUf(uf);

  const [cidades, setCidades] = useState(() =>
    normalizedUf ? clientCidadesCache.get(normalizedUf) || [] : []
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadToken, setReloadToken] = useState(0);

  const reload = useCallback(() => {
    if (normalizedUf) {
      clientCidadesCache.delete(normalizedUf);
    }
    setReloadToken((prev) => prev + 1);
  }, [normalizedUf]);

  useEffect(() => {
    if (!enabled || !normalizedUf) {
      return;
    }

    const cached = clientCidadesCache.get(normalizedUf);
    if (cached && reloadToken === 0) {
      return;
    }

    let cancelado = false;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const response = await apiFetch(
          `/api/localizacao/cidades?uf=${encodeURIComponent(normalizedUf)}`,
          {
            method: "GET",
            cache: "no-store",
          }
        );
        const data = await response.json().catch(() => ({}));

        if (cancelado) return;

        if (!response.ok) {
          setError(data?.error || "Não foi possível carregar as cidades.");
          setCidades([]);
          return;
        }

        const list = Array.isArray(data?.cidades) ? data.cidades : [];
        clientCidadesCache.set(normalizedUf, list);
        setCidades(list);
      } catch {
        if (!cancelado) {
          setError("Falha de conexão ao buscar municípios.");
          setCidades([]);
        }
      } finally {
        if (!cancelado) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelado = true;
    };
  }, [apiFetch, enabled, normalizedUf, reloadToken]);

  const effectiveCidades = !normalizedUf
    ? []
    : clientCidadesCache.get(normalizedUf) || cidades;

  return {
    uf: normalizedUf,
    cidades: effectiveCidades,
    loading: Boolean(enabled && normalizedUf && loading),
    error: normalizedUf ? error : "",
    reload,
  };
}
