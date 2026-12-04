import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, before, describe, it } from 'node:test'
import {
  buildProfileBlock,
  countMarkers,
  hasUnbalancedBlock,
  installPwshIntegration,
  PROFILE_MARKER,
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
