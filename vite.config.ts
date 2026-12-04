import { defineConfig, loadEnv } from "vite";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";

/**
 * Build da North sem dependências de plataforma:
 * TanStack Start (SSR + rotas de API) → servidor Node via Nitro (`npm run build` → `.output/`).
 */
export default defineConfig(({ command, mode }) => {
  // Em desenvolvimento, o servidor lê as variáveis do .env (sem sobrescrever o que já está no ambiente).
  // Só as que começam com VITE_ chegam ao navegador — segredos ficam no servidor.
  const env = loadEnv(mode, process.cwd(), "");
  for (const [key, value] of Object.entries(env)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }

  return {
    plugins: [
      tailwindcss(),
      tsConfigPaths({ projects: ["./tsconfig.json"] }),
      tanstackStart({
        // Entrada do servidor em src/server.ts (página de erro amigável no SSR).
        server: { entry: "server" },
        // Código em src/server/** (banco, login, e-mail) nunca pode ir para o navegador.
        importProtection: {
          behavior: "error",
          client: { files: ["**/server/**"], specifiers: ["server-only"] },
        },
      }),
      ...(command === "build" ? [nitro({ preset: "node-server" })] : []),
      viteReact(),
    ],
    resolve: {
      alias: { "@": `${process.cwd()}/src` },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "@tanstack/react-query",
        "@tanstack/query-core",
      ],
    },
    server: {
      host: "::",
      port: 8080,
      // Permite o acesso do agente northdb (container do Hermes) ao servidor de desenvolvimento (F0.5).
      allowedHosts: ["host.docker.internal"],
    },
  };
});
