const { AssertionError } = require('node:assert')

// Checks for the arguments of the functions of this plugin. A failure is a
// programming error, not a bad message: messages are checked with ./shapes.
function makeCheck(expected, isExpected) {
  return function check(arg, name) {
    if (!isExpected(arg)) {
      throw new AssertionError({
        message: `${name} (${expected}) is required`,
        actual: typeof arg,
        expected,
        operator: '===',
        stackStartFn: check
      })
    }
  }
}

const isString = arg => 'string' === typeof arg

module.exports = Object.assign(makeCheck('true', Boolean), {
  array: makeCheck('array', Array.isArray),
  func: makeCheck('func', arg => 'function' === typeof arg),
  number: makeCheck('number', arg => 'number' === typeof arg && !isNaN(arg)),
  object: makeCheck('object', arg => 'object' === typeof arg && null !== arg),
  optionalString: makeCheck('string', arg => null == arg || isString(arg))
})
