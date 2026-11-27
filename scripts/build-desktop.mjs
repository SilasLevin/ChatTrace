import { build } from 'esbuild'

await build({
  entryPoints: ['server/aiMiddleware.ts'],
  outfile: 'desktop/aiMiddleware.cjs',
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: false,
  minify: true,
  logLevel: 'info',
})
