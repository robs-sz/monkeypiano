import css from '@eslint/css'
import local from './lint/no-comments.mjs'

export default [
  {
    files: ['src/**/*.css'],
    language: 'css/css',
    plugins: { css, local },
    rules: { 'local/no-comments': 'error' },
  },
]
