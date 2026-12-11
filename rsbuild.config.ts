import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginTailwindcss } from '@rsbuild/plugin-tailwindcss';
import { pluginTypeCheck } from '@rsbuild/plugin-type-check';

// Docs: https://rsbuild.rs/config/
export default defineConfig(({ env }) => ({
  plugins: [pluginReact({ reactCompiler: true }), pluginTailwindcss(), pluginTypeCheck()],
  source: {
    entry: { main: './src/main.ts' },
  },
  // Obsidian loads exactly three files from the plugin folder: main.js, styles.css, manifest.json
  output: {
    distPath: { js: '', css: '' },
    filename: { js: 'main.js', css: 'styles.css' },
    filenameHash: false,
    // Node.js only exists in the desktop app, where the plugin loads its modules on demand
    externals: {
      obsidian: 'commonjs obsidian',
      'node:child_process': 'commonjs child_process',
      'node:fs/promises': 'commonjs fs/promises',
    },
    legalComments: 'none',
    copy: [{ from: 'manifest.json' }],
    // Obsidian writes the plugin's data.json next to main.js
    cleanDistPath: { keep: [/data\.json$/] },
    sourceMap: { js: env === 'development' ? 'inline-source-map' : false },
  },
  splitChunks: false,
  tools: {
    htmlPlugin: false,
    rspack: {
      output: { library: { type: 'commonjs2' } },
    },
  },
}));
