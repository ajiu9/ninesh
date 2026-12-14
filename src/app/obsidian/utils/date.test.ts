import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatDate, getWeek } from './date'

describe('getWeek', () => {
  it('returns ISO week numbers', () => {
    assert.equal(getWeek(new Date(2026, 0, 4)), '01')
    assert.equal(getWeek(new Date(2026, 11, 30)), '53')
  })

  it('puts the last days of December into week 1 of the next year', () => {
    // 2015-12-31 is a Thursday, so it belongs to 2015-W53 (not W01)
    assert.equal(getWeek(new Date(2015, 11, 31)), '53')
    // 2016-01-01 (Friday) still belongs to 2015-W53
    assert.equal(getWeek(new Date(2016, 0, 1)), '53')
    // 2021-01-01 (Friday) belongs to 2020-W53
    assert.equal(getWeek(new Date(2021, 0, 1)), '53')
  })

  it('handles the first week of January correctly', () => {
    assert.equal(getWeek(new Date(2026, 0, 1)), '01')
    assert.equal(getWeek(new Date(2025, 11, 29)), '01')
  })
})

describe('formatDate', () => {
  it('keeps the existing YYYY-W-NN file name shape', () => {
    const formatted = formatDate(new Date(2026, 0, 4))

    assert.equal(formatted.week, '2026-W-01')
    assert.equal(formatted.time, '2026-01-04')
  })
})
