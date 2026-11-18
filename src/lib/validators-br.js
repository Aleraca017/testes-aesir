export function onlyDigits(val) {
  return String(val ?? "").replace(/\D/g, "");
}

export function validateNomeCompleto(raw) {
  const clean = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
  if (!clean) {
    return { ok: false, value: "", error: "Informe o nome completo." };
  }

  const wordsWithLetters = clean
    .split(" ")
    .filter((part) => /[a-zA-ZÀ-ÿ]{2,}/.test(part));

  if (wordsWithLetters.length < 2) {
    return {
      ok: false,
      value: clean,
      error: "O nome deve conter pelo menos dois nomes válidos (nome e sobrenome).",
    };
  }

  return { ok: true, value: clean };
}

export function validateCpf(raw, { required = false } = {}) {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return required
      ? { ok: false, value: null, error: "Informe o CPF." }
      : { ok: true, value: null, digits: "" };
  }

  let digits = "";
  if (typeof raw === "number") {
    if (!Number.isSafeInteger(raw) || raw <= 0 || String(raw).length > 11) {
      return { ok: false, value: null, error: "CPF inválido." };
    }
    digits = String(raw).padStart(11, "0");
  } else {
    digits = onlyDigits(raw);
    if (!digits) {
      return required
        ? { ok: false, value: null, error: "Informe o CPF." }
        : { ok: true, value: null, digits: "" };
    }
    if (digits.length !== 11) {
      return { ok: false, value: null, error: "O CPF deve conter 11 dígitos." };
    }
  }

  if (/^(\d)\1{10}$/.test(digits)) {
    return { ok: false, value: null, error: "CPF inválido." };
  }

  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits[i]) * (10 - i);
  }
  let rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  if (rev !== Number(digits[9])) {
    return { ok: false, value: null, error: "CPF inválido (dígito verificador)." };
  }

  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits[i]) * (11 - i);
  }
  rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  if (rev !== Number(digits[10])) {
    return { ok: false, value: null, error: "CPF inválido (dígito verificador)." };
  }

  const parsed = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(parsed)) {
    return { ok: false, value: null, error: "CPF inválido." };
  }

  return { ok: true, value: parsed, digits };
}

export function validateCnpj(raw, { required = false } = {}) {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    return required
      ? { ok: false, value: null, error: "Informe o CNPJ." }
      : { ok: true, value: null, digits: "" };
  }

  let digits = "";
  if (typeof raw === "number") {
    if (!Number.isSafeInteger(raw) || raw <= 0 || String(raw).length > 14) {
      return { ok: false, value: null, error: "CNPJ inválido." };
    }
    digits = String(raw).padStart(14, "0");
  } else {
    digits = onlyDigits(raw);
    if (!digits) {
      return required
        ? { ok: false, value: null, error: "Informe o CNPJ." }
        : { ok: true, value: null, digits: "" };
    }
    if (digits.length !== 14) {
      return {
        ok: false,
        value: null,
        error: "O CNPJ deve conter 14 dígitos.",
      };
    }
  }

  if (/^(\d)\1{13}$/.test(digits)) {
    return { ok: false, value: null, error: "CNPJ inválido." };
  }

  const calcDigit = (slice, weights) => {
    let total = 0;
    for (let i = 0; i < weights.length; i++) {
      total += Number(slice[i]) * weights[i];
    }
    const mod = total % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const d1 = calcDigit(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (d1 !== Number(digits[12])) {
    return {
      ok: false,
      value: null,
      error: "CNPJ inválido (dígito verificador).",
    };
  }

  const d2 = calcDigit(
    digits.slice(0, 13),
    [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
  );
  if (d2 !== Number(digits[13])) {
    return {
      ok: false,
      value: null,
      error: "CNPJ inválido (dígito verificador).",
    };
  }

  const parsed = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(parsed)) {
    return { ok: false, value: null, error: "CNPJ inválido." };
  }

  return { ok: true, value: parsed, digits };
}

export function validateTelefoneBr(raw) {
  const digits = onlyDigits(raw);
  if (!digits) {
    return { ok: false, value: null, error: "Informe o telefone." };
  }

  if (digits.length !== 10 && digits.length !== 11) {
    return {
      ok: false,
      value: null,
      error: "O telefone deve conter DDD + 8 ou 9 dígitos (10 ou 11 no total).",
    };
  }

  if (/^(\d)\1+$/.test(digits)) {
    return { ok: false, value: null, error: "Telefone inválido." };
  }

  const ddd = Number.parseInt(digits.slice(0, 2), 10);
  if (ddd < 11 || ddd > 99 || digits[1] === "0") {
    return { ok: false, value: null, error: "DDD do telefone inválido." };
  }

  if (digits.length === 11) {
    if (digits[2] !== "9" || digits[3] === "0") {
      return {
        ok: false,
        value: null,
        error: "Celular com 11 dígitos deve iniciar com o dígito 9 após o DDD.",
      };
    }
  } else if (!/[2-8]/.test(digits[2])) {
    return {
      ok: false,
      value: null,
      error: "Número de telefone fixo inválido.",
    };
  }

  const parsed = Number.parseInt(digits, 10);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    return { ok: false, value: null, error: "Telefone inválido." };
  }

  return { ok: true, value: parsed, digits };
}

export function formatCpfInput(value) {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(
    6,
    9
  )}-${digits.slice(9)}`;
}

export function formatCpfDisplay(value) {
  if (value === null || value === undefined || value === "") return "—";
  const digits = onlyDigits(value).padStart(11, "0");
  if (digits.length !== 11) return String(value);
  return formatCpfInput(digits);
}

export function formatCnpjInput(value) {
  const digits = onlyDigits(value).slice(0, 14);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  if (digits.length <= 8) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
  }
  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(
      5,
      8
    )}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(
    5,
    8
  )}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function formatCnpjDisplay(value) {
  if (value === null || value === undefined || value === "") return "—";
  const digits = onlyDigits(value).padStart(14, "0");
  if (digits.length !== 14) return String(value);
  return formatCnpjInput(digits);
}

export function formatTelefoneInput(value) {
  const digits = onlyDigits(value).slice(0, 11);
  if (!digits) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export function formatTelefoneDisplay(value) {
  const digits = onlyDigits(value);
  if (!digits) return "—";
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return digits;
}
