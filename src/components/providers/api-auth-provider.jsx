"use client";

import React, { createContext, useCallback, useContext, useMemo } from "react";

const ApiAuthContext = createContext(null);

/**
 * Fornece o token de autenticação das rotas /api/* e o helper apiFetch
 * para os componentes autenticados dentro do layout do sistema.
 */
export function ApiAuthProvider({ token, children }) {
  const apiFetch = useCallback(
    (input, init = {}) => {
      const requestHeaders = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined)
      );

      if (token && !requestHeaders.has("Authorization")) {
        requestHeaders.set("Authorization", `Bearer ${token}`);
      }

      return fetch(input, {
        ...init,
        headers: requestHeaders,
      });
    },
    [token]
  );

  const value = useMemo(
    () => ({
      token: token || "",
      apiFetch,
    }),
    [token, apiFetch]
  );

  return (
    <ApiAuthContext.Provider value={value}>{children}</ApiAuthContext.Provider>
  );
}

/**
 * Hook para acessar o token de autenticação da sessão e realizar requisições autenticadas via apiFetch.
 */
export function useApiAuth() {
  const context = useContext(ApiAuthContext);
  if (!context) {
    return {
      token: "",
      apiFetch: (input, init) => fetch(input, init),
    };
  }
  return context;
}

