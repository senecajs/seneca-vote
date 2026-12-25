const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const Assert = require('../../lib/assert')
const { countBy } = require('../../lib/utils')

// The checks and the errors are those of the assert-plus package, which this
// plugin used up to version 2.
describe('argument checks', () => {
  const values = {
    undefined: undefined,
    null: null,
    true: true,
    zero: 0,
    one: 1,
    NaN: NaN,
    empty: '',
    text: 'x',
    array: [],
    object: {},
    date: new Date(),
    func: () => 1
  }

  const accepted = {
    array: ['array'],
    func: ['func'],
    number: ['zero', 'one'],
    object: ['array', 'object', 'date'],
    optionalString: ['undefined', 'null', 'empty', 'text']
  }

  for (const [check, names] of Object.entries(accepted)) {
    it(check, () => {
      const expected = 'optionalString' === check ? 'string' : check

      for (const [name, value] of Object.entries(values)) {
        if (names.includes(name)) {
          assert.equal(Assert[check](value, 'arg'), undefined)
          continue
        }

        assert.throws(() => Assert[check](value, 'arg'), {
          name: 'AssertionError',
          code: 'ERR_ASSERTION',
          message: `arg (${expected}) is required`,
          actual: typeof value,
          expected,
          operator: '==='
        }, name)
      }
    })
  }

  it('a condition', () => {
    for (const value of [true, 1, 'x', {}]) {
      assert.equal(Assert(value, 'arg'), undefined)
    }

    for (const value of [undefined, null, false, 0, '']) {
      assert.throws(() => Assert(value, 'arg'), {
        name: 'AssertionError',
        message: 'arg (true) is required',
        actual: typeof value,
        expected: 'true'
      })
    }
  })

  it('is used by the library', () => {
    assert.equal(countBy(x => 1 < x, [1, 2, 3]), 2)
    assert.throws(() => countBy(1, []), { message: 'f (func) is required' })
    assert.throws(() => countBy(x => x, {}), {
      message: 'ary (array) is required'
    })
  })
})
