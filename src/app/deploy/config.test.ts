import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseDeployConfig } from './config'

/**
 * Windows PowerShell 5.1 and Notepad save UTF-8 with a BOM; `JSON.parse()`
 * rejects the leading U+FEFF and `deploy start` failed with a syntax error
 * instead of reading the file (#39).
 */
describe('parseDeployConfig', () => {
  const json = JSON.stringify({
    server: { port: 4100, path: '/hook', secret: 'abc123' },
    projects: [{ name: 'demo' }],
  })

  it('accepts a file saved with a UTF-8 BOM', () => {
    const config = parseDeployConfig(`\uFEFF${json}`)

    assert.equal(config.server?.port, 4100)
    assert.equal(config.server?.secret, 'abc123')
    assert.equal(config.projects?.length, 1)
  })

  it('accepts a file without a BOM', () => {
    assert.equal(parseDeployConfig(json).server?.path, '/hook')
  })

  it('still rejects malformed JSON', () => {
    assert.throws(() => parseDeployConfig('{"server":'), SyntaxError)
  })
})
