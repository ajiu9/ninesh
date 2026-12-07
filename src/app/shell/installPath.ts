/**
 * pnpm 的全局布局把每个版本放在独立目录里：
 *
 *   <root>/.pnpm/ninesh@2.1.14/node_modules/ninesh/dist/plugins/zsh/plugins/jump.zsh
 *
 * 升级后 pnpm 会删掉旧版本目录，于是写进 `.zshrc` 的绝对路径在下次升级后
 * 直接失效（`source:54: no such file or directory`）。
 *
 * 同一份文件还有个跨版本稳定的入口——全局 node_modules 里的软链：
 *
 *   <root>/node_modules/ninesh/dist/plugins/zsh/plugins/jump.zsh
 *
 * 把要写进 shell 配置的路径规范化到软链上，升级就不再打断用户的 shell 启动。
 * npm / yarn 的全局布局本来就不带版本号，路径原样返回。
 */
const PNPM_VERSIONED = /^(.*)\/\.pnpm\/[^/]+@[^/]+\/node_modules\/((?:@[^/]+\/)?[^/]+)(\/.*)?$/

export function stabilizeInstallPath(target: string): string {
  // Windows 用反斜杠，统一成 / 再匹配；重建后按原分隔符还原，避免写出
  // `C:\Users\x/...` 这种混合分隔符。
  const sep = target.includes('\\') ? '\\' : '/'
  const normalized = target.replace(/\\/g, '/')
  const match = normalized.match(PNPM_VERSIONED)

  if (!match)
    return target

  const [, globalRoot, packageName, suffix = ''] = match
  return `${globalRoot}/node_modules/${packageName}${suffix}`.replace(/\//g, sep)
}
