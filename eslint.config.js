// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*', 'android/*', 'ios/*'] },
  // TypeScript already resolves the "@/..." and "@modules/..." path aliases (npm run typecheck).
  { rules: { 'import/no-unresolved': 'off' } },
]);
