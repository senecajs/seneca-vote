const Assert = require('./assert')
const { ValidationError, NotFoundError } = require('./errors')
const Shapes = require('./shapes')

class Reply {
  // `valid` holds the Shape builders that Seneca passes to the plugin.
  constructor(valid) {
    this.valid = valid
  }

  ok(data) {
    Shapes.match(this.valid, valid => valid.Open({}), data)
    return { ...data, ok: true }
  }

  invalidField(data) {
    Shapes.match(this.valid, valid => ({
      details: valid.Skip({
        path: valid.Required([Shapes.text(valid, 255)]),
        why_exactly: Shapes.text(valid, 255).Empty().Nullable()
      })
    }), data)

    const why = 'invalid-field'
    const details = data.details

    let shape

    shape = {}
    shape.ok = false
    shape.why = why
    if (details) shape.details = details

    return shape
  }

  invalidFieldOfValidationError(err) {
    Assert(err instanceof ValidationError, 'err')

    const details = buildDetails()

    return this.invalidField({ details })


    function buildDetails() {
      const all_details = err.details

      if (all_details.length === 0) {
        return { path: [], why_exactly: '' }
      }

      const details = all_details[0]
      const path = details.path || []

      const parts = (details.type || '').split('.')
      const why_exactly = parts[parts.length - 1]

      return { path, why_exactly }
    }
  }

  notFound(data = {}) {
    Shapes.match(this.valid, valid => ({
      details: valid.Skip({
        what: Shapes.text(valid, 255)
      })
    }), data)

    const why = 'not-found'
    const details = data.details

    let shape

    shape = {}
    shape.ok = false
    shape.why = why
    if (details) shape.details = details

    return shape
  }

  handleAppError(err, reply) {
    //
    // NOTE: This function is meant to handle general app errors, e.g.
    // related to an entity not being found or failed validation.
    // If you have any action-specific errors that you want to handle,
    // please handle them in the corresponding message handler, e.g.
    // ```
    //   try { ... }
    //   catch (err) {
    //     if (err instanceof MyPreciousError) {
    //       return reply(null, ...)
    //     }
    //
    //     return handleAppError(err, reply)
    //   }
    // ```
    //
    if (err instanceof ValidationError) {
      return reply(null, this.invalidFieldOfValidationError(err))
    }

    if (err instanceof NotFoundError) {
      return reply(
        null,

        this.notFound({
          details: { what: err.message }
        })
      )
    }

    return reply(err)
  }
}

module.exports = Reply
