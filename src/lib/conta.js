export const AVATAR_MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB para imagem recortada
export const AVATAR_MAX_SOURCE_BYTES = 15 * 1024 * 1024; // 15 MB para arquivo original antes do crop
export const AVATAR_OUTPUT_SIZE = 512;
export const AVATAR_ALLOWED_MIME_TYPES = [
  "image/webp",
  "image/jpeg",
  "image/png",
];

export function getAvatarInitials(name, fallback = "AE") {
  if (!name || typeof name !== "string") return fallback;
  const initials = name
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return initials || fallback;
}

export function validateAvatarSourceFile(file) {
  if (!file) {
    return {
      valid: false,
      title: "Arquivo inválido",
      description: "Selecione uma imagem válida.",
    };
  }

  const mime = String(file.type || "").toLowerCase();
  if (!AVATAR_ALLOWED_MIME_TYPES.includes(mime)) {
    return {
      valid: false,
      title: "Formato não suportado",
      description: "Selecione uma imagem em formato PNG, JPEG ou WebP.",
    };
  }

  if (file.size > AVATAR_MAX_SOURCE_BYTES) {
    return {
      valid: false,
      title: "Arquivo muito grande",
      description: "Escolha uma imagem de até 15 MB para recortar.",
    };
  }

  return { valid: true };
}

export function notifySidebarAvatarUpdated(avatarUrl) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("aesir:avatar-updated", {
        detail: { avatarUrl },
      })
    );
  }
}

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Avalia a política corporativa de senha e retorna regras individuais + força.
 */
export function evaluatePasswordPolicy(password) {
  const value = typeof password === "string" ? password : "";

  const rules = [
    {
      id: "length",
      label: `Mínimo de ${PASSWORD_MIN_LENGTH} caracteres`,
      met: value.length >= PASSWORD_MIN_LENGTH && value.length <= PASSWORD_MAX_LENGTH,
    },
    {
      id: "uppercase",
      label: "Ao menos uma letra maiúscula (A-Z)",
      met: /[A-Z]/.test(value),
    },
    {
      id: "lowercase",
      label: "Ao menos uma letra minúscula (a-z)",
      met: /[a-z]/.test(value),
    },
    {
      id: "number",
      label: "Ao menos um número (0-9)",
      met: /\d/.test(value),
    },
  ];

  const hasSpecial = /[^A-Za-z0-9]/.test(value);
  const hasLongLength = value.length >= 12;
  const valid = rules.every((rule) => rule.met);

  let score = rules.filter((rule) => rule.met).length;
  if (valid && hasSpecial) score += 1;
  if (valid && hasLongLength) score += 1;

  let strengthLabel = "Muito fraca";
  if (value.length === 0) {
    strengthLabel = "";
  } else if (score <= 2) {
    strengthLabel = "Fraca";
  } else if (score === 3 || !valid) {
    strengthLabel = "Razoável";
  } else if (score === 4) {
    strengthLabel = "Forte";
  } else {
    strengthLabel = "Muito forte";
  }

  return {
    valid,
    rules,
    hasSpecial,
    score,
    maxScore: 6,
    strengthLabel,
  };
}
