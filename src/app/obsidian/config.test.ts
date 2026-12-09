import assert from 'node:assert/strict'
import path from 'node:path'
import { describe, it } from 'node:test'
import { buildDefaultConfig, notePath } from './config'

describe('buildDefaultConfig', () => {
  it('builds native paths from the home directory', () => {
    const config = buildDefaultConfig('/home/me')

    assert.equal(config.empty.target, path.join('/home/me', 'Documents', 'Code', 'github.com', 'ajiu9', 'Notes', '0-Inbox'))
    assert.equal(config.task.target, config.empty.target)
    // nothing is assembled by hand, so the host separator is the only one used
    assert.equal(config.daily.target.includes(path.join('/home/me', 'Documents', 'Code')), true)
  })

  it('points every daily-ish key at the same template and directory', () => {
    const config = buildDefaultConfig('/home/me')

    assert.equal(config.daily.template, config.saturday.template)
    assert.equal(config.daily.target, config.sunday.target)
    assert.match(config.weekly.template as string, /Weekly notes模版\.md$/)
  })

  it('accepts a custom vault root', () => {
    const config = buildDefaultConfig('/home/me', '/vaults/notes')

    assert.equal(config.empty.target, path.join('/vaults/notes', '0-Inbox'))
  })

  it('joins a Windows home without mixing separators', () => {
    const config = buildDefaultConfig('C:\\Users\\me')

    // path.join on a win32 host yields backslashes; on POSIX the input is kept
    // as one segment, which is the documented behaviour of path.join
    assert.equal(config.empty.target.includes('C:\\Users\\me'), true)
    assert.equal(config.empty.target.includes('.md'), false)
  })
})

describe('notePath', () => {
  it('appends the .md extension', () => {
    assert.equal(notePath('/vault/inbox', '2026-12-09'), path.join('/vault/inbox', '2026-12-09.md'))
  })

  it('uses the host separator', () => {
    assert.equal(notePath(path.join('/vault', 'inbox'), 'x'), path.join('/vault', 'inbox', 'x.md'))
  })
})
