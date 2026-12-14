import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { expandAlias, invalidRemoteMessage, isGitRemote, remoteKey } from './remote'

describe('isGitRemote', () => {
  it('accepts the supported spellings', () => {
    for (const input of [
      'https://github.com/ajiu9/ninesh.git',
      'http://git.example.com/a/b',
      'ssh://git@github.com/ajiu9/ninesh.git',
      'git@github.com:ajiu9/ninesh.git',
      'deploy@host:repo.git',
    ])
      assert.equal(isGitRemote(input), true, input)
  })

  it('rejects local paths, which used to be "repaired" into a URL', () => {
    for (const input of [
      'C:\\Users\\me\\local-repo',
      '/home/me/local-repo',
      '../local-repo',
      './repo',
      'local-repo',
      'file:///C:/tmp/repo',
      'github://ajiu9/ninesh', // alias, expanded before this check
    ])
      assert.equal(isGitRemote(input), false, input)
  })
})

describe('expandAlias', () => {
  const aliases = { 'github://': 'https://github.com/' }

  it('expands a configured alias and appends .git', () => {
    assert.equal(expandAlias('github://ajiu9/ninesh', aliases), 'https://github.com/ajiu9/ninesh.git')
  })

  it('leaves other values untouched', () => {
    assert.equal(expandAlias('https://github.com/a/b.git', aliases), 'https://github.com/a/b.git')
  })
})

describe('remoteKey', () => {
  it('strips the scheme and the .git suffix', () => {
    assert.deepEqual(remoteKey('https://github.com/ajiu9/ninesh.git'), { key: 'github.com/ajiu9/ninesh' })
  })

  it('normalises scp-style remotes through parseGitUrl', () => {
    assert.deepEqual(remoteKey('git@github.com:ajiu9/ninesh.git'), { key: 'github.com/ajiu9/ninesh' })
  })

  it('throws for something parseGitUrl cannot turn into a URL', () => {
    assert.throws(() => remoteKey('ssh://'), /not a git remote/)
  })
})

describe('invalidRemoteMessage', () => {
  it('names the culprit and the accepted forms', () => {
    const message = invalidRemoteMessage('C:\\repos\\x')

    assert.match(message, /C:\\repos\\x/)
    assert.match(message, /https:\/\//)
    assert.match(message, /git clone/)
  })
})
