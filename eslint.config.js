import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist', 'shots', 'src/assets'] },
  js.configs.recommended,
  { files: ['src/**'], languageOptions: { globals: globals.browser } },
  { files: ['src/world/worker/**'], languageOptions: { globals: globals.worker } },
  { files: ['*.js', 'scripts/**', 'tests/**'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
  { rules: { 'no-empty': ['error', { allowEmptyCatch: true }], eqeqeq: 'off' } },
];
