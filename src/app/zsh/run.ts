import type { ArgumentsCamelCase } from 'yargs'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import fsp from 'node:fs/promises'

import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import * as p from '@clack/prompts'
import c from 'picocolors'

import { uPath } from '../../constants'
import { pushStringToTarget } from '../../utils'
import { stabilizeInstallPath } from '../shell/installPath'
import { initPwsh } from '../shell/plugins/pwsh'

const _homeDir = uPath
const zshrcPath = path.join(_homeDir, '.zshrc')
const bashrcPath = path.join(_homeDir, '.bashrc')

function getDefaultShell(): 'zsh' | 'bash' {
  const shell = process.env.SHELL || ''
  if (shell.includes('zsh'))
    return 'zsh'
  return 'bash'
}

function getDefaultRcPath(): string {
  return getDefaultShell() === 'zsh' ? zshrcPath : bashrcPath
}

export async function run(args: ArgumentsCamelCase) {
  const __dirname = fileURLToPath(new URL('.', import.meta.url))
  // Write the pnpm-stable path (global node_modules symlink) instead of the
  // versioned `.pnpm/ninesh@x.y.z/...` one: the latter disappears on upgrade
  // and leaves a broken `source` line in the user's rc file.
  const zshDir = stabilizeInstallPath(path.resolve(__dirname, 'plugins/zsh'))
  const bashDir = stabilizeInstallPath(path.resolve(__dirname, 'plugins/bash'))
  const pwshScriptPath = stabilizeInstallPath(path.resolve(__dirname, 'plugins/pwsh/ninesh.ps1'))

  // `--zsh` / `--bash` write a `source` line into a file that only a POSIX shell
  // reads. On Windows that is Git Bash / MSYS, where `E:\Code\...` is not a
  // valid path (`/e/Code/...` is) (#39).
  const zshSourceDir = toPosixSourcePath(zshDir)
  const bashSourceDir = toPosixSourcePath(bashDir)

  // Windows has no .zshrc / .bashrc, and `$SHELL` is unset there, so the old
  // default silently wrote a `~/.bashrc` no Windows shell reads (#22). The only
  // shell ninesh can configure on win32 is PowerShell, whose block already
  // provides n / na / no and j / jd / jp (#23).
  const isWindows = process.platform === 'win32'
  const usePwsh = isWindows && !args.bash && !args.zsh

  let pwshInstalled: boolean | null = null
  async function ensurePwsh(): Promise<boolean> {
    if (pwshInstalled === null)
      pwshInstalled = await initPwsh(pwshScriptPath)
    return pwshInstalled
  }

  const requested = [args.bash, args.zsh, args.ninesh, args.jump, args.pwsh, args.starship, args.omz]
    .some(Boolean)

  if (!requested) {
    // Every flag is opt-in, so a bare `ninesh init` used to print nothing but
    // "Done!". Say what the options are instead.
    p.log.warn(c.yellow('Nothing to do - pick at least one option:'))
    for (const line of [
      `--zsh       custom zsh plugins (source from ~/.zshrc)`,
      `--bash      custom bash plugins (source from ~/.bashrc)`,
      `--ninesh    n / na / no shortcuts`,
      `--jump      j / jd / jp directory jumping`,
      `--pwsh      PowerShell $PROFILE integration`,
      `--starship  starship prompt (zsh)`,
      `--omz       oh-my-zsh plugins (zsh)`,
    ])
      console.log(`  ${line}`)

    if (isWindows)
      p.log.info(`On Windows the useful one is ${c.cyan('ninesh init --pwsh')}.`)
    return
  }

  let failed = false

  if (args.bash)
    failed = !(await execCommand('custom bash', `source ${bashSourceDir}/index.sh`, bashrcPath)) || failed

  if (args.zsh)
    failed = !(await execCommand('custom zsh', `source ${zshSourceDir}/index.zsh`, zshrcPath)) || failed

  if (args.ninesh) {
    if (usePwsh)
      failed = !(await ensurePwsh()) || failed

    else {
      const targetPath = args.bash ? bashrcPath : (args.zsh ? zshrcPath : getDefaultRcPath())
      failed = !(await execCommand('custom ninesh',
        `alias n="ninesh"
alias na="ninesh add"
alias no="ninesh obsidian"
alias ni="ninesh init"`,
        targetPath,
      )) || failed
    }
  }

  if (args.jump) {
    if (usePwsh)
      failed = !(await ensurePwsh()) || failed

    else {
      const targetPath = args.bash ? bashrcPath : (args.zsh ? zshrcPath : getDefaultRcPath())
      const defaultShell = args.bash ? 'bash' : (args.zsh ? 'zsh' : getDefaultShell())
      if (defaultShell === 'zsh')
        failed = !(await execCommand('jump zsh', `source ${zshSourceDir}/plugins/jump.zsh`, targetPath)) || failed
      else
        failed = !(await execCommand('jump bash', `source ${bashSourceDir}/jump.sh`, targetPath)) || failed
    }
  }

  // PowerShell keeps its own $PROFILE and has no equivalent of
  // .zshrc / .bashrc, so it is handled by its own installer.
  if (args.pwsh)
    failed = !(await ensurePwsh()) || failed

  if (args.starship) {
    if (isWindows && !args.zsh)
      p.log.warn(c.yellow('--starship writes a zsh config; skipped on Windows (use --zsh with Git Bash if you really want it).'))
    else
      failed = !(await execCommand('starship', `eval "$(starship init zsh)"`, zshrcPath)) || failed
  }

  if (args.omz) {
    const plugins = {
      'zsh-autosuggestions': 'https://github.com/zsh-users/zsh-autosuggestions',
      'zsh-completions': 'https://github.com/zsh-users/zsh-completions',
      'fast-syntax-highlighting': 'https://github.com/zdharma-continuum/fast-syntax-highlighting.git',
    }
    for (const plugin of Object.entries(plugins) as [string, string][])
      failed = !(await runOmz(plugin)) || failed
  }

  if (failed)
    process.exitCode = 1

  async function runOmz(plugin: [string, string]): Promise<boolean> {
    const [pluginName, pluginUrl] = plugin
    const ZSH_CUSTOM = process.env.ZSH_CUSTOM
    const defaultPath = path.join(_homeDir, '.oh-my-zsh/custom/plugins')
    const pluginPath = path.join(ZSH_CUSTOM || defaultPath, pluginName)

    if (fs.existsSync(pluginPath)) {
      try {
        fs.rmSync(pluginPath, { recursive: true })
        p.log.step(c.cyan(`Directory cleaned: ${pluginPath}`))
      }
      catch (err) {
        console.error('Error cleaning directory:', err)
        p.log.error(c.red(`鉁?Directory cleaned: ${pluginPath}`))
        process.exit(1)
      }
    }

    try {
      p.log.step(c.cyan(`Start cloning:  ${pluginUrl} to  ${pluginPath}`))
      execSync(`git clone ${pluginUrl} ${pluginPath}`, { stdio: 'inherit' })
      p.log.success(c.green(`Cloned ${pluginName} to: ${pluginPath}`))
    }
    catch (err) {
      p.log.error(c.red(`鉁?${String(err)}`))
      process.exit(1)
    }

    return execCommand(pluginName, `source ${pluginPath}/${pluginName}.plugin.zsh`, zshrcPath)
  }

  async function execCommand(name: string, command: string, targetPath: string): Promise<boolean> {
    await removeStringBlock(name, targetPath)
    return pushStringToTargetAndLog(generateBlock(name, command), targetPath)
  }

  async function pushStringToTargetAndLog(cmdStr: string, targetPath: string): Promise<boolean> {
    // The append can fail (read-only home, restricted profile); reporting
    // success anyway hid the problem and told the user the config was installed.
    if (!(await pushStringToTarget(cmdStr, targetPath))) {
      p.log.error(c.red(`Failed to update ${targetPath}`))
      return false
    }

    p.log.success(c.green(`Added ${cmdStr} to ${targetPath}`))
    return true
  }

  function marker(name: string) {
    return `# <<< ${name} initialize <<<`
  }

  function generateBlock(name: string, command: string) {
    const markerLine = marker(name)
    return `\n${markerLine}\n${command}\n${markerLine}\n`
  }

  async function removeStringBlock(name: string, targetPath: string) {
    try {
      if (!fs.existsSync(targetPath))
        return

      let content = await fsp.readFile(targetPath, 'utf-8')

      const startMarker = `# <<< ${name} initialize <<<`
      const endMarker = `# <<< ${name} initialize <<<`
      const regex = new RegExp(`${startMarker}[\\s\\S]*?${endMarker}`, 'g')
      content = content.replace(regex, '').trim()

      await fs.promises.writeFile(targetPath, content, 'utf-8')
    }
    catch (err) {
      console.error(err)
    }
  }
}

/**
 * Spelling of an absolute path for a line a POSIX shell will read.
 *
 * `/c/...` (MSYS) instead of `C:\...`, so the `source` lines written on Windows
 * actually work in Git Bash. On POSIX the path is returned untouched.
 */
export function toPosixSourcePath(p: string, platform: NodeJS.Platform = process.platform): string {
  if (platform !== 'win32')
    return p

  return p
    .replace(/\\/g, '/')
    .replace(/^([A-Za-z]):/, (_, drive: string) => `/${drive.toLowerCase()}`)
}
