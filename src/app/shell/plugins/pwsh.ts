import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import * as p from '@clack/prompts'
import c from 'picocolors'

/**
 * Marker pair wrapping the block we own inside $PROFILE, so re-running
 * `ninesh init --pwsh` replaces our block instead of appending again.
 */
export const PROFILE_MARKER = '# <<< ninesh pwsh initialize <<<'

export interface PwshProfile {
  /** Executable that answered: `pwsh` (PowerShell 7+) or `powershell` (5.1) */
  shell: string
  /** Absolute path of `$PROFILE` */
  profilePath: string
}

const SHELL_CANDIDATES = ['pwsh', 'powershell']

/**
 * Ask PowerShell itself for `$PROFILE`.
 *
 * Computing it in Node is unreliable: Documents may be redirected to OneDrive,
 * and PowerShell 5.1 and 7+ use different profile directories
 * (`WindowsPowerShell` vs `PowerShell`).
 */
export function resolvePwshProfile(): PwshProfile | null {
  for (const shell of SHELL_CANDIDATES) {
    try {
      const output = execFileSync(
        shell,
        ['-NoProfile', '-NonInteractive', '-Command', '$PROFILE'],
        { encoding: 'utf-8', timeout: 15_000, windowsHide: true },
      )
      const profilePath = output.split(/\r?\n/).map(line => line.trim()).find(Boolean)

      if (profilePath)
        return { shell, profilePath }
    }
    catch {
      // shell not installed, try the next candidate
    }
  }

  return null
}

/**
 * Build the block appended to $PROFILE. The script path is single-quoted
 * (PowerShell escapes `'` by doubling it) so spaces and brackets in the npm
 * install path stay literal.
 */
export function buildProfileBlock(scriptPath: string, eol = '\n'): string {
  const quoted = `'${scriptPath.replace(/'/g, '\'\'')}'`

  return [
    PROFILE_MARKER,
    '# ninesh PowerShell integration: j / jd / jp and n / na / no',
    `if (Test-Path -LiteralPath ${quoted}) { . ${quoted} }`,
    PROFILE_MARKER,
    '',
  ].join(eol)
}

/**
 * Remove the block managed by ninesh, keeping everything else untouched.
 * Expects a balanced pair of markers (what this module always writes).
 */
export function stripProfileBlock(content: string): string {
  const eol = content.includes('\r\n') ? '\r\n' : '\n'
  const kept: string[] = []
  let inside = false

  for (const line of content.split(/\r?\n/)) {
    if (line.trim() === PROFILE_MARKER) {
      inside = !inside
      continue
    }
    if (!inside)
      kept.push(line)
  }

  return kept.join(eol)
}

export function countMarkers(content: string): number {
  return content.split(PROFILE_MARKER).length - 1
}

/**
 * `true` for a half-edited block (odd number of markers). Rewriting in that
 * state would mean guessing where our block ends and silently dropping the
 * rest of the user's profile, so the installer refuses instead.
 */
export function hasUnbalancedBlock(content: string): boolean {
  return countMarkers(content) % 2 === 1
}

export type InstallResult = 'installed' | 'missing-script' | 'unbalanced-block'

/**
 * Append (or refresh) the ninesh block in the given PowerShell profile file.
 */
export function installPwshIntegration(profilePath: string, scriptPath: string): InstallResult {
  if (!existsSync(scriptPath))
    return 'missing-script'

  const current = existsSync(profilePath) ? readFileSync(profilePath, 'utf-8') : ''

  if (hasUnbalancedBlock(current))
    return 'unbalanced-block'

  const dir = path.dirname(profilePath)
  if (!existsSync(dir))
    mkdirSync(dir, { recursive: true })

  const eol = current.includes('\r\n') ? '\r\n' : '\n'
  const stripped = stripProfileBlock(current).trimEnd()
  const next = `${stripped}${stripped ? eol + eol : ''}${buildProfileBlock(scriptPath, eol)}`

  writeFileSync(profilePath, next, 'utf-8')
  return 'installed'
}

/**
 * `ninesh init --pwsh`: locate PowerShell, install the block, report back.
 */
export async function initPwsh(scriptPath: string): Promise<boolean> {
  if (!existsSync(scriptPath)) {
    p.log.warn(c.yellow(`PowerShell plugin script is missing: ${scriptPath}`))
    p.log.info(c.dim('Run `pnpm build` first (a published install already ships it).'))
    return false
  }

  const profile = resolvePwshProfile()

  if (!profile) {
    p.log.warn(c.yellow('PowerShell not found (tried pwsh and powershell).'))
    p.log.info(c.dim(`Add this line to your $PROFILE manually:\n  . '${scriptPath}'`))
    return false
  }

  try {
    const result = installPwshIntegration(profile.profilePath, scriptPath)

    if (result === 'unbalanced-block') {
      p.log.error(c.red(`${profile.profilePath} contains an unfinished ninesh block.`))
      p.log.info(c.dim(`The marker line "${PROFILE_MARKER}" must appear exactly twice — remove the stray one and re-run.`))
      return false
    }

    p.log.success(c.green(`Added ninesh PowerShell integration to ${profile.profilePath}`))
    p.log.info(c.dim('Open a new PowerShell window (or run `. $PROFILE`) to activate j / na / n.'))
    return true
  }
  catch (error) {
    p.log.error(c.red(`Failed to update ${profile.profilePath}: ${String(error)}`))
    return false
  }
}
