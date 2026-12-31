"use client";

import { useCallback, useSyncExternalStore } from "react";

const getServerSnapshot = () => false;

/** Acompanha uma media query. No servidor e durante a hidratação devolve `false`. */
export function useMediaQuery(query) {
  const subscribe = useCallback(
    (callback) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", callback);
      return () => media.removeEventListener("change", callback);
    },
    [query]
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    getServerSnapshot
  );
}
