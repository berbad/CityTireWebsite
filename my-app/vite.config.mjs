import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  define: {__SHOP_PREVIEW__:JSON.stringify(process.env.VERCEL_ENV==='preview')},
  plugins: [react()],
  server: { proxy: { "/api": "http://127.0.0.1:5000" } },
  build: { outDir: "build" },
});
