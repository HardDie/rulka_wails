// No hard-coded UI text: every visible string comes from lib/i18n.
// Scans the markup of every component for words outside `{…}` and for
// literal text in attributes the user can see or hear.
import {describe, expect, it} from 'vitest'

// Sources by path, read by Vite at test time.
const raw = (files: Record<string, unknown>) => files as Record<string, string>
const COMPONENTS = raw(import.meta.glob('./*.svelte', {query: '?raw', import: 'default', eager: true}))
const APP = raw(import.meta.glob('../App.svelte', {query: '?raw', import: 'default', eager: true}))
const LIB = raw(import.meta.glob(['../lib/*.ts', '!../lib/*.test.ts'], {query: '?raw', import: 'default', eager: true}))
const LETTER = /[A-Za-zА-Яа-яЁё]/

// Removes `{…}` expressions, nested braces included.
function dropExpressions(s: string): string {
  let out = ''
  let depth = 0
  for (const ch of s) {
    if (ch === '{') depth++
    else if (ch === '}') depth = Math.max(0, depth - 1)
    else if (depth === 0) out += ch
  }
  return out
}

// Visible text of a component's markup, one entry per text node.
export function markupText(source: string): string[] {
  const markup = source
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
  return dropExpressions(markup)
    .replace(/<[^>]*>/g, '\n')
    .split('\n')
    .map((s) => s.trim())
    .filter((s) => LETTER.test(s))
}

// Literal text in visible attributes (title, alt, placeholder, aria-label).
export function attributeText(source: string): string[] {
  const out: string[] = []
  for (const m of source.matchAll(/\b(title|alt|placeholder|aria-label)="([^"{]*)"/g)) {
    if (LETTER.test(m[2])) out.push(`${m[1]}="${m[2]}"`)
  }
  return out
}

const MARKUP = {...APP, ...COMPONENTS}

describe('hard-coded UI strings', () => {
  it('the scanner finds text nodes and attributes', () => {
    const sample = '<script>let a = "x"</script><div title="Hi">Hello {name} <b>{$t("K")}</b> : 12</div>'
    expect(markupText(sample)).toEqual(['Hello'])
    expect(attributeText(sample)).toEqual(['title="Hi"'])
  })

  it('scans every component and App.svelte', () => {
    expect(Object.keys(MARKUP)).toContain('../App.svelte')
    expect(Object.keys(MARKUP)).toContain('./Tooltip.svelte')
    expect(Object.keys(LIB)).toContain('../lib/i18n.ts')
  })

  it.each(Object.keys(MARKUP))('%s has none', (file) => {
    expect(markupText(MARKUP[file])).toEqual([])
    expect(attributeText(MARKUP[file])).toEqual([])
  })

  it('no Cyrillic outside the i18n tables', () => {
    for (const [f, src] of Object.entries({...MARKUP, ...LIB})) {
      expect(src, f).not.toMatch(/[А-Яа-яЁё]/)
    }
  })
})
