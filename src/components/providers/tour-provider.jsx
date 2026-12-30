"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname } from "next/navigation";
import { launchAesirTour } from "@/lib/tour-engine";
import { getPageTourConfig } from "@/constants/page-tours";

const TourContext = createContext(null);

export function TourProvider({ children }) {
  const pathname = usePathname();
  const driverRef = useRef(null);
  const customHandlerRef = useRef(null);
  const [isDefaultTourActive, setIsDefaultTourActive] = useState(false);
  const [isCustomTourActive, setIsCustomTourActive] = useState(false);

  const destroyDefaultTour = useCallback(() => {
    if (driverRef.current) {
      try {
        driverRef.current.destroy();
      } catch {
        // ignora erro no cleanup
      }
      driverRef.current = null;
    }
    setIsDefaultTourActive(false);
  }, []);

  const destroyTour = useCallback(() => {
    destroyDefaultTour();
    if (customHandlerRef.current?.destroyTour) {
      try {
        customHandlerRef.current.destroyTour();
      } catch {
        // ignora erro no cleanup
      }
    }
  }, [destroyDefaultTour]);

  // Encerra qualquer tour aberto ao trocar de rota
  useEffect(() => {
    return () => {
      if (driverRef.current) {
        try {
          driverRef.current.destroy();
        } catch {
          // ignora cleanup
        }
        driverRef.current = null;
      }
    };
  }, [pathname]);

  const registerCustomTour = useCallback((handler) => {
    customHandlerRef.current = handler;
    return () => {
      if (customHandlerRef.current === handler) {
        customHandlerRef.current = null;
        setIsCustomTourActive(false);
      }
    };
  }, []);

  const syncCustomTourActive = useCallback((active) => {
    setIsCustomTourActive(Boolean(active));
  }, []);

  const startTour = useCallback(() => {
    // Se a página registrou um tour interativo próprio (ex.: Comercial com troca automática de abas), usa-o
    if (customHandlerRef.current?.startTour) {
      destroyDefaultTour();
      customHandlerRef.current.startTour();
      return;
    }

    destroyDefaultTour();

    const config = getPageTourConfig(pathname);
    const instance = launchAesirTour({
      steps: config.steps,
      fallback: config.fallback,
      onDestroyed: () => {
        if (driverRef.current === instance) {
          driverRef.current = null;
        }
        setIsDefaultTourActive(false);
      },
    });

    if (instance) {
      driverRef.current = instance;
      setIsDefaultTourActive(true);
    }
  }, [pathname, destroyDefaultTour]);

  const isTourActive = isDefaultTourActive || isCustomTourActive;

  const value = useMemo(
    () => ({
      startTour,
      destroyTour,
      isTourActive,
      registerCustomTour,
      syncCustomTourActive,
    }),
    [
      startTour,
      destroyTour,
      isTourActive,
      registerCustomTour,
      syncCustomTourActive,
    ]
  );

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

export function usePageTour() {
  const ctx = useContext(TourContext);
  if (!ctx) {
    return {
      startTour: () => {},
      destroyTour: () => {},
      isTourActive: false,
      registerCustomTour: () => () => {},
      syncCustomTourActive: () => {},
    };
  }
  return ctx;
}

/**
 * Permite que páginas com fluxos interativos próprios (como troca automática de abas)
 * conectem seu tour diretamente ao botão fixo da sidebar.
 */
export function useRegisterPageTour({ startTour, destroyTour, isTourActive }) {
  const { registerCustomTour, syncCustomTourActive } = usePageTour();
  const startRef = useRef(startTour);
  const destroyRef = useRef(destroyTour);

  useEffect(() => {
    startRef.current = startTour;
  }, [startTour]);

  useEffect(() => {
    destroyRef.current = destroyTour;
  }, [destroyTour]);

  useEffect(() => {
    const handler = {
      startTour: () => startRef.current?.(),
      destroyTour: () => destroyRef.current?.(),
    };
    return registerCustomTour(handler);
  }, [registerCustomTour]);

  useEffect(() => {
    syncCustomTourActive(Boolean(isTourActive));
  }, [isTourActive, syncCustomTourActive]);
}
