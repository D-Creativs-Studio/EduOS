import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'

/**
 * Serves api/ai.ts at /api/ai and api/board-lock.ts at /api/board-lock while
 * developing, as Vercel does once deployed. Reads GEMINI_API_KEY and the
 * board lock settings from .env.local; nothing here reaches the browser.
 */
function devApi(): Plugin {
  return {
    name: 'eduos-dev-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '')
      for (const name of ['GEMINI_API_KEY', 'GEMINI_MODEL', 'BOARD_PASSWORD_HASH', 'BOARD_SESSION_SECRET']) {
        if (env[name] && !process.env[name]) process.env[name] = env[name]
      }
      // The board lock: GET, POST and DELETE, with cookies passed both ways.
      server.middlewares.use('/api/board-lock', async (req, res, next) => {
        const method = req.method ?? 'GET'
        if (!['GET', 'POST', 'DELETE'].includes(method)) return next()
        try {
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk as Buffer)
          const handlers = (await server.ssrLoadModule('/api/board-lock.ts')) as Record<string, (request: Request) => Promise<Response>>
          const response = await handlers[method](
            new Request('http://localhost/api/board-lock', {
              method,
              headers: { 'Content-Type': 'application/json', cookie: req.headers.cookie ?? '' },
              body: method === 'POST' ? Buffer.concat(chunks) : undefined,
            }),
          )
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(await response.text())
        } catch (error) {
          next(error)
        }
      })
      server.middlewares.use('/api/ai', async (req, res, next) => {
        if (req.method !== 'POST') return next()
        try {
          const chunks: Buffer[] = []
          for await (const chunk of req) chunks.push(chunk as Buffer)
          const { POST } = (await server.ssrLoadModule('/api/ai.ts')) as {
            POST: (request: Request) => Promise<Response>
          }
          const response = await POST(
            new Request('http://localhost/api/ai', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: Buffer.concat(chunks),
            }),
          )
          res.statusCode = response.status
          response.headers.forEach((value, key) => res.setHeader(key, value))
          res.end(await response.text())
        } catch (error) {
          next(error)
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss(), devApi()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  // In Docker on Windows, file changes don't reach the container as events,
  // so the dev server checks for them instead (VITE_POLL=true, set in
  // docker-compose.yml). Outside Docker nothing changes.
  server: process.env.VITE_POLL === 'true' ? { watch: { usePolling: true, interval: 300 } } : undefined,
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        // Libraries change far less often than app code: keep them in their
        // own files so browsers reuse them from cache across deploys.
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\/](react|react-dom|scheduler|react-router|react-router-dom|cookie|set-cookie-parser)[\/]/,
              priority: 20,
            },
          ],
        },
      },
    },
  },
})
