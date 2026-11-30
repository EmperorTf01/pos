import { build } from 'esbuild';
await build({
  entryPoints: ['src/ai/entry.js'], bundle: true, minify: true, format: 'iife',
  globalName: 'PosAI', outfile: 'app/vendor/pos-ai.js', target: 'chrome120', legalComments: 'none'
});
console.log('built app/vendor/pos-ai.js');
