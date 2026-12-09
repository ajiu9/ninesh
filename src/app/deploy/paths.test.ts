import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { suggestDeployPaths } from './paths'

const base = {
  home: 'C:\\Users\\me',
  gitHost: 'github.com',
  owner: 'ajiu9',
  repoName: 'ninesh',
}

describe('suggestDeployPaths', () => {
  it('uses home-relative paths on Windows', () => {
    const { sourceDir, targetDir } = suggestDeployPaths({ ...base, platform: 'win32' })

    assert.equal(sourceDir, 'C:\\Users\\me\\Code\\github.com\\ajiu9\\ninesh')
    assert.equal(targetDir, 'C:\\Users\\me\\deploy\\ninesh')
    // no drive-relative `/root` or `/usr` leftovers
    assert.equal(sourceDir.includes('/root/'), false)
    assert.equal(targetDir.includes('/usr/'), false)
  })

  it('keeps the Linux server layout on linux', () => {
    const { sourceDir, targetDir } = suggestDeployPaths({ ...base, platform: 'linux' })

    assert.equal(sourceDir, '/root/Code/github.com/ajiu9/ninesh')
    assert.equal(targetDir, '/usr/share/nginx/html/ninesh')
  })

  it('keeps the Linux layout on darwin too (it is a server command)', () => {
    const { sourceDir } = suggestDeployPaths({ ...base, platform: 'darwin' })

    assert.equal(sourceDir, '/root/Code/github.com/ajiu9/ninesh')
  })
})
