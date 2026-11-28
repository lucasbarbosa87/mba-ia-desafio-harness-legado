// G2 (lint) e G5 (variáveis de ambiente). Sem supressão: ver G11 em scripts/gates.mjs.
import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import { defineConfig } from 'eslint/config'

// G5: acesso a process.env fora de api/src/config/ (todas as formas de escrever).
const processEnv = [
  "MemberExpression[object.name='process'][property.name='env']",
  "MemberExpression[object.name='process'][property.value='env']",
  "MemberExpression[object.property.name='process'][property.name='env']",
  "MemberExpression[object.property.name='process'][property.value='env']",
  "VariableDeclarator[init.name='process'] > ObjectPattern > Property[key.name='env']",
  "VariableDeclarator[init.name='process'] > ObjectPattern > Property[key.value='env']",
  "ImportDeclaration[source.value=/^(node:)?process$/] > ImportSpecifier[imported.name='env']",
  // apelidos: const p = process; p.env
  "VariableDeclarator[init.name='process']",
  "AssignmentExpression[right.name='process']",
]

// G5: acesso a import.meta.env fora de web/src/config/.
const importMetaEnv = [
  "MemberExpression[object.type='MetaProperty'][property.name='env']",
  "MemberExpression[object.type='MetaProperty'][property.value='env']",
  "VariableDeclarator[init.type='MetaProperty'] > ObjectPattern > Property[key.name='env']",
  "VariableDeclarator[init.type='MetaProperty'] > ObjectPattern > Property[key.value='env']",
  // apelidos: const m = import.meta; m.env
  "VariableDeclarator[init.type='MetaProperty']",
]

const ban = (selectors, message) => selectors.map((selector) => ({ selector, message }))

export default defineConfig(
  { ignores: ['**/node_modules/**', '**/dist/**', 'kit-gates/**', 'blackbox/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['api/**/*.ts', 'web/**/*.{ts,tsx}', 'scripts/**/*.mjs', '*.mjs'],
    linterOptions: { reportUnusedDisableDirectives: 'error', noInlineConfig: true },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { args: 'all', argsIgnorePattern: '^_', caughtErrors: 'all' }],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['scripts/**/*.mjs', '*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly', fetch: 'readonly', setTimeout: 'readonly' } },
  },
  {
    files: ['api/src/**/*.ts'],
    ignores: ['api/src/config/**'],
    rules: { 'no-restricted-syntax': ['error', ...ban(processEnv, 'G5: process.env só pode ser lido em api/src/config/')] },
  },
  {
    files: ['web/src/**/*.{ts,tsx}'],
    ignores: ['web/src/config/**'],
    rules: { 'no-restricted-syntax': ['error', ...ban(importMetaEnv, 'G5: import.meta.env só pode ser lido em web/src/config/')] },
  },
)
