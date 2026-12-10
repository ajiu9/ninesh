import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { getTargetTemplateData } from './run'
import { formatDate } from './utils/index'

/**
 * `obsidian -w` used to name the file after the current week and then replace
 * `{week}` with the week *after* it, so a note called `2026-W-50.md` contained
 * `week: 2026-W-51` (#35).
 */
describe('getTargetTemplateData', () => {
  it('fills {week} with the week the note is named after', () => {
    // 2026-12-10 is a Thursday of ISO week 50.
    const time = formatDate(new Date(2026, 11, 10))

    assert.equal(time.week, '2026-W-50')
    assert.equal(getTargetTemplateData('week: {week}', time), 'week: 2026-W-50')
  })

  it('fills every occurrence', () => {
    const time = formatDate(new Date(2026, 11, 10))

    assert.equal(getTargetTemplateData('{week} / {week}', time), '2026-W-50 / 2026-W-50')
  })

  it('leaves templates without the placeholder untouched', () => {
    const time = formatDate(new Date(2026, 11, 10))

    assert.equal(getTargetTemplateData('# Weekly plan\n', time), '# Weekly plan\n')
  })
})
