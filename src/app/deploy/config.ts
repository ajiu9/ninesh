import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { rootPath } from '../../constants'
import { stripBom } from '../../utils'

export const deployConfigPath = path.join(rootPath, 'deploy.json')

export interface DeployServerConfig {
  port: number
  path: string
  secret: string
}

export interface DeployProjectConfig {
  name: string
  sourceDir: string
  targetDir: string
  buildOutput: string
  gitUrl: string
  branch: string
}

export interface DeployConfig {
  server: DeployServerConfig
  projects: DeployProjectConfig[]
}

export const defaultServerConfig: DeployServerConfig = {
  port: 3000,
  path: '/webhooks',
  secret: '',
}

export const defaultDeployConfig: DeployConfig = {
  server: defaultServerConfig,
  projects: [],
}

export async function loadDeployConfig(): Promise<DeployConfig> {
  if (!existsSync(deployConfigPath))
    return { ...defaultDeployConfig }

  const config = parseDeployConfig(await readFile(deployConfigPath, 'utf8'))

  return {
    server: { ...defaultServerConfig, ...config.server },
    projects: config.projects || [],
  }
}

/**
 * Parse `deploy.json`.
 *
 * Windows PowerShell 5.1 and Notepad save UTF-8 with a BOM, and `JSON.parse()`
 * rejects the leading U+FEFF - a hand-edited config then failed with
 * `Unexpected token '<BOM>'` instead of starting the server (#39).
 */
export function parseDeployConfig(content: string): Partial<DeployConfig> {
  return JSON.parse(stripBom(content)) as Partial<DeployConfig>
}

export async function saveDeployConfig(config: DeployConfig): Promise<void> {
  if (!existsSync(rootPath))
    await mkdir(rootPath, { recursive: true })
  await writeFile(deployConfigPath, JSON.stringify(config, null, 2))
}
