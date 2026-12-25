const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const Seneca = require('seneca')
const Reply = require('../../lib/reply')
const { ValidationError } = require('../../lib/errors')

const replies = new Reply(Seneca.valid)

describe('invalidFieldOfValidationError', () => {
  it('can handle validation errors with empty details', () => {
    const err = new ValidationError()
    const result = replies.invalidFieldOfValidationError(err)

    assert.deepEqual(result, {
      ok: false,
      why: 'invalid-field',
      details: { path: [], why_exactly: '' }
    })
  })

  it('handles validation error with details', () => {
    const err = new ValidationError(
      null, null, null, 
      {
        details: [
          { path: ['foo', 'baz'], type: 'foo.base' }
        ]
      }
    )

    const result = replies.invalidFieldOfValidationError(err)

    assert.deepEqual(result, {
      ok: false,
      why: 'invalid-field',
      details: { path: ['foo', 'baz'], why_exactly: 'base' }
    })
  })

  it('handles validation error without details[i].paths', () => {
    const err = new ValidationError(
      null, null, null, 
      {
        details: [
          { type: 'foo.base' }
        ]
      }
    )

    const result = replies.invalidFieldOfValidationError(err)

    assert.deepEqual(result, {
      ok: false,
      why: 'invalid-field',
      details: { path: [], why_exactly: 'base' }
    })
  })

  it('handles validation error without details[i].type', () => {
    const err = new ValidationError(
      null, null, null, 
      {
        details: [
          { path: ['foo', 'baz'] }
        ]
      }
    )

    const result = replies.invalidFieldOfValidationError(err)

    assert.deepEqual(result, {
      ok: false,
      why: 'invalid-field',
      details: { path: ['foo', 'baz'], why_exactly: '' }
    })
  })
})

describe('notFound', () => {
  it('can handle missing details', () => {
    const result = replies.notFound()

    assert.deepEqual(result, { ok: false, why: 'not-found' })
  })
})

describe('invalidField', () => {
  it('can handle missing details', () => {
    const result = replies.invalidField({})

    assert.deepEqual(result, { ok: false, why: 'invalid-field' })
  })
})

describe('handleAppError', () => {
  it('passes forward unhandled errors', (_t, done) => {
    const some_error = new Error()

    return replies.handleAppError(some_error, err => {
      assert.equal(err, some_error)
      return done()
    })
  })
})
