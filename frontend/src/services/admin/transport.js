/* =========================================================
   TRANSPORT DU MODULE ADMIN — délègue au client HTTP unifié (sessions Django + CSRF)
   ou au faux backend de démonstration lorsque VITE_API_MODE !== "http".
   ========================================================= */
import { request as httpRequest, ApiError, ensureCsrf } from "../http";
import { demoRequest } from "../demo/demo";

export { ApiError, ensureCsrf };
export const MODE = import.meta.env?.VITE_API_MODE === "http" ? "http" : "demo";
export const request = MODE === "http" ? httpRequest : demoRequest;
