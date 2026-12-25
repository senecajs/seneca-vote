const assert = require('node:assert/strict')
const { randomId, yesterday } = require('./helpers')

class Fixtures {
  static vote(overrides = {}) {
    return {
      poll_id: randomId(),
      voter_id: randomId(),
      voter_type: 'sys/user',
      type: eitherOf(['up', 'down']),
      kind: randomId(),
      code: randomId(),
      created_at: yesterday(),
      undone_at: null,
      ...overrides
    }
  }

  static poll(overrides = {}) {
    return {
      title: `Poll ${randomId()}`,
      created_at: new Date(),
      ...overrides
    }
  }
}

function eitherOf(ary) {
  assert.ok(Array.isArray(ary), 'ary')
  assert.ok(ary.length > 0, 'nothing to choose from')

  const rand = Math.random() * ary.length

  return ary[Math.floor(rand)]
}

module.exports = Fixtures
