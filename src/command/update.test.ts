import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildInstallCommand, detectPackageManager, installLatest, rewriteVersionedSources } from './update'

const REGISTRY = 'https://registry.npmjs.org'

describe('detectPackageManager', () => {
  it('detects pnpm from the global bin path', () => {
    const argv = ['node', '/Users/me/Library/pnpm/global/5/node_modules/ninesh/bin/index.js']

    assert.equal(detectPackageManager(argv), 'pnpm')
  })

  it('detects pnpm from a .pnpm store path', () => {
    const argv = ['node', '/Users/me/.local/share/pnpm/.pnpm/ninesh@2.2.0/node_modules/ninesh/bin/index.js']

    assert.equal(detectPackageManager(argv), 'pnpm')
  })

  it('detects yarn', () => {
    const argv = ['node', '/Users/me/.config/yarn/global/node_modules/ninesh/bin/index.js']

    assert.equal(detectPackageManager(argv), 'yarn')
  })

  it('detects pnpm from a Windows global path', () => {
    const argv = ['node', 'C:\\Users\\me\\AppData\\Local\\pnpm\\global\\5\\node_modules\\ninesh\\bin\\index.js']

    assert.equal(detectPackageManager(argv), 'pnpm')
  })

  it('detects pnpm from a Windows .pnpm store path', () => {
    const argv = ['node', 'C:\\Users\\me\\AppData\\Local\\pnpm\\.pnpm\\ninesh@2.2.0\\node_modules\\ninesh\\bin\\index.js']

    assert.equal(detectPackageManager(argv), 'pnpm')
  })

  it('detects yarn from a Windows global path', () => {
    const argv = ['node', 'C:\\Users\\me\\AppData\\Local\\Yarn\\Data\\global\\node_modules\\ninesh\\bin\\index.js']

    assert.equal(detectPackageManager(argv), 'yarn')
  })

  it('defaults to npm', () => {
    assert.equal(detectPackageManager(['node', '/usr/local/lib/node_modules/ninesh/bin/index.js']), 'npm')
    assert.equal(detectPackageManager(['node', 'C:\\Program Files\\nodejs\\node_modules\\ninesh\\bin\\index.js']), 'npm')
    // argv[1] can be missing when the module is used programmatically
    assert.equal(detectPackageManager(['node']), 'npm')
  })
})

describe('buildInstallCommand', () => {
  it('uses `pnpm add -g` for pnpm', () => {
    assert.deepEqual(buildInstallCommand('pnpm', 'ninesh', REGISTRY), {
      binary: 'pnpm',
      args: ['add', '-g', 'ninesh@latest', '--registry', REGISTRY],
    })
  })

  it('uses `npm install -g` for npm', () => {
    assert.deepEqual(buildInstallCommand('npm', 'ninesh', REGISTRY), {
      binary: 'npm',
      args: ['install', '-g', 'ninesh@latest', '--registry', REGISTRY],
    })
  })

  it('falls back to npm for yarn (berry dropped `global add`)', () => {
    assert.deepEqual(buildInstallCommand('yarn', 'ninesh', REGISTRY), {
      binary: 'npm',
      args: ['install', '-g', 'ninesh@latest', '--registry', REGISTRY],
    })
  })
})

describe('installLatest', () => {
  it('runs the package manager with the constructed command', async () => {
    const calls: string[][] = []

    await installLatest('pnpm', 'ninesh', REGISTRY, async (binary, args) => {
      calls.push([binary, ...args])
    })

    assert.deepEqual(calls, [['pnpm', 'add', '-g', 'ninesh@latest', '--registry', REGISTRY]])
  })

  it('propagates the runner error so the caller can report it', async () => {
    await assert.rejects(
      installLatest('npm', 'ninesh', REGISTRY, async () => {
        throw new Error('npm exploded')
      }),
      /npm exploded/,
    )
  })
})

describe('rewriteVersionedSources', () => {
  const STALE = '/Users/me/Library/pnpm/global/5/.pnpm/ninesh@2.1.14/node_modules/ninesh/dist/plugins/zsh/plugins/jump.zsh'
  const STABLE = '/Users/me/Library/pnpm/global/5/node_modules/ninesh/dist/plugins/zsh/plugins/jump.zsh'

  it('repoints a stale jump block at the pnpm global symlink', () => {
    const content = `# <<< jump zsh initialize <<<\nsource ${STALE}\n# <<< jump zsh initialize <<<\n`

    const { content: next, changed } = rewriteVersionedSources(content, path => path === STABLE)

    assert.deepEqual(changed, [{ from: STALE, to: STABLE }])
    assert.match(next, /^source \/Users\/me\/Library\/pnpm\/global\/5\/node_modules\/ninesh\/dist\/plugins\/zsh\/plugins\/jump\.zsh$/m)
  })

  it('leaves the line alone when the stable target is missing too', () => {
    const content = `source ${STALE}\n`

    const { content: next, changed } = rewriteVersionedSources(content, () => false)

    assert.deepEqual(changed, [])
    assert.equal(next, content)
  })

  it('never rewrites comments, aliases or non-source lines', () => {
    const content = [
      `# source ${STALE}`,
      'alias n="ninesh"',
      `  source ${STALE}  `,
      '',
    ].join('\n')

    const { content: next, changed } = rewriteVersionedSources(content, path => path === STABLE)

    assert.equal(changed.length, 1)
    assert.match(next, /^# source .*\.pnpm\/ninesh@2\.1\.14/m)
    assert.match(next, /^alias n="ninesh"$/m)
    // 保留行首缩进和尾随空白
    assert.match(next, /^ {2}source \/Users\/me\/Library\/pnpm\/global\/5\/node_modules\/ninesh\/dist\/plugins\/zsh\/plugins\/jump\.zsh {2}$/m)
  })

  it('ignores pnpm paths that belong to other packages', () => {
    const other = 'source /Users/me/Library/pnpm/global/5/.pnpm/wyvue@1.0.0/node_modules/wyvue/dist/index.zsh\n'

    const { content: next, changed } = rewriteVersionedSources(other, () => true)

    assert.deepEqual(changed, [])
    assert.equal(next, other)
  })

  it('preserves CRLF line endings', () => {
    const content = `# <<< jump zsh initialize <<<\r\nsource ${STALE}\r\n# <<< jump zsh initialize <<<\r\n`

    const { content: next } = rewriteVersionedSources(content, path => path === STABLE)

    assert.equal(next.split('\r\n').length - 1, 3)
    assert.ok(next.includes(STABLE))
  })
})
