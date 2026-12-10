import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import { after, describe, it } from 'node:test'
import { createDirLink, createJunction, readLinkTarget, removeDirLink, sameDirLink } from './link'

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

describe('createJunction', () => {
  // The junction is the fallback used when symlink() is refused (no
  // SeCreateSymbolicLinkPrivilege, i.e. the stock Windows default). Its
  // `mklink` invocation used to be rejected by cmd.exe outright (#31).
  it('links a directory without symlink privileges', { skip: process.platform !== 'win32' }, () => {
    const root = tempRoot()
    const source = path.join(root, 'src dir')
    const target = path.join(root, 'dst dir', 'link')

    mkdirSync(source, { recursive: true })
    writeFileSync(path.join(source, 'file.txt'), 'hello')
    mkdirSync(path.dirname(target), { recursive: true })

    createJunction(source, target)

    assert.equal(sameDirLink(target, source), true)
    assert.equal(existsSync(path.join(target, 'file.txt')), true)
  })

  it('keeps the source when the junction is removed', { skip: process.platform !== 'win32' }, () => {
    const root = tempRoot()
    const source = path.join(root, 'source')
    const target = path.join(root, 'target')

    mkdirSync(source)
    createJunction(source, target)
    removeDirLink(target)

    assert.equal(readLinkTarget(target), null)
    assert.equal(existsSync(source), true)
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
