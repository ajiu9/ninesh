import fs from 'node:fs'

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
