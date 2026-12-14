import type { ArgumentsCamelCase } from 'yargs'
import { existsSync } from 'node:fs'
import http from 'node:http'
import { homedir } from 'node:os'
import path from 'node:path'
import process from 'node:process'
import * as p from '@clack/prompts'
import { execa } from 'execa'
import fs from 'fs-extra'
import c from 'picocolors'
import { requireTty } from '../../utils'
import { defaultServerConfig, type DeployConfig, type DeployProjectConfig, loadDeployConfig, saveDeployConfig } from './config'
import { suggestDeployPaths } from './paths'

// ============================================================
// init
// ============================================================
async function runInit(): Promise<void> {
  requireTty('ninesh deploy init')
  p.intro(c.green('ninesh deploy init'))

  const existingConfig = await loadDeployConfig()

  if (existingConfig.projects.length > 0) {
    p.log.info(c.yellow('配置文件已存在'))
    const shouldContinue = await p.confirm({
      message: '是否继续添加新项目？',
      initialValue: false,
    })
    if (p.isCancel(shouldContinue) || !shouldContinue) {
      p.outro()
      return
    }
    await runAdd(existingConfig)
    return
  }

  // 配置 server
  const serverConfig = await p.group({
    port: () => p.text({
      message: 'Webhook 服务端口',
      placeholder: String(defaultServerConfig.port),
      initialValue: String(defaultServerConfig.port),
      validate: (value) => {
        const port = Number.parseInt(value, 10)
        if (Number.isNaN(port) || port < 1 || port > 65535)
          return '请输入有效的端口号 (1-65535)'
      },
    }),
    path: () => p.text({
      message: 'Webhook 路径',
      placeholder: defaultServerConfig.path,
      initialValue: defaultServerConfig.path,
    }),
    secret: () => p.text({
      message: 'Webhook 密钥 (用于验证 GitHub 请求)',
      validate: (value) => {
        if (!value || value.length < 6)
          return '密钥长度至少 6 个字符'
      },
    }),
  }, {
    onCancel: () => {
      p.cancel('已取消')
      process.exit(0)
    },
  })

  const config: DeployConfig = {
    server: {
      port: Number.parseInt(serverConfig.port, 10),
      path: serverConfig.path,
      secret: serverConfig.secret,
    },
    projects: [],
  }

  await saveDeployConfig(config)
  p.log.success(c.green('服务器配置已保存'))

  // 引导添加第一个项目
  const shouldAddProject = await p.confirm({
    message: '是否添加第一个项目？',
    initialValue: true,
  })

  if (p.isCancel(shouldAddProject) || !shouldAddProject) {
    p.outro(c.dim(`配置文件: ${c.cyan('~/.ninesh/deploy.json')}`))
    return
  }

  await runAdd(config)
}

// ============================================================
// add
// ============================================================
async function runAdd(config?: DeployConfig): Promise<void> {
  requireTty('ninesh deploy add')
  if (!config)
    config = await loadDeployConfig()

  if (!config.server.secret) {
    p.log.error(c.red('请先运行 ninesh deploy init 初始化配置'))
    return
  }

  p.intro(c.green('ninesh deploy add'))

  // 收集必要信息
  const projectInfo = await p.group({
    name: () => p.text({
      message: '项目名称 (用于匹配 GitHub webhook)',
      placeholder: 'ajiu9.cn',
      validate: (value) => {
        if (!value.trim())
          return '请输入项目名称'
        if (config!.projects.some(p => p.name === value))
          return '该项目名称已存在'
      },
    }),
    gitUrl: () => p.text({
      message: 'Git 仓库地址',
      placeholder: 'https://github.com/ajiu9/ajiu9.cn.git',
      validate: (value) => {
        if (!value.trim())
          return '请输入 Git 仓库地址'
      },
    }),
    branch: () => p.text({
      message: '分支名',
      placeholder: 'main',
      initialValue: 'main',
    }),
  }, {
    onCancel: () => {
      p.cancel('已取消')
      process.exit(0)
    },
  })

  // 从 gitUrl 推断默认值
  const gitUrl = projectInfo.gitUrl
  const repoName = gitUrl.split('/').pop()?.replace('.git', '') || projectInfo.name
  const gitHost = gitUrl.match(/github\.com/) ? 'github.com' : 'git.example.com'
  const owner = gitUrl.split('/').slice(-2)[0] || 'user'

  const { sourceDir: defaultSourceDir, targetDir: defaultTargetDir } = suggestDeployPaths({
    platform: process.platform,
    home: homedir(),
    gitHost,
    owner,
    repoName,
  })

  // 显示默认值摘要，让用户确认
  p.log.info(c.cyan('\n项目配置预览:'))

  const details = await p.group({
    sourceDir: () => p.text({
      message: '服务器代码目录',
      placeholder: defaultSourceDir,
      initialValue: defaultSourceDir,
    }),
    targetDir: () => p.text({
      message: '部署目标目录',
      placeholder: defaultTargetDir,
      initialValue: defaultTargetDir,
    }),
    buildOutput: () => p.text({
      message: '构建产物目录',
      placeholder: 'dist',
      initialValue: 'dist',
    }),
  }, {
    onCancel: () => {
      p.cancel('已取消')
      process.exit(0)
    },
  })

  // 显示完整配置
  console.log()
  console.log(c.dim('─────────────────────────────────'))
  console.log(`  ${c.bold('名称')}:     ${projectInfo.name}`)
  console.log(`  ${c.bold('Git URL')}: ${projectInfo.gitUrl}`)
  console.log(`  ${c.bold('分支')}:     ${projectInfo.branch}`)
  console.log(`  ${c.bold('源目录')}:   ${details.sourceDir}`)
  console.log(`  ${c.bold('目标目录')}: ${details.targetDir}`)
  console.log(`  ${c.bold('构建产物')}: ${details.buildOutput}`)
  console.log(c.dim('─────────────────────────────────'))

  const confirmed = await p.confirm({
    message: '确认添加此项目？',
    initialValue: true,
  })

  if (p.isCancel(confirmed) || !confirmed) {
    p.outro(c.yellow('已取消'))
    return
  }

  const newProject: DeployProjectConfig = {
    name: projectInfo.name,
    sourceDir: details.sourceDir,
    targetDir: details.targetDir,
    buildOutput: details.buildOutput,
    gitUrl: projectInfo.gitUrl,
    branch: projectInfo.branch,
  }

  config.projects.push(newProject)
  await saveDeployConfig(config)

  p.log.success(c.green(`项目 "${projectInfo.name}" 已添加`))
  p.outro(c.dim(`配置文件: ${c.cyan('~/.ninesh/deploy.json')}`))
}

// ============================================================
// list
// ============================================================
async function runList(): Promise<void> {
  const config = await loadDeployConfig()

  if (config.projects.length === 0) {
    p.log.info(c.yellow('暂无配置的项目'))
    p.log.info(`运行 ${c.cyan('ninesh deploy add')} 添加项目`)
    return
  }

  p.intro(c.green('ninesh deploy list'))

  // 表头
  const headers = ['名称', '目标目录', '分支']
  const rows = config.projects.map(p => [p.name, p.targetDir, p.branch])

  // 计算列宽
  const colWidths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map(r => r[i].length)),
  )

  // 打印表格
  const border = '─'.repeat(colWidths.reduce((a, b) => a + b + 3, 0))
  const formatRow = (row: string[]) =>
    `│ ${row.map((cell, i) => cell.padEnd(colWidths[i])).join(' │ ')} │`

  console.log(c.dim(`┌${border}┐`))
  console.log(c.bold(formatRow(headers)))
  console.log(c.dim(`├${border}┤`))
  rows.forEach((row) => {
    console.log(formatRow(row))
  })
  console.log(c.dim(`└${border}┘`))

  p.log.info(c.dim(`共 ${config.projects.length} 个项目`))
}

// ============================================================
// remove
// ============================================================
async function runRemove(name?: string): Promise<void> {
  requireTty('ninesh deploy remove')
  const config = await loadDeployConfig()

  if (config.projects.length === 0) {
    p.log.error(c.red('暂无配置的项目'))
    return
  }

  if (!name) {
    // 选择要删除的项目
    const selected = await p.select({
      message: '选择要移除的项目',
      options: config.projects.map(p => ({
        value: p.name,
        label: `${p.name} → ${p.targetDir}`,
      })),
    })

    if (p.isCancel(selected)) {
      p.cancel('已取消')
      return
    }
    name = selected as string
  }

  const projectIndex = config.projects.findIndex(p => p.name === name)
  if (projectIndex === -1) {
    p.log.error(c.red(`项目 "${name}" 不存在`))
    return
  }

  const confirmed = await p.confirm({
    message: `确认移除项目 "${name}"？`,
    initialValue: false,
  })

  if (p.isCancel(confirmed) || !confirmed) {
    p.outro(c.yellow('已取消'))
    return
  }

  config.projects.splice(projectIndex, 1)
  await saveDeployConfig(config)

  p.log.success(c.green(`项目 "${name}" 已移除`))
  p.log.info(c.dim('注意: 源码和部署目录未被删除'))
}

// ============================================================
// start
// ============================================================
async function runStart(): Promise<void> {
  const config = await loadDeployConfig()

  if (!config.server.secret) {
    p.log.error(c.red('请先运行 ninesh deploy init 初始化配置'))
    return
  }

  if (config.projects.length === 0) {
    p.log.error(c.red('暂无配置的项目'))
    p.log.info(`运行 ${c.cyan('ninesh deploy add')} 添加项目`)
    return
  }

  p.intro(c.green('ninesh deploy start'))
  p.log.info(`服务端口: ${c.cyan(String(config.server.port))}`)
  p.log.info(`Webhook 路径: ${c.cyan(config.server.path)}`)
  p.log.info(`已配置项目: ${c.cyan(String(config.projects.length))} 个`)

  // github-webhook-handler is a regular dependency now: installing it into the
  // user's CWD at runtime modified their project without asking (#50).
  const { default: createHandler } = await import('github-webhook-handler')

  const handler = createHandler({
    path: config.server.path,
    secret: config.server.secret,
  })

  const server = http.createServer((req, res) => {
    // `github-webhook-handler` answers invalid requests itself (bad signature,
    // missing `X-GitHub-Delivery`) and only then calls the fallback below.
    // Writing the 404 on top of that response emitted
    // ERR_STREAM_WRITE_AFTER_END, which no one listened for, so a single
    // unsigned POST took the whole service down (#30).
    res.on('error', (error: Error) => {
      p.log.error(c.red(`响应失败: ${error.message}`))
    })

    handler(req, res, () => {
      if (res.writableEnded || res.headersSent)
        return

      res.statusCode = 404
      res.end('No such location')
    })
  })

  handler.on('error', (err: Error) => {
    p.log.error(c.red(`Webhook 错误: ${err.message}`))
  })

  handler.on('push', async (event: any) => {
    const { repository, ref } = event.payload
    const name = repository.name

    p.log.info(c.cyan(`收到 push: ${name} → ${ref}`))

    // 查找项目配置
    const project = config.projects.find(p => p.name === name)

    if (!project) {
      p.log.warn(c.yellow(`项目 "${name}" 未配置，跳过`))
      return
    }

    // 验证分支
    const expectedRef = `refs/heads/${project.branch}`
    if (ref !== expectedRef) {
      p.log.info(c.dim(`分支不匹配: ${ref} !== ${expectedRef}，跳过`))
      return
    }

    // 执行部署（同一项目串行，避免两次 push 同时操作同一个工作区）
    await deploySerialized(project)
  })

  // 端口被占用时原来是未捕获的 EADDRINUSE，直接带栈崩掉
  server.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE')
      p.log.error(c.red(`端口 ${config.server.port} 已被占用；换端口或先停掉占用进程`))
    else
      p.log.error(c.red(`Webhook 服务启动失败: ${error.message}`))

    process.exitCode = 1
  })

  const shutdown = (signal: string) => {
    p.log.info(c.dim(`收到 ${signal}，等待进行中的部署结束后退出…`))
    server.close(() => process.exit(0))
    // 兜底：15s 内没关完就强退
    setTimeout(() => process.exit(0), 15_000).unref()
  }
  process.once('SIGINT', () => shutdown('SIGINT'))
  process.once('SIGTERM', () => shutdown('SIGTERM'))

  server.listen(config.server.port, () => {
    p.log.success(c.green(`Webhook 服务已启动: http://0.0.0.0:${config.server.port}${config.server.path}`))
  })
}

// ============================================================
// 部署逻辑
// ============================================================
const deployLocks = new Map<string, Promise<void>>()

/**
 * 同一项目串行部署。
 *
 * 两个 webhook 同时到达（或重推）时，原来会并发对同一个 sourceDir 执行
 * reset/clean/pull，git 的 index.lock 冲突或被 clean 打断。
 */
async function deploySerialized(project: DeployProjectConfig): Promise<void> {
  const previous = deployLocks.get(project.name) ?? Promise.resolve()
  const run = previous.catch(() => {}).then(() => deployProject(project))
  deployLocks.set(project.name, run)

  try {
    await run
  }
  finally {
    if (deployLocks.get(project.name) === run)
      deployLocks.delete(project.name)
  }
}

async function deployProject(project: DeployProjectConfig): Promise<void> {
  p.log.step(c.cyan(`开始部署: ${project.name}`))

  try {
    // 检查源目录是否存在
    if (!existsSync(project.sourceDir)) {
      p.log.info(c.dim(`源目录不存在，执行 clone: ${project.sourceDir}`))

      // 确保父目录存在
      await fs.ensureDir(path.dirname(project.sourceDir))

      // clone 仓库
      await execa('git', [
        'clone',
        '-b', project.branch,
        project.gitUrl,
        project.sourceDir,
      ], { stdio: 'inherit' })
    }
    else {
      p.log.info(c.dim(`源目录已存在，执行 pull: ${project.sourceDir}`))

      // reset + pull
      await execa('git', ['reset', '--hard'], { cwd: project.sourceDir, stdio: 'inherit' })
      await execa('git', ['clean', '-df'], { cwd: project.sourceDir, stdio: 'inherit' })
      await execa('git', ['pull'], { cwd: project.sourceDir, stdio: 'inherit' })
    }

    // 检查构建产物是否存在
    const buildPath = path.join(project.sourceDir, project.buildOutput)
    if (!existsSync(buildPath)) {
      p.log.error(c.red(`构建产物不存在: ${buildPath}`))
      p.log.error(c.red('请确保 GitHub Actions 已构建并提交到仓库'))
      return
    }

    // 复制到目标目录
    p.log.info(c.dim(`复制到目标目录: ${project.targetDir}`))

    // 确保目标目录的父目录存在
    await fs.ensureDir(path.dirname(project.targetDir))

    // 删除旧的目标目录
    if (existsSync(project.targetDir))
      await fs.remove(project.targetDir)

    // 复制新文件
    await fs.copy(buildPath, project.targetDir)

    p.log.success(c.green(`部署成功: ${project.name}`))
  }
  catch (error) {
    p.log.error(c.red(`部署失败: ${project.name}`))
    console.error(error)
  }
}

// ============================================================
// 入口
// ============================================================
export interface DeployArgs {
  action?: string
  name?: string
}

export async function run(args: ArgumentsCamelCase<DeployArgs>): Promise<void> {
  const action = args.action || 'list'

  switch (action) {
    case 'init':
      await runInit()
      break
    case 'add':
      await runAdd()
      break
    case 'list':
      await runList()
      break
    case 'remove':
      await runRemove(args.name)
      break
    case 'start':
      await runStart()
      break
    default:
      p.log.error(c.red(`未知操作: ${action}`))
      p.log.info(`可用操作: ${c.cyan('init')}, ${c.cyan('add')}, ${c.cyan('list')}, ${c.cyan('remove')}, ${c.cyan('start')}`)
      break
  }
}
