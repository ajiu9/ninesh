import { spawnSync } from 'node:child_process'
import { readlinkSync, rmdirSync, symlinkSync, unlinkSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'

/**
 * Target of a directory link, or `null` when `linkPath` is not a link.
 *
 * `lstat().isSymbolicLink()` is not enough: Node reports a Windows junction as a
 * plain directory, while `readlink()` resolves both junctions and symlinks and
 * throws `EINVAL` for a real directory.
 */
export function readLinkTarget(linkPath: string): string | null {
  try {
    return readlinkSync(linkPath)
  }
  catch {
    return null
  }
}

/**
 * Point `target` at the directory `source`.
 *
 * Windows refuses `symlink()` with `EPERM` unless the process holds
 * SeCreateSymbolicLinkPrivilege (Developer Mode, or an elevated shell), which is
 * not the default on a stock machine. A junction is the equivalent directory
 * reparse point and needs no privilege, so it is used as the fallback there.
 */
export function createDirLink(source: string, target: string): void {
  try {
    symlinkSync(source, target, 'dir')
  }
  catch (error) {
    const code = (error as NodeJS.ErrnoException).code

    if (process.platform !== 'win32' || (code !== 'EPERM' && code !== 'EACCES'))
      throw error

    createJunction(source, target)
  }
}

/**
 * Remove a directory link without touching whatever it points at.
 *
 * Junctions are directories to the OS, so `unlink()` on one fails and `rmdir()`
 * is what removes the reparse point itself.
 */
export function removeDirLink(linkPath: string): void {
  try {
    unlinkSync(linkPath)
  }
  catch {
    rmdirSync(linkPath)
  }
}

/** `true` when `linkPath` already points at `source`. */
export function sameDirLink(linkPath: string, source: string): boolean {
  const target = readLinkTarget(linkPath)

  return target !== null && path.resolve(target) === path.resolve(source)
}

export function createJunction(source: string, target: string): void {
  // `mklink` is a cmd.exe builtin, so it has to be handed to `cmd /c`. The
  // arguments are passed separately on purpose: `/s /c "<whole command>"`
  // makes cmd.exe strip the outer quotes, and the mangled line is rejected
  // with "The filename, directory name, or volume label syntax is incorrect."
  // for paths with and without spaces alike (#31).
  const result = spawnSync(
    'cmd.exe',
    ['/d', '/c', 'mklink', '/J', path.resolve(target), path.resolve(source)],
    { encoding: 'utf8', windowsHide: true },
  )

  if (result.status === 0)
    return

  const detail = (result.stderr || result.stdout || '').trim()

  throw new Error(
    `cannot link ${target} -> ${source}: ${detail || `mklink exited with ${result.status}`}`,
  )
}
