import { defineConfig } from "@playwright/test";

const servidor = "http://127.0.0.1:4173/";

export default defineConfig({
  testDir: "./pruebas",
  testMatch: "**/*.spec.ts",
  webServer: {
    command: "python3 -m http.server 4173 --bind 127.0.0.1 --directory dist",
    url: servidor,
    stderr: "ignore",
  },
  projects: [
    { name: "escritorio", use: { baseURL: servidor, viewport: { width: 1280, height: 850 } } },
    { name: "movil", use: { baseURL: servidor, viewport: { width: 375, height: 740 } } },
  ],
});
