import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
test('likha-plugin-grapesjs v0.1.0 source exports bidirectional GrapesJS API', () => {
  const src = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8')
  assert.ok(src.includes('export function importFromGrapesJS'))
  assert.ok(src.includes('export function exportToGrapesJS'))
})
