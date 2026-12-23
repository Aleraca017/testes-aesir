"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronsUpDown, Loader2, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * SearchableSelect / Combobox
 * Componente padrão do sistema para seleção com busca integrada,
 * suporte a temas (claro/escuro zinc & black), ícones, badges de cor e descrições.
 *
 * @param {Object} props
 * @param {string|null} props.value - Valor selecionado atualmente
 * @param {function} props.onValueChange - Callback disparado ao selecionar: (newValue) => void
 * @param {Array<{value: string, label: string, description?: string, color?: string, icon?: any, disabled?: boolean}>} props.options
 * @param {string} [props.placeholder="Selecione uma opção..."]
 * @param {string} [props.searchPlaceholder="Buscar opção..."]
 * @param {string} [props.emptyMessage="Nenhum resultado encontrado."]
 * @param {string} [props.clearOptionLabel] - Se definido, exibe uma opção no topo para limpar/resetar o valor
 * @param {string|null} [props.clearOptionValue=""] - Valor a enviar ao selecionar a opção de limpar (default: "")
 * @param {boolean} [props.allowClear=false] - Se true, exibe botão 'x' no botão disparador
 * @param {boolean} [props.disabled=false]
 * @param {any} [props.icon] - Ícone exibido à esquerda no disparador
 * @param {string} [props.className] - Classes adicionais para o trigger
 * @param {string} [props.popoverClassName] - Classes adicionais para o dropdown
 * @param {string} [props.id]
 */
export function SearchableSelect({
  value,
  onValueChange,
  options = [],
  placeholder = "Selecione uma opção...",
  searchPlaceholder = "Buscar opção...",
  emptyMessage = "Nenhum resultado encontrado.",
  clearOptionLabel,
  clearOptionValue = "",
  allowClear = false,
  disabled = false,
  loading = false,
  onOpenChange,
  icon: LeadingIcon,
  renderFooter,
  className,
  popoverClassName,
  id,
  name,
  triggerRef,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  "aria-labelledby": ariaLabelledBy,
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const listboxId = React.useId();
  const containerRef = React.useRef(null);
  const searchInputRef = React.useRef(null);

  // Normaliza lista de opções
  const normalizedOptions = React.useMemo(() => {
    return options.map((opt) => {
      if (typeof opt === "string") {
        return { value: opt, label: opt };
      }
      return opt;
    });
  }, [options]);

  // Opção atualmente selecionada
  const selectedOption = React.useMemo(() => {
    if (value === null || value === undefined || value === "") return null;
    return normalizedOptions.find((opt) => opt.value === value) || null;
  }, [normalizedOptions, value]);

  // Filtra opções pela busca digitada (insensível a acentos e caixa)
  const filteredOptions = React.useMemo(() => {
    const normalizeSearch = (str) =>
      String(str ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

    const term = normalizeSearch(search).trim();
    if (!term) return normalizedOptions;

    return normalizedOptions.filter((opt) => {
      const labelMatch = normalizeSearch(opt.label).includes(term);
      const descMatch = normalizeSearch(opt.description).includes(term);
      return labelMatch || descMatch;
    });
  }, [normalizedOptions, search]);

  // Foco automático no input ao abrir
  React.useEffect(() => {
    if (open) {
      const timer = setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [open]);

  // Fecha ao clicar fora
  React.useEffect(() => {
    if (!open) return;

    function handleClickOutside(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
        setSearch("");
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setOpen(false);
        setSearch("");
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleToggleOpen = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) setSearch("");
      onOpenChange?.(next);
      return next;
    });
  };

  const handleSelect = (val) => {
    if (onValueChange) {
      onValueChange(val);
    }
    setOpen(false);
    setSearch("");
  };

  const handleClear = (e) => {
    e.stopPropagation();
    if (onValueChange) {
      onValueChange(clearOptionValue);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Botão Disparador (Trigger) */}
      <button
        ref={triggerRef}
        id={id}
        name={name}
        type="button"
        role="combobox"
        disabled={disabled}
        onClick={handleToggleOpen}
        className={cn(
          "flex h-10 w-full items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-950 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-50 dark:focus-visible:ring-zinc-300 cursor-pointer",
          open && "ring-2 ring-zinc-950 dark:ring-zinc-300",
          className
        )}
        aria-expanded={open}
        aria-controls={listboxId}
        aria-haspopup="listbox"
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        aria-labelledby={ariaLabelledBy}
      >
        <div className="flex min-w-0 items-center gap-2.5 truncate">
          {LeadingIcon && (
            <LeadingIcon className="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500" />
          )}

          {selectedOption ? (
            <div className="flex items-center gap-2 truncate">
              {selectedOption.color && (
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white dark:ring-zinc-900"
                  style={{ backgroundColor: selectedOption.color }}
                />
              )}
              {selectedOption.icon && (
                <selectedOption.icon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
              )}
              <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                {selectedOption.label}
              </span>
            </div>
          ) : (
            <span className="truncate text-zinc-400 dark:text-zinc-500">
              {placeholder}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 text-zinc-400 dark:text-zinc-500">
          {allowClear && selectedOption && (
            <span
              role="button"
              tabIndex={0}
              onClick={handleClear}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  handleClear(e);
                }
              }}
              title="Limpar seleção"
              className="rounded p-0.5 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-300"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronsUpDown
            className={cn(
              "h-4 w-4 transition-transform duration-200",
              open && "text-zinc-700 dark:text-zinc-300"
            )}
          />
        </div>
      </button>

      {/* Dropdown Popover */}
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className={cn(
              "absolute left-0 top-full z-50 mt-1.5 flex w-full flex-col rounded-xl border border-zinc-200 bg-white/95 p-1.5 shadow-xl backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-950/95 dark:shadow-2xl",
              popoverClassName
            )}
          >
            {/* Input de Busca Integrada */}
            <div className="relative mb-1 flex shrink-0 items-center border-b border-zinc-100 px-2 pb-1.5 dark:border-zinc-800/80">
              <Search className="pointer-events-none h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent px-2 py-1.5 text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none dark:text-zinc-100 dark:placeholder:text-zinc-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-300"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            {/* Lista Rolável de Opções */}
            <div
              id={listboxId}
              role="listbox"
              className="min-h-0 flex-1 max-h-60 overflow-y-auto overscroll-contain space-y-0.5 pr-0.5 scrollbar-thin"
            >
              {/* Opção especial de Limpar / Reset (ex.: "Interno") */}
              {clearOptionLabel && (
                <button
                  type="button"
                  onClick={() => handleSelect(clearOptionValue)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer",
                    !selectedOption
                      ? "bg-zinc-100 font-semibold text-zinc-950 dark:bg-zinc-900 dark:text-zinc-50"
                      : "text-zinc-600 hover:bg-zinc-100/70 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900/60 dark:hover:text-zinc-200"
                  )}
                >
                  <div className="flex items-center gap-2">
                    <span className="italic">{clearOptionLabel}</span>
                  </div>
                  {!selectedOption && (
                    <Check className="h-3.5 w-3.5 shrink-0 text-zinc-900 dark:text-zinc-50" />
                  )}
                </button>
              )}

              {loading ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-zinc-500 dark:text-zinc-400">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Carregando opções...</span>
                </div>
              ) : filteredOptions.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  {emptyMessage}
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const isSelected = value === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={opt.disabled}
                      onClick={() => !opt.disabled && handleSelect(opt.value)}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-40",
                        isSelected
                          ? "bg-zinc-100 font-semibold text-zinc-950 dark:bg-zinc-900 dark:text-zinc-50 shadow-2xs"
                          : "text-zinc-700 hover:bg-zinc-100/70 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-900/60 dark:hover:text-zinc-100"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5 truncate">
                        {opt.color && (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-white dark:ring-zinc-900"
                            style={{ backgroundColor: opt.color }}
                          />
                        )}
                        {opt.icon && (
                          <opt.icon className="h-3.5 w-3.5 shrink-0 text-zinc-400 dark:text-zinc-500" />
                        )}
                        <div className="truncate">
                          <p className="truncate font-medium">{opt.label}</p>
                          {opt.description && (
                            <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                              {opt.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-zinc-900 dark:text-zinc-50" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
            {renderFooter && (
              <div className="border-t border-zinc-200/80 p-1.5 dark:border-zinc-800/80">
                {renderFooter({
                  search,
                  filteredCount: filteredOptions.length,
                  close: () => {
                    setOpen(false);
                    setSearch("");
                  },
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export { SearchableSelect as Combobox };
