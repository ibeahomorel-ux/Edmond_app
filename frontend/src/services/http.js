/* =========================================================
   TRANSPORT HTTP VERS LE BACKEND DJANGO
   - URL de base : VITE_API_URL (défaut « /api », avec le proxy de Vite vers Django en développement)
   - Authentification : cookie de session Django + en-tête CSRF (X-CSRFToken), ou jeton « Bearer » si le backend en renvoie un
   - Erreurs : toute réponse non 2xx devient une ApiError dont le message est affichable à l’utilisateur
   ========================================================= */
export const API_URL = (import.meta.env?.VITE_API_URL ?? "/api").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, data = null) { super(message); this.name = "ApiError"; this.status = status; this.data = data; }
}

const TOKEN_KEY = "espacepro-token";
export const setToken = (t) => { try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* stockage indisponible */ } };
const getToken = () => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } };
const cookie = (n) => document.cookie.split("; ").find((c) => c.startsWith(n + "="))?.split("=")[1];

/* Extrait un message lisible des formats d’erreur Django / DRF : {erreur}, {detail}, {champ:[msg]}, {non_field_errors:[msg]} */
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
  if (status >= 500) return "Erreur du serveur. Réessayez dans un instant.";
  return "Une erreur est survenue.";
}

export async function request(method, path, { params, body } = {}) {
  const qs = params ? "?" + new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null)) : "";
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") { const csrf = cookie("csrftoken"); if (csrf) headers["X-CSRFToken"] = csrf; }
  const token = getToken(); if (token) headers.Authorization = "Bearer " + token;
  let res;
  try {
    res = await fetch(API_URL + path + qs, { method, headers, credentials: "include", body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError("Impossible de joindre le serveur. Vérifiez votre connexion.", 0);
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401) window.dispatchEvent(new CustomEvent("ep:unauthorized"));   // l’application revient à la connexion
    throw new ApiError(messageOf(data, res.status), res.status, data);
  }
  return data;
}
