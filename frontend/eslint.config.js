import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // Leading-underscore names are deliberate discards. The main use is the
      // omit-a-key idiom: `const { [id]: _drop, ...rest } = state`.
      '@typescript-eslint/no-unused-vars': ['error', {
        argsIgnorePattern: '^_',
        varsIgnorePattern: '^_',
        caughtErrorsIgnorePattern: '^_',
        destructuredArrayIgnorePattern: '^_',
        ignoreRestSiblings: true,
      }],

      // ── Warnings, not errors — CI gates on errors only ─────────────────────
      // Each of these flags a real smell, but one whose fix is a refactor
      // rather than a correction. They are visible in `npm run lint` output
      // and should be worked down; they do not block a deploy.

      // Fires on the "seed a dialog's form state from the row being edited"
      // pattern used across the settings, billing and task forms. The correct
      // fix is remounting via `key`, which changes focus and scroll behaviour
      // in each dialog and needs to be verified per form.
      'react-hooks/set-state-in-effect': 'warn',
      // A module exporting both a component and a constant breaks Fast Refresh
      // for that file. Dev-experience only; no effect on a production build.
      'react-refresh/only-export-components': 'warn',
      // React Compiler cannot verify these hand-written memos. Correct as
      // written; the rule wants them expressed differently.
      'react-hooks/preserve-manual-memoization': 'warn',
    },
  },
])
