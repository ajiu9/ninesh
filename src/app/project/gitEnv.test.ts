import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildGitEnv, isSshRemote } from './gitEnv'

const HELPER = 'C:\\Program Files\\ninesh\\dist\\command\\ssh.js'
const NODE = 'C:\\Program Files\\nodejs\\node.exe'
const BASE = { PATH: '/usr/bin', GIT_SSH: '/old/helper' }

describe('isSshRemote', () => {
  it('recognises the scp-like spelling', () => {
    assert.equal(isSshRemote('git@github.com:ajiu9/ninesh.git'), true)
    assert.equal(isSshRemote('deploy@example.com:repo.git'), true)
  })

  it('recognises ssh:// URLs', () => {
    assert.equal(isSshRemote('ssh://git@github.com/ajiu9/ninesh.git'), true)
  })

  it('leaves HTTP(S) and local paths alone', () => {
    assert.equal(isSshRemote('https://github.com/ajiu9/ninesh.git'), false)
    assert.equal(isSshRemote('http://example.com/x.git'), false)
    assert.equal(isSshRemote('C:\\repos\\ninesh'), false)
  })
})

describe('buildGitEnv', () => {
  it('sets GIT_SSH_COMMAND for an SSH remote, quoting both paths', () => {
    const env = buildGitEnv('git@github.com:ajiu9/ninesh.git', {
      helperPath: HELPER,
      nodePath: NODE,
      base: BASE,
    })

    assert.equal(env.GIT_SSH_COMMAND, `'${NODE}' '${HELPER}'`)
    // the inherited environment is kept
    assert.equal(env.PATH, '/usr/bin')
    // the old `GIT_SSH` variable is no longer used
    assert.equal(env.GIT_SSH, '/old/helper')
  })

  it('escapes single quotes in the install path', () => {
    const env = buildGitEnv('git@github.com:ajiu9/ninesh.git', {
      helperPath: '/Users/o\'brien/ninesh/ssh.js',
      nodePath: '/usr/bin/node',
      base: {},
    })

    // '…'\''…' is the POSIX way to put a literal quote inside single quotes
    assert.equal(env.GIT_SSH_COMMAND, `'/usr/bin/node' '/Users/o'\\''brien/ninesh/ssh.js'`)
  })

  it('does not touch the environment for an HTTPS remote', () => {
    const env = buildGitEnv('https://github.com/ajiu9/ninesh.git', {
      helperPath: HELPER,
      nodePath: NODE,
      base: BASE,
    })

    assert.equal(env.GIT_SSH_COMMAND, undefined)
  })

  it('defaults to the running node binary', () => {
    const env = buildGitEnv('ssh://git@example.com/x.git', { helperPath: HELPER, base: BASE })

    assert.match(env.GIT_SSH_COMMAND as string, /^'.+' '.+'$/)
    assert.ok((env.GIT_SSH_COMMAND as string).endsWith(`'${HELPER}'`))
  })
})
