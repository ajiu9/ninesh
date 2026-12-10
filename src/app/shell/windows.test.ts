import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { probeWindowsShells } from './windows'

const PS7 = 'C:\\Users\\me\\Documents\\PowerShell\\Microsoft.PowerShell_profile.ps1'
const PS51 = 'C:\\Users\\me\\Documents\\WindowsPowerShell\\Microsoft.PowerShell_profile.ps1'

function fakeRunner(table: Record<string, string | Error>) {
  return (file: string, args: string[]) => {
    const key = file === 'where.exe' ? `where:${args[0]}` : file
    const value = table[key]

    if (value === undefined)
      throw new Error(`spawn ${file} ENOENT`)
    if (value instanceof Error)
      throw value

    return value
  }
}

describe('probeWindowsShells', () => {
  it('reports PowerShell 7 and Windows PowerShell 5.1, 7 first', () => {
    const run = fakeRunner({
      'pwsh': '7.4.6\n',
      'where:pwsh': 'C:\\Program Files\\PowerShell\\7\\pwsh.exe\r\n',
      'powershell': '5.1.20348.1',
      'where:powershell': 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe\r\n',
    })

    const shells = probeWindowsShells(run)

    assert.deepEqual(shells.map(shell => shell.name), ['pwsh', 'powershell'])
    assert.equal(shells[0].version, '7.4.6')
    assert.equal(shells[0].path, 'C:\\Program Files\\PowerShell\\7\\pwsh.exe')
    assert.equal(shells[1].path, 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe')
  })

  it('reports only the flavour that is installed', () => {
    const run = fakeRunner({
      'powershell': '5.1.20348.1\n',
      'where:powershell': 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe\n',
    })

    const shells = probeWindowsShells(run)

    assert.deepEqual(shells.map(shell => shell.name), ['powershell'])
  })

  it('uses $PROFILE as the config path', () => {
    const run = (file: string, args: string[]) => {
      if (file === 'where.exe') return 'C:\\pwsh.exe\n'
      if (args.includes('$PROFILE')) return `${PS7}\r\n`
      return '7.4.6\n'
    }

    assert.equal(probeWindowsShells(run).find(shell => shell.name === 'pwsh')?.configPath, PS7)
  })

  it('falls back to the conventional profile when $PROFILE is empty', () => {
    const run = (file: string, args: string[]) => {
      if (file === 'where.exe') return 'C:\\pwsh.exe\n'
      if (file === 'powershell') throw new Error('spawn powershell ENOENT')
      if (args.includes('$PROFILE')) return '\n'
      return '7.4.6\n'
    }

    const shells = probeWindowsShells(run, 'C:\\Users\\me')

    assert.deepEqual(shells.map(shell => shell.name), ['pwsh'])
    assert.equal(shells[0].configPath, PS7)
  })

  it('uses the WindowsPowerShell profile for 5.1 when $PROFILE is empty', () => {
    const run = (file: string, args: string[]) => {
      if (file === 'where.exe') return 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe\n'
      if (file === 'pwsh') throw new Error('spawn pwsh ENOENT')
      if (args.includes('$PROFILE')) return '\n'
      return '5.1.20348.1\n'
    }

    const shells = probeWindowsShells(run, 'C:\\Users\\me')

    assert.deepEqual(shells.map(shell => shell.name), ['powershell'])
    assert.equal(shells[0].configPath, PS51)
  })

  it('falls back to the command name when where.exe is unavailable', () => {
    const run = (file: string, args: string[]) => {
      if (file === 'where.exe')
        throw new Error('where.exe ENOENT')
      if (file === 'pwsh')
        throw new Error('spawn pwsh ENOENT')
      if (args.includes('$PROFILE'))
        return PS51
      return '5.1'
    }

    const shells = probeWindowsShells(run)

    assert.equal(shells.length, 1)
    assert.equal(shells[0].path, 'powershell')
  })

  it('returns nothing when no PowerShell is installed', () => {
    assert.deepEqual(probeWindowsShells(() => {
      throw new Error('ENOENT')
    }), [])
  })
})
