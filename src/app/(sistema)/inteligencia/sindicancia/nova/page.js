"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  Car,
  CheckCircle2,
  ClipboardList,
  Copy,
  FilePlus,
  FileText,
  Hash,
  Layers,
  Loader2,
  Mail,
  MapPin,
  PencilLine,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Tag,
  Truck,
  User,
  UserPlus,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { PeriodCalendar } from "@/components/ui/period-calendar";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { cn } from "@/lib/utils";
import { useApiAuth } from "@/components/providers/api-auth-provider";
import {
  MAX_DESCRIPTION_LENGTH,
  MIN_DESCRIPTION_LENGTH,
  buildReferenciaExterna,
  formatIsoDateBr,
  getTodayBrtIsoDate,
  isValidIsoDate,
  normalizePlaca,
  sanitizePlacaInput,
  validateEmailAddress,
  validatePlaca,
} from "@/lib/sindicancia-nova";

const API_NOVA = "/api/inteligencia/sindicancia/nova";
const API_APOIO = "/api/inteligencia/sindicancia/nova/apoio";
const API_SOLICITANTES = "/api/inteligencia/sindicancia/nova/solicitantes";

const INITIAL_FORM = {
  cliId: "",
  itpId: "",
  vetId: "",
  iqmId: "",
  estId: "",
  locNu: "",
  inqPlate: "",
  inqDateFacts: "",
  inqName: "",
  brandCode: "",
  inqBrand: "",
  inqModel: "",
  inqDescription: "",
  solicitanteId: "",
};

const FIELD_ORDER = [
  "cliId",
  "solicitanteId",
  "itpId",
  "iqmId",
  "inqDateFacts",
  "vetId",
  "inqPlate",
  "inqBrand",
  "inqModel",
  "estId",
  "locNu",
  "inqName",
  "inqDescription",
];

function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <p
      id={id}
      className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400"
    >
      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}

function RequiredMark() {
  return (
    <span aria-hidden="true" className="ml-0.5 text-red-600 dark:text-red-400">
      *
    </span>
  );
}

export default function NovaSindicanciaPage() {
  const { apiFetch } = useApiAuth();

  // Estado principal do formulário
  const [form, setForm] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [dirtyFields, setDirtyFields] = useState({});
  const [submitting, setSubmitting] = useState(false);

  // Modo manual opcional para Marca/Modelo caso não conste na base externa
  const [manualBrand, setManualBrand] = useState(false);
  const [manualModel, setManualModel] = useState(false);

  // Dados de apoio SCI2 (base)
  const [loadingBase, setLoadingBase] = useState(true);
  const [baseError, setBaseError] = useState("");
  const [partialErrors, setPartialErrors] = useState({});
  const [clientes, setClientes] = useState([]);
  const [tiposEvento, setTiposEvento] = useState([]);
  const [tiposVeiculo, setTiposVeiculo] = useState([]);
  const [modalidades, setModalidades] = useState([]);
  const [estados, setEstados] = useState([]);

  // Cidades por UF (/ceplocalidade/dropdown/:ufeSg) sob demanda
  const [cidades, setCidades] = useState([]);
  const [loadingCidades, setLoadingCidades] = useState(false);
  const [cidadesError, setCidadesError] = useState("");
  const cidadesCacheRef = useRef(new Map());

  // Marcas e modelos (BUSCA_MARCAS_URL) sob demanda
  const [marcas, setMarcas] = useState([]);
  const [loadingMarcas, setLoadingMarcas] = useState(false);
  const [marcasLoaded, setMarcasLoaded] = useState(false);
  const [marcasError, setMarcasError] = useState("");

  const [modelos, setModelos] = useState([]);
  const [loadingModelos, setLoadingModelos] = useState(false);
  const [modelosError, setModelosError] = useState("");
  const modelosCacheRef = useRef(new Map());

  // Solicitantes por cliente (sob demanda ao selecionar cliente)
  const [solicitantes, setSolicitantes] = useState([]);
  const [loadingSolicitantes, setLoadingSolicitantes] = useState(false);
  const [solicitantesError, setSolicitantesError] = useState("");
  const solicitantesCacheRef = useRef(new Map());

  // Popover do calendário personalizado para Data dos Fatos
  const [dateCalendarOpen, setDateCalendarOpen] = useState(false);
  const datePickerContainerRef = useRef(null);

  // Modal nativo <dialog> para cadastro de novo solicitante
  const solicitanteDialogRef = useRef(null);
  const solicitanteNomeInputRef = useRef(null);
  const [solModalOpen, setSolModalOpen] = useState(false);
  const [solDraftNome, setSolDraftNome] = useState("");
  const [solDraftEmail, setSolDraftEmail] = useState("");
  const [solDraftErrors, setSolDraftErrors] = useState({});
  const [savingSolicitante, setSavingSolicitante] = useState(false);

  // Resultado da criação e avisos de acessibilidade
  const [createdResult, setCreatedResult] = useState(null);
  const [partialSaveWarning, setPartialSaveWarning] = useState(null);
  const [liveStatus, setLiveStatus] = useState("");

  // Refs para focar o primeiro campo inválido no submit
  const fieldRefs = useRef({});
  const registerFieldRef = useCallback((name) => {
    return (node) => {
      if (node) {
        fieldRefs.current[name] = node;
      } else {
        delete fieldRefs.current[name];
      }
    };
  }, []);

  // Data de abertura em Brasília (YYYY-MM-DD) para prévia da referência externa
  const todayBrtIso = useMemo(() => getTodayBrtIsoDate(), []);

  const applyBaseApoioResponse = useCallback((data) => {
    setClientes(Array.isArray(data?.clientes) ? data.clientes : []);
    setTiposEvento(Array.isArray(data?.tiposEvento) ? data.tiposEvento : []);
    setTiposVeiculo(Array.isArray(data?.tiposVeiculo) ? data.tiposVeiculo : []);
    setModalidades(Array.isArray(data?.modalidades) ? data.modalidades : []);
    setEstados(Array.isArray(data?.estados) ? data.estados : []);

    const errs =
      data?.erros && typeof data.erros === "object" ? data.erros : {};
    setPartialErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast.warning("Alguns dados de apoio não puderam ser carregados.", {
        description: "Use o botão Atualizar apoio SCI2 para tentar novamente.",
      });
    }
  }, []);

  // Recarga manual disparada por clique de botão
  const loadBaseApoio = useCallback(
    async ({ refresh = false } = {}) => {
      setLoadingBase(true);
      setBaseError("");
      setPartialErrors({});

      try {
        const qs = refresh ? "?scope=base&refresh=1" : "?scope=base";
        const res = await apiFetch(`${API_APOIO}${qs}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);

        if (!res.ok) {
          throw new Error(
            data?.error ||
              "Não foi possível carregar os dados de apoio da API SCI2."
          );
        }

        applyBaseApoioResponse(data);
      } catch (err) {
        const msg =
          err?.message || "Erro ao consultar os dados de apoio da API SCI2.";
        setBaseError(msg);
        toast.error("Falha ao carregar dados de apoio", { description: msg });
      } finally {
        setLoadingBase(false);
      }
    },
    [apiFetch, applyBaseApoioResponse]
  );

  // Carga inicial dos dados de apoio base (sem setState síncrono no corpo do effect)
  useEffect(() => {
    let cancelled = false;

    async function fetchInitialBase() {
      try {
        const res = await apiFetch(`${API_APOIO}?scope=base`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (cancelled) return;

        if (!res.ok) {
          throw new Error(
            data?.error ||
              "Não foi possível carregar os dados de apoio da API SCI2."
          );
        }

        setBaseError("");
        applyBaseApoioResponse(data);
      } catch (err) {
        if (cancelled) return;
        const msg =
          err?.message || "Erro ao consultar os dados de apoio da API SCI2.";
        setBaseError(msg);
        toast.error("Falha ao carregar dados de apoio", { description: msg });
      } finally {
        if (!cancelled) setLoadingBase(false);
      }
    }

    fetchInitialBase();
    return () => {
      cancelled = true;
    };
  }, [apiFetch, applyBaseApoioResponse]);

  // Carrega cidades do SCI2 sob demanda ao escolher o estado (usa uf -> :ufeSg)
  const loadCidadesPorUf = useCallback(
    async (uf, { force = false } = {}) => {
      if (!uf) {
        setCidades([]);
        setCidadesError("");
        return;
      }

      if (!force && cidadesCacheRef.current.has(uf)) {
        setCidades(cidadesCacheRef.current.get(uf));
        setCidadesError("");
        return;
      }

      setLoadingCidades(true);
      setCidadesError("");
      try {
        const params = new URLSearchParams({ scope: "cidades", uf });
        if (force) params.set("refresh", "1");
        const res = await apiFetch(`${API_APOIO}?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);

        if (!res.ok) {
          throw new Error(
            data?.error || "Não foi possível carregar as cidades desta UF."
          );
        }

        const list = Array.isArray(data?.cidades) ? data.cidades : [];
        cidadesCacheRef.current.set(uf, list);
        setCidades(list);
      } catch (err) {
        const msg = err?.message || "Erro ao buscar cidades no SCI2.";
        setCidades([]);
        setCidadesError(msg);
        toast.error("Erro ao carregar cidades", { description: msg });
      } finally {
        setLoadingCidades(false);
      }
    },
    [apiFetch]
  );

  // Carrega marcas sob demanda ao abrir o select de marca
  const loadMarcas = useCallback(
    async ({ force = false } = {}) => {
      if (!force && (marcasLoaded || loadingMarcas)) return;
      setLoadingMarcas(true);
      setMarcasError("");
      try {
        const qs = force ? "?scope=marcas&refresh=1" : "?scope=marcas";
        const res = await apiFetch(`${API_APOIO}${qs}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(
            data?.error || "Não foi possível consultar as marcas de veículos."
          );
        }
        const list = Array.isArray(data?.marcas) ? data.marcas : [];
        setMarcas(list);
        setMarcasLoaded(true);
      } catch (err) {
        const msg = err?.message || "Erro ao consultar marcas.";
        setMarcasError(msg);
        toast.error("Falha ao buscar marcas", { description: msg });
      } finally {
        setLoadingMarcas(false);
      }
    },
    [apiFetch, loadingMarcas, marcasLoaded]
  );

  // Carrega modelos sob demanda ao selecionar uma marca (usa code -> BUSCA_MARCAS_URL/$code/models)
  const loadModelosPorMarca = useCallback(
    async (marcaCode, { force = false } = {}) => {
      if (!marcaCode) {
        setModelos([]);
        setModelosError("");
        return;
      }

      if (!force && modelosCacheRef.current.has(marcaCode)) {
        setModelos(modelosCacheRef.current.get(marcaCode));
        setModelosError("");
        return;
      }

      setLoadingModelos(true);
      setModelosError("");
      try {
        const params = new URLSearchParams({ scope: "modelos", marcaCode });
        if (force) params.set("refresh", "1");
        const res = await apiFetch(`${API_APOIO}?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(
            data?.error || "Não foi possível consultar os modelos desta marca."
          );
        }

        const rawList = Array.isArray(data?.modelos) ? data.modelos : [];
        // Deduplica por nome para evitar chaves duplicadas no select
        const seenNames = new Set();
        const deduped = [];
        for (const item of rawList) {
          const key = item.name.toLocaleLowerCase("pt-BR");
          if (seenNames.has(key)) continue;
          seenNames.add(key);
          deduped.push(item);
        }
        modelosCacheRef.current.set(marcaCode, deduped);
        setModelos(deduped);
      } catch (err) {
        const msg = err?.message || "Erro ao buscar modelos.";
        setModelos([]);
        setModelosError(msg);
        toast.error("Falha ao buscar modelos", { description: msg });
      } finally {
        setLoadingModelos(false);
      }
    },
    [apiFetch]
  );

  // Carrega solicitantes sob demanda ao escolher o cliente
  const loadSolicitantesPorCliente = useCallback(
    async (cliId, { force = false } = {}) => {
      const key = String(cliId || "");
      if (!key) {
        setSolicitantes([]);
        setSolicitantesError("");
        return;
      }

      if (!force && solicitantesCacheRef.current.has(key)) {
        setSolicitantes(solicitantesCacheRef.current.get(key));
        setSolicitantesError("");
        return;
      }

      setLoadingSolicitantes(true);
      setSolicitantesError("");
      try {
        const params = new URLSearchParams({ cliId: key });
        const res = await apiFetch(`${API_SOLICITANTES}?${params.toString()}`, {
          method: "GET",
          cache: "no-store",
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(
            data?.error || "Não foi possível carregar os solicitantes."
          );
        }
        const list = Array.isArray(data?.solicitantes) ? data.solicitantes : [];
        solicitantesCacheRef.current.set(key, list);
        setSolicitantes(list);
      } catch (err) {
        const msg = err?.message || "Erro ao consultar solicitantes.";
        setSolicitantes([]);
        setSolicitantesError(msg);
        toast.error("Falha ao buscar solicitantes", { description: msg });
      } finally {
        setLoadingSolicitantes(false);
      }
    },
    [apiFetch]
  );

  // Fecha o calendário personalizado ao clicar fora ou pressionar Escape
  useEffect(() => {
    if (!dateCalendarOpen) return;

    function handleClickOutside(event) {
      if (
        datePickerContainerRef.current &&
        !datePickerContainerRef.current.contains(event.target)
      ) {
        setDateCalendarOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setDateCalendarOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [dateCalendarOpen]);

  // Sincroniza abertura/fechamento do <dialog> nativo de novo solicitante + fallback de light-dismiss
  useEffect(() => {
    const dialog = solicitanteDialogRef.current;
    if (!dialog) return;

    if (solModalOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      const focusTimer = setTimeout(() => {
        solicitanteNomeInputRef.current?.focus();
      }, 30);
      return () => clearTimeout(focusTimer);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [solModalOpen]);

  useEffect(() => {
    const dialog = solicitanteDialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = "";
      setSolModalOpen(false);
    };

    // Fallback de light-dismiss caso o navegador ainda não suporte closedby="any"
    let pressedOutside = false;
    const isOutside = (e) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const handlePointerDown = (e) => {
      if ("closedBy" in HTMLDialogElement.prototype) return;
      pressedOutside = isOutside(e);
    };

    const handlePointerUp = (e) => {
      if ("closedBy" in HTMLDialogElement.prototype) return;
      if (pressedOutside && isOutside(e) && !savingSolicitante) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [savingSolicitante]);

  // Objetos selecionados atualmente
  const selectedCliente = useMemo(
    () => clientes.find((c) => String(c.value) === String(form.cliId)) || null,
    [clientes, form.cliId]
  );
  const selectedTipoEvento = useMemo(
    () =>
      tiposEvento.find((t) => String(t.value) === String(form.itpId)) || null,
    [tiposEvento, form.itpId]
  );
  const selectedTipoVeiculo = useMemo(
    () =>
      tiposVeiculo.find((v) => String(v.value) === String(form.vetId)) || null,
    [tiposVeiculo, form.vetId]
  );
  const selectedModalidade = useMemo(
    () =>
      modalidades.find((m) => String(m.value) === String(form.iqmId)) || null,
    [modalidades, form.iqmId]
  );
  const selectedEstado = useMemo(
    () => estados.find((e) => String(e.value) === String(form.estId)) || null,
    [estados, form.estId]
  );
  const selectedCidade = useMemo(
    () => cidades.find((c) => String(c.value) === String(form.locNu)) || null,
    [cidades, form.locNu]
  );
  const selectedSolicitante = useMemo(
    () => solicitantes.find((s) => s.id === form.solicitanteId) || null,
    [solicitantes, form.solicitanteId]
  );

  // Opções prontas para SearchableSelect (todos exibem label e trabalham com value)
  const clienteOptions = useMemo(
    () =>
      clientes.map((c) => ({
        value: String(c.value),
        label: c.label,
        description: `SCI2 #${c.value}`,
        color: c.corSistema,
      })),
    [clientes]
  );
  const tipoEventoOptions = useMemo(
    () =>
      tiposEvento.map((t) => ({
        value: String(t.value),
        label: t.label,
      })),
    [tiposEvento]
  );
  const tipoVeiculoOptions = useMemo(
    () =>
      tiposVeiculo.map((v) => ({
        value: String(v.value),
        label: v.label,
      })),
    [tiposVeiculo]
  );
  const modalidadeOptions = useMemo(
    () =>
      modalidades.map((m) => ({
        value: String(m.value),
        label: m.label,
      })),
    [modalidades]
  );
  const estadoOptions = useMemo(
    () =>
      estados.map((e) => ({
        value: String(e.value),
        label: e.label,
        description: e.uf,
      })),
    [estados]
  );
  const cidadeOptions = useMemo(
    () =>
      cidades.map((c) => ({
        value: String(c.value),
        label: c.label,
      })),
    [cidades]
  );
  const marcaOptions = useMemo(
    () =>
      marcas.map((m) => ({
        value: m.code,
        label: m.name,
      })),
    [marcas]
  );
  const modeloOptions = useMemo(
    () =>
      modelos.map((m) => ({
        value: m.name,
        label: m.name,
      })),
    [modelos]
  );
  const solicitanteOptions = useMemo(
    () =>
      solicitantes.map((s) => ({
        value: s.id,
        label: s.nome,
        description: s.email,
      })),
    [solicitantes]
  );

  // Validação da placa e geração ao vivo da referência externa
  const placaInfo = useMemo(() => validatePlaca(form.inqPlate), [form.inqPlate]);
  const referenciaExternaPreview = useMemo(() => {
    const norm = normalizePlaca(form.inqPlate);
    return buildReferenciaExterna(todayBrtIso, norm || "PLACA");
  }, [todayBrtIso, form.inqPlate]);

  // Validador por campo (reutilizado no blur e no submit)
  const validateSingleField = useCallback(
    (fieldName, state) => {
      switch (fieldName) {
        case "cliId":
          return state.cliId ? "" : "Selecione o cliente.";
        case "solicitanteId":
          if (!state.cliId) return "Selecione primeiro um cliente.";
          return state.solicitanteId
            ? ""
            : "Selecione ou cadastre um solicitante para este cliente.";
        case "itpId":
          return state.itpId ? "" : "Selecione o tipo de evento.";
        case "iqmId":
          return state.iqmId ? "" : "Selecione a modalidade.";
        case "inqDateFacts":
          if (!state.inqDateFacts) return "Informe a data dos fatos.";
          return isValidIsoDate(state.inqDateFacts)
            ? ""
            : "Informe uma data válida no formato AAAA-MM-DD.";
        case "vetId":
          return state.vetId ? "" : "Selecione o tipo de veículo.";
        case "inqPlate": {
          const check = validatePlaca(state.inqPlate);
          return check.ok ? "" : check.error;
        }
        case "inqBrand":
          return state.inqBrand.trim()
            ? ""
            : "Selecione ou informe a marca do veículo.";
        case "inqModel":
          return state.inqModel.trim()
            ? ""
            : "Selecione ou informe o modelo do veículo.";
        case "estId":
          return state.estId ? "" : "Selecione o estado.";
        case "locNu":
          if (!state.estId) return "Selecione primeiro o estado.";
          return state.locNu ? "" : "Selecione a cidade.";
        case "inqName":
          return state.inqName.trim().length >= 2
            ? ""
            : "Informe o nome do associado (mínimo 2 caracteres).";
        case "inqDescription": {
          const trimmed = state.inqDescription.trim();
          if (!trimmed) return "Informe a descrição da sindicância.";
          if (trimmed.length < MIN_DESCRIPTION_LENGTH) {
            return `A descrição deve ter pelo menos ${MIN_DESCRIPTION_LENGTH} caracteres.`;
          }
          if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
            return `A descrição pode ter no máximo ${MAX_DESCRIPTION_LENGTH} caracteres.`;
          }
          return "";
        }
        default:
          return "";
      }
    },
    []
  );

  // Atualiza campo, marca como editado e limpa erro assim que o valor se torna válido
  const updateField = useCallback(
    (name, value, extraPatch = null) => {
      setDirtyFields((prev) => (prev[name] ? prev : { ...prev, [name]: true }));
      setForm((prev) => {
        const next = { ...prev, [name]: value, ...(extraPatch || {}) };
        setErrors((prevErrors) => {
          if (!prevErrors[name]) return prevErrors;
          const msg = validateSingleField(name, next);
          if (msg === prevErrors[name]) return prevErrors;
          const copy = { ...prevErrors };
          if (msg) copy[name] = msg;
          else delete copy[name];
          return copy;
        });
        return next;
      });
    },
    [validateSingleField]
  );

  // Valida no blur apenas se o usuário já editou o campo (evita erros prematuros ao navegar com Tab)
  const handleFieldBlur = useCallback(
    (name) => {
      if (!dirtyFields[name] && !errors[name]) return;
      const msg = validateSingleField(name, form);
      setErrors((prev) => {
        if (!msg) {
          if (!prev[name]) return prev;
          const copy = { ...prev };
          delete copy[name];
          return copy;
        }
        return { ...prev, [name]: msg };
      });
    },
    [dirtyFields, errors, form, validateSingleField]
  );

  // Handlers de campos encadeados
  const handleClienteChange = useCallback(
    (newCliId) => {
      setDirtyFields((prev) => ({ ...prev, cliId: true }));
      setForm((prev) => ({
        ...prev,
        cliId: newCliId || "",
        solicitanteId: "",
      }));
      setErrors((prev) => {
        const copy = { ...prev };
        if (newCliId) delete copy.cliId;
        delete copy.solicitanteId;
        return copy;
      });
      if (newCliId) {
        loadSolicitantesPorCliente(newCliId);
      } else {
        setSolicitantes([]);
        setSolicitantesError("");
      }
    },
    [loadSolicitantesPorCliente]
  );

  const handleEstadoChange = useCallback(
    (newEstId) => {
      setDirtyFields((prev) => ({ ...prev, estId: true }));
      const estadoObj = estados.find((e) => String(e.value) === String(newEstId));
      setForm((prev) => ({
        ...prev,
        estId: newEstId || "",
        locNu: "",
      }));
      setErrors((prev) => {
        const copy = { ...prev };
        if (newEstId) delete copy.estId;
        delete copy.locNu;
        return copy;
      });

      if (estadoObj?.uf) {
        loadCidadesPorUf(estadoObj.uf);
      } else {
        setCidades([]);
        setCidadesError("");
      }
    },
    [estados, loadCidadesPorUf]
  );

  const handleMarcaSelectChange = useCallback(
    (newCode) => {
      setDirtyFields((prev) => ({ ...prev, inqBrand: true }));
      const marcaObj = marcas.find((m) => m.code === newCode);
      setManualModel(false);
      setForm((prev) => ({
        ...prev,
        brandCode: newCode || "",
        inqBrand: marcaObj?.name || "",
        inqModel: "",
      }));
      setErrors((prev) => {
        const copy = { ...prev };
        if (marcaObj?.name) delete copy.inqBrand;
        delete copy.inqModel;
        return copy;
      });

      if (newCode) {
        loadModelosPorMarca(newCode);
      } else {
        setModelos([]);
        setModelosError("");
      }
    },
    [loadModelosPorMarca, marcas]
  );

  const handleToggleManualBrand = useCallback((enableManual) => {
    setManualBrand(enableManual);
    setManualModel(enableManual);
    setForm((prev) => ({
      ...prev,
      brandCode: "",
      inqBrand: "",
      inqModel: "",
    }));
    setModelos([]);
    setModelosError("");
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy.inqBrand;
      delete copy.inqModel;
      return copy;
    });
  }, []);

  // Abertura do modal de novo solicitante (pré-preenche termo buscado no dropdown quando aplicável)
  const openNovoSolicitanteModal = useCallback(
    (prefillTerm = "") => {
      if (!form.cliId) {
        toast.warning("Selecione um cliente primeiro", {
          description:
            "Os solicitantes são vinculados individualmente a cada cliente.",
        });
        return;
      }
      const cleanTerm = typeof prefillTerm === "string" ? prefillTerm.trim() : "";
      if (cleanTerm.includes("@")) {
        setSolDraftNome("");
        setSolDraftEmail(cleanTerm.toLowerCase());
      } else {
        setSolDraftNome(cleanTerm);
        setSolDraftEmail("");
      }
      setSolDraftErrors({});
      setSolModalOpen(true);
    },
    [form.cliId]
  );

  const handleCloseSolicitanteModal = useCallback(() => {
    if (savingSolicitante) return;
    setSolModalOpen(false);
  }, [savingSolicitante]);

  const handleSaveNovoSolicitante = async (e) => {
    e.preventDefault();
    if (!form.cliId || savingSolicitante) return;

    const nomeTrim = solDraftNome.trim().replace(/\s+/g, " ");
    const emailCheck = validateEmailAddress(solDraftEmail);
    const nextErrors = {};

    if (nomeTrim.length < 2) {
      nextErrors.nome = "Informe o nome do solicitante (mínimo 2 caracteres).";
    }
    if (!emailCheck.ok) {
      nextErrors.email = emailCheck.error;
    }

    if (Object.keys(nextErrors).length > 0) {
      setSolDraftErrors(nextErrors);
      return;
    }

    setSavingSolicitante(true);
    setSolDraftErrors({});

    try {
      const res = await apiFetch(API_SOLICITANTES, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cliId: Number(form.cliId),
          clienteNome: selectedCliente?.label || "",
          nome: nomeTrim,
          email: emailCheck.value,
        }),
      });
      const data = await res.json().catch(() => null);

      if (res.status === 409 && data?.solicitante) {
        // Já existia com esse e-mail: seleciona automaticamente para agilizar o fluxo
        const existing = data.solicitante;
        setSolicitantes((prev) => {
          const exists = prev.some((s) => s.id === existing.id);
          const nextList = exists ? prev : [...prev, existing];
          solicitantesCacheRef.current.set(String(form.cliId), nextList);
          return nextList;
        });
        updateField("solicitanteId", existing.id);
        setSolModalOpen(false);
        toast.info("Solicitante já cadastrado", {
          description: `${existing.nome} (${existing.email}) foi selecionado automaticamente.`,
        });
        return;
      }

      if (!res.ok) {
        throw new Error(
          data?.error || "Não foi possível cadastrar o solicitante."
        );
      }

      const nextList = Array.isArray(data?.solicitantes)
        ? data.solicitantes
        : [...solicitantes, data.solicitante].filter(Boolean);

      solicitantesCacheRef.current.set(String(form.cliId), nextList);
      setSolicitantes(nextList);

      if (data?.solicitante?.id) {
        updateField("solicitanteId", data.solicitante.id);
      }

      setSolModalOpen(false);
      setLiveStatus(`Solicitante ${nomeTrim} cadastrado e selecionado.`);
      toast.success("Solicitante cadastrado!", {
        description: `${nomeTrim} (${emailCheck.value}) vinculado a ${
          selectedCliente?.label || "este cliente"
        }.`,
      });
    } catch (err) {
      const msg = err?.message || "Erro ao salvar o solicitante.";
      toast.error("Erro ao cadastrar solicitante", { description: msg });
      setSolDraftErrors({ form: msg });
    } finally {
      setSavingSolicitante(false);
    }
  };

  // Progresso de preenchimento do formulário (para barra lateral de resumo)
  const completionStats = useMemo(() => {
    const checks = [
      Boolean(form.cliId),
      Boolean(selectedSolicitante),
      Boolean(form.itpId),
      Boolean(form.iqmId),
      isValidIsoDate(form.inqDateFacts),
      Boolean(form.vetId),
      placaInfo.ok,
      Boolean(form.inqBrand.trim()),
      Boolean(form.inqModel.trim()),
      Boolean(form.estId),
      Boolean(form.locNu),
      form.inqName.trim().length >= 2,
      form.inqDescription.trim().length >= MIN_DESCRIPTION_LENGTH,
    ];
    const done = checks.filter(Boolean).length;
    return {
      done,
      total: checks.length,
      percent: Math.round((done / checks.length) * 100),
    };
  }, [form, placaInfo.ok, selectedSolicitante]);

  const handleResetForm = useCallback(() => {
    setForm(INITIAL_FORM);
    setErrors({});
    setDirtyFields({});
    setManualBrand(false);
    setManualModel(false);
    setCidades([]);
    setCidadesError("");
    setModelos([]);
    setModelosError("");
    setSolicitantes([]);
    setSolicitantesError("");
    setDateCalendarOpen(false);
    setPartialSaveWarning(null);
    setLiveStatus("Formulário limpo.");
  }, []);

  // Submissão da nova sindicância (SCI2 + banco AESIR)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const nextErrors = {};
    const nextDirty = {};

    for (const field of FIELD_ORDER) {
      nextDirty[field] = true;
      const errMsg = validateSingleField(field, form);
      if (errMsg) nextErrors[field] = errMsg;
    }

    if (!selectedSolicitante && !nextErrors.solicitanteId) {
      nextErrors.solicitanteId =
        "Selecione ou cadastre um solicitante válido para este cliente.";
    }

    setDirtyFields(nextDirty);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      const firstInvalid = FIELD_ORDER.find((f) => Boolean(nextErrors[f]));
      if (firstInvalid && fieldRefs.current[firstInvalid]) {
        fieldRefs.current[firstInvalid].focus();
        fieldRefs.current[firstInvalid].scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }
      setLiveStatus(
        `Existem ${Object.keys(nextErrors).length} campos com pendências no formulário.`
      );
      toast.warning("Revise os campos obrigatórios", {
        description: nextErrors[firstInvalid] || "Verifique os itens destacados.",
      });
      return;
    }

    setSubmitting(true);
    setCreatedResult(null);
    setPartialSaveWarning(null);
    setLiveStatus("Enviando sindicância para o SCI2 e salvando no sistema...");

    try {
      const payload = {
        cliId: Number(form.cliId),
        itpId: Number(form.itpId),
        vetId: Number(form.vetId),
        inqPlate: placaInfo.normalized,
        iqmId: Number(form.iqmId),
        estId: Number(form.estId),
        locNu: Number(form.locNu),
        inqDateFacts: form.inqDateFacts,
        inqName: form.inqName.trim(),
        inqBrand: form.inqBrand.trim(),
        inqModel: form.inqModel.trim(),
        inqDescription: form.inqDescription.trim(),
        solicitante: {
          nome: selectedSolicitante.nome,
          email: selectedSolicitante.email,
        },
        referenciaExterna: buildReferenciaExterna(
          todayBrtIso,
          placaInfo.normalized
        ),
        meta: {
          clienteNome: selectedCliente?.label || "",
          tipoEventoLabel: selectedTipoEvento?.label || "",
          tipoVeiculoLabel: selectedTipoVeiculo?.label || "",
          modalidadeLabel: selectedModalidade?.label || "",
          estadoLabel: selectedEstado?.label || "",
          estadoUf: selectedEstado?.uf || "",
          cidadeLabel: selectedCidade?.label || "",
        },
      };

      const res = await apiFetch(API_NOVA, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => null);

      if (!res.ok) {
        if (data?.code === "PARTIAL_SAVE" && data?.sci2Criada) {
          setPartialSaveWarning({
            message: data.error,
            sci2: data.sci2,
            referenciaExterna: data.referenciaExterna,
          });
          setLiveStatus(
            "Atenção: sindicância criada no SCI2, mas falhou ao gravar localmente."
          );
          toast.error("Sindicância criada no SCI2 com pendência local", {
            description: data.error,
          });
          return;
        }

        if (data?.field) {
          const mappedField =
            data.field === "solicitante" ? "solicitanteId" : data.field;
          setErrors((prev) => ({
            ...prev,
            [mappedField]: data.error || "Campo inválido.",
          }));
          if (fieldRefs.current[mappedField]) {
            fieldRefs.current[mappedField].focus();
          }
        }

        throw new Error(
          data?.error || "Não foi possível criar a sindicância."
        );
      }

      setCreatedResult(data);
      handleResetForm();
      setLiveStatus(
        `Sindicância ${
          data?.inqReportNumber ? `#${data.inqReportNumber}` : ""
        } criada com sucesso.`
      );
      toast.success("Sindicância aberta com sucesso!", {
        description: data?.inqReportNumber
          ? `Protocolo SCI2 #${data.inqReportNumber} sincronizado${
              data?.nomeAnalista ? ` e distribuído para ${data.nomeAnalista}` : ""
            }.`
          : data?.nomeAnalista
          ? `Registro criado no SCI2 e distribuído para ${data.nomeAnalista}.`
          : "Registro criado no SCI2 e salvo no AESIR.",
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      const msg = err?.message || "Erro inesperado ao abrir sindicância.";
      setLiveStatus(`Erro ao abrir sindicância: ${msg}`);
      toast.error("Não foi possível abrir a sindicância", {
        description: msg,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyText = async (text, label) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(String(text));
      toast.success(`${label} copiado!`);
    } catch {
      toast.error("Não foi possível copiar para a área de transferência.");
    }
  };

  const hasPartialBaseErrors = Object.keys(partialErrors).length > 0;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Região live acessível única para status assíncronos */}
      <div aria-live="polite" role="status" className="sr-only">
        {liveStatus}
      </div>

      {/* Cabeçalho */}
      <motion.div
        data-tour="sindicancia-nova-header"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex items-start gap-3">
          <div className="h-11 w-11 rounded-xl bg-red-600/10 dark:bg-red-500/15 border border-red-500/25 flex items-center justify-center shrink-0">
            <FilePlus className="h-5 w-5 text-red-600 dark:text-red-400" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              Nova Sindicância
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Abra uma sindicância integrada simultaneamente ao SCI2 e ao painel de tratativas do AESIR.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loadingBase || submitting}
            onClick={() => loadBaseApoio({ refresh: true })}
            className="border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-red-500/40 hover:text-red-600 dark:hover:text-red-400"
          >
            <RefreshCw
              className={cn("h-3.5 w-3.5", loadingBase && "animate-spin")}
            />
            Atualizar apoio SCI2
          </Button>

          <Link
            href="/inteligencia/sindicancia/tratar"
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-700 shadow-sm transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
          >
            <ClipboardList className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
            Tratar Sindicâncias
          </Link>
        </div>
      </motion.div>

      {/* Alerta de erro ao carregar dados de apoio base */}
      <AnimatePresence>
        {(baseError || hasPartialBaseErrors) && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="rounded-xl border border-red-500/30 bg-red-50/90 dark:bg-red-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold text-red-900 dark:text-red-200">
                  {baseError ||
                    "Algumas listas de apoio do SCI2 retornaram falha."}
                </p>
                {hasPartialBaseErrors && (
                  <p className="text-xs text-red-700/90 dark:text-red-300/80 mt-0.5">
                    Listas afetadas: {Object.keys(partialErrors).join(", ")}.
                  </p>
                )}
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => loadBaseApoio({ refresh: true })}
              className="bg-red-600 hover:bg-red-700 text-white shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Tentar novamente
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Alerta de criação parcial (criou no SCI2 mas falhou ao gravar no AESIR) */}
      <AnimatePresence>
        {partialSaveWarning && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            className="rounded-xl border border-amber-500/40 bg-amber-50/90 dark:bg-amber-950/30 p-5 space-y-3"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-semibold text-amber-950 dark:text-amber-200">
                  Sindicância criada no SCI2 — atenção antes de reenviar
                </h2>
                <p className="text-xs text-amber-900/90 dark:text-amber-300/90">
                  {partialSaveWarning.message}
                </p>
                {partialSaveWarning.sci2 && (
                  <div className="mt-2 flex flex-wrap gap-2 text-xs font-mono">
                    {partialSaveWarning.sci2.inqReportNumber !== null && (
                      <span className="rounded-md bg-amber-500/15 px-2 py-1 text-amber-950 dark:text-amber-200">
                        Nº SCI2: #{partialSaveWarning.sci2.inqReportNumber}
                      </span>
                    )}
                    {partialSaveWarning.sci2.inqId && (
                      <span className="rounded-md bg-amber-500/15 px-2 py-1 text-amber-950 dark:text-amber-200">
                        inqId: {partialSaveWarning.sci2.inqId}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pl-8">
              <Link
                href="/inteligencia/sindicancia/integracao"
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-amber-600 px-3 text-xs font-medium text-white hover:bg-amber-700"
              >
                Ir para Integração (SCI2)
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setPartialSaveWarning(null)}
                className="h-8 text-xs"
              >
                Dispensar aviso
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Banner de sucesso pós-abertura */}
      <AnimatePresence>
        {createdResult && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="rounded-xl border border-emerald-500/35 bg-emerald-50/80 dark:bg-emerald-950/25 p-5 shadow-sm"
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-semibold text-emerald-950 dark:text-emerald-100">
                      Sindicância aberta e sincronizada!
                    </h2>
                    {createdResult.inqReportNumber !== null &&
                      createdResult.inqReportNumber !== undefined && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white">
                          <Hash className="h-3 w-3" />
                          {createdResult.inqReportNumber}
                        </span>
                      )}
                  </div>

                  {createdResult.inqReportDescription && (
                    <p className="text-xs font-mono text-emerald-900 dark:text-emerald-200 break-all">
                      {createdResult.inqReportDescription}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-emerald-800/90 dark:text-emerald-300/90">
                    {createdResult.clienteNome && (
                      <span>
                        <strong>Cliente:</strong> {createdResult.clienteNome}
                      </span>
                    )}
                    {createdResult.placa && (
                      <span>
                        <strong>Placa:</strong> {createdResult.placa}
                      </span>
                    )}
                    {createdResult.nomeAnalista && (
                      <span>
                        <strong>Analista:</strong> {createdResult.nomeAnalista}
                      </span>
                    )}
                    {createdResult.referenciaExterna && (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            createdResult.referenciaExterna,
                            "Referência externa"
                          )
                        }
                        className="inline-flex items-center gap-1 font-mono underline decoration-emerald-500/40 underline-offset-2 hover:text-emerald-950 dark:hover:text-emerald-100 cursor-pointer"
                        title="Copiar referência externa"
                      >
                        {createdResult.referenciaExterna}
                        <Copy className="h-3 w-3" />
                      </button>
                    )}
                    {createdResult.inqId && (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(createdResult.inqId, "ID SCI2")
                        }
                        className="inline-flex items-center gap-1 font-mono text-[11px] opacity-80 hover:opacity-100 cursor-pointer"
                        title="Copiar inqId do SCI2"
                      >
                        ID: {createdResult.inqId}
                        <Copy className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href="/inteligencia/sindicancia/tratar"
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md bg-emerald-600 px-3.5 text-xs font-medium text-white shadow-sm transition-colors hover:bg-emerald-700"
                >
                  Abrir em Tratar
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCreatedResult(null)}
                  className="border-emerald-500/30 bg-white/80 dark:bg-zinc-950/60"
                >
                  Fechar resumo
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Formulário principal + Coluna lateral de resumo */}
      <form
        onSubmit={handleSubmit}
        noValidate
        aria-label="Formulário de abertura de sindicância"
        className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        {/* Coluna Esquerda: Campos organizados em seções semânticas */}
        <div className="lg:col-span-8 space-y-6">
          {/* Seção 1: Dados da Solicitação */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.04 }}
          >
            <Card
              data-tour="sindicancia-nova-solicitacao"
              className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm"
            >
              <fieldset className="border-0 p-0 m-0 min-w-0">
                <legend className="w-full px-6 pt-6 pb-4 border-b border-zinc-100 dark:border-zinc-800/80">
                  <span className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-600/10 text-red-600 dark:bg-red-500/15 dark:text-red-400">
                      <Building2 className="h-4 w-4" aria-hidden="true" />
                    </span>
                    Dados da Solicitação
                  </span>
                  <span className="mt-1 block text-xs font-normal text-zinc-500 dark:text-zinc-400 pl-9">
                    Identifique o cliente contratante, o solicitante responsável e o enquadramento do evento.
                  </span>
                </legend>

                <CardContent className="pt-5 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Cliente (cliId) */}
                    <div>
                      <Label htmlFor="campo-cliId" className="mb-1.5 block">
                        Cliente <RequiredMark />
                      </Label>
                      <SearchableSelect
                        id="campo-cliId"
                        name="cliId"
                        triggerRef={registerFieldRef("cliId")}
                        value={form.cliId}
                        onValueChange={handleClienteChange}
                        options={clienteOptions}
                        loading={loadingBase}
                        disabled={submitting}
                        icon={Building2}
                        placeholder={
                          loadingBase
                            ? "Carregando clientes..."
                            : "Selecione o cliente..."
                        }
                        searchPlaceholder="Buscar cliente pelo nome..."
                        emptyMessage="Nenhum cliente cadastrado com vínculo SCI2."
                        aria-invalid={errors.cliId ? "true" : "false"}
                        aria-describedby={
                          errors.cliId ? "erro-cliId" : undefined
                        }
                        className={cn(
                          "focus-visible:ring-red-500",
                          errors.cliId &&
                            "border-red-500 dark:border-red-500/80"
                        )}
                      />
                      <FieldError id="erro-cliId" message={errors.cliId} />
                    </div>

                    {/* Solicitante por cliente */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <Label htmlFor="campo-solicitanteId">
                          Solicitante <RequiredMark />
                        </Label>
                        {form.cliId && (
                          <button
                            type="button"
                            onClick={() => openNovoSolicitanteModal("")}
                            disabled={submitting}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Novo solicitante
                          </button>
                        )}
                      </div>
                      <SearchableSelect
                        id="campo-solicitanteId"
                        name="solicitanteId"
                        triggerRef={registerFieldRef("solicitanteId")}
                        value={form.solicitanteId}
                        onValueChange={(val) => updateField("solicitanteId", val)}
                        options={solicitanteOptions}
                        loading={loadingSolicitantes}
                        disabled={!form.cliId || submitting}
                        icon={User}
                        placeholder={
                          !form.cliId
                            ? "Selecione um cliente primeiro"
                            : loadingSolicitantes
                            ? "Carregando solicitantes..."
                            : solicitantes.length === 0
                            ? "Nenhum cadastrado — clique para cadastrar"
                            : "Buscar ou selecionar solicitante..."
                        }
                        searchPlaceholder="Buscar por nome ou e-mail..."
                        emptyMessage="Nenhum solicitante encontrado para este cliente."
                        aria-invalid={errors.solicitanteId ? "true" : "false"}
                        aria-describedby={
                          errors.solicitanteId
                            ? "erro-solicitanteId"
                            : undefined
                        }
                        className={cn(
                          "focus-visible:ring-red-500",
                          errors.solicitanteId &&
                            "border-red-500 dark:border-red-500/80"
                        )}
                        renderFooter={({ search, filteredCount, close }) => (
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              openNovoSolicitanteModal(search);
                            }}
                            className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-red-600/10 px-2.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-600/20 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25 cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            {search.trim() && filteredCount === 0
                              ? `Cadastrar "${search.trim()}"`
                              : "Cadastrar novo solicitante"}
                          </button>
                        )}
                      />
                      {solicitantesError && (
                        <p className="mt-1.5 text-xs text-amber-600 dark:text-amber-400">
                          {solicitantesError}
                        </p>
                      )}
                      <FieldError
                        id="erro-solicitanteId"
                        message={errors.solicitanteId}
                      />
                    </div>
                  </div>

                  {/* Preview discreto do solicitante selecionado */}
                  {selectedSolicitante && (
                    <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950/60 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <User className="h-3.5 w-3.5 text-red-600 dark:text-red-400 shrink-0" />
                        <span className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {selectedSolicitante.nome}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 min-w-0">
                        <Mail className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate font-mono text-[11px]">
                          {selectedSolicitante.email}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Tipo de Evento (itpId) */}
                    <div>
                      <Label htmlFor="campo-itpId" className="mb-1.5 block">
                        Tipo de Evento <RequiredMark />
                      </Label>
                      <SearchableSelect
                        id="campo-itpId"
                        name="itpId"
                        triggerRef={registerFieldRef("itpId")}
                        value={form.itpId}
                        onValueChange={(val) => updateField("itpId", val)}
                        options={tipoEventoOptions}
                        loading={loadingBase}
                        disabled={submitting}
                        icon={ShieldAlert}
                        placeholder="Selecione o evento..."
                        searchPlaceholder="Buscar tipo de evento..."
                        emptyMessage="Nenhum tipo encontrado."
                        aria-invalid={errors.itpId ? "true" : "false"}
                        aria-describedby={
                          errors.itpId ? "erro-itpId" : undefined
                        }
                        className={cn(
                          "focus-visible:ring-red-500",
                          errors.itpId &&
                            "border-red-500 dark:border-red-500/80"
                        )}
                      />
                      <FieldError id="erro-itpId" message={errors.itpId} />
                    </div>

                    {/* Modalidade (iqmId) */}
                    <div>
                      <Label htmlFor="campo-iqmId" className="mb-1.5 block">
                        Modalidade <RequiredMark />
                      </Label>
                      <SearchableSelect
                        id="campo-iqmId"
                        name="iqmId"
                        triggerRef={registerFieldRef("iqmId")}
                        value={form.iqmId}
                        onValueChange={(val) => updateField("iqmId", val)}
                        options={modalidadeOptions}
                        loading={loadingBase}
                        disabled={submitting}
                        icon={Briefcase}
                        placeholder="Selecione a modalidade..."
                        searchPlaceholder="Buscar modalidade..."
                        emptyMessage="Nenhuma modalidade encontrada."
                        aria-invalid={errors.iqmId ? "true" : "false"}
                        aria-describedby={
                          errors.iqmId ? "erro-iqmId" : undefined
                        }
                        className={cn(
                          "focus-visible:ring-red-500",
                          errors.iqmId &&
                            "border-red-500 dark:border-red-500/80"
                        )}
                      />
                      <FieldError id="erro-iqmId" message={errors.iqmId} />
                    </div>

                    {/* Data dos Fatos (inqDateFacts) com PeriodCalendar personalizado */}
                    <div ref={datePickerContainerRef} className="relative">
                      <Label
                        htmlFor="campo-inqDateFacts"
                        className="mb-1.5 block"
                      >
                        Data dos Fatos <RequiredMark />
                      </Label>
                      <div className="relative">
                        <button
                          ref={registerFieldRef("inqDateFacts")}
                          id="campo-inqDateFacts"
                          name="inqDateFacts"
                          type="button"
                          disabled={submitting}
                          onClick={() => setDateCalendarOpen((prev) => !prev)}
                          aria-expanded={dateCalendarOpen}
                          aria-haspopup="dialog"
                          aria-describedby={
                            errors.inqDateFacts ? "erro-inqDateFacts" : undefined
                          }
                          className={cn(
                            "flex h-10 w-full items-center justify-between gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-50 cursor-pointer",
                            form.inqDateFacts && !submitting && "pr-9",
                            dateCalendarOpen &&
                              "ring-2 ring-red-500 border-red-500/60",
                            errors.inqDateFacts &&
                              "border-red-500 dark:border-red-500/80"
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5 truncate">
                            <Calendar
                              className="h-4 w-4 shrink-0 text-zinc-400 dark:text-zinc-500"
                              aria-hidden="true"
                            />
                            {form.inqDateFacts ? (
                              <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                                {formatIsoDateBr(form.inqDateFacts)}
                              </span>
                            ) : (
                              <span className="truncate text-zinc-400 dark:text-zinc-500">
                                Selecione a data...
                              </span>
                            )}
                          </span>
                        </button>

                        {form.inqDateFacts && !submitting && (
                          <button
                            type="button"
                            title="Limpar data"
                            aria-label="Limpar data dos fatos"
                            onClick={() => updateField("inqDateFacts", "")}
                            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <AnimatePresence>
                        {dateCalendarOpen && (
                          <motion.div
                            initial={{ opacity: 0, y: -4, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: -4, scale: 0.97 }}
                            transition={{ duration: 0.14 }}
                            className="absolute right-0 top-full z-50 mt-1.5"
                          >
                            <PeriodCalendar
                              mode="single"
                              accent="red"
                              title="Data dos Fatos"
                              value={form.inqDateFacts}
                              onSelectDate={(dateKey) => {
                                updateField("inqDateFacts", dateKey);
                                setDateCalendarOpen(false);
                              }}
                              onClear={() => {
                                updateField("inqDateFacts", "");
                                setDateCalendarOpen(false);
                              }}
                              onClose={() => setDateCalendarOpen(false)}
                            />
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <FieldError
                        id="erro-inqDateFacts"
                        message={errors.inqDateFacts}
                      />
                    </div>
                  </div>
                </CardContent>
              </fieldset>
            </Card>
          </motion.div>

          {/* Seção 2: Veículo e Localização */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.08 }}
          >
            <Card
              data-tour="sindicancia-nova-veiculo"
              className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm"
            >
              <fieldset className="border-0 p-0 m-0 min-w-0">
                <legend className="w-full px-6 pt-6 pb-4 border-b border-zinc-100 dark:border-zinc-800/80">
                  <span className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-600/10 text-red-600 dark:bg-red-500/15 dark:text-red-400">
                      <Car className="h-4 w-4" aria-hidden="true" />
                    </span>
                    Veículo e Localização
                  </span>
                  <span className="mt-1 block text-xs font-normal text-zinc-500 dark:text-zinc-400 pl-9">
                    Informe os dados do veículo envolvido e o estado/cidade da ocorrência.
                  </span>
                </legend>

                <CardContent className="pt-5 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Tipo de Veículo (vetId) */}
                    <div>
                      <Label htmlFor="campo-vetId" className="mb-1.5 block">
                        Tipo de Veículo <RequiredMark />
                      </Label>
                      <SearchableSelect
                        id="campo-vetId"
                        name="vetId"
                        triggerRef={registerFieldRef("vetId")}
                        value={form.vetId}
                        onValueChange={(val) => updateField("vetId", val)}
                        options={tipoVeiculoOptions}
                        loading={loadingBase}
                        disabled={submitting}
                        icon={Truck}
                        placeholder="Selecione o tipo de veículo..."
                        searchPlaceholder="Buscar tipo de veículo..."
                        emptyMessage="Nenhum tipo encontrado."
                        aria-invalid={errors.vetId ? "true" : "false"}
                        aria-describedby={
                          errors.vetId ? "erro-vetId" : undefined
                        }
                        className={cn(
                          "focus-visible:ring-red-500",
                          errors.vetId &&
                            "border-red-500 dark:border-red-500/80"
                        )}
                      />
                      <FieldError id="erro-vetId" message={errors.vetId} />
                    </div>

                    {/* Placa (inqPlate) */}
                    <div>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <Label htmlFor="campo-inqPlate">
                          Placa do Veículo <RequiredMark />
                        </Label>
                        {placaInfo.ok && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400">
                            {placaInfo.format === "mercosul"
                              ? "Mercosul"
                              : "Padrão Antigo"}
                            {" • "}
                            <span className="font-mono">
                              {placaInfo.normalized}
                            </span>
                          </span>
                        )}
                      </div>
                      
                      <Input
                        ref={registerFieldRef("inqPlate")}
                        id="campo-inqPlate"
                        name="inqPlate"
                        type="text"
                        required
                        maxLength={8}
                        disabled={submitting}
                        autoComplete="off"
                        autoCorrect="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        enterKeyHint="next"
                        placeholder="Ex.: ABC1D23 ou ABC-1234"
                        value={form.inqPlate}
                        onChange={(e) =>
                          updateField(
                            "inqPlate",
                            sanitizePlacaInput(e.target.value)
                          )
                        }
                        onBlur={() => handleFieldBlur("inqPlate")}
                        aria-invalid={errors.inqPlate ? "true" : "false"}
                        aria-describedby={
                          errors.inqPlate
                            ? "hint-inqPlate erro-inqPlate"
                            : "hint-inqPlate"
                        }
                        className={cn(
                          "font-mono uppercase tracking-wider focus-visible:ring-red-500",
                          errors.inqPlate &&
                            "border-red-500 dark:border-red-500/80"
                        )}
                      />
                      <FieldError
                        id="erro-inqPlate"
                        message={errors.inqPlate}
                      />
                    </div>
                  </div>

                  {/* Marca (inqBrand) & Modelo (inqModel) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Marca */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <Label htmlFor="campo-inqBrand">
                          Marca do Veículo <RequiredMark />
                        </Label>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleToggleManualBrand(!manualBrand)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400 transition-colors cursor-pointer"
                        >
                          <PencilLine className="h-3 w-3" />
                          {manualBrand ? "Selecionar da lista" : "Digitar manual"}
                        </button>
                      </div>

                      {manualBrand ? (
                        <Input
                          ref={registerFieldRef("inqBrand")}
                          id="campo-inqBrand"
                          name="inqBrand"
                          type="text"
                          required
                          maxLength={120}
                          disabled={submitting}
                          placeholder="Digite a marca (ex.: FIAT)"
                          value={form.inqBrand}
                          onChange={(e) =>
                            updateField("inqBrand", e.target.value)
                          }
                          onBlur={() => handleFieldBlur("inqBrand")}
                          aria-invalid={errors.inqBrand ? "true" : "false"}
                          aria-describedby={
                            errors.inqBrand ? "erro-inqBrand" : undefined
                          }
                          className={cn(
                            "focus-visible:ring-red-500",
                            errors.inqBrand &&
                              "border-red-500 dark:border-red-500/80"
                          )}
                        />
                      ) : (
                        <SearchableSelect
                          id="campo-inqBrand"
                          name="inqBrand"
                          triggerRef={registerFieldRef("inqBrand")}
                          value={form.brandCode}
                          onValueChange={handleMarcaSelectChange}
                          onOpenChange={(isOpen) => {
                            if (isOpen && !marcasLoaded) {
                              loadMarcas();
                            }
                          }}
                          options={marcaOptions}
                          loading={loadingMarcas}
                          disabled={submitting}
                          icon={Tag}
                          placeholder="Selecione a marca..."
                          searchPlaceholder="Buscar marca (ex.: FIAT, VW)..."
                          emptyMessage={
                            marcasError || "Nenhuma marca encontrada."
                          }
                          aria-invalid={errors.inqBrand ? "true" : "false"}
                          aria-describedby={
                            errors.inqBrand ? "erro-inqBrand" : undefined
                          }
                          className={cn(
                            "focus-visible:ring-red-500",
                            errors.inqBrand &&
                              "border-red-500 dark:border-red-500/80"
                          )}
                          renderFooter={({ close }) => (
                            <button
                              type="button"
                              onClick={() => {
                                close();
                                handleToggleManualBrand(true);
                              }}
                              className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                            >
                              <PencilLine className="h-3.5 w-3.5" />
                              Não encontrou? Digitar manualmente
                            </button>
                          )}
                        />
                      )}
                      {marcasError && !manualBrand && (
                        <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                          {marcasError}
                        </p>
                      )}
                      <FieldError
                        id="erro-inqBrand"
                        message={errors.inqBrand}
                      />
                    </div>

                    {/* Modelo */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <Label htmlFor="campo-inqModel">
                          Modelo do Veículo <RequiredMark />
                        </Label>
                        {!manualBrand && form.brandCode && (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => {
                              setManualModel((prev) => !prev);
                              updateField("inqModel", "");
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-red-600 dark:text-zinc-400 dark:hover:text-red-400 transition-colors cursor-pointer"
                          >
                            <PencilLine className="h-3 w-3" />
                            {manualModel
                              ? "Selecionar da lista"
                              : "Digitar manual"}
                          </button>
                        )}
                      </div>

                      {manualBrand || manualModel ? (
                        <Input
                          ref={registerFieldRef("inqModel")}
                          id="campo-inqModel"
                          name="inqModel"
                          type="text"
                          required
                          maxLength={160}
                          disabled={submitting}
                          placeholder="Digite o modelo (ex.: ARGO)"
                          value={form.inqModel}
                          onChange={(e) =>
                            updateField("inqModel", e.target.value)
                          }
                          onBlur={() => handleFieldBlur("inqModel")}
                          aria-invalid={errors.inqModel ? "true" : "false"}
                          aria-describedby={
                            errors.inqModel ? "erro-inqModel" : undefined
                          }
                          className={cn(
                            "focus-visible:ring-red-500",
                            errors.inqModel &&
                              "border-red-500 dark:border-red-500/80"
                          )}
                        />
                      ) : (
                        <SearchableSelect
                          id="campo-inqModel"
                          name="inqModel"
                          triggerRef={registerFieldRef("inqModel")}
                          value={form.inqModel}
                          onValueChange={(val) => updateField("inqModel", val)}
                          options={modeloOptions}
                          loading={loadingModelos}
                          disabled={!form.brandCode || submitting}
                          icon={Car}
                          placeholder={
                            !form.brandCode
                              ? "Selecione a marca primeiro"
                              : loadingModelos
                              ? "Carregando modelos..."
                              : "Selecione o modelo..."
                          }
                          searchPlaceholder="Buscar modelo..."
                          emptyMessage={
                            modelosError || "Nenhum modelo encontrado."
                          }
                          aria-invalid={errors.inqModel ? "true" : "false"}
                          aria-describedby={
                            errors.inqModel ? "erro-inqModel" : undefined
                          }
                          className={cn(
                            "focus-visible:ring-red-500",
                            errors.inqModel &&
                              "border-red-500 dark:border-red-500/80"
                          )}
                          renderFooter={({ close }) => (
                            <button
                              type="button"
                              onClick={() => {
                                close();
                                setManualModel(true);
                                updateField("inqModel", "");
                              }}
                              className="flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
                            >
                              <PencilLine className="h-3.5 w-3.5" />
                              Não encontrou? Digitar modelo
                            </button>
                          )}
                        />
                      )}
                      {modelosError && !manualBrand && !manualModel && (
                        <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                          {modelosError}
                        </p>
                      )}
                      <FieldError
                        id="erro-inqModel"
                        message={errors.inqModel}
                      />
                    </div>
                  </div>

                  {/* Estado (estId) & Cidade (locNu) combinados */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="campo-estId" className="mb-1.5 block">
                        Estado (UF) <RequiredMark />
                      </Label>
                      <SearchableSelect
                        id="campo-estId"
                        name="estId"
                        triggerRef={registerFieldRef("estId")}
                        value={form.estId}
                        onValueChange={handleEstadoChange}
                        options={estadoOptions}
                        loading={loadingBase}
                        disabled={submitting}
                        icon={MapPin}
                        placeholder="Selecione o estado..."
                        searchPlaceholder="Buscar estado ou sigla (ex.: SP)..."
                        emptyMessage="Nenhum estado encontrado."
                        aria-invalid={errors.estId ? "true" : "false"}
                        aria-describedby={
                          errors.estId ? "erro-estId" : undefined
                        }
                        className={cn(
                          "focus-visible:ring-red-500",
                          errors.estId &&
                            "border-red-500 dark:border-red-500/80"
                        )}
                      />
                      <FieldError id="erro-estId" message={errors.estId} />
                    </div>

                    <div>
                      <Label htmlFor="campo-locNu" className="mb-1.5 block">
                        Cidade <RequiredMark />
                      </Label>
                      <SearchableSelect
                        id="campo-locNu"
                        name="locNu"
                        triggerRef={registerFieldRef("locNu")}
                        value={form.locNu}
                        onValueChange={(val) => updateField("locNu", val)}
                        options={cidadeOptions}
                        loading={loadingCidades}
                        disabled={!form.estId || submitting}
                        icon={MapPin}
                        placeholder={
                          !form.estId
                            ? "Selecione o estado primeiro"
                            : loadingCidades
                            ? "Carregando cidades..."
                            : "Selecione a cidade..."
                        }
                        searchPlaceholder="Buscar cidade..."
                        emptyMessage={
                          cidadesError || "Nenhuma cidade encontrada."
                        }
                        aria-invalid={errors.locNu ? "true" : "false"}
                        aria-describedby={
                          errors.locNu ? "erro-locNu" : undefined
                        }
                        className={cn(
                          "focus-visible:ring-red-500",
                          errors.locNu &&
                            "border-red-500 dark:border-red-500/80"
                        )}
                      />
                      {cidadesError && (
                        <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">
                          {cidadesError}
                        </p>
                      )}
                      <FieldError id="erro-locNu" message={errors.locNu} />
                    </div>
                  </div>
                </CardContent>
              </fieldset>
            </Card>
          </motion.div>

          {/* Seção 3: Associado e Descrição */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.12 }}
          >
            <Card
              data-tour="sindicancia-nova-relato"
              className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm"
            >
              <fieldset className="border-0 p-0 m-0 min-w-0">
                <legend className="w-full px-6 pt-6 pb-4 border-b border-zinc-100 dark:border-zinc-800/80">
                  <span className="flex items-center gap-2 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-600/10 text-red-600 dark:bg-red-500/15 dark:text-red-400">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                    </span>
                    Associado e Relato da Ocorrência
                  </span>
                  <span className="mt-1 block text-xs font-normal text-zinc-500 dark:text-zinc-400 pl-9">
                    Informe o nome do associado/condutor e descreva os fatos com clareza para a equipe de inteligência.
                  </span>
                </legend>

                <CardContent className="pt-5 space-y-5">
                  {/* Associado (inqName) */}
                  <div>
                    <Label htmlFor="campo-inqName" className="mb-1.5 block">
                      Associado <RequiredMark />
                    </Label>
                    <Input
                      ref={registerFieldRef("inqName")}
                      id="campo-inqName"
                      name="inqName"
                      type="text"
                      required
                      maxLength={160}
                      autoComplete="name"
                      enterKeyHint="next"
                      disabled={submitting}
                      placeholder="Ex.: João da Silva"
                      value={form.inqName}
                      onChange={(e) => updateField("inqName", e.target.value)}
                      onBlur={() => handleFieldBlur("inqName")}
                      aria-invalid={errors.inqName ? "true" : "false"}
                      aria-describedby={
                        errors.inqName ? "erro-inqName" : undefined
                      }
                      className={cn(
                        "focus-visible:ring-red-500",
                        errors.inqName &&
                          "border-red-500 dark:border-red-500/80"
                      )}
                    />
                    <FieldError id="erro-inqName" message={errors.inqName} />
                  </div>

                  {/* Descrição (inqDescription) */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <Label htmlFor="campo-inqDescription">
                        Descrição da Sindicância <RequiredMark />
                      </Label>
                      <span
                        className={cn(
                          "text-[11px] font-mono",
                          form.inqDescription.length > MAX_DESCRIPTION_LENGTH
                            ? "text-red-600 dark:text-red-400 font-semibold"
                            : "text-zinc-400 dark:text-zinc-500"
                        )}
                      >
                        {form.inqDescription.length}/{MAX_DESCRIPTION_LENGTH}
                      </span>
                    </div>
                    <textarea
                      ref={registerFieldRef("inqDescription")}
                      id="campo-inqDescription"
                      name="inqDescription"
                      required
                      rows={5}
                      maxLength={MAX_DESCRIPTION_LENGTH}
                      disabled={submitting}
                      placeholder="Descreva os fatos, circunstâncias, prazos ou observações relevantes para a sindicância..."
                      value={form.inqDescription}
                      onChange={(e) =>
                        updateField("inqDescription", e.target.value)
                      }
                      onBlur={() => handleFieldBlur("inqDescription")}
                      aria-invalid={errors.inqDescription ? "true" : "false"}
                      aria-describedby={
                        errors.inqDescription
                          ? "erro-inqDescription"
                          : undefined
                      }
                      className={cn(
                        "flex min-h-[120px] w-full resize-y rounded-md border border-zinc-200 bg-white px-3 py-2.5 text-sm text-zinc-900 shadow-sm transition-colors placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-50 dark:placeholder:text-zinc-500",
                        errors.inqDescription &&
                          "border-red-500 dark:border-red-500/80"
                      )}
                    />
                    <FieldError
                      id="erro-inqDescription"
                      message={errors.inqDescription}
                    />
                  </div>
                </CardContent>
              </fieldset>
            </Card>
          </motion.div>
        </div>

        {/* Coluna Direita: Resumo em tempo real + Referência Externa + Ações */}
        <motion.div
          initial={{ opacity: 0, x: 10 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.25, delay: 0.1 }}
          className="lg:col-span-4 lg:sticky lg:top-6 space-y-4"
        >
          <Card
            data-tour="sindicancia-nova-resumo"
            className="border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/90 shadow-sm overflow-hidden"
          >
            <CardHeader className="pb-3 border-b border-zinc-100 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-950/40">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Layers
                    className="h-4 w-4 text-red-600 dark:text-red-400"
                    aria-hidden="true"
                  />
                  <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    Resumo do Envio
                  </h2>
                </div>
                <span className="rounded-full bg-red-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 dark:bg-red-500/15 dark:text-red-400">
                  {completionStats.done}/{completionStats.total}
                </span>
              </div>

              {/* Barra de progresso */}
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-red-600 dark:bg-red-500 transition-all duration-300"
                  style={{ width: `${completionStats.percent}%` }}
                />
              </div>
            </CardHeader>

            <CardContent className="pt-4 space-y-4">
              {/* Referência externa automática */}
              <div className="rounded-lg border border-red-500/25 bg-red-50/60 dark:bg-red-950/20 p-3 space-y-1">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
                  Referência Externa (Automática)
                </span>
                <p className="font-mono text-xs font-bold text-zinc-900 dark:text-zinc-100 break-all">
                  {referenciaExternaPreview}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Gerada com a data de abertura ({formatIsoDateBr(todayBrtIso)}) e a placa normalizada.
                </p>
              </div>

              {/* Lista de conferência rápida */}
              <dl className="space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800/80 pb-2">
                  <dt className="text-zinc-500 dark:text-zinc-400 shrink-0">
                    Cliente
                  </dt>
                  <dd className="font-medium text-right text-zinc-900 dark:text-zinc-100 truncate">
                    {selectedCliente?.label || "—"}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800/80 pb-2">
                  <dt className="text-zinc-500 dark:text-zinc-400 shrink-0">
                    Solicitante
                  </dt>
                  <dd className="text-right min-w-0">
                    <span className="block font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {selectedSolicitante?.nome || "—"}
                    </span>
                    {selectedSolicitante?.email && (
                      <span className="block font-mono text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                        {selectedSolicitante.email}
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800/80 pb-2">
                  <dt className="text-zinc-500 dark:text-zinc-400 shrink-0">
                    Evento / Modalidade
                  </dt>
                  <dd className="font-medium text-right text-zinc-900 dark:text-zinc-100">
                    {selectedTipoEvento?.label || "—"}
                    {selectedModalidade?.label
                      ? ` • ${selectedModalidade.label}`
                      : ""}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800/80 pb-2">
                  <dt className="text-zinc-500 dark:text-zinc-400 shrink-0">
                    Data dos Fatos
                  </dt>
                  <dd className="font-medium text-right text-zinc-900 dark:text-zinc-100 inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-zinc-400" />
                    {form.inqDateFacts
                      ? formatIsoDateBr(form.inqDateFacts)
                      : "—"}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800/80 pb-2">
                  <dt className="text-zinc-500 dark:text-zinc-400 shrink-0">
                    Veículo
                  </dt>
                  <dd className="text-right text-zinc-900 dark:text-zinc-100">
                    <span className="block font-medium">
                      {[form.inqBrand.trim(), form.inqModel.trim()]
                        .filter(Boolean)
                        .join(" ") || "—"}
                    </span>
                    {(selectedTipoVeiculo?.label || placaInfo.normalized) && (
                      <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">
                        {[
                          selectedTipoVeiculo?.label,
                          placaInfo.normalized
                            ? `Placa ${placaInfo.normalized}`
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" • ")}
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800/80 pb-2">
                  <dt className="text-zinc-500 dark:text-zinc-400 shrink-0">
                    Local
                  </dt>
                  <dd className="font-medium text-right text-zinc-900 dark:text-zinc-100">
                    {selectedCidade?.label && selectedEstado?.uf
                      ? `${selectedCidade.label} - ${selectedEstado.uf}`
                      : selectedEstado?.label || "—"}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <dt className="text-zinc-500 dark:text-zinc-400 shrink-0">
                    Associado
                  </dt>
                  <dd className="font-medium text-right text-zinc-900 dark:text-zinc-100 truncate">
                    {form.inqName.trim() || "—"}
                  </dd>
                </div>
              </dl>

              {/* Botões de ação */}
              <div className="pt-2 space-y-2.5">
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-11 bg-red-600 hover:bg-red-700 text-white font-semibold shadow-sm"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Abrindo sindicância...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Abrir Sindicância
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  disabled={submitting}
                  onClick={handleResetForm}
                  className="w-full border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Limpar formulário
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </form>

      {/* Modal nativo <dialog> fora do <form> principal para cadastrar novo solicitante por cliente */}
      <dialog
        ref={solicitanteDialogRef}
        aria-labelledby="modal-solicitante-titulo"
        onCancel={(e) => {
          if (savingSolicitante) e.preventDefault();
        }}
        {...{ closedby: "any" }}
        className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-950 shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-xs dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
      >
        <form onSubmit={handleSaveNovoSolicitante} noValidate className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-red-600/10 dark:bg-red-500/15 border border-red-500/25 flex items-center justify-center shrink-0">
                <UserPlus className="h-5 w-5 text-red-600 dark:text-red-400" />
              </div>
              <div>
                <h1
                  id="modal-solicitante-titulo"
                  className="text-base font-semibold text-zinc-900 dark:text-zinc-50"
                >
                  Cadastrar Solicitante
                </h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Cliente:{" "}
                  <span className="font-medium text-zinc-800 dark:text-zinc-200">
                    {selectedCliente?.label || "Selecionado"}
                  </span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleCloseSolicitanteModal}
              disabled={savingSolicitante}
              aria-label="Fechar janela de cadastro de solicitante"
              className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-900 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {solDraftErrors.form && (
            <div className="rounded-lg border border-red-500/30 bg-red-50/80 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{solDraftErrors.form}</span>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <Label htmlFor="modal-sol-nome" className="mb-1.5 block">
                Nome do Solicitante <RequiredMark />
              </Label>
              <Input
                ref={solicitanteNomeInputRef}
                id="modal-sol-nome"
                name="solicitanteNome"
                type="text"
                required
                maxLength={120}
                autoComplete="name"
                disabled={savingSolicitante}
                placeholder="Ex.: Maria Souza"
                value={solDraftNome}
                onChange={(e) => {
                  setSolDraftNome(e.target.value);
                  if (solDraftErrors.nome) {
                    setSolDraftErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.nome;
                      return copy;
                    });
                  }
                }}
                aria-invalid={solDraftErrors.nome ? "true" : "false"}
                aria-describedby={
                  solDraftErrors.nome ? "erro-modal-sol-nome" : undefined
                }
                className={cn(
                  "focus-visible:ring-red-500",
                  solDraftErrors.nome && "border-red-500 dark:border-red-500/80"
                )}
              />
              <FieldError
                id="erro-modal-sol-nome"
                message={solDraftErrors.nome}
              />
            </div>

            <div>
              <Label htmlFor="modal-sol-email" className="mb-1 block">
                E-mail do Solicitante <RequiredMark />
              </Label>
              <p
                id="hint-modal-sol-email"
                className="mb-1.5 text-[11px] text-zinc-500 dark:text-zinc-400"
              >
                Formato: nome@empresa.com.br
              </p>
              <Input
                id="modal-sol-email"
                name="solicitanteEmail"
                type="email"
                required
                maxLength={180}
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={savingSolicitante}
                placeholder="Ex.: maria.souza@cliente.com.br"
                value={solDraftEmail}
                onChange={(e) => {
                  setSolDraftEmail(e.target.value);
                  if (solDraftErrors.email) {
                    setSolDraftErrors((prev) => {
                      const copy = { ...prev };
                      delete copy.email;
                      return copy;
                    });
                  }
                }}
                aria-invalid={solDraftErrors.email ? "true" : "false"}
                aria-describedby={
                  solDraftErrors.email
                    ? "hint-modal-sol-email erro-modal-sol-email"
                    : "hint-modal-sol-email"
                }
                className={cn(
                  "focus-visible:ring-red-500",
                  solDraftErrors.email &&
                    "border-red-500 dark:border-red-500/80"
                )}
              />
              <FieldError
                id="erro-modal-sol-email"
                message={solDraftErrors.email}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
            <Button
              type="button"
              variant="outline"
              disabled={savingSolicitante}
              onClick={handleCloseSolicitanteModal}
              className="border-zinc-200 dark:border-zinc-800"
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={savingSolicitante}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {savingSolicitante ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Cadastrar e Selecionar
                </>
              )}
            </Button>
          </div>
        </form>
      </dialog>
    </div>
  );
}
