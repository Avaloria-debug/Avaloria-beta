// ESLint para CI (npm ci && npx eslint .; versiones fijas en package.json y package-lock.json). Solo errores reales rompen el workflow.
import globals from 'globals';
import { REGLAS as REGLAS_ALMACEN } from './tools/almacen-reglas.mjs';

export default [
  { ignores: ['_site/**', 'node_modules/**'] },
  { linterOptions: { reportUnusedDisableDirectives: 'off' } }, // los eslint-disable vienen del repo de origen, con otra config
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...globals.node, ...globals.serviceworker } },
    rules: {
      'no-undef': 'error',
      'no-dupe-keys': 'error',
      'no-dupe-else-if': 'error',
      'no-redeclare': 'error',
      'no-self-assign': 'error',
      'no-unsafe-finally': 'error',
      'no-loss-of-precision': 'error',
      'use-isnan': 'error',
      'valid-typeof': 'error',
      'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }], // `_x` = descartado a propósito
      'no-unreachable': 'warn',
    },
  },
  // Guardia de sintaxis: el código que corre en el navegador tiene que entrar en ES2022 (el mínimo declarado en tools/navegador-minimo.json).
  { files: ['narrador/**/*.js', 'js/**/*.js', 'core/**/*.js', 'sw.js'], languageOptions: { ecmaVersion: 2022 } },
  // H1: el almacenamiento del navegador solo se nombra en narrador/almacen.js (ver tools/almacen-reglas.mjs).
  { files: ['narrador/**/*.js', 'js/**/*.js', 'core/**/*.js', 'sw.js'], rules: REGLAS_ALMACEN },
  { files: ['narrador/almacen.js'], rules: { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' } },
];
