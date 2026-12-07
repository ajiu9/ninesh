import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { stabilizeInstallPath } from './installPath'

describe('stabilizeInstallPath', () => {
  it('points pnpm global installs at the version-independent symlink', () => {
    const versioned = '/Users/me/Library/pnpm/global/5/.pnpm/ninesh@2.1.14/node_modules/ninesh/dist/plugins/zsh/plugins/jump.zsh'

    assert.equal(
      stabilizeInstallPath(versioned),
      '/Users/me/Library/pnpm/global/5/node_modules/ninesh/dist/plugins/zsh/plugins/jump.zsh',
    )
  })

  it('keeps the global root (including its store major) intact', () => {
    const versioned = '/home/me/.local/share/pnpm/global/5/.pnpm/ninesh@2.2.0/node_modules/ninesh/dist/plugins/zsh/index.zsh'

    assert.equal(
      stabilizeInstallPath(versioned),
      '/home/me/.local/share/pnpm/global/5/node_modules/ninesh/dist/plugins/zsh/index.zsh',
    )
  })

  it('leaves npm / yarn global paths alone (they carry no version)', () => {
    const npmPath = '/usr/local/lib/node_modules/ninesh/dist/plugins/zsh/index.zsh'
    assert.equal(stabilizeInstallPath(npmPath), npmPath)

    const yarnPath = '/Users/me/.config/yarn/global/node_modules/ninesh/dist/plugins/bash/index.sh'
    assert.equal(stabilizeInstallPath(yarnPath), yarnPath)
  })

  it('keeps the Windows separator instead of mixing separators', () => {
    const versioned = 'C:\\Users\\me\\AppData\\Local\\pnpm\\global\\5\\.pnpm\\ninesh@2.2.1\\node_modules\\ninesh\\dist\\plugins\\pwsh\\ninesh.ps1'

    assert.equal(
      stabilizeInstallPath(versioned),
      'C:\\Users\\me\\AppData\\Local\\pnpm\\global\\5\\node_modules\\ninesh\\dist\\plugins\\pwsh\\ninesh.ps1',
    )
  })

  it('returns anything that is not a versioned pnpm path unchanged', () => {
    for (const path of ['/Users/me/.ninesh/shell/jump.zsh', '~/.zshrc', 'ninesh jump'])
      assert.equal(stabilizeInstallPath(path), path)
  })
})
