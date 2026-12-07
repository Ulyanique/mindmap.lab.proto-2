// Flat config (ESLint 9+). Проверяет стиль и типичные ошибки React/TS поверх
// того, что уже ловит `tsc --strict` — см. AGENTS.md, раздел «Инструменты».
//
// Из `eslint-plugin-react-hooks` v7 сознательно включены только два классических
// правила (rules-of-hooks, exhaustive-deps), а не весь `configs.recommended`:
// тот с v7 тянет новые проверки для React Compiler (`react-hooks/refs`,
// `react-hooks/set-state-in-effect`), которые ругаются на намеренные, рабочие
// паттерны этого проекта (ref с «последним» значением для обработчиков указателя
// в Canvas, синхронизация локального состояния формы с пропом в Inspector) —
// переписывать их ради линтера, рискуя регрессией в hot path рендера холста,
// не стоит того на этом этапе.
import js from '@eslint/js';
import tseslint from '@typescript-eslint/eslint-plugin';
import tsParser from '@typescript-eslint/parser';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default [
  { ignores: ['dist', 'node_modules', 'coverage'] },
  js.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: { jsx: true },
      },
      globals: { ...globals.browser, ...globals.es2021 },
    },
    plugins: {
      '@typescript-eslint': tseslint,
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...tseslint.configs.recommended.rules,
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      // Непокрытые/неиспользуемые переменные уже ловит tsc --strict
      // (noUnusedLocals/noUnusedParameters) — не дублируем здесь.
      'no-unused-vars': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      // `tsc --strict` уже проверяет необъявленные идентификаторы и понимает
      // глобальные типы из `@types/react`/DOM lib (React.PointerEvent, ParentNode,
      // SVGSVGElement…), которые `no-undef` в чистом ESLint не видит и путает
      // с ошибками — стандартная рекомендация typescript-eslint отключать его.
      'no-undef': 'off',
      '@typescript-eslint/no-explicit-any': 'error', // см. AGENTS.md: «Без any»
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },
  {
    files: ['vite.config.ts', 'vitest.config.ts'],
    languageOptions: { globals: globals.node },
  },
  prettier,
];
