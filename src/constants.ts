import os from 'node:os'
import path from 'node:path'
import process from 'node:process'
import pkgJson from '../package.json'

// Windows does not define HOME (it uses USERPROFILE), so reading
// process.env.HOME alone produced the literal string "undefined" and every
// path below resolved against the current working directory instead of home.
// os.homedir() reads HOME on POSIX and USERPROFILE on Windows; the last
// fallback covers a set-but-empty HOME, where os.homedir() returns ''.
export const uPath = process.env.HOME || os.homedir() || os.userInfo().homedir

// path.join keeps the separator native, so Windows gets `C:\Users\x\.ninesh`
// instead of a mixed `C:\Users\x/.ninesh`.
export const rootPath = path.join(uPath, '.ninesh')
export { pkgJson }

/**
 * Shell 配置接口
 */
export interface ShellConfig {
  defaultShell: string
  installedShells: string[]
  lastChecked: string
}

/**
 * 应用配置接口
 */
export interface AppConfig {
  base: string[]
  hooks: Record<string, string>
  alias: Record<string, string>
  shell?: ShellConfig
}
