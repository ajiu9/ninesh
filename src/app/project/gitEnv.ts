import process from 'node:process'

/**
 * The two spellings git accepts for an SSH remote: `ssh://git@host/x` and the
 * scp-like `git@host:x`.
 */
const SSH_REMOTE = /^(?:ssh:\/\/|[\w.@-]+@[^/\s]+:)/

export function isSshRemote(url: string): boolean {
  return SSH_REMOTE.test(url)
}

export interface GitEnvOptions {
  /** Absolute path of the `command/ssh.js` helper shipped with ninesh. */
  helperPath: string
  /** Node binary that should run the helper (defaults to the current one). */
  nodePath?: string
  /** Environment to extend (defaults to `process.env`). */
  base?: NodeJS.ProcessEnv
}

/**
 * Environment for `git clone`.
 *
 * The helper used to be exported as `GIT_SSH` on every clone. Two problems with
 * that on Windows: a `.js` file is not an executable, so git could not run it,
 * and the variable was set even for HTTPS remotes where it does nothing.
 *
 * `GIT_SSH_COMMAND` is executed by a shell, so the value is quoted and calls
 * node explicitly - that keeps spaces in the install path intact and works on
 * Windows, where the shebang alone is not enough.
 */
export function buildGitEnv(repo: string, options: GitEnvOptions): NodeJS.ProcessEnv {
  const { helperPath, nodePath = process.execPath, base = process.env } = options

  if (!isSshRemote(repo))
    return { ...base }

  return {
    ...base,
    GIT_SSH_COMMAND: `${quoteForShell(nodePath)} ${quoteForShell(helperPath)}`,
  }
}

/**
 * POSIX single-quote quoting.
 *
 * git runs `GIT_SSH_COMMAND` through a shell, and double quotes do not protect
 * a path containing `"`, `$()` or a backtick - all legal in POSIX file names.
 * Single quotes protect everything except `'` itself, which is emitted as
 * `'\''` (close, escaped quote, reopen) (#47).
 */
function quoteForShell(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`
}
