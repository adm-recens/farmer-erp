import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['packages/**/*.ts', 'modules/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['@farmer/module-*'] }],
    },
  },
  {
    files: ['modules/**/*.ts', 'modules/**/*.tsx'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['@farmer/module-*:other'] }],
    },
  },
);
