import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development the API runs separately (`pnpm --filter @tx/server dev`); API_PORT picks its port.
const api = `http://127.0.0.1:${process.env.API_PORT ?? "8080"}`;

export default defineConfig({
  plugins: [react()],
  // The vendored design system imports react without depending on it; resolve it from this app.
  resolve: { dedupe: ["react", "react-dom"] },
  server: {
    port: 5173,
    proxy: { "/api": { target: api, changeOrigin: false }, "/healthz": api },
  },
});
