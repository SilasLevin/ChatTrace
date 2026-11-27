import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"
import type { Plugin } from "vite"
import { inspectAttr } from 'kimi-plugin-inspect-react'
import { createAiMiddleware } from './server/aiMiddleware'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, process.cwd(), '')
  const aiMiddleware = createAiMiddleware(() => ({ ...fileEnv, ...process.env }))
  const localAi: Plugin = {
    name: 'chattrace-local-ai',
    configureServer(server) {
      server.middlewares.use(aiMiddleware)
    },
    configurePreviewServer(server) {
      server.middlewares.use(aiMiddleware)
    },
  }

  return {
    base: './',
    plugins: [localAi, inspectAttr(), react()],
    server: {
      port: 3000,
    },
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
  }
});
