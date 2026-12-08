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
      // traceDeps: o OCR (tesseract.js) e o reconhecimento facial (onnxruntime-node) carregam
      // arquivos por caminho em tempo de execução; sem isso o servidor empacotado não os leva junto
      // e a verificação 18+ falha com MODULE_NOT_FOUND (liberado pelo humano no Gate A3).
      ...(command === "build"
        ? [
            nitro({
              preset: "node-server",
              traceDeps: ["tesseract.js*", "tesseract.js-core*", "onnxruntime-node*"],
              // O nf3 monta a lista de arquivos desses pacotes com repetições e copia tudo em
              // paralelo; no Windows, duas cópias simultâneas da mesma DLL do onnxruntime dão
              // EBUSY e o build cai. Tirar as repetições antes da cópia resolve (no Linux não muda nada).
              traceOpts: {
                hooks: {
                  tracedPackages(
                    pkgs: Record<string, { versions: Record<string, { files: string[] }> }>,
                  ) {
                    for (const pkg of Object.values(pkgs)) {
                      for (const entry of Object.values(pkg.versions))
                        entry.files = [...new Set(entry.files)];
                    }
                  },
                },
              },
            }),
          ]
        : []),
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
