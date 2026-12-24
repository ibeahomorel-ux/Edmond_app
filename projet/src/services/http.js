/* =========================================================
   TRANSPORT HTTP VERS LE BACKEND DJANGO
   - URL de base : VITE_API_URL (défaut « /api », avec le proxy de Vite vers Django en développement)
   - Authentification : JWT (djangorestframework-simplejwt) — « Authorization: Bearer <access> » + cookie HttpOnly de rafraîchissement
   - Erreurs : toute réponse non 2xx devient une ApiError dont le message est affichable à l’utilisateur
   ========================================================= */
export const API_URL = (import.meta.env?.VITE_API_URL ?? "/api").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, data = null) { super(message); this.name = "ApiError"; this.status = status; this.data = data; }
}

/* Jeton d’accès JWT : gardé UNIQUEMENT en mémoire (jamais dans localStorage : une faille XSS pourrait le voler).
   Le jeton de rafraîchissement est un cookie HttpOnly posé par le backend : le JavaScript ne le voit jamais. */
let accessToken = null;
export const setToken = (t) => { accessToken = t || null; };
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

async function send(method, path, { params, body, headers: extra } = {}) {
  const qs = params ? "?" + new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null)) : "";
  const headers = { Accept: "application/json", "X-Requested-With": "XMLHttpRequest", ...extra };   // l’en-tête personnalisé protège les routes à cookie (refresh, logout) contre le CSRF
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const csrf = method !== "GET" && cookie("csrftoken"); if (csrf) headers["X-CSRFToken"] = csrf;
  if (accessToken) headers.Authorization = "Bearer " + accessToken;
  let res;
  try {
    res = await fetch(API_URL + path + qs, { method, headers, credentials: "include", body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError("Impossible de joindre le serveur. Vérifiez votre connexion.", 0);
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { res, data };
}

/* Renouvellement du jeton d’accès (une seule requête à la fois, même si plusieurs appels échouent en même temps) */
let refreshing = null;
const refresh = () => (refreshing ??= send("POST", "/auth/rafraichir/")
  .then(({ res, data }) => { if (!res.ok || !data?.access) return false; accessToken = data.access; return true; })
  .catch(() => false).finally(() => { refreshing = null; }));

export async function request(method, path, opts = {}) {
  let { res, data } = await send(method, path, opts);
  const isAuthRoute = path.startsWith("/auth/");
  if (res.status === 401 && !isAuthRoute && await refresh()) ({ res, data } = await send(method, path, opts));   // jeton expiré : on le renouvelle, puis on rejoue la requête une fois
  if (!res.ok) {
    if (res.status === 401 && !isAuthRoute) { accessToken = null; window.dispatchEvent(new CustomEvent("ep:unauthorized")); }   // session terminée : retour à la connexion
    throw new ApiError(messageOf(data, res.status), res.status, data);
  }
  return data;
}
