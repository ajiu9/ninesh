import fs from 'node:fs'
import process from 'node:process'

/**
 * Drop a leading UTF-8 byte order mark.
 *
 * Windows PowerShell 5.1 (`Set-Content -Encoding UTF8`), Notepad and several
 * editors save UTF-8 with a BOM, and `JSON.parse()` rejects the leading U+FEFF.
 * Every hand-editable config goes through `JSON.parse`, so strip it first (#39).
 */
export function stripBom(content: string): string {
  return content.replace(/^\uFEFF/, '')
}

/**
 * Guard for `@clack/prompts`.
 *
 * Without a TTY clack throws `TTY initialization failed: uv_tty_init returned
 * EBADF`, which reaches the user as an internal Node error (#45). Callers say
 * what the command needs instead.
 */
export function requireTty(action: string): void {
  if (process.stdout.isTTY)
    return

  throw new Error(`${action} needs an interactive terminal. Run it in a terminal, or pass the non-interactive flags (see --help).`)
}

export async function pushStringToTarget(content: string, targetPath: string) {
  try {
    fs.appendFileSync(targetPath, content)
    return true
  }
  catch {
    return false
  }
}

export async function pushStringToZsh(content: string) {
  return pushStringToTarget(content, '~/.zshrc')
}
