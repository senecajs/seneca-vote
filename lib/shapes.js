const Assert = require('./assert')
const { ValidationError } = require('./errors')

const MAX_NAME_LENGTH = 64

// Rules for messages, replies and plugin options. `valid` holds the Shape
// builders that Seneca passes to the plugin.
class Shapes {
  static match(valid, buildShape, data) {
    return check(makeShape(valid, buildShape), data, errs => {
      return new Shapes.MismatchError(errs[0].text)
    })
  }

  static makeValidator(valid, buildShape) {
    const shape = makeShape(valid, buildShape)
    return data => check(shape, data, ValidationError.ofShapeErrors)
  }

  // An object with the given fields. Other fields are allowed.
  //
  // NOTE: Shape writes the values that it converts into the object that it
  // checks. The object belongs to the sender of the message, so a copy of it
  // is checked.
  //
  static openObject(valid, fields) {
    return valid.Required(valid.Before(function copy(val, update) {
      if (isObject(val)) {
        update.val = { ...val }
      }

      return true
    }, valid.Open(fields)))
  }

  // A set of names, each with a value of the given shape. Other names are an
  // error.
  //
  static byName(valid, shape) {
    return valid.Before(function names(val, update) {
      const bad_name = isObject(val) &&
        Object.keys(val).find(name => !isName(name))

      if ('string' === typeof bad_name) {
        update.err = `Value "${bad_name}" for property "$PATH" must be a ` +
          `name of 1 to ${MAX_NAME_LENGTH} characters`

        return false
      }

      return true
    }, valid.Child(valid.Skip(shape)))
  }

  // Entity ids by entity name. A name that cannot be the name of an entity is
  // ignored, together with its id.
  //
  static entityIdsByName(valid) {
    return valid.Before(function names(val, update) {
      if (isObject(val)) {
        update.val = Object.fromEntries(
          Object.entries(val).filter(([name, _id]) => isName(name))
        )
      }

      return true
    }, valid.Child(valid.Skip(Shapes.entityIdSchema(valid))))
  }

  // A required string of at most `max` characters.
  //
  // NOTE: `Max` alone makes the string optional.
  //
  static text(valid, max) {
    return valid.Required(valid.Max(max, String))
  }

  // `true` or `false`, also as a string.
  //
  static flag(valid, default_value) {
    return valid.Before(function convert(val, update) {
      const text = 'string' === typeof val ? val.toLowerCase() : null

      if ('true' === text || 'false' === text) {
        update.val = 'true' === text
      }

      return true
    }, default_value)
  }

  static entityIdSchema(valid) {
    return Shapes.text(valid, 64)
  }

  static voteKindSchema(valid) {
    return trimmedString(valid)
  }

  static voteCodeSchema(valid) {
    return trimmedString(valid)
  }

  static fieldNameSchema(valid) {
    return trimmedString(valid)
  }
}

function makeShape(valid, buildShape) {
  Assert.func(valid, 'valid')
  Assert.func(buildShape, 'buildShape')

  const built = buildShape(valid)

  return isPromise(built) ? built.then(valid) : valid(built)
}

function check(shape, data, makeError) {
  if (isPromise(shape)) {
    return shape.then(shape => check(shape, data, makeError))
  }

  const errs = []
  const value = shape(data, { err: errs })

  if (0 < errs.length) {
    throw makeError(errs)
  }

  return value
}

function trimmedString(valid) {
  const trimmed = valid.Before(function trim(val, update) {
    if ('string' === typeof val) {
      update.val = val.trim()
    }

    return true
  }, String)

  return valid.Required(valid.Max(MAX_NAME_LENGTH, trimmed))
}

function isName(name) {
  const { length } = name.trim()
  return 0 < length && length <= MAX_NAME_LENGTH
}

function isPromise(val) {
  return val && 'function' === typeof val.then
}

function isObject(val) {
  return 'object' === typeof val && null !== val && !Array.isArray(val)
}

Shapes.MismatchError = class MismatchError extends Error {}

module.exports = Shapes
