/**
 * @fileoverview Standalone Bidirectional GrapesJS Connector for Likha Web (v0.1.0).
 *
 * Imports upstream GrapesJS ProjectData JSON safely into Likha Web and exports
 * Likha Web projects to clean portable GrapesJS JSON with an explicit
 * compatibility report accounting for Likha-only extensions.
 */
// Likha Web — Copyright (c) 2026 Likha / Asensado. AGPL-3.0-only.

export interface GrapesJsCompatibilityReport {
  translated: string[]
  omitted: string[]
  warnings: string[]
}

const FORBIDDEN_TAGS = new Set(['script', 'object', 'embed', 'base', 'meta', 'link', 'style', 'svg', 'math'])

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v))
}

/** Imports and sanitizes an upstream GrapesJS ProjectData JSON object. */
export function importFromGrapesJS(raw: unknown, fallbackName = 'Imported GrapesJS Site') {
  if (!isObj(raw) || !Array.isArray(raw.pages) || !raw.pages.length) {
    throw new Error('GrapesJS project JSON must contain a non-empty pages array.')
  }
  const warnings: string[] = []
  let stripped = 0
  const sanitize = (node: unknown, depth = 0): unknown => {
    if (depth > 70) throw new Error('GrapesJS project exceeds safe nesting depth.')
    if (Array.isArray(node)) return node.map(n => sanitize(n, depth + 1)).filter(n => n !== null)
    if (!isObj(node)) return node
    const tag = typeof node.tagName === 'string' ? node.tagName.toLowerCase() : ''
    if (FORBIDDEN_TAGS.has(tag)) { stripped++; return null }
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(node)) {
      if (['__proto__', 'constructor', 'prototype', 'script', 'scripts'].includes(k.toLowerCase())) { stripped++; continue }
      out[k] = typeof v === 'object' && v !== null ? sanitize(v, depth + 1) : v
    }
    return out
  }
  const pages = raw.pages.map((p, i) => {
    const clean = sanitize(p, 1)
    const obj = isObj(clean) ? clean : {}
    return { ...obj, id: typeof obj.id === 'string' && obj.id ? obj.id : `page-${i + 1}` }
  })
  if (stripped) warnings.push(`Removed ${stripped} unsafe node(s) or attribute(s).`)
  return { name: fallbackName, data: { pages, styles: Array.isArray(raw.styles) ? raw.styles : [], assets: Array.isArray(raw.assets) ? raw.assets : [] }, warnings }
}

/** Exports Likha Web ProjectData to portable upstream GrapesJS JSON with explicit compatibility accounting. */
export function exportToGrapesJS(projectName: string, data: Record<string, unknown>): { filename: string; payload: Record<string, unknown>; report: GrapesJsCompatibilityReport } {
  const pages = Array.isArray(data.pages) ? structuredClone(data.pages) : []
  if (!pages.length) throw new Error('Cannot export an empty project to GrapesJS.')
  const styles: unknown[] = Array.isArray(data.styles) ? structuredClone(data.styles) : []
  const report: GrapesJsCompatibilityReport = { translated: [], omitted: [], warnings: [] }
  const tokens = Array.isArray(data.vibeTokens) ? data.vibeTokens.filter(isObj) : []
  if (tokens.length) {
    const map: Record<string, string> = {}
    for (const t of tokens) if (typeof t.name === 'string' && typeof t.value === 'string') map[t.name.startsWith('--') ? t.name : `--${t.name}`] = t.value
    styles.unshift({ selectors: [':root'], style: map })
    report.translated.push(`${tokens.length} design token(s) inlined into :root`)
  }
  if (isObj(data.vibeCms) && Array.isArray(data.vibeCms.collections) && data.vibeCms.collections.length) {
    report.omitted.push(`vibeCms (${data.vibeCms.collections.length} collection(s))`)
    report.warnings.push('Local CMS schemas were omitted because vanilla GrapesJS does not include Likha CMS.')
  }
  return {
    filename: `${(projectName.toLowerCase().replace(/[^a-z0-9-]+/g, '-') || 'likha-site')}.grapesjs.json`,
    payload: { pages, styles, assets: Array.isArray(data.assets) ? data.assets : [] },
    report,
  }
}
