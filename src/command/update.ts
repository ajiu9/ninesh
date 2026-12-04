import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import * as p from '@clack/prompts'
import { execa } from 'execa'
import c from 'picocolors'
import semver from 'semver'
import { pkgJson } from '../constants'

const ZSH_MARKER = 'custom zsh'
const BASH_MARKER = 'custom bash'

type PackageManager = 'npm' | 'pnpm' | 'yarn'

export interface UpdateOptions {
  check?: boolean
}

export function detectPackageManager(argv: string[] = process.argv): PackageManager {
  // 检测当前 ninesh 可执行文件的安装路径
  // 使用 argv[1] 而不是 process.execPath
  // 因为 process.execPath 返回的是 Node.js 的路径，而不是包管理器的路径
  const execPath = (argv[1] || '').toLowerCase()

  // pnpm 的特征路径（支持多种安装位置）
  if (execPath.includes('/pnpm/')
    || execPath.includes('.pnpm/')
    || execPath.includes('/.local/share/pnpm/')
    || execPath.includes('/library/pnpm/'))
    return 'pnpm'

  // yarn 的特征路径（支持 .yarn、/yarn、Yarn、Berry 等，大小写不敏感）
  if (execPath.includes('/.yarn/')
    || execPath.includes('/yarn/')
    || execPath.includes('.yarn/')
    || execPath.includes('/berry/'))
    return 'yarn'

  // npm 的特征路径（包括 nvm、普通 npm 全局安装等）
  // 默认返回 npm
  return 'npm'
}

function getZshSourcePath(): string {
  const __dirname = fileURLToPath(new URL('.', import.meta.url))
  return `${__dirname}plugins/zsh/index.zsh`
}

function getBashSourcePath(): string {
  const __dirname = fileURLToPath(new URL('.', import.meta.url))
  return `${__dirname}plugins/bash/index.sh`
}

function getZshrcPath(): string {
  return `${homedir()}/.zshrc`
}

function getBashrcPath(): string {
  return `${homedir()}/.bashrc`
}

function getDefaultShell(): 'zsh' | 'bash' {
  const shell = process.env.SHELL || ''
  if (shell.includes('zsh'))
    return 'zsh'
  if (shell.includes('bash'))
    return 'bash'
  return 'bash'
}

function marker(name: string): string {
  return `# <<< ${name} initialize <<<`
}

function generateBlock(name: string, command: string): string {
  const markerLine = marker(name)
  return `\n${markerLine}\n${command}\n${markerLine}\n`
}

function findConfig(content: string, markerName: string): { found: boolean, currentPath: string | null } {
  const startMarker = marker(markerName)
  const regex = new RegExp(`${startMarker}[\\s\\S]*?${startMarker}`, 'g')
  const match = content.match(regex)

  if (!match)
    return { found: false, currentPath: null }

  // Extract source path from the block
  const sourceMatch = match[0].match(/source\s+(.+?)\/index\.(zsh|sh)/)
  if (sourceMatch)
    return { found: true, currentPath: sourceMatch[1] }

  return { found: true, currentPath: null }
}

function removeConfig(content: string, markerName: string): string {
  const startMarker = marker(markerName)
  const regex = new RegExp(`${startMarker}[\\s\\S]*?${startMarker}`, 'g')
  return content.replace(regex, '').trim()
}

async function checkAndPromptShellConfig(): Promise<void> {
  const defaultShell = getDefaultShell()

  if (defaultShell === 'zsh')
    await checkZshConfig()

  else
    await checkBashConfig()
}

async function checkZshConfig(): Promise<void> {
  const zshrcPath = getZshrcPath()
  const expectedPath = getZshSourcePath()

  if (!existsSync(zshrcPath))
    return

  const content = readFileSync(zshrcPath, 'utf-8')
  const { found, currentPath } = findConfig(content, ZSH_MARKER)

  if (!found) {
    const shouldInstall = await p.confirm({
      message: `No ${c.cyan('ninesh zsh')} config found in .zshrc. Add it?`,
      initialValue: true,
    })

    if (shouldInstall === true) {
      const block = generateBlock(ZSH_MARKER, `source ${expectedPath}`)
      writeFileSync(zshrcPath, content + block)
      p.log.success(c.green('Added ninesh zsh config to .zshrc'))
    }
    return
  }

  if (currentPath && currentPath !== expectedPath.replace('/index.zsh', '')) {
    const shouldUpdate = await p.confirm({
      message: `Zsh config path is outdated. Update to ${c.cyan(expectedPath)}?`,
      initialValue: true,
    })

    if (shouldUpdate) {
      const newContent = removeConfig(content, ZSH_MARKER)
      const block = generateBlock(ZSH_MARKER, `source ${expectedPath}`)
      writeFileSync(zshrcPath, newContent + block)
      p.log.success(c.green('Updated ninesh zsh config in .zshrc'))
    }
  }
}

async function checkBashConfig(): Promise<void> {
  const bashrcPath = getBashrcPath()
  const expectedPath = getBashSourcePath()

  if (!existsSync(bashrcPath))
    return

  const content = readFileSync(bashrcPath, 'utf-8')
  const { found, currentPath } = findConfig(content, BASH_MARKER)

  if (!found) {
    const shouldInstall = await p.confirm({
      message: `No ${c.cyan('ninesh bash')} config found in .bashrc. Add it?`,
      initialValue: true,
    })

    if (shouldInstall === true) {
      const block = generateBlock(BASH_MARKER, `source ${expectedPath}`)
      writeFileSync(bashrcPath, content + block)
      p.log.success(c.green('Added ninesh bash config to .bashrc'))
    }
    return
  }

  if (currentPath && currentPath !== expectedPath.replace('/index.sh', '')) {
    const shouldUpdate = await p.confirm({
      message: `Bash config path is outdated. Update to ${c.cyan(expectedPath)}?`,
      initialValue: true,
    })

    if (shouldUpdate) {
      const newContent = removeConfig(content, BASH_MARKER)
      const block = generateBlock(BASH_MARKER, `source ${expectedPath}`)
      writeFileSync(bashrcPath, newContent + block)
      p.log.success(c.green('Updated ninesh bash config in .bashrc'))
    }
  }
}

async function fetchLatestVersion(packageName: string): Promise<{ version: string, registry: string }> {
  const registries = [
    'https://registry.npmjs.org',
    'https://registry.npmmirror.com',
  ]

  for (const registry of registries) {
    try {
      const { stdout } = await execa('npm', [
        'view',
        packageName,
        'version',
        '--registry',
        registry,
      ])
      return { version: stdout, registry }
    }
    catch {
      // try next registry
    }
  }

  throw new Error('Failed to fetch latest version from all registries')
}

export function buildInstallCommand(
  packageManager: PackageManager,
  packageName: string,
  registry: string,
): { binary: string, args: string[] } {
  // `yarn` falls back to npm: yarn berry dropped `global add`, and npm is what
  // the previous code effectively ran for it anyway.
  if (packageManager === 'pnpm')
    return { binary: 'pnpm', args: ['add', '-g', `${packageName}@latest`, '--registry', registry] }

  return { binary: 'npm', args: ['install', '-g', `${packageName}@latest`, '--registry', registry] }
}

type Runner = (binary: string, args: string[]) => Promise<unknown>

/**
 * Run the global install. `run` is injectable so the command construction can
 * be covered without touching a real package manager.
 */
export async function installLatest(
  packageManager: PackageManager,
  packageName: string,
  registry: string,
  run: Runner = (binary, args) => execa(binary, args, { stdio: 'inherit' }),
): Promise<void> {
  const { binary, args } = buildInstallCommand(packageManager, packageName, registry)
  await run(binary, args)
}

/**
 * Shell config repair must never fail the command: the package is already
 * installed at this point, and prompts throw in a non-interactive shell.
 */
async function checkShellConfigSafely(): Promise<void> {
  try {
    await checkAndPromptShellConfig()
  }
  catch (error) {
    p.log.warn(c.yellow(`Skipped shell config check: ${String(error)}`))
  }
}

export async function run(options: UpdateOptions = {}): Promise<void> {
  const currentVersion = pkgJson.version
  const packageName = pkgJson.name

  p.log.info(`Current version: ${c.green(`v${currentVersion}`)}`)

  const s = p.spinner()
  s.start('Checking for updates...')

  let latestVersion: string
  let registry: string

  try {
    const latest = await fetchLatestVersion(packageName)
    latestVersion = latest.version
    registry = latest.registry
  }
  catch (error) {
    s.stop('Failed to check for updates')
    p.log.error(c.red(`Failed to check for updates: ${String(error)}`))
    throw error
  }

  s.stop(`Latest version: ${c.cyan(`v${latestVersion}`)}`)

  // Compare versions
  if (semver.lte(latestVersion, currentVersion)) {
    p.log.success(c.green('You are already on the latest version!'))

    // Still check shell config
    await checkShellConfigSafely()
    return
  }

  // Check only mode
  if (options.check) {
    p.log.info(`A new version is available: ${c.yellow(`v${latestVersion}`)}`)
    p.log.info(`Run ${c.cyan('ninesh update')} to update.`)
    return
  }

  // Ask for confirmation
  const shouldUpdate = await p.confirm({
    message: `Update to ${c.cyan(`v${latestVersion}`)}?`,
    initialValue: true,
  })

  // p.confirm resolves to a cancel symbol, which is truthy
  if (shouldUpdate !== true) {
    p.log.info('Update cancelled.')
    return
  }

  const packageManager = detectPackageManager()
  const { binary } = buildInstallCommand(packageManager, packageName, registry)

  // Never keep a clack spinner running while the package manager owns the
  // terminal: both repaint the same lines, which garbles the output into
  // `Updating nineshPP` / `resolvedPPPPackages: +1 -1`.
  p.log.step(c.cyan(`Installing ${packageName}@latest via ${binary}...`))

  try {
    await installLatest(packageManager, packageName, registry)
  }
  catch (error) {
    p.log.error(c.red(`Failed to install ${packageName}@latest: ${String(error)}`))
    throw error
  }

  p.log.success(c.green(`ninesh has been updated to v${latestVersion}!`))

  // Check shell config after update
  await checkShellConfigSafely()
}
