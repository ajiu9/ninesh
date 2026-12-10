import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { toPosixSourcePath } from './run'

/**
 * `init --zsh/--bash` writes into `~/.zshrc` / `~/.bashrc`, which on Windows is
 * only read by Git Bash / MSYS. A native `E:\Code\...` source line cannot be
 * sourced there (#39).
 */
describe('toPosixSourcePath', () => {
  it('rewrites a Windows path into the MSYS form', () => {
    assert.equal(
      toPosixSourcePath('E:\\Code\\ninesh\\dist\\plugins\\zsh', 'win32'),
      '/e/Code/ninesh/dist/plugins/zsh',
    )
  })

  it('handles a path with spaces', () => {
    assert.equal(
      toPosixSourcePath('C:\\Program Files\\ninesh\\plugins', 'win32'),
      '/c/Program Files/ninesh/plugins',
    )
  })

  it('leaves POSIX paths untouched', () => {
    assert.equal(toPosixSourcePath('/usr/local/lib/ninesh', 'linux'), '/usr/local/lib/ninesh')
    assert.equal(toPosixSourcePath('/home/me/.ninesh', 'darwin'), '/home/me/.ninesh')
  })

  it('leaves already-POSIX-looking paths alone on win32', () => {
    assert.equal(toPosixSourcePath('/e/Code/ninesh', 'win32'), '/e/Code/ninesh')
  })
})
