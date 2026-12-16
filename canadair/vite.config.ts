/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build --mode single` : un seul fichier HTML autonome (version de test sans installation).
export default defineConfig(({ mode }) => ({
  // Chemins relatifs : le jeu fonctionne quel que soit le sous-dossier d'hébergement (GitHub Pages).
  base: './',
  server: { host: true },
  build: {
    chunkSizeWarningLimit: 2000,
    // En fichier unique, le modèle 3D est intégré au HTML (pas de fichier séparé à charger).
    ...(mode === 'single' ? { outDir: 'dist-single', assetsInlineLimit: 100_000_000 } : {}),
  },
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
}));
