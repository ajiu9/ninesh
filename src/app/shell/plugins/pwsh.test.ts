import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import {
  buildProfileBlock,
  countMarkers,
  hasUnbalancedBlock,
  initPwsh,
  installPwshIntegration,
  PROFILE_MARKER,
  resolvePwshProfile,
  resolvePwshProfiles,
  stripProfileBlock,
} from './pwsh'

let workDir = ''
let scriptPath = ''
let profilePath = ''

before(() => {
  workDir = mkdtempSync(path.join(tmpdir(), 'ninesh-pwsh-'))
  scriptPath = path.join(workDir, 'plugins', 'ninesh.ps1')
  profilePath = path.join(workDir, 'Documents', 'PowerShell', 'Microsoft.PowerShell_profile.ps1')

  mkdirSync(path.dirname(scriptPath), { recursive: true })
  writeFileSync(scriptPath, '# ninesh powershell plugin\n', 'utf-8')
})

after(() => {
  rmSync(workDir, { recursive: true, force: true })
})

describe('buildProfileBlock', () => {
  it('single-quotes the script path', () => {
    const block = buildProfileBlock('C:\\Program Files\\ninesh\\ninesh.ps1')

    assert.match(block, /^# <<< ninesh pwsh initialize <<<\n/)
    assert.ok(block.includes(`. 'C:\\Program Files\\ninesh\\ninesh.ps1'`))
    assert.equal(countMarkers(block), 2)
  })

  it('doubles single quotes so the path stays literal', () => {
    const block = buildProfileBlock('C:\\it\'s here\\ninesh.ps1')

    assert.ok(block.includes(`. 'C:\\it''s here\\ninesh.ps1'`))
  })
})

describe('installPwshIntegration', () => {
  it('creates the profile directory and writes the block', () => {
    assert.equal(installPwshIntegration(profilePath, scriptPath), 'installed')

    const content = readFileSync(profilePath, 'utf-8')
    assert.equal(countMarkers(content), 2)
    assert.ok(content.includes(scriptPath))
  })

  it('replaces its own block instead of appending a second one', () => {
    installPwshIntegration(profilePath, scriptPath)
    installPwshIntegration(profilePath, scriptPath)

    const content = readFileSync(profilePath, 'utf-8')
    assert.equal(countMarkers(content), 2)
  })

  it('preserves user content around the block and CRLF line endings', () => {
    writeFileSync(
      profilePath,
      [
        '# my profile',
        'Set-Alias ll Get-ChildItem',
        '',
      ].join('\r\n'),
      'utf-8',
    )

    installPwshIntegration(profilePath, scriptPath)
    const withBlock = readFileSync(profilePath, 'utf-8')
    assert.ok(withBlock.startsWith('# my profile\r\nSet-Alias ll Get-ChildItem'))
    assert.equal(countMarkers(withBlock), 2)

    // A second run must be a no-op for the user's own lines
    installPwshIntegration(profilePath, scriptPath)
    const second = readFileSync(profilePath, 'utf-8')
    assert.equal(second.split('# my profile').length - 1, 1)
    assert.equal(countMarkers(second), 2)
  })

  it('survives a missing profile file', () => {
    const missing = path.join(workDir, 'fresh', 'profile.ps1')
    rmSync(path.dirname(missing), { recursive: true, force: true })

    assert.equal(installPwshIntegration(missing, scriptPath), 'installed')
    assert.ok(readFileSync(missing, 'utf-8').includes(scriptPath))
  })

  it('refuses to install when the plugin script is missing', () => {
    const missingScript = path.join(workDir, 'nope.ps1')

    assert.equal(installPwshIntegration(path.join(workDir, 'other.ps1'), missingScript), 'missing-script')
  })

  it('refuses to rewrite a profile with a half-edited block', () => {
    const broken = `${PROFILE_MARKER}\n# everything below would be lost\n`
    const brokenPath = path.join(workDir, 'broken-profile.ps1')
    writeFileSync(brokenPath, broken, 'utf-8')

    assert.equal(hasUnbalancedBlock(broken), true)
    assert.equal(installPwshIntegration(brokenPath, scriptPath), 'unbalanced-block')
    assert.equal(readFileSync(brokenPath, 'utf-8'), broken)
  })
})

describe('stripProfileBlock', () => {
  it('leaves unrelated content untouched', () => {
    const content = '# a\n# b\n'

    assert.equal(stripProfileBlock(content), content)
  })

  it('drops only the managed block', () => {
    const block = buildProfileBlock('/opt/ninesh/ninesh.ps1')
    const content = `# top\n${block}\n# bottom\n`
    const stripped = stripProfileBlock(content)

    assert.ok(!stripped.includes(PROFILE_MARKER))
    assert.ok(stripped.includes('# top'))
    assert.ok(stripped.includes('# bottom'))
  })
})

describe('resolvePwshProfiles', () => {
  const PS51 = 'C:\\Users\\me\\Documents\\WindowsPowerShell\\Microsoft.PowerShell_profile.ps1'
  const PS7 = 'C:\\Users\\me\\Documents\\PowerShell\\Microsoft.PowerShell_profile.ps1'

  it('reports both Windows PowerShell and PowerShell 7', () => {
    const profiles = resolvePwshProfiles(shell => (shell === 'pwsh' ? PS7 : PS51))

    assert.deepEqual(profiles, [
      { shell: 'pwsh', profilePath: PS7 },
      { shell: 'powershell', profilePath: PS51 },
    ])
  })

  it('skips a shell that is not installed', () => {
    const profiles = resolvePwshProfiles((shell) => {
      if (shell === 'pwsh')
        throw new Error('not found')
      return PS51
    })

    assert.deepEqual(profiles, [{ shell: 'powershell', profilePath: PS51 }])
  })

  it('installs once when both shells share the same profile file', () => {
    const profiles = resolvePwshProfiles(() => PS51)

    assert.deepEqual(profiles, [{ shell: 'pwsh', profilePath: PS51 }])
  })

  it('ignores an empty answer', () => {
    assert.deepEqual(resolvePwshProfiles(() => '  \r\n'), [])
  })

  it('returns null from the single-profile helper when nothing answers', () => {
    assert.equal(resolvePwshProfile(() => {
      throw new Error('nope')
    }), null)
  })
})

describe('initPwsh', () => {
  it('writes the block into every resolved profile', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'ninesh-pwsh-multi-'))
    const script = path.join(root, 'ninesh.ps1')
    const ps51 = path.join(root, 'Documents', 'WindowsPowerShell', 'profile.ps1')
    const ps7 = path.join(root, 'Documents', 'PowerShell', 'profile.ps1')

    writeFileSync(script, `# ninesh powershell plugin
`)

    try {
      const ok = await initPwsh(script, [
        { shell: 'pwsh', profilePath: ps7 },
        { shell: 'powershell', profilePath: ps51 },
      ])

      assert.equal(ok, true)

      for (const file of [ps51, ps7]) {
        assert.equal(existsSync(file), true)
        assert.equal(countMarkers(readFileSync(file, 'utf-8')), 2)
      }
    }
    finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  it('reports failure when the plugin script is missing', async () => {
    const ok = await initPwsh(path.join(tmpdir(), 'ninesh-does-not-exist.ps1'), [])

    assert.equal(ok, false)
  })
})
