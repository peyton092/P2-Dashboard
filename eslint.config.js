import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'src-tauri/target', 'src-tauri/gen', 'ios', 'android']),
  {
    files: ['**/*.{js,jsx,mjs}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: {
        ...globals.browser,
        // Injected at build time by vite.config.js `define`.
        __APP_VERSION__: 'readonly',
        __BUILD_DATE__: 'readonly',
      },
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]', argsIgnorePattern: '^(_|[A-Z])' }],
    },
  },
  {
    // Node-side code: Cloud Functions, tooling scripts, build config.
    files: ['functions/**/*.js', 'scripts/**/*.{js,mjs}', '*.config.js'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['public/*sw.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    // shadcn-style primitives export variant helpers next to components.
    // DataContext also exports the seed data and the useData hook.
    files: ['src/components/ui/**', 'src/components/shared/legacy-badges.jsx', 'src/DataContext.jsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])
