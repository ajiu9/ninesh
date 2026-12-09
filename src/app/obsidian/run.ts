import type { ArgumentsCamelCase } from 'yargs'
import type { CurrentTimeType } from './utils/index'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as p from '@clack/prompts'
import c from 'picocolors'
import { rootPath, uPath } from '../../constants'
import { buildDefaultConfig, notePath } from './config'
import { formatDate, getTasksData } from './utils/index'

const scopeUrl = fileURLToPath(new URL('.', import.meta.url))
const require = createRequire(scopeUrl)
const configDir = path.join(rootPath as string, '.obsidian')
const resolve = (p: string) => path.resolve(configDir, p)
const configPath = resolve('config.json')

let config: { [x: string]: {
  target: string
  template?: string
} }

export async function run(argsOptions: ArgumentsCamelCase) {
  const { _, $0, ...params } = argsOptions
  const targetMap = ['empty', 'task', 'daily', 'weekly']
  const paramsKeys = Object.keys(params)

  let target = 'empty'
  if (paramsKeys.length === 0)
    target = 'empty'
  else if (paramsKeys.length === 1)
    target = paramsKeys[0]
  else if (paramsKeys.length > 1)
    target = paramsKeys.find(key => targetMap.includes(key)) || 'empty'

  const { ...args } = argsOptions

  await loadConfig()

  const now = new Date()
  if (args.next && ['daily', 'saturday', 'sunday'].includes(target)) now.setDate(now.getDate() + 1)
  if (args.next && target === 'weekly') now.setDate(now.getDate() + 7)
  const currentTime: CurrentTimeType = formatDate(now)
  const nameEnum = {
    daily: 'time',
    saturday: 'time',
    sunday: 'time',
    weekly: 'week',
    empty: 'empty',
    task: 'task',
  }
  const fileName = currentTime[nameEnum[target]]
  let targetTemplateData = ''

  if (fileName === 'task')
    targetTemplateData = getTasksData(args) || '' // Provide a default empty string
  else {
    let templateData = ''
    const templatePath = config[target]?.template
    if (templatePath)
      templateData = (await readFile(templatePath, 'utf8')) as string

    targetTemplateData = getTargetTemplateData(templateData)
  }

  // The target directory may not exist yet (first run, fresh vault): create it
  // instead of failing with ENOENT from writeFile (#24).
  const filePath = notePath(config[target].target, fileName)
  await mkdir(path.dirname(filePath), { recursive: true })
  await writeFile(filePath, targetTemplateData)

  console.log('Generate file path:', filePath)

  function getTargetTemplateData(data: string): string {
    if (target === 'weekly') {
      const time = new Date(now)
      time.setDate(time.getDate() + 7)
      const { week } = formatDate(time)
      data = data.replace(/\{week\}/g, String(week))
    }
    return data
  }
}

async function loadConfig() {
  if (!existsSync(configDir)) await mkdir(configDir, { recursive: true })

  const exit = existsSync(configPath)
  const defaultConfig = buildDefaultConfig(uPath)

  if (!exit) {
    await writeFile(configPath, JSON.stringify(defaultConfig, null, 2))

    // The shipped default is one particular vault; say so on a machine where it
    // is not there instead of silently creating the tree.
    if (!existsSync(defaultConfig.empty.target))
      p.log.warn(c.yellow(`Default vault does not exist yet: ${path.dirname(defaultConfig.empty.target)}. Creating it - edit ${configPath} to point at your own vault.`))
  }

  config = await require(resolve('config.json'))
}
