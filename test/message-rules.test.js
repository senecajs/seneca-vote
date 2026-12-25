const { describe, it, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { isDate } = require('node:util').types
const Seneca = require('seneca')
const VotePlugin = require('..')

const L64 = 'a'.repeat(64)
const L65 = 'a'.repeat(65)
const L255 = 'a'.repeat(255)
const L256 = 'a'.repeat(256)

// Values that are not strings.
const NOT_STRINGS = [null, 1, true, [], {}]

// Values that are not objects.
const NOT_OBJECTS = [null, '', 'x', '{}', 1, true, [], () => 1]

// The reasons of the validation errors are part of the replies, so the rules
// are tested with the replies to messages.
describe('message rules', () => {
  let seneca

  beforeEach(async () => {
    seneca = Seneca({ log: 'test' })
      .test()
      .use('@seneca/entity')
      .use(VotePlugin, {
        dependents: {
          red: { mars: { totals: { 'sys/poll': { field: 'rating' } } } },
        },
      })

    await seneca.ready()
    await seneca.entity('sys/poll').data$({ id$: 'p1', title: 'T' }).save$()
  })

  function castVote(params, fields) {
    return seneca.post('sys:vote', {
      vote: 'up',
      fields: {
        poll_id: 'p1',
        voter_id: 'v1',
        voter_type: 'sys/user',
        kind: 'red',
        code: 'mars',
        ...fields,
      },
      ...params,
    })
  }

  function votes() {
    return seneca.entity('sys/vote').list$()
  }

  function invalid(why_exactly, ...path) {
    return { ok: false, why: 'invalid-field', details: { path, why_exactly } }
  }

  // Each case is a value and the reason that it is rejected for.
  function requiredString({ empty = ['', '  '], long }) {
    return [
      [undefined, 'required'],
      ...NOT_STRINGS.map((value) => [value, 'base']),
      ...empty.map((value) => [value, 'empty']),
      ...long.map((value) => [value, 'max']),
    ]
  }

  describe('casting a vote', () => {
    it('accepts the types up, down and undo', async () => {
      for (const vote of ['up', 'down', 'undo']) {
        assert.equal((await castVote({ vote })).ok, true)
      }

      for (const vote of ['foo', '', 'UP', ' up', 1, true]) {
        assert.deepEqual(await castVote({ vote }), invalid('only', 'vote'))
      }
    })

    it('requires the fields', async () => {
      assert.deepEqual(
        await castVote({ fields: undefined }),
        invalid('required', 'fields'),
      )

      for (const fields of NOT_OBJECTS) {
        assert.deepEqual(await castVote({ fields }), invalid('base', 'fields'))
      }
    })

    it('requires ids of at most 64 characters', async () => {
      const cases = requiredString({ empty: [''], long: [L65, ` ${L64}`] })

      for (const field of ['poll_id', 'voter_id']) {
        for (const [value, why] of cases) {
          assert.deepEqual(
            await castVote({}, { [field]: value }),
            invalid(why, 'fields', field),
          )
        }
      }

      assert.deepEqual(await votes(), [])

      for (const voter_id of [L64, '  ', ' v1 ']) {
        assert.equal((await castVote({}, { voter_id })).ok, true)
        assert.equal((await votes()).at(-1).voter_id, voter_id)
      }
    })

    it('requires the voter type sys/user', async () => {
      assert.deepEqual(
        await castVote({}, { voter_type: undefined }),
        invalid('required', 'fields', 'voter_type'),
      )

      for (const voter_type of [...NOT_STRINGS, '', 'x', ' sys/user ']) {
        assert.deepEqual(
          await castVote({}, { voter_type }),
          invalid('only', 'fields', 'voter_type'),
        )
      }
    })

    it('requires a kind and a code of at most 64 characters', async () => {
      const cases = requiredString({ long: [L65, ` ${L65} `] })

      for (const field of ['kind', 'code']) {
        for (const [value, why] of cases) {
          assert.deepEqual(
            await castVote({}, { [field]: value }),
            invalid(why, 'fields', field),
          )
        }
      }
    })

    it('trims the kind and the code', async () => {
      const reply = await castVote(
        { dependents: { 'sys/poll': 'p1' } },
        { kind: ' red ', code: ' mars ' },
      )

      assert.equal(reply.ok, true)

      const [vote] = await votes()
      assert.equal(vote.kind, 'red')
      assert.equal(vote.code, 'mars')

      const poll = await seneca.entity('sys/poll').load$('p1')
      assert.equal(poll.rating, 1)

      await castVote({}, { voter_id: 'v2', kind: ` ${L64} ` })
      assert.equal((await votes())[1].kind, L64)
    })

    it('ignores unknown properties', async () => {
      assert.equal((await castVote({ foo: 1 }, { bar: 1 })).ok, true)

      const [vote] = await votes()
      assert.equal('foo' in vote, false)
      assert.equal('bar' in vote, false)
    })

    it('does not require dependents', async () => {
      for (const dependents of [undefined, {}]) {
        assert.equal((await castVote({ dependents })).ok, true)
      }

      for (const dependents of NOT_OBJECTS) {
        assert.deepEqual(
          await castVote({ dependents }),
          invalid('base', 'dependents'),
        )
      }
    })

    it('requires ids of at most 64 characters in dependents', async () => {
      const cases = requiredString({ empty: [''], long: [L65] }).filter(
        ([value]) => undefined !== value,
      )

      for (const [id, why] of cases) {
        assert.deepEqual(
          await castVote({ dependents: { 'sys/poll': id } }),
          invalid(why, 'dependents', 'sys/poll'),
        )
      }
    })

    it('ignores dependents without a valid name', async () => {
      for (const name of ['', '  ', L65]) {
        const reply = await castVote({ dependents: { [name]: 1 } })
        assert.equal(reply.ok, true)
      }

      for (const name of ['x', L64]) {
        assert.deepEqual(
          await castVote({ dependents: { [name]: 1 } }),
          invalid('base', 'dependents', name),
        )
      }
    })

    it('responds with an error when a dependent does not exist', async () => {
      assert.deepEqual(await castVote({ dependents: { 'sys/poll': 'nope' } }), {
        ok: false,
        why: 'not-found',
        details: { what: 'sys/poll' },
      })
    })

    it('reports the first error', async () => {
      const dependents = 1

      assert.deepEqual(
        await castVote({ vote: 'foo', fields: 1, dependents }),
        invalid('only', 'vote'),
      )

      assert.deepEqual(
        await castVote({ dependents }, { voter_type: 'x', poll_id: 1 }),
        invalid('base', 'fields', 'poll_id'),
      )

      assert.deepEqual(
        await castVote({ dependents }, { code: '' }),
        invalid('empty', 'fields', 'code'),
      )
    })

    it('does not change the message', async () => {
      const fields = {
        poll_id: 'p1',
        voter_id: 'v1',
        voter_type: 'sys/user',
        kind: ' red ',
        code: ' mars ',
      }

      const dependents = { 'sys/poll': 'p1', '': 1 }
      const given = structuredClone({ fields, dependents })

      assert.equal((await castVote({ fields, dependents })).ok, true)
      assert.deepEqual({ fields, dependents }, given)
    })

    it('fails when the poll does not exist', async () => {
      seneca.test(() => {}, 'silent')

      for (const vote of ['up', 'down']) {
        await assert.rejects(castVote({ vote }, { poll_id: 'nope' }), {
          code: 'not_found',
          message: /poll not found/,
        })
      }

      assert.deepEqual(await votes(), [])
      assert.equal(
        (await castVote({ vote: 'undo' }, { poll_id: 'nope' })).ok,
        true,
      )
    })
  })

  describe('getting a poll', () => {
    it('requires an id of at most 64 characters', async () => {
      const getPoll = (params) => seneca.post('sys:vote,get:poll', params)

      for (const [poll_id, why] of requiredString({
        empty: [''],
        long: [L65],
      })) {
        assert.deepEqual(await getPoll({ poll_id }), invalid(why, 'poll_id'))
      }

      for (const poll_id of [L64, '  ']) {
        assert.equal((await getPoll({ poll_id })).why, 'not-found')
      }

      assert.equal((await getPoll({ poll_id: 'p1', foo: 1 })).ok, true)
    })
  })

  describe('opening a poll', () => {
    const openPoll = (fields) => seneca.post('sys:vote,open:poll', { fields })

    it('requires the fields', async () => {
      assert.deepEqual(await openPoll(undefined), invalid('required', 'fields'))

      for (const fields of NOT_OBJECTS) {
        assert.deepEqual(await openPoll(fields), invalid('base', 'fields'))
      }
    })

    it('requires a title of at most 255 characters', async () => {
      for (const [title, why] of requiredString({
        empty: [''],
        long: [L256],
      })) {
        assert.deepEqual(
          await openPoll({ title }),
          invalid(why, 'fields', 'title'),
        )
      }

      for (const title of [L255, '  ', ' x ']) {
        const {
          ok,
          data: { poll },
        } = await openPoll({ title, foo: 1 })

        assert.equal(ok, true)
        assert.equal(poll.title, title)
        assert.ok(isDate(poll.created_at))
        assert.equal('foo' in poll, false)
      }
    })
  })
})
