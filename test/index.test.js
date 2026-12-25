const { describe, it } = require('node:test')
const assert = require('node:assert/strict')
const Seneca = require('seneca')
const VotePlugin = require('..')

const L64 = 'a'.repeat(64)
const L65 = 'a'.repeat(65)

// The errors of loading the plugin, and the options that it gets.
async function load(plugin_opts) {
  const errs = []
  let options

  const seneca = Seneca({ debug: { undead: true } })
    .test((err) => {
      errs.push(err)
    }, 'silent')
    .use('@seneca/entity')

  function seneca_vote(opts) {
    options = opts
    return VotePlugin.call(this, opts)
  }

  seneca.use(Object.assign(seneca_vote, VotePlugin), plugin_opts)

  await seneca.ready()

  return { errs, options }
}

function dependents({ kind = 'red', code = 'mars', name = 'sys/poll', field }) {
  return {
    dependents: { [kind]: { [code]: { totals: { [name]: { field } } } } },
  }
}

describe('plugin options', () => {
  it('validates the options', async () => {
    const { errs } = await load({ dependents: { foo: 'bar' } })

    assert.equal(errs.length, 1)
    assert.ok(errs[0] instanceof Error)
    assert.equal(errs[0].code, 'invalid_plugin_option')
    assert.match(
      errs[0].message,
      /Plugin seneca_vote: option value is not valid/,
    )
  })

  it('has defaults', async () => {
    for (const given of [undefined, {}, { dependents: undefined }]) {
      const { errs, options } = await load(given)

      assert.deepEqual(errs, [])
      assert.equal(options.allow_negative_num_total_votes, false)
      assert.equal(options.dependents, undefined)
    }
  })

  it('accepts valid options', async () => {
    const valid = [
      dependents({ field: 'rating' }),
      dependents({ field: L64 }),
      dependents({ kind: L64, code: L64, name: L64, field: 'rating' }),
      { dependents: {} },
      { dependents: { red: {} } },
      { dependents: { red: { mars: { totals: {} } } } },
      { allow_negative_num_total_votes: true },
      { allow_negative_num_total_votes: false },
    ]

    for (const given of valid) {
      const { errs, options } = await load(structuredClone(given))

      assert.deepEqual(errs, [])
      assert.partialDeepStrictEqual(options, given)
    }
  })

  it('converts options', async () => {
    const flags = [
      ['true', true],
      ['TRUE', true],
      ['false', false],
    ]

    for (const [given, expected] of flags) {
      const { errs, options } = await load({
        allow_negative_num_total_votes: given,
      })

      assert.deepEqual(errs, [])
      assert.equal(options.allow_negative_num_total_votes, expected)
    }

    const { errs, options } = await load(dependents({ field: ` ${L64} ` }))

    assert.deepEqual(errs, [])
    assert.deepEqual(options.dependents, dependents({ field: L64 }).dependents)
  })

  it('rejects invalid options', async () => {
    const invalid = [
      [{ unknown: 1 }, 'unknown'],

      ...[0, 1, '1', 'yes', '', ' true ', null, {}].map((value) => [
        { allow_negative_num_total_votes: value },
        'allow_negative_num_total_votes',
      ]),

      ...[null, [], 1, 'x'].flatMap((value) => [
        [{ dependents: value }, 'dependents'],
        [{ dependents: { a: value } }, 'dependents.a'],
        [{ dependents: { a: { b: value } } }, 'dependents.a.b'],
        [
          { dependents: { a: { b: { totals: value } } } },
          'dependents.a.b.totals',
        ],
        [
          { dependents: { a: { b: { totals: { c: value } } } } },
          'dependents.a.b.totals.c',
        ],
      ]),

      [{ dependents: { a: { b: {} } } }, 'dependents.a.b.totals'],
      [{ dependents: { a: { b: { totals: {}, x: 1 } } } }, 'dependents.a.b'],
      [
        { dependents: { a: { b: { totals: { c: { field: 'd', x: 1 } } } } } },
        'dependents.a.b.totals.c',
      ],

      ...[undefined, null, 1, '', '  ', L65].map((field) => [
        dependents({ field }),
        'dependents.red.mars.totals.sys/poll.field',
      ]),

      ...['', '  ', L65].flatMap((name) => [
        [dependents({ kind: name, field: 'rating' }), 'dependents'],
        [dependents({ code: name, field: 'rating' }), 'dependents.red'],
        [dependents({ name, field: 'rating' }), 'dependents.red.mars.totals'],
      ]),
    ]

    for (const [given, path] of invalid) {
      const { errs } = await load(given)

      assert.deepEqual(
        errs.map((err) => err.code),
        ['invalid_plugin_option'],
        JSON.stringify(given),
      )
      assert.ok(errs[0].message.includes(`"${path}"`), errs[0].message)
    }
  })

  it('names a rejected name', async () => {
    const { errs } = await load(dependents({ code: '', field: 'rating' }))

    assert.match(
      errs[0].message,
      /property "dependents\.red" must be a name of 1 to 64 characters/,
    )
  })
})
