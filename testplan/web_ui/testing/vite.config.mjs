import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ["HOST", "PORT", "PROXY_"]);

  return {
    plugins: [react()],
    envPrefix: "REACT_APP_",
    build: {
      outDir: "build",
      assetsDir: "static",
      sourcemap: true,
    },
    server: {
      host: env.HOST,
      port: Number(env.PORT) || 3000,
      proxy: {
        ...(env.PROXY_INTERACTIVE && {
          "/api/v1/interactive": { target: env.PROXY_INTERACTIVE },
        }),
        ...(env.PROXY_API && {
          "/api": { target: env.PROXY_API, changeOrigin: true },
        }),
      },
    },
    test: {
      globals: true,
      environment: "jsdom",
      setupFiles: "./src/setupTests.ts",
      restoreMocks: true,
      server: { deps: { inline: [/@material-ui/] } },
    },
  };
});
