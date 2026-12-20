import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/* En développement avec VITE_API_MODE=http : les appels « /api/… » sont transmis au serveur Django local
   (évite CORS et garde le cookie de session). Adapter la cible si Django tourne ailleurs. */
export default defineConfig({
  plugins: [react()],
  server: { proxy: { "/api": { target: "http://127.0.0.1:8000", changeOrigin: true } } },
});
