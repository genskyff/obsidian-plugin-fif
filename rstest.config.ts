import { withRsbuildConfig } from '@rstest/adapter-rsbuild';
import { defineConfig } from '@rstest/core';

// Docs: https://rstest.rs/config/
export default defineConfig({
  extends: withRsbuildConfig({
    // The plugin is bundled as a CommonJS library, which the test runtime cannot evaluate
    modifyRsbuildConfig: (config) => ({ ...config, tools: {} }),
  }),
  setupFiles: ['./rstest.setup.ts'],
  passWithNoTests: true,
});
