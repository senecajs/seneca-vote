const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const { valid } = require('seneca')
const Shapes = require('../../lib/shapes')
const { ValidationError } = require('../../lib/errors')

describe('match', () => {
  it('accepts an async buildShape function arg', async () => {
    await assert.rejects(Shapes.match(valid, async () => Number, 'abc'), (err) => {
      assert.ok(err instanceof Shapes.MismatchError)
      assert.match(err.message, /string "abc" .* not of type number/)
      return true
    })

    assert.equal(await Shapes.match(valid, async () => Number, 1), 1)
  })
})

describe('makeValidator', () => {
  it('can make async validators', async () => {
    const validate = Shapes.makeValidator(valid, async () => Number)

    await assert.rejects(validate('abc'), (err) => {
      assert.ok(err instanceof ValidationError)
      assert.match(err.message, /string "abc" .* not of type number/)
      return true
    })

    assert.equal(await validate(1), 1)
  })
})
