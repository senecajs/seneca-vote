const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const { isDate } = require('node:util').types

class TestHelpers {
  static yesterday(date = new Date()) {
    assert.ok(isDate(date), 'date')

    const day_before = new Date(date)
    day_before.setDate(day_before.getDate() - 1)

    return day_before
  }

  static now() {
    return new Date()
  }

  static randomId() {
    return randomBytes(4).toString('hex')
  }
}

module.exports = TestHelpers
