import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// Un seul fichier HTML autonome, utilisable hors ligne.
export default defineConfig({
  plugins: [viteSingleFile()],
  build: { target: "es2022", assetsInlineLimit: 1e9, chunkSizeWarningLimit: 1e9, outDir: "dist" },
  worker: { format: "es" },
});
