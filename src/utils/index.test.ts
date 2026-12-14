import assert from 'node:assert/strict'
import process from 'node:process'
import { describe, it } from 'node:test'
import { requireTty, stripBom } from './index'

describe('stripBom', () => {
  it('removes a leading BOM', () => {
    assert.equal(stripBom('\uFEFF{"a":1}'), '{"a":1}')
  })

  it('leaves other content untouched', () => {
    assert.equal(stripBom('{"a":1}'), '{"a":1}')
    assert.equal(stripBom(''), '')
  })
})

describe('requireTty', () => {
  it('returns when stdout is a TTY', () => {
    const original = process.stdout.isTTY
    Object.defineProperty(process.stdout, 'isTTY', { value: true, configurable: true })

    try {
      assert.equal(requireTty('ninesh demo'), undefined)
    }
    finally {
      Object.defineProperty(process.stdout, 'isTTY', { value: original, configurable: true })
    }
  })

  it('throws an actionable message otherwise', () => {
    const original = process.stdout.isTTY
    Object.defineProperty(process.stdout, 'isTTY', { value: undefined, configurable: true })

    try {
      assert.throws(() => requireTty('ninesh skills sync'), /interactive terminal/)
      assert.throws(() => requireTty('ninesh skills sync'), /ninesh skills sync/)
    }
    finally {
      Object.defineProperty(process.stdout, 'isTTY', { value: original, configurable: true })
    }
  })
})
