import { appendFile, existsSync, readFile, writeFile } from 'node:fs'
import { homedir } from 'node:os'
import * as path from 'node:path'
import { promisify } from 'node:util'

const appendFileAsync = promisify(appendFile)
const readFileAsync = promisify(readFile)
const writeFileAsync = promisify(writeFile)

const home = homedir()
const bashrcPath = path.join(home, '.bashrc')
const bashProfilePath = path.join(home, '.bash_profile')

/**
 * Bash 鎻掍欢閰嶇疆
 */
export interface BashPluginConfig {
  name: string
  description: string
  content: string
}

/**
 * 棰勫畾涔夌殑 Bash 鎻掍欢
 */
export const BASH_PLUGINS: BashPluginConfig[] = [
  {
    name: 'aliases',
    description: '甯哥敤鍒悕',
    content: `
# ninesh bash aliases
alias ll='ls -alF'
alias la='ls -A'
alias l='ls -CF'
alias ..='cd ..'
alias ...='cd ../..'
alias grep='grep --color=auto'
alias fgrep='fgrep --color=auto'
alias egrep='egrep --color=auto'
`,
  },
  {
    name: 'git',
    description: 'Git 鍒悕',
    content: `
# ninesh git aliases
alias gs='git status'
alias ga='git add'
alias gc='git commit'
alias gp='git push'
alias gl='git log --oneline'
alias gd='git diff'
alias gb='git branch'
alias gco='git checkout'
`,
  },
  {
    name: 'completion',
    description: '鑷姩琛ュ叏澧炲己',
    content: `
# ninesh bash completion
if [ -f /etc/bash_completion ]; then
    . /etc/bash_completion
fi

# Enable programmable completion features
if ! shopt -oq posix; then
  if [ -f /usr/share/bash-completion/bash_completion ]; then
    . /usr/share/bash-completion/bash_completion
  elif [ -f /etc/bash_completion ]; then
    . /etc/bash_completion
  fi
fi
`,
  },
]

/**
 * 娣诲姞鍐呭鍒?bashrc
 */
export async function addToBashrc(content: string, marker?: string): Promise<boolean> {
  try {
    const targetPath = existsSync(bashrcPath) ? bashrcPath : bashProfilePath

    // 濡傛灉鏈夋爣璁帮紝鍏堢Щ闄ゆ棫鍐呭
    if (marker)
      await removeFromBashrc(marker)

    // 娣诲姞鏂板唴瀹?
    const wrappedContent = marker
      ? `\n# <<< ${marker} <<<\n${content}\n# <<< ${marker} <<<\n`
      : `\n${content}`

    await appendFileAsync(targetPath, wrappedContent)
    return true
  }
  catch {
    return false
  }
}

/**
 * 浠?bashrc 绉婚櫎鏍囪鍐呭
 */
export async function removeFromBashrc(marker: string): Promise<boolean> {
  try {
    const targetPath = existsSync(bashrcPath) ? bashrcPath : bashProfilePath

    if (!existsSync(targetPath))
      return true

    let content = await readFileAsync(targetPath, 'utf-8')
    const startMarker = `# <<< ${marker} <<<`
    const endMarker = `# <<< ${marker} <<<`
    const regex = new RegExp(`${startMarker}[\\s\\S]*?${endMarker}`, 'g')
    content = content.replace(regex, '').trim()

    await writeFileAsync(targetPath, content, 'utf-8')
    return true
  }
  catch {
    return false
  }
}

/**
 * 瀹夎 Bash 鎻掍欢
 */
export async function installBashPlugin(pluginName: string): Promise<boolean> {
  const plugin = BASH_PLUGINS.find(p => p.name === pluginName)
  if (!plugin)
    return false

  return addToBashrc(plugin.content, `ninesh-${pluginName}`)
}

/**
 * 鑾峰彇 Bash 閰嶇疆鏂囦欢璺緞
 */
export function getBashConfigPath(): string {
  return existsSync(bashrcPath) ? bashrcPath : bashProfilePath
}
