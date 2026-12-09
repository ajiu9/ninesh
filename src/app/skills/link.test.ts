import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, describe, it } from 'node:test'
import { createDirLink, readLinkTarget, removeDirLink, sameDirLink } from './link'

const roots: string[] = []

function tempRoot(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'ninesh-link-'))
  roots.push(dir)
  return dir
}

after(() => {
  for (const dir of roots)
    rmSync(dir, { recursive: true, force: true })
})

describe('createDirLink', () => {
  it('links a directory and resolves through the link', () => {
    const root = tempRoot()
    const source = path.join(root, 'source')
    const target = path.join(root, 'target')

    mkdirSync(source)
    writeFileSync(path.join(source, 'file.txt'), 'hello')
    createDirLink(source, target)

    assert.equal(sameDirLink(target, source), true)
    assert.equal(path.resolve(readLinkTarget(target) as string), path.resolve(source))
    // the link is transparent: the file behind it is reachable
    assert.equal(existsSync(path.join(target, 'file.txt')), true)
  })

  it('handles paths that contain spaces', () => {
    const root = tempRoot()
    const source = path.join(root, 'a b', 'source')
    const target = path.join(root, 'c d', 'target')

    mkdirSync(source, { recursive: true })
    mkdirSync(path.dirname(target), { recursive: true })
    createDirLink(source, target)

    assert.equal(sameDirLink(target, source), true)
  })

  it('reports null for a real directory', () => {
    const root = tempRoot()
    const plain = path.join(root, 'plain')

    mkdirSync(plain)

    assert.equal(readLinkTarget(plain), null)
    assert.equal(sameDirLink(plain, plain), false)
  })
})

describe('removeDirLink', () => {
  it('removes the link but keeps the directory it points at', () => {
    const root = tempRoot()
    const source = path.join(root, 'source')
    const target = path.join(root, 'target')

    mkdirSync(source)
    writeFileSync(path.join(source, 'file.txt'), 'hello')
    createDirLink(source, target)

    removeDirLink(target)

    assert.equal(readLinkTarget(target), null)
    assert.equal(existsSync(target), false)
    assert.equal(existsSync(source), true)
    assert.equal(existsSync(path.join(source, 'file.txt')), true)
  })
})
