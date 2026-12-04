import type { PlatformPath } from 'node:path'
import path from 'node:path'

export interface ResolveContext {
  /** Absolute path of `~/.ninesh/config.json` (anchor for `./` entries) */
  configPath: string
  /** Home directory (`~` expansion) */
  home: string
  /** Current working directory (anchor for bare relative entries) */
  cwd: string
}

/**
 * Expand one `base` entry from the config file into an absolute directory.
 *
 * The rules are:
 * - absolute paths (POSIX `/x`, Windows `C:\x` or `\\server\share`) are kept as-is
 * - `~` expands to the home directory (`~` alone, `~/Code`, `~\Code`)
 * - `./x`, `../x` resolve against the directory holding the config file
 * - anything else resolves against the current working directory
 *
 * `pathApi` is injectable so the Windows rules can be tested on any platform
 * (`path.win32.isAbsolute('C:\\Users')` is true, `path.posix.isAbsolute` is
 * false), which mirrors the native behaviour on each OS.
 */
export function resolveBaseDir(
  baseDir: string,
  ctx: ResolveContext,
  pathApi: PlatformPath = path,
): string {
  // Windows absolute paths start with a drive letter, so they used to fall
  // through to the relative branch and get joined onto the cwd:
  // `C:\Windows\Temp\C:\Users\me\Code`. Checking isAbsolute() first keeps the
  // drive-letter, drive-relative-`\` and UNC forms intact on Windows while
  // staying a no-op on POSIX.
  if (pathApi.isAbsolute(baseDir))
    return baseDir

  switch (baseDir[0]) {
    case '~':
      // slice(1) turns `~/Code` and `~\Code` into `/Code` and `\Code`, which
      // path.join appends to home without producing a double separator
      return pathApi.join(ctx.home, baseDir.slice(1))
    case '.':
      return pathApi.join(pathApi.dirname(ctx.configPath), baseDir)
    default:
      return pathApi.join(ctx.cwd, baseDir)
  }
}

/**
 * Map every configured base directory through {@link resolveBaseDir}.
 */
export function resolveBaseDirs(
  baseDirs: string[],
  ctx: ResolveContext,
  pathApi: PlatformPath = path,
): string[] {
  return baseDirs.map(baseDir => resolveBaseDir(baseDir, ctx, pathApi))
}
