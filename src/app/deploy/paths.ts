import path from 'node:path'

export interface DeployPathInput {
  platform: NodeJS.Platform
  home: string
  gitHost: string
  /** Repository owner / organisation. */
  owner: string
  repoName: string
}

export interface DeployPaths {
  /** Where `ninesh deploy` clones the repository. */
  sourceDir: string
  /** Where the build output is copied to. */
  targetDir: string
}

/**
 * Default source / target directories for `ninesh deploy add`.
 *
 * The Linux layout (`/root/Code`, `/usr/share/nginx/html`) is the intended
 * deployment target, but on Windows those paths resolve against the current
 * drive and produce `C:\root\Code\...`, which surfaces much later as a missing
 * build artifact (#25). Windows gets home-relative defaults instead; both are
 * still editable in the prompt.
 */
export function suggestDeployPaths(input: DeployPathInput): DeployPaths {
  if (input.platform === 'win32') {
    // path.win32 keeps the helper testable on a POSIX CI runner.
    return {
      sourceDir: path.win32.join(input.home, 'Code', input.gitHost, input.owner, input.repoName),
      targetDir: path.win32.join(input.home, 'deploy', input.repoName),
    }
  }

  return {
    sourceDir: `/root/Code/${input.gitHost}/${input.owner}/${input.repoName}`,
    targetDir: `/usr/share/nginx/html/${input.repoName}`,
  }
}
