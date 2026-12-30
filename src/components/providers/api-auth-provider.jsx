"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

const ApiAuthContext = createContext(null);

/**
 * Fornece o token de autenticação das rotas /api/* e o helper apiFetch
 * para os componentes autenticados dentro do layout do sistema.
 */
export function ApiAuthProvider({ token, children }) {
  const [overrideToken, setOverrideToken] = useState(null);
  const [prevPropToken, setPrevPropToken] = useState(token);

  if (prevPropToken !== token) {
    setPrevPropToken(token);
    setOverrideToken(null);
  }

  const activeToken = overrideToken || token || "";

  const updateToken = useCallback((nextToken) => {
    setOverrideToken(
      typeof nextToken === "string" && nextToken.trim() ? nextToken : null
    );
  }, []);

  const apiFetch = useCallback(
    (input, init = {}) => {
      const requestHeaders = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined)
      );

      if (activeToken && !requestHeaders.has("Authorization")) {
        requestHeaders.set("Authorization", `Bearer ${activeToken}`);
      }

      return fetch(input, {
        ...init,
        headers: requestHeaders,
      });
    },
    [activeToken]
  );

  const value = useMemo(
    () => ({
      token: activeToken,
      apiFetch,
      updateToken,
    }),
    [activeToken, apiFetch, updateToken]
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
      updateToken: () => {},
    };
  }
  return context;
}
