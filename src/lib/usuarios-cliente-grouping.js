export const SEM_CLIENTE_KEY = "__sem_cliente__";

export function getUsuarioClienteGroupKey(usuario) {
  const clienteId =
    typeof usuario?.clienteId === "string" ? usuario.clienteId.trim() : "";
  return clienteId || SEM_CLIENTE_KEY;
}

function compareGroupLabels(a, b) {
  if (a.key === SEM_CLIENTE_KEY && b.key !== SEM_CLIENTE_KEY) return 1;
  if (b.key === SEM_CLIENTE_KEY && a.key !== SEM_CLIENTE_KEY) return -1;
  return a.label.localeCompare(b.label, "pt-BR");
}

export function buildClienteFilterOptions(usuarios = []) {
  const map = new Map();

  for (const u of usuarios) {
    const key = getUsuarioClienteGroupKey(u);
    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
      continue;
    }

    if (key === SEM_CLIENTE_KEY) {
      map.set(key, {
        key,
        value: key,
        label: "Sem cliente vinculado",
        color: null,
        count: 1,
      });
    } else {
      map.set(key, {
        key,
        value: key,
        label: u?.clienteNome || "Cliente vinculado",
        color: u?.clienteCor || "#3b82f6",
        count: 1,
      });
    }
  }

  return Array.from(map.values())
    .sort(compareGroupLabels)
    .map(({ value, label, color, count }) => ({
      value,
      label,
      color,
      count,
    }));
}

export function groupUsuariosByCliente(usuarios = []) {
  const map = new Map();

  for (const u of usuarios) {
    const key = getUsuarioClienteGroupKey(u);
    const existing = map.get(key);
    if (existing) {
      existing.usuarios.push(u);
      continue;
    }

    if (key === SEM_CLIENTE_KEY) {
      map.set(key, {
        key,
        label: "Sem cliente vinculado",
        color: null,
        usuarios: [u],
      });
    } else {
      map.set(key, {
        key,
        label: u?.clienteNome || "Cliente vinculado",
        color: u?.clienteCor || "#3b82f6",
        usuarios: [u],
      });
    }
  }

  return Array.from(map.values()).sort(compareGroupLabels);
}
