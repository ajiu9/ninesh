import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildInstallCommand, detectPackageManager, installLatest } from './update'

const REGISTRY = 'https://registry.npmjs.org'

describe('detectPackageManager', () => {
  it('detects pnpm from the global bin path', () => {
    const argv = ['node', '/Users/me/Library/pnpm/global/5/node_modules/ninesh/bin/index.js']

    assert.equal(detectPackageManager(argv), 'pnpm')
  })

  it('detects pnpm from a .pnpm store path', () => {
    const argv = ['node', '/Users/me/.local/share/pnpm/.pnpm/ninesh@2.2.0/node_modules/ninesh/bin/index.js']

    assert.equal(detectPackageManager(argv), 'pnpm')
  })

  it('detects yarn', () => {
    const argv = ['node', '/Users/me/.config/yarn/global/node_modules/ninesh/bin/index.js']

    assert.equal(detectPackageManager(argv), 'yarn')
  })

  it('defaults to npm', () => {
    assert.equal(detectPackageManager(['node', '/usr/local/lib/node_modules/ninesh/bin/index.js']), 'npm')
    // argv[1] can be missing when the module is used programmatically
    assert.equal(detectPackageManager(['node']), 'npm')
  })
})

describe('buildInstallCommand', () => {
  it('uses `pnpm add -g` for pnpm', () => {
    assert.deepEqual(buildInstallCommand('pnpm', 'ninesh', REGISTRY), {
      binary: 'pnpm',
      args: ['add', '-g', 'ninesh@latest', '--registry', REGISTRY],
    })
  })

  it('uses `npm install -g` for npm', () => {
    assert.deepEqual(buildInstallCommand('npm', 'ninesh', REGISTRY), {
      binary: 'npm',
      args: ['install', '-g', 'ninesh@latest', '--registry', REGISTRY],
    })
  })

  it('falls back to npm for yarn (berry dropped `global add`)', () => {
    assert.deepEqual(buildInstallCommand('yarn', 'ninesh', REGISTRY), {
      binary: 'npm',
      args: ['install', '-g', 'ninesh@latest', '--registry', REGISTRY],
    })
  })
})

describe('installLatest', () => {
  it('runs the package manager with the constructed command', async () => {
    const calls: string[][] = []

    await installLatest('pnpm', 'ninesh', REGISTRY, async (binary, args) => {
      calls.push([binary, ...args])
    })

    assert.deepEqual(calls, [['pnpm', 'add', '-g', 'ninesh@latest', '--registry', REGISTRY]])
  })

  it('propagates the runner error so the caller can report it', async () => {
    await assert.rejects(
      installLatest('npm', 'ninesh', REGISTRY, async () => {
        throw new Error('npm exploded')
      }),
      /npm exploded/,
    )
  })
})
