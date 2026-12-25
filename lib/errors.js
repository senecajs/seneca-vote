const Assert = require('./assert')

class ValidationError extends Error {
  constructor(...args) {
    const [msg, filename, line_no, ...rest_of_args] = args

    super(msg, filename, line_no)

    const details = buildDetails()
    this.name = 'ValidationError'

    this.message = msg
    Assert.optionalString(this.message, 'message')

    this.details = details
    Assert.array(this.details, 'details')


    function buildDetails() {
      const no_details = []

      if (rest_of_args.length === 0) {
        return no_details
      }

      const [extras] = rest_of_args

      return extras.details || no_details
    }
  }

  // `errs` holds the error records of a shape, in the order of its fields.
  static ofShapeErrors(errs) {
    Assert.array(errs, 'errs')
    Assert(errs.length > 0, 'errs.length')

    const filename = null
    const line_no = null
    const message = errs[0].text

    const details = errs.map(err => {
      return { path: err.pathArr, type: typeOfShapeError(err) }
    })

    return new ValidationError(message, filename, line_no, { details })
  }
}

// The type is what a reply gives as the reason (`why_exactly`).
function typeOfShapeError(err) {
  if (undefined === err.value) {
    return 'required'
  }

  if ('check' === err.why) {
    return { Exact: 'only', Max: 'max' }[err.check]
  }

  // Shape reports an empty string as a missing one.
  return 'required' === err.why ? 'empty' : 'base'
}

class NotFoundError extends Error {}

module.exports = { ValidationError, NotFoundError }
