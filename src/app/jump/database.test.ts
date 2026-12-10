import type { Database } from './database'
import assert from 'node:assert/strict'
import path from 'node:path'
import process from 'node:process'
import { describe, it } from 'node:test'
import { migrateSeparators, shouldExclude, toDbKey } from './database'

function makeDb(entries: Database['entries']): Database {
  return { entries }
}

describe('toDbKey', () => {
  it('resolves on the current platform without touching separators', () => {
    // On POSIX a literal backslash is a legal filename character, so it must
    // survive untouched (Windows normalisation is applied on win32 only).
    const expected = process.platform === 'win32'
      ? path.resolve('some/dir').replace(/\\/g, '/')
      : path.resolve('some/dir')

    assert.equal(toDbKey('some/dir'), expected)
  })
})

describe('shouldExclude', () => {
  it('drops paths that end in bin or sbin', () => {
    // These two patterns used to require a separator *after* the name, so they
    // never matched and every `.../bin` ended up in the database (#36).
    assert.equal(shouldExclude('E:/work/bin'), true)
    assert.equal(shouldExclude('E:/work/sbin'), true)
    assert.equal(shouldExclude('C:\\tools\\bin'), true)
    assert.equal(shouldExclude('/usr/local/bin'), true)
  })

  it('keeps directories that merely contain "bin"', () => {
    assert.equal(shouldExclude('E:/work/binary'), false)
    assert.equal(shouldExclude('E:/work/nine-bin'), false)
    assert.equal(shouldExclude('E:/work/bins'), false)
  })

  it('keeps filtering version-manager directories', () => {
    assert.equal(shouldExclude('C:/Users/me/.nvm'), true)
    assert.equal(shouldExclude('C:/Users/me/.local/bin'), true)
  })
})

describe('migrateSeparators', () => {
  it('rewrites legacy Windows keys to forward slashes', () => {
    const db = makeDb({
      'C:\\Users\\me\\Code': { weight: 3, lastVisited: 1 },
    })

    assert.equal(migrateSeparators(db), true)
    assert.deepEqual(db.entries, {
      'C:/Users/me/Code': { weight: 3, lastVisited: 1 },
    })
  })

  it('merges a key that exists with both spellings', () => {
    const db = makeDb({
      'C:\\Users\\me': { weight: 2, lastVisited: 10 },
      'C:/Users/me': { weight: 5, lastVisited: 20 },
    })

    assert.equal(migrateSeparators(db), true)
    assert.deepEqual(db.entries, {
      'C:/Users/me': { weight: 5, lastVisited: 20 },
    })
  })

  it('leaves a clean database untouched', () => {
    const db = makeDb({
      '/home/me/code': { weight: 1, lastVisited: 1 },
    })

    assert.equal(migrateSeparators(db), false)
    assert.deepEqual(Object.keys(db.entries), ['/home/me/code'])
  })
})
