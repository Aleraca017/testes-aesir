"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

const ThemeContext = createContext({
  theme: "dark",
  setTheme: () => null,
  toggleTheme: () => null,
});

export function ThemeProvider({ children, defaultTheme = "dark" }) {
  const [theme, setThemeState] = useState(defaultTheme);

  const applyTheme = (nextTheme) => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(nextTheme);

    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.content = nextTheme;
    }
  };

  useEffect(() => {
    try {
      const saved = localStorage.getItem("color-scheme");
      const initial = saved === "light" || saved === "dark" ? saved : defaultTheme;
      setThemeState(initial);
      applyTheme(initial);
    } catch {
      applyTheme(defaultTheme);
    }

    const handleStorage = (e) => {
      if (e.key === "color-scheme") {
        const next = e.newValue === "light" ? "light" : "dark";
        setThemeState(next);
        applyTheme(next);
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [defaultTheme]);

  const setTheme = (newTheme) => {
    setThemeState(newTheme);
    applyTheme(newTheme);
    try {
      const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const systemScheme = systemDark ? "dark" : "light";
      if (newTheme === systemScheme && newTheme === defaultTheme) {
        localStorage.removeItem("color-scheme");
      } else {
        localStorage.setItem("color-scheme", newTheme);
      }
    } catch {
      // Fallback caso localStorage esteja bloqueado
    }
  };

  const toggleTheme = () => {
    setTheme(theme === "dark" ? "light" : "dark");
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);

