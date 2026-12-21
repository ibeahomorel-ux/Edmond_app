export const API_URL = (import.meta.env?.VITE_API_URL ?? "/api").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, data = null) { super(message); this.name = "ApiError"; this.status = status; this.data = data; }
}

let accessToken = null;
export const setToken = (token) => { accessToken = token || null; };

function messageOf(data, status) {
  if (data?.erreur) return data.erreur;
  if (data?.detail) return data.detail;
  if (status === 401) return "Session expirée. Reconnectez-vous.";
  if (status === 403) return "Accès refusé.";
  if (status === 404) return "Ressource introuvable.";
  return status >= 500 ? "Erreur du serveur. Réessayez dans un instant." : "Une erreur est survenue.";
}

export async function request(method, path, { params, body, headers: customHeaders, retry = true } = {}) {
  const query = params ? `?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== "" && value != null))}` : "";
  const headers = { Accept: "application/json", "X-Requested-With": "XMLHttpRequest", ...customHeaders };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  let response;
  try { response = await fetch(`${API_URL}${path}${query}`, { method, headers, credentials: "include", body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new ApiError("Impossible de joindre le serveur. Vérifiez votre connexion.", 0); }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (response.ok) return data;
  if (response.status === 401 && retry && !path.startsWith("/auth/")) {
    try {
      const refreshed = await request("POST", "/auth/rafraichir/", { retry: false });
      setToken(refreshed.access);
      return request(method, path, { params, body, headers: customHeaders, retry: false });
    } catch { setToken(null); }
  }
  if (response.status === 401) window.dispatchEvent(new CustomEvent("ep:unauthorized"));
  throw new ApiError(messageOf(data, response.status), response.status, data);
}
