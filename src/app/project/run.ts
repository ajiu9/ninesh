import type { ArgumentsCamelCase } from 'yargs'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import * as p from '@clack/prompts'
import { clipboard } from 'clipboard-n'
import { parseGitUrl } from 'comuse-shared'
import { execa } from 'execa'
import c from 'picocolors'
import { rootPath, uPath } from '../../constants'
import { stripBom } from '../../utils'
import { buildGitEnv } from './gitEnv'
import { resolveBaseDirs } from './resolve'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

const configPath = path.join(rootPath, 'config.json')
export interface BasicConfigJson {
  base: string[]
  hooks: Record<string, string>
  alias: Record<string, string>
}

const defaultBaseUrl = path.join(uPath, 'Code')
const defaults: BasicConfigJson = {
  base: [defaultBaseUrl],
  hooks: {},
  alias: {
    'github://': 'https://github.com/',
  },
}
export function run(args: ArgumentsCamelCase) {
  const { path, base } = args
  // Returning the promise is what lets the CLI's `await` see a rejected clone
  // and route it through `handleError()`. Without it the rejection was
  // unhandled and Node printed the raw ExecaError stack (#34).
  return init(path as string, base as string | undefined)
}

async function init(pathArg: string, baseDir?: string) {
  const config = await loadConfig(baseDir)
  const repo = normalizeRepo(pathArg)
  // https://github.com/ajiu9/ninesh.git
  // => $BASE/github.com/ajiu9/ninesh
  const key = parseGitUrl(repo).replace(/https?:\/\//, '')

  const base = baseDir ?? await chooseBaseDirectory(config.base)
  const targetPath = path.join(base as string, key)
  p.log.step(c.cyan(`Start adding repository: ${repo}`))

  async function copyToClipboard(dir: string) {
    try {
      await clipboard.write(`cd ${dir}`)
      p.log.info(`${c.green('📋  Copied to clipboard')}, just use Ctrl+V`)
    }
    catch {
      // Silently skip on headless/server environments
      p.log.info(c.dim(`cd ${dir}`))
    }
  }

  if (await existsSync(targetPath)) {
    p.log.info(c.cyan(`${targetPath} already exist`))
    await copyToClipboard(targetPath)
    return
  }

  await mkdir(targetPath, { recursive: true })

  p.log.info(c.green(`Cloning into ${targetPath}`))

  // The ssh helper is only wired up for SSH remotes: exporting `GIT_SSH` for
  // every clone used to break Windows (`a .js file is not an executable`) and
  // did nothing at all for HTTPS. See gitEnv.ts.
  const env = buildGitEnv(repo, { helperPath: path.join(__dirname, 'command', 'ssh.js') })

  try {
    await execa('git',
      [
        'clone',
        repo,
        targetPath,
      ],
      { env, stdio: 'inherit' },
    )
  }
  catch (e) {
    // The empty directory was created above; leaving it behind made a retry
    // report "already exist" instead of cloning.
    await rm(targetPath, { recursive: true, force: true }).catch(() => {})

    const error = e as Error
    p.log.error(`Failed to clone repository: ${error.message}`)
    throw error
  }

  await copyToClipboard(targetPath)

  function normalizeRepo(url: string): string {
    const alias = config.alias
    const keys = Object.keys(alias)
    for (const key of keys) {
      // github://ajiu9/ninesh -> https://github.com/ajiu9/ninesh.git
      if (url.startsWith(key)) {
        url = `${alias[key] + url.substring(key.length)}.git`
        break
      }
    }
    return url
  }
}

async function loadConfig(baseDir?: string): Promise<BasicConfigJson> {
  if (!existsSync(rootPath)) await mkdir(rootPath, { recursive: true })
  let config
  if (existsSync(configPath)) {
    config = await readFile(configPath, 'utf8')
    config = resolveConfig(JSON.parse(stripBom(config)), defaults)
    if (config.base) return config
  }

  // `--base` exists so `add` can run unattended. Asking for the base directory
  // anyway made the flag useless on a machine without a config file (#33).
  if (baseDir) {
    config = resolveConfig({ base: [baseDir] }, defaults)
    await writeFile(configPath, JSON.stringify(config, null, 2))
    return config
  }

  // @clack/prompts needs a terminal: piping stdin (CI, ssh command,
  // Start-Process) raised an internal ERR_TTY_INIT_FAILED stack (#33).
  if (!process.stdout.isTTY)
    throw new Error(`No config at ${configPath} and no terminal to ask for a base directory; pass --base <dir>`)

  const result = await p.group({
    base: () => p.text({
      message: 'Set base directory:',
      placeholder: defaultBaseUrl,
      defaultValue: defaultBaseUrl,
      validate: (value) => {
        if (!value)
          return 'Please enter a valid directory'
      },
    }),
  }, {
    onCancel: () => {
      p.cancel('Operation cancelled')
      process.exit(0)
    },
  })
  const { base } = result
  config = resolveConfig({ base: [base] }, defaults)
  await writeFile(configPath, JSON.stringify(config, null, 2))
  return config
}

function resolveConfig(config: Pick<BasicConfigJson, 'base'>, defaults: BasicConfigJson): BasicConfigJson {
  const dataConfig = Object.assign({}, defaults, config)
  if (!Array.isArray(dataConfig.base))
    dataConfig.base = dataConfig.base ? [dataConfig.base] : defaults.base

  dataConfig.base = resolveBaseDirs(dataConfig.base, {
    configPath,
    home: uPath,
    cwd: process.cwd(),
  })

  return dataConfig
}

async function chooseBaseDirectory(baseData: string[]) {
  if (baseData.length === 1) return baseData[0]

  const base = await p.select({
    message: 'Pick a  base directory.',
    options: baseData.map(url => ({ value: url, label: url })),
  })

  return base
}
