import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'
import { readLinkTarget, sameDirLink } from './link'
import { syncToTarget, unsyncFromTarget } from './run'

const roots: string[] = []

function tempRoot(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'ninesh-skills-'))
  roots.push(dir)
  return dir
}

function makeSkill(root: string, name: string): string {
  const dir = path.join(root, name)
  mkdirSync(dir, { recursive: true })
  writeFileSync(path.join(dir, 'SKILL.md'), `# ${name}`)
  return dir
}

after(() => {
  for (const dir of roots)
    rmSync(dir, { recursive: true, force: true })
})

describe('syncToTarget', () => {
  it('links every skill directory into the target', () => {
    const root = tempRoot()
    const source = path.join(root, 'skills')
    const target = path.join(root, 'app', 'skills')

    makeSkill(source, 'alpha')
    makeSkill(source, 'beta')
    mkdirSync(target, { recursive: true })

    const result = syncToTarget(source, target)

    assert.deepEqual(result.created.sort(), ['alpha', 'beta'])
    assert.deepEqual(result.skipped, [])
    assert.deepEqual(result.deadCleaned, [])
    assert.equal(sameDirLink(path.join(target, 'alpha'), path.join(source, 'alpha')), true)
    // the link is usable
    assert.equal(existsSync(path.join(target, 'beta', 'SKILL.md')), true)
  })

  it('is idempotent: a second run skips everything', () => {
    const root = tempRoot()
    const source = path.join(root, 'skills')
    const target = path.join(root, 'app', 'skills')

    makeSkill(source, 'alpha')
    mkdirSync(target, { recursive: true })
    syncToTarget(source, target)

    const second = syncToTarget(source, target)

    assert.deepEqual(second.created, [])
    assert.deepEqual(second.skipped, ['alpha'])
    assert.deepEqual(second.backedUp, [])
  })

  it('backs up a real directory and replaces it with a link', () => {
    const root = tempRoot()
    const source = path.join(root, 'skills')
    const target = path.join(root, 'app', 'skills')

    makeSkill(source, 'alpha')
    const existing = path.join(target, 'alpha')
    mkdirSync(existing, { recursive: true })
    writeFileSync(path.join(existing, 'local.txt'), 'keep me')

    const result = syncToTarget(source, target)

    assert.deepEqual(result.backedUp, ['alpha'])
    assert.equal(sameDirLink(path.join(target, 'alpha'), path.join(source, 'alpha')), true)
    assert.equal(existsSync(path.join(target, 'alpha.bak', 'local.txt')), true)
  })

  it('replaces a link that points somewhere else', () => {
    const root = tempRoot()
    const source = path.join(root, 'skills')
    const target = path.join(root, 'app', 'skills')
    const other = path.join(root, 'other')

    makeSkill(source, 'alpha')
    makeSkill(other, 'alpha')
    mkdirSync(target, { recursive: true })

    const result = syncToTarget(other, target)

    assert.deepEqual(result.created, ['alpha'])
    assert.equal(sameDirLink(path.join(target, 'alpha'), path.join(other, 'alpha')), true)

    // now point the same target at a different source
    const next = syncToTarget(source, target)

    assert.deepEqual(next.created, ['alpha'])
    assert.equal(sameDirLink(path.join(target, 'alpha'), path.join(source, 'alpha')), true)
  })
})

describe('unsyncFromTarget', () => {
  it('removes only the links that point into the source tree', () => {
    const root = tempRoot()
    const source = path.join(root, 'skills')
    const other = path.join(root, 'other')
    const target = path.join(root, 'app', 'skills')

    makeSkill(source, 'alpha')
    makeSkill(other, 'beta')
    mkdirSync(target, { recursive: true })
    syncToTarget(source, target)
    syncToTarget(other, target)

    const removed = unsyncFromTarget(source, target)

    assert.deepEqual(removed, ['alpha'])
    assert.equal(readLinkTarget(path.join(target, 'alpha')), null)
    // the other link is untouched
    assert.equal(sameDirLink(path.join(target, 'beta'), path.join(other, 'beta')), true)
    // the source directory survived
    assert.equal(existsSync(path.join(source, 'alpha', 'SKILL.md')), true)
  })
})
