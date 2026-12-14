import { parseGitUrl } from 'comuse-shared'

/**
 * What `ninesh add` accepts as a remote.
 *
 * `parseGitUrl()` happily "repairs" anything into a URL - a Windows path becomes
 * `http://C/\Users\me\repo` - so an invalid argument used to be cloned into a
 * nonsense directory instead of being rejected (#44).
 */
const HTTPS_REMOTE = /^https?:\/\/[^\s]+$/i
const SSH_URL_REMOTE = /^ssh:\/\/[^\s]+$/i
const SCP_REMOTE = /^[\w.@-]+@[\w.-]+:[^\s]+$/

export function isGitRemote(input: string): boolean {
  return HTTPS_REMOTE.test(input) || SSH_URL_REMOTE.test(input) || SCP_REMOTE.test(input)
}

/**
 * Resolve an alias (`github://owner/repo`) into a real URL. Aliases are handled
 * before validation so the resulting value is checked like any other remote.
 */
export function expandAlias(input: string, aliases: Record<string, string>): string {
  for (const [prefix, replacement] of Object.entries(aliases)) {
    if (input.startsWith(prefix))
      return `${replacement}${input.slice(prefix.length)}.git`
  }

  return input
}

export interface RemoteKey {
  /** `host/owner/repo`, safe to join onto the base directory. */
  key: string
}

/**
 * Canonical directory key for a validated remote.
 *
 * Only `http(s)` remotes reach here: `ssh://` and scp-style ones are normalised
 * by `parseGitUrl()` first, and anything else is rejected by the caller.
 */
export function remoteKey(repo: string): RemoteKey {
  const normalized = parseGitUrl(repo)

  if (!/^https?:\/\//i.test(normalized))
    throw new Error(`not a git remote: ${repo}`)

  return { key: normalized.replace(/^https?:\/\//i, '').replace(/\.git$/i, '') }
}

/**
 * The message shown when someone passes a local path (the common mistake).
 */
export function invalidRemoteMessage(input: string): string {
  return [
    `"${input}" is not a git remote.`,
    'Use an https:// or git@host:owner/repo address (aliases like github://owner/repo work too).',
    'For a local repository just run `git clone` directly.',
  ].join('\n')
}
