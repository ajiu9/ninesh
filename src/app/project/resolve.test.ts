import type { ResolveContext } from './resolve'
import assert from 'node:assert/strict'
import path from 'node:path'
import { describe, it } from 'node:test'
import { resolveBaseDir, resolveBaseDirs } from './resolve'

const posixCtx: ResolveContext = {
  configPath: '/home/me/.ninesh/config.json',
  home: '/home/me',
  cwd: '/work/current',
}

const winCtx: ResolveContext = {
  configPath: 'C:\\Users\\me\\.ninesh\\config.json',
  home: 'C:\\Users\\me',
  cwd: 'C:\\Windows\\Temp',
}

/**
 * Regression cover for #14 bug 3: a drive-letter base directory was joined
 * onto the cwd (`C:\Windows\Temp\C:\Users\me\Code`).
 */
describe('resolveBaseDir', () => {
  it('keeps POSIX absolute paths as-is', () => {
    assert.equal(resolveBaseDir('/srv/code', posixCtx, path.posix), '/srv/code')
  })

  it('keeps Windows absolute paths as-is', () => {
    assert.equal(
      resolveBaseDir('C:\\Users\\Administrator\\Code', winCtx, path.win32),
      'C:\\Users\\Administrator\\Code',
    )
  })

  it('keeps UNC paths as-is', () => {
    assert.equal(
      resolveBaseDir('\\\\server\\share\\code', winCtx, path.win32),
      '\\\\server\\share\\code',
    )
  })

  it('expands ~ to the home directory', () => {
    assert.equal(resolveBaseDir('~/Code', posixCtx, path.posix), '/home/me/Code')
    assert.equal(resolveBaseDir('~', posixCtx, path.posix), '/home/me')
    assert.equal(resolveBaseDir('~/Code', winCtx, path.win32), 'C:\\Users\\me\\Code')
    assert.equal(resolveBaseDir('~\\Code', winCtx, path.win32), 'C:\\Users\\me\\Code')
  })

  it('resolves ./ against the config file directory', () => {
    assert.equal(resolveBaseDir('./code', posixCtx, path.posix), '/home/me/.ninesh/code')
    assert.equal(
      resolveBaseDir('.\\code', winCtx, path.win32),
      'C:\\Users\\me\\.ninesh\\code',
    )
  })

  it('resolves bare relative entries against the cwd', () => {
    assert.equal(resolveBaseDir('code', posixCtx, path.posix), '/work/current/code')
    assert.equal(
      resolveBaseDir('code', winCtx, path.win32),
      'C:\\Windows\\Temp\\code',
    )
  })
})

describe('resolveBaseDirs', () => {
  it('maps every entry', () => {
    assert.deepEqual(
      resolveBaseDirs(['/srv/code', '~/Code', 'code'], posixCtx, path.posix),
      ['/srv/code', '/home/me/Code', '/work/current/code'],
    )
  })
})
