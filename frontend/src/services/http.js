export const API_URL = (import.meta.env?.VITE_API_URL ?? "/api").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

const UNSAFE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getCookie(name) {
  if (typeof document === "undefined") return "";
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split("=").slice(1).join("=")) : "";
}

function messageOf(data, status) {
  if (data && typeof data === "object") {
    if (typeof data.erreur === "string") return data.erreur;
    if (typeof data.detail === "string") return data.detail;
    const first = Object.values(data).flat().find((v) => typeof v === "string");
    if (first) return first;
  }
  if (status === 401) return "Session expirée. Reconnectez-vous.";
  if (status === 403) return "Accès refusé.";
  if (status === 404) return "Ressource introuvable.";
  if (status === 429) return "Trop de tentatives. Réessayez dans un instant.";
  return status >= 500
    ? "Erreur du serveur. Réessayez dans un instant."
    : "Une erreur est survenue.";
}

let csrfPromise = null;

export async function ensureCsrf(force = false) {
  if (!force && getCookie("csrftoken")) return;
  if (!csrfPromise) {
    csrfPromise = fetch(`${API_URL}/auth/csrf/`, {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
    })
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => {
        csrfPromise = null;
      });
  }
  await csrfPromise;
}

export async function request(method, path, { params, body, headers: customHeaders } = {}) {
  const upperMethod = String(method || "GET").toUpperCase();
  const isUnsafe = UNSAFE_METHODS.has(upperMethod);

  if (isUnsafe && !getCookie("csrftoken")) {
    await ensureCsrf();
  }

  const query = params
    ? `?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== "" && value != null))}`
    : "";
  const headers = {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
    ...customHeaders,
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (isUnsafe) {
    const csrf = getCookie("csrftoken");
    if (csrf) headers["X-CSRFToken"] = csrf;
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}${query}`, {
      method: upperMethod,
      headers,
      credentials: "include",
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Impossible de joindre le serveur. Vérifiez votre connexion.", 0);
  }

  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (response.ok) return data;

  if (response.status === 401 && !path.startsWith("/auth/")) {
    window.dispatchEvent(new CustomEvent("ep:unauthorized"));
  }
  throw new ApiError(messageOf(data, response.status), response.status, data);
}
