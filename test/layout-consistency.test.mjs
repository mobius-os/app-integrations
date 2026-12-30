import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const theme = readFileSync(new URL('../theme.js', import.meta.url), 'utf8')
const index = readFileSync(new URL('../index.jsx', import.meta.url), 'utf8')

test('every management screen sits in the shared shell and column', () => {
  // AppShell and AppHeader give the title and the content one 760px column.
  assert.equal(index.match(/<AppShell\b/g)?.length, 1, 'one Screen component frames them all')
  assert.equal(index.match(/<Screen\b/g)?.length, 7)
  assert.match(index, /back=\{back && \{ label: backLabel\(/, 'the way back is named after its screen')
  assert.doesNotMatch(theme, /max-width:\s*760px/)
  assert.doesNotMatch(theme, /\.cx-(root|header|scroll|btn)/)
  assert.doesNotMatch(index, /<List\b[^>]*\binset\b/, 'lists are plain rows, not a box')
})
