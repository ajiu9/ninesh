import type { Database } from './database'
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { search } from './match'

function makeDb(paths: string[]): Database {
  const entries: Database['entries'] = {}
  for (const dirPath of paths)
    entries[dirPath] = { weight: 1, lastVisited: Date.now() }
  return { entries }
}

/**
 * Regression cover for the Windows half of #14: the matcher used to split on
 * `/` only, so a `C:\...` path stayed a single segment and a query could match
 * characters scattered across the entire path.
 */
describe('search: path segments', () => {
  it('does not match across a whole Windows path', () => {
    const db = makeDb([
      'C:\\Users\\Administrator\\Documents\\deepseek-harness\\default-workspace',
    ])

    // `ninesh` is a subsequence of the full path but of no single directory
    const results = search('ninesh', db, 10, 'C:\\Users\\Administrator\\Code')

    assert.deepEqual(results, [])
  })

  it('matches the segment that actually contains the query', () => {
    const db = makeDb([
      'C:\\Users\\Administrator\\Documents\\deepseek-harness\\default-workspace',
      'C:\\Users\\Administrator\\Code\\github.com\\ajiu9\\ninesh',
    ])

    const results = search('ninesh', db, 10, 'C:\\Users\\Administrator\\Code')

    assert.equal(results.length, 1)
    assert.equal(results[0].path, 'C:\\Users\\Administrator\\Code\\github.com\\ajiu9\\ninesh')
  })

  it('still allows subsequence matches inside one segment', () => {
    const db = makeDb(['C:\\Users\\Administrator\\Code\\ninesh'])

    assert.equal(search('nnsh', db, 10, 'C:\\').length, 1)
  })

  it('keeps POSIX paths working', () => {
    const db = makeDb(['/home/me/Code/github.com/ajiu9/ninesh'])

    assert.equal(search('ninesh', db, 10, '/home/me/Code').length, 1)
    assert.deepEqual(search('ninesh', makeDb(['/home/me/Code/other']), 10, '/home/me'), [])
  })

  it('accepts mixed separators in one path', () => {
    const db = makeDb(['C:\\Users\\me/Code/ninesh'])

    assert.equal(search('ninesh', db, 10, 'C:\\Users\\me').length, 1)
  })
})
