import { execFileSync } from 'node:child_process'

export type WindowsShellName = 'pwsh' | 'powershell'

export interface WindowsShellProbe {
  name: WindowsShellName
  /** Absolute path of the executable, as reported by `where.exe`. */
  path: string
  version: string
  /** `$PROFILE`, resolved by the shell itself. */
  configPath: string
}

/** Runs `file args...` and returns stdout. Throws when the process fails. */
export type ProbeRunner = (file: string, args: string[]) => string

const CANDIDATES: WindowsShellName[] = ['pwsh', 'powershell']

function runProcess(file: string, args: string[]): string {
  return execFileSync(file, args, { encoding: 'utf-8', timeout: 15_000, windowsHide: true })
}

function firstLine(output: string): string {
  return output.split(/\r?\n/).map(line => line.trim()).find(Boolean) ?? ''
}

/**
 * Ask Windows which PowerShell flavours are installed.
 *
 * `pwsh` (7+) is probed first on purpose: it is the more capable shell, so it
 * should win when both are installed. `$PROFILE` is resolved by the shell
 * itself because Documents can be redirected to OneDrive and 5.1 / 7 use
 * different profile directories.
 *
 * `run` is injectable so the parsing rules can be tested without PowerShell.
 */
export function probeWindowsShells(run: ProbeRunner = runProcess): WindowsShellProbe[] {
  const found: WindowsShellProbe[] = []

  for (const name of CANDIDATES) {
    let version = ''
    let configPath = ''

    try {
      version = run(name, ['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.ToString()']).trim()
      configPath = firstLine(run(name, ['-NoProfile', '-NonInteractive', '-Command', '$PROFILE']))
    }
    catch {
      // the executable is not on PATH
      continue
    }

    // A shell that cannot name its profile cannot be configured; report nothing
    // rather than a half-filled entry.
    if (!version || !configPath)
      continue

    let path = ''
    try {
      path = firstLine(run('where.exe', [name]))
    }
    catch {
      // where.exe is missing (rare) - the name alone still works as a command
    }

    found.push({ name, path: path || name, version, configPath })
  }

  return found
}
