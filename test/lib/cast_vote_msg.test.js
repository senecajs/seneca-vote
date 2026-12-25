const { describe, it, beforeEach, afterEach, mock } = require('node:test')
const assert = require('node:assert/strict')
const { isDate } = require('node:util').types
const Seneca = require('seneca')
const Entities = require('@seneca/entity')
const { yesterday } = require('../support/helpers')
const Fixtures = require('../support/fixtures')
const VotePlugin = require('../../')
const PollRating = require('../../lib/poll_rating')

describe('the CastVote action', () => {
  afterEach(() => mock.restoreAll())

  const seneca = makeSeneca()

  beforeEach(() => clearStore(seneca))
  afterEach(() => clearStore(seneca))


  const seneca_with_negative_vote_totals = makeSeneca({
    vote_plugin_opts: {
      allow_negative_num_total_votes: true
    }
  })

  beforeEach(() => clearStore(seneca_with_negative_vote_totals))
  afterEach(() => clearStore(seneca_with_negative_vote_totals))


  function makeSeneca(opts = {}) {
    const { vote_plugin_opts = {} } = opts

    return Seneca({ log: 'test' })
      .use(Entities)
      .use(VotePlugin, vote_plugin_opts)
  }

  function senecaUnderTest(seneca, cb) {
    return seneca.test(cb)
  }

  function validParams(overrides = {}) {
    return {
      fields: {
        poll_id: 'foo',
        voter_id: 'bar',
        voter_type: 'sys/user',
        kind: 'red',
        code: 'mars'
      },
      ...overrides
    }
  }

  async function messageUndoVote(seneca, params) {
    return seneca.post({ sys: 'vote', vote: 'undo', ...params })
  }

  async function messageUpVote(seneca, params) {
    return seneca.post({ sys: 'vote', vote: 'up', ...params })
  }

  async function messageDownVote(seneca, params) {
    return seneca.post({ sys: 'vote', vote: 'down', ...params })
  }


  describe('upvoting', () => {
    describe('when the "fields" parameter is missing', () => {
      it('responds with a validation error', (_t, done) => {
        const params = validParams()

        delete params.fields

        messageUpVote(
          senecaUnderTest(seneca, done),
          params
        )
          .then(result => {
            assert.deepEqual(result, {
              ok: false,
              why: 'invalid-field',
              details: {
                path: ['fields'],
                why_exactly: 'required'
              }
            })

            return done()
          })
          .catch(done)
      })
    })

    describe('when the "poll_id" parameter is missing', () => {
      it('responds with a validation error', (_t, done) => {
        const params = validParams()

        delete params.fields.poll_id

        messageUpVote(
          senecaUnderTest(seneca, done),
          params
        )
          .then(result => {
            assert.deepEqual(result, {
              ok: false,
              why: 'invalid-field',
              details: {
                path: ['fields', 'poll_id'],
                why_exactly: 'required'
              }
            })

            return done()
          })
          .catch(done)
      })
    })

    describe('when the "voter_id" parameter is missing', () => {
      it('responds with a validation error', (_t, done) => {
        const params = validParams()

        delete params.fields.voter_id

        messageUpVote(
          senecaUnderTest(seneca, done),
          params
        )
          .then(result => {
            assert.deepEqual(result, {
              ok: false,
              why: 'invalid-field',
              details: {
                path: ['fields', 'voter_id'],
                why_exactly: 'required'
              }
            })

            return done()
          })
          .catch(done)
      })
    })

    describe('when the "voter_type" parameter is missing', () => {
      it('responds with a validation error', (_t, done) => {
        const params = validParams()

        delete params.fields.voter_type

        messageUpVote(
          senecaUnderTest(seneca, done),
          params
        )
          .then(result => {
            assert.deepEqual(result, {
              ok: false,
              why: 'invalid-field',
              details: {
                path: ['fields', 'voter_type'],
                why_exactly: 'required'
              }
            })

            return done()
          })
          .catch(done)
      })
    })

    describe('when the specified "voter_type" is not supported', () => {
      it('responds with a validation error', (_t, done) => {
        const params = validParams()

        params.fields.voter_type = 'foobar'

        messageUpVote(
          senecaUnderTest(seneca, done),
          params
        )
          .then(result => {
            assert.deepEqual(result, {
              ok: false,
              why: 'invalid-field',
              details: {
                path: ['fields', 'voter_type'],
                why_exactly: 'only'
              }
            })

            return done()
          })
          .catch(done)
      })
    })

    describe('when the poll does not exist', () => {
      it('fails with an error', (_t, done) => {
        const seneca_under_test = senecaUnderTest(seneca, done)


        let failed = false

        mock.method(seneca_under_test, 'fail', (...args) => {
            assert.deepEqual(args, ['not_found', { what: 'poll' }])
            failed = true
          })


        const params = validParams()
        const fake_poll_id = 'foo'
        params.fields.poll_id = fake_poll_id

        countPolls(seneca_under_test)
          .then(num_polls_initially => {
            assert.equal(num_polls_initially, 0)
          })
          .then(() => messageUpVote(
            seneca_under_test,
            params
          ))
          .then(async (result) => {
            if (!failed) {
              return done(new Error('Expected seneca to fail with an error.'))
            }

            assert.equal(await countVotes(seneca_under_test), 0)

            return done()
          })
          .catch(done)
      })
    })

    describe('when the poll exists', () => {
      let poll_id

      beforeEach(async () => {
        const poll = await seneca.entity('sys/poll')
          .make$(Fixtures.poll())
          .save$()

        poll_id = poll.id
      })

      beforeEach(async () => {
        const num_polls_initially = await countPolls(seneca)
        assert.equal(num_polls_initially, 1)
      })

      describe('when the voter has already upvoted on this poll', () => {
        const now = new Date()

        beforeEach(() => {
 mock.timers.enable({ apis: ['Date'], now })
        })

        afterEach(() => {
          mock.timers.reset()
        })


        let vote_id

        const voter_id = 'v123abc'
        const voter_type = 'sys/user'

        beforeEach(async () => {
          await seneca.entity('sys/vote')
            .make$(Fixtures.vote({
              poll_id,
              voter_id,
              voter_type,
              type: 'up',
              created_at: yesterday(now)
            }))
            .save$()
        })

        it('creates a new downvote, the existing upvote is considered a "tombstone"', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)

          const params = validParams()
          params.fields.poll_id = poll_id
          params.fields.voter_id = voter_id
          params.fields.voter_type = voter_type

          countVotes(seneca_under_test)
            .then(num_votes_initially => {
              assert.equal(num_votes_initially, 1)
            })
            .then(() => messageUpVote(
              seneca_under_test,
              params
            ))
            .then(async (result) => {
              assert.deepEqual(result, {
                ok: true,
                data: {
                  poll_stats: { num_upvotes: 1, num_downvotes: 0, num_total: 1 }
                }
              })

              assert.equal(await countVotes(seneca), 2)


              const vote = await seneca.entity('sys/vote')
                .load$({ type: 'up', created_at: now })

              assert.partialDeepStrictEqual(vote.data$(false), {
                poll_id,
                voter_id,
                voter_type,
                type: 'up'
              })


              const older_vote = await seneca.entity('sys/vote')
                .load$({ type: 'up', created_at: yesterday(now) })

              assert.partialDeepStrictEqual(older_vote.data$(false), {
                poll_id,
                voter_id,
                voter_type,
                type: 'up'
              })


              return done()
            })
            .catch(done)
        })
      })

      describe('when the voter has already downvoted on this poll', () => {
        const now = new Date()

        beforeEach(() => {
 mock.timers.enable({ apis: ['Date'], now })
        })

        afterEach(() => {
          mock.timers.reset()
        })


        let vote_id

        const voter_id = 'v123abc'
        const voter_type = 'sys/user'

        beforeEach(async () => {
          const vote = await seneca.entity('sys/vote')
            .make$(Fixtures.vote({
              poll_id,
              voter_id,
              voter_type,
              type: 'down',
              created_at: yesterday(now)
            }))
            .save$()

          vote_id = vote.id
        })

        it('creates a new upvote, the existing downvote is considered a "tombstone"', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)

          const params = validParams()
          params.fields.poll_id = poll_id
          params.fields.voter_id = voter_id
          params.fields.voter_type = voter_type

          countVotes(seneca_under_test)
            .then(num_votes_initially => {
              assert.equal(num_votes_initially, 1)
            })
            .then(() => messageUpVote(
              seneca_under_test,
              params
            ))
            .then(async (result) => {
              assert.deepEqual(result, {
                ok: true,
                data: {
                  poll_stats: { num_upvotes: 1, num_downvotes: 0, num_total: 1 }
                }
              })

              assert.equal(await countVotes(seneca), 2)


              const vote = await seneca.entity('sys/vote')
                .load$({ type: 'up' })

              assert.partialDeepStrictEqual(vote.data$(false), {
                poll_id,
                voter_id,
                voter_type,
                type: 'up',
                created_at: now
              })


              const older_vote = await seneca.entity('sys/vote')
                .load$({ type: 'down' })

              assert.partialDeepStrictEqual(older_vote.data$(false), {
                poll_id,
                voter_id,
                voter_type,
                type: 'down',
                created_at: yesterday(now)
              })


              return done()
            })
            .catch(done)
        })
      })

      describe('when the voter is upvoting on this poll for the first time', () => {
        it('casts a new upvote', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)

          const params = validParams()
          params.fields.poll_id = poll_id

          const voter_id = 'hsfa7tbga3'
          params.fields.voter_id = voter_id

          countVotes(seneca_under_test)
            .then(num_votes_initially => {
              assert.equal(num_votes_initially, 0)
            })
            .then(() => messageUpVote(
              seneca_under_test,
              params
            ))
            .then(async (result) => {
              assert.deepEqual(result, {
                ok: true,
                data: {
                  poll_stats: { num_upvotes: 1, num_downvotes: 0, num_total: 1 }
                }
              })

              assert.equal(await countVotes(seneca), 1)

              const vote = await seneca.entity('sys/vote').load$({ poll_id })
              assert.ok(vote, 'vote')

              assert.equal(vote.entity$, '-/sys/vote')

              const vote_data = vote.data$(false)
              const { id, kind, code, created_at } = vote_data

              assert.equal(typeof id, 'string')
              assert.equal(typeof kind, 'string')
              assert.equal(typeof code, 'string')
              assert.ok(isDate(created_at))

              assert.deepEqual(vote_data, {
                id,
                type: 'up',
                poll_id,
                voter_id,
                voter_type: 'sys/user',
                kind,
                code,
                created_at,
                undone_at: null
              })

              return done()
            })
            .catch(done)
        })
      })

      // NOTE: This use case has been tested in more detail in the tests for
      // the delegatee utility.
      //
      describe('when requested to denormalize the rating', () => {
        const vote_kind = 'red'
        const vote_code = 'mars'
        const save_to_field = '_rating'

        const vote_plugin_opts = {
          dependents: {
            [vote_kind]: {
              [vote_code]: {
                totals: {
                  'sys/poll': { field: save_to_field }
                }
              }
            }
          }
        }

        const seneca = makeSeneca({ vote_plugin_opts })

        beforeEach(() => clearStore(seneca))
        afterEach(() => clearStore(seneca))


        beforeEach(() => {
          const denormalizeToEntities = PollRating.denormalizeToEntities

          mock.method(PollRating, 'denormalizeToEntities', (...args) => {
            assert.equal(args.length > 0, true)


            const plugin_opts_arg = args[args.length - 1]

            assert.partialDeepStrictEqual(plugin_opts_arg, vote_plugin_opts)


            return denormalizeToEntities(...args)
          })
        })


        let poll_id

        beforeEach(async () => {
          const poll = await seneca.entity('sys/poll')
            .make$(Fixtures.poll())
            .save$()

          poll_id = poll.id
        })


        let save_to_poll_id

        beforeEach(async () => {
          const poll = await seneca.entity('sys/poll')
            .make$(Fixtures.poll())
            .save$()

          save_to_poll_id = poll.id
        })


        describe('normally', () => {
          it('delegates the poll-rating-saving-logic to another utility', (_t, done) => {
            const seneca_under_test = senecaUnderTest(seneca, done)


            const params = validParams({
              kind: vote_kind,
              code: vote_code,
              dependents: { 'sys/poll': save_to_poll_id }
            })

            params.fields.poll_id = poll_id


            messageUpVote(seneca_under_test, params)
              .then(async (result) => {
                assert.equal(result.ok, true)
                assert.ok(0 < PollRating.denormalizeToEntities.mock.callCount())

                const poll = await seneca.entity('sys/poll').load$(save_to_poll_id)
                assert.equal(save_to_field in poll, true)

                return done()
              })
              .catch(done)
          })
        })

        describe('when no entity with a given id exists', () => {
          it('responds with an error', (_t, done) => {
            const seneca_under_test = senecaUnderTest(seneca, done)

            const params = validParams({
              kind: vote_kind,
              code: vote_code,
              dependents: { 'sys/poll': 'idonotexist' }
            })

            params.fields.poll_id = poll_id

            messageUpVote(seneca_under_test, params)
              .then(async (result) => {
                assert.deepEqual(result, {
                  ok: false,
                  why: 'not-found',
                  details: { what: 'sys/poll' }
                })

                assert.ok(0 < PollRating.denormalizeToEntities.mock.callCount())

                return done()
              })
              .catch(done)
          })
        })

        describe('when the given entity id is null', () => {
          it('responds with an error', (_t, done) => {
            const seneca_under_test = senecaUnderTest(seneca, done)

            const params = validParams({
              kind: vote_kind,
              code: vote_code,
              dependents: { 'sys/poll': null }
            })

            params.fields.poll_id = poll_id

            messageUpVote(seneca_under_test, params)
              .then(async (result) => {
                assert.deepEqual(result, {
                  ok: false,
                  why: 'invalid-field',
                  details: {
                    path: ['dependents', 'sys/poll'],
                    why_exactly: 'base'
                  }
                })

                assert.equal(PollRating.denormalizeToEntities.mock.callCount(), 0)

                return done()
              })
              .catch(done)
          })
        })
      })

      describe('requested to denormalize the rating, but no option', () => {
        const vote_kind = 'red'
        const vote_code = 'mars'
        const save_to_field = '_rating'


        const seneca = makeSeneca({ vote_plugin_opts: {} })

        beforeEach(() => clearStore(seneca))
        afterEach(() => clearStore(seneca))


        beforeEach(() => {
          mock.method(PollRating, 'denormalizeToEntities')
        })


        let poll_id

        beforeEach(async () => {
          const poll = await seneca.entity('sys/poll')
            .make$(Fixtures.poll())
            .save$()

          poll_id = poll.id
        })


        let save_to_poll_id

        beforeEach(async () => {
          const poll = await seneca.entity('sys/poll')
            .make$(Fixtures.poll())
            .save$()

          save_to_poll_id = poll.id
        })


        it('ignores the request to denormalize', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)


          const params = validParams({
            kind: vote_kind,
            code: vote_code,
            dependents: { 'sys/poll': save_to_poll_id }
          })

          params.fields.poll_id = poll_id


          messageUpVote(seneca_under_test, params)
            .then(async (result) => {
              assert.equal(result.ok, true)
              assert.ok(0 < PollRating.denormalizeToEntities.mock.callCount())

              const poll = await seneca.entity('sys/poll').load$(save_to_poll_id)
              assert.equal(save_to_field in poll, false)

              return done()
            })
            .catch(done)
        })
      })
    })
  })

  describe('downvoting', () => {
    describe('when the "fields" parameter is missing', () => {
      it('responds with a validation error', (_t, done) => {
        const params = validParams()

        delete params.fields

        messageDownVote(
          senecaUnderTest(seneca, done),
          params
        )
          .then(result => {
            assert.deepEqual(result, {
              ok: false,
              why: 'invalid-field',
              details: {
                path: ['fields'],
                why_exactly: 'required'
              }
            })

            return done()
          })
          .catch(done)
      })
    })

    describe('when the "poll_id" parameter is missing', () => {
      it('responds with a validation error', (_t, done) => {
        const params = validParams()

        delete params.fields.poll_id

        messageDownVote(
          senecaUnderTest(seneca, done),
          params
        )
          .then(result => {
            assert.deepEqual(result, {
              ok: false,
              why: 'invalid-field',
              details: {
                path: ['fields', 'poll_id'],
                why_exactly: 'required'
              }
            })

            return done()
          })
          .catch(done)
      })
    })

    describe('when the "voter_id" parameter is missing', () => {
      it('responds with a validation error', (_t, done) => {
        const params = validParams()

        delete params.fields.voter_id

        messageDownVote(
          senecaUnderTest(seneca, done),
          params
        )
          .then(result => {
            assert.deepEqual(result, {
              ok: false,
              why: 'invalid-field',
              details: {
                path: ['fields', 'voter_id'],
                why_exactly: 'required'
              }
            })

            return done()
          })
          .catch(done)
      })
    })

    describe('when the "voter_type" parameter is missing', () => {
      it('responds with a validation error', (_t, done) => {
        const params = validParams()

        delete params.fields.voter_type

        messageDownVote(
          senecaUnderTest(seneca, done),
          params
        )
          .then(result => {
            assert.deepEqual(result, {
              ok: false,
              why: 'invalid-field',
              details: {
                path: ['fields', 'voter_type'],
                why_exactly: 'required'
              }
            })

            return done()
          })
          .catch(done)
      })
    })

    describe('when the specified "voter_type" is not supported', () => {
      it('responds with a validation error', (_t, done) => {
        const params = validParams()

        params.fields.voter_type = 'foobar'

        messageDownVote(
          senecaUnderTest(seneca, done),
          params
        )
          .then(result => {
            assert.deepEqual(result, {
              ok: false,
              why: 'invalid-field',
              details: {
                path: ['fields', 'voter_type'],
                why_exactly: 'only'
              }
            })

            return done()
          })
          .catch(done)
      })
    })

    describe('when the poll does not exist', () => {
      it('fails with an error', (_t, done) => {
        const seneca_under_test = senecaUnderTest(seneca, done)


        let failed = false

        mock.method(seneca_under_test, 'fail', (...args) => {
            assert.deepEqual(args, ['not_found', { what: 'poll' }])
            failed = true
          })


        const params = validParams()
        const fake_poll_id = 'foo'
        params.fields.poll_id = fake_poll_id

        countPolls(seneca_under_test)
          .then(num_polls_initially => {
            assert.equal(num_polls_initially, 0)
          })
          .then(() => messageDownVote(
            seneca_under_test,
            params
          ))
          .then(async (result) => {
            if (!failed) {
              return done(new Error('Expected seneca to fail with an error.'))
            }

            assert.equal(await countVotes(seneca_under_test), 0)

            return done()
          })
          .catch(done)
      })
    })

    describe('when the poll exists', () => {
      let poll_id

      beforeEach(async () => {
        const poll = await seneca.entity('sys/poll')
          .make$(Fixtures.poll())
          .save$()

        poll_id = poll.id
      })

      beforeEach(async () => {
        const num_polls_initially = await countPolls(seneca)
        assert.equal(num_polls_initially, 1)
      })

      describe('when the voter has already downvoted on this poll', () => {
        const now = new Date()

        beforeEach(() => {
 mock.timers.enable({ apis: ['Date'], now })
        })

        afterEach(() => {
          mock.timers.reset()
        })


        let vote_id

        const voter_id = 'v123abc'
        const voter_type = 'sys/user'

        beforeEach(async () => {
          const vote = await seneca.entity('sys/vote')
            .make$(Fixtures.vote({
              poll_id,
              voter_id,
              voter_type,
              type: 'down',
              created_at: yesterday(now)
            }))
            .save$()

          vote_id = vote.id
        })

        it('creates a new downvote, the existing downvote is considered a "tombstone"', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)

          const params = validParams()
          params.fields.poll_id = poll_id
          params.fields.voter_id = voter_id
          params.fields.voter_type = voter_type

          countVotes(seneca_under_test)
            .then(num_votes_initially => {
              assert.equal(num_votes_initially, 1)
            })
            .then(() => messageDownVote(
              seneca_under_test,
              params
            ))
            .then(async (result) => {
              assert.deepEqual(result, {
                ok: true,
                data: {
                  poll_stats: { num_upvotes: 0, num_downvotes: 1, num_total: 0 }
                }
              })

              assert.equal(await countVotes(seneca), 2)


              const vote = await seneca.entity('sys/vote')
                .load$({ type: 'down', created_at: now })

              assert.partialDeepStrictEqual(vote.data$(false), {
                poll_id,
                voter_id,
                voter_type,
                type: 'down'
              })


              const older_vote = await seneca.entity('sys/vote')
                .load$({ type: 'down', created_at: yesterday(now) })

              assert.partialDeepStrictEqual(older_vote.data$(false), {
                poll_id,
                voter_id,
                voter_type,
                type: 'down'
              })


              return done()
            })
            .catch(done)
        })
      })

      describe('when the voter has already upvoted on this poll', () => {
        const now = new Date()

        beforeEach(() => {
 mock.timers.enable({ apis: ['Date'], now })
        })

        afterEach(() => {
          mock.timers.reset()
        })


        let vote_id

        const voter_id = 'v123abc'
        const voter_type = 'sys/user'

        beforeEach(async () => {
          await seneca.entity('sys/vote')
            .make$(Fixtures.vote({
              poll_id,
              voter_id,
              voter_type,
              type: 'up',
              created_at: yesterday(now)
            }))
            .save$()
        })

        it('creates a new downvote, the existing upvote is considered a "tombstone"', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)

          const params = validParams()
          params.fields.poll_id = poll_id
          params.fields.voter_id = voter_id
          params.fields.voter_type = voter_type

          countVotes(seneca_under_test)
            .then(num_votes_initially => {
              assert.equal(num_votes_initially, 1)
            })
            .then(() => messageDownVote(
              seneca_under_test,
              params
            ))
            .then(async (result) => {
              assert.deepEqual(result, {
                ok: true,
                data: {
                  poll_stats: { num_upvotes: 0, num_downvotes: 1, num_total: 0 }
                }
              })

              assert.equal(await countVotes(seneca), 2)


              const vote = await seneca.entity('sys/vote')
                .load$({ type: 'down' })

              assert.partialDeepStrictEqual(vote.data$(false), {
                poll_id,
                voter_id,
                voter_type,
                type: 'down',
                created_at: now
              })


              const older_vote = await seneca.entity('sys/vote')
                .load$({ type: 'up' })

              assert.partialDeepStrictEqual(older_vote.data$(false), {
                poll_id,
                voter_id,
                voter_type,
                type: 'up',
                created_at: yesterday(now)
              })


              return done()
            })
            .catch(done)
        })
      })

      describe('when the voter is downvoting on this poll for the first time', () => {
        it('casts a new downvote', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)

          const params = validParams()
          params.fields.poll_id = poll_id

          const voter_id = 'hsfa7tbga3'
          params.fields.voter_id = voter_id

          countVotes(seneca_under_test)
            .then(num_votes_initially => {
              assert.equal(num_votes_initially, 0)
            })
            .then(() => messageDownVote(
              seneca_under_test,
              params
            ))
            .then(async (result) => {
              assert.deepEqual(result, {
                ok: true,
                data: {
                  poll_stats: { num_upvotes: 0, num_downvotes: 1, num_total: 0 }
                }
              })

              assert.equal(await countVotes(seneca), 1)

              const vote = await seneca.entity('sys/vote').load$({ poll_id })
              assert.ok(vote, 'vote')

              assert.equal(vote.entity$, '-/sys/vote')

              const vote_data = vote.data$(false)
              const { id, kind, code, created_at } = vote_data

              assert.equal(typeof id, 'string')
              assert.equal(typeof kind, 'string')
              assert.equal(typeof code, 'string')
              assert.ok(isDate(created_at))

              assert.deepEqual(vote_data, {
                id,
                type: 'down',
                poll_id,
                voter_id,
                voter_type: 'sys/user',
                kind,
                code,
                created_at,
                undone_at: null
              })

              return done()
            })
            .catch(done)
        })
      })
    })
  })

  describe('trying to undo a vote when not previously voted', () => {
    it('succeeds but does nothing', (_t, done) => {
      const seneca_under_test = senecaUnderTest(seneca, done)
      const params = validParams()

      countVotes(seneca_under_test)
        .then(num_votes_initially => {
          assert.equal(num_votes_initially, 0)
        })
        .then(() => messageUndoVote(
          seneca_under_test,
          params
        ))
        .then(async (result) => {
          assert.deepEqual(result, {
            ok: true,
            data: {
              poll_stats: { num_upvotes: 0, num_downvotes: 0, num_total: 0 }
            }
          })

          assert.equal(await countVotes(seneca), 0)

          return done()
        })
        .catch(done)
    })
  })

  describe('undoing a vote for a poll but only voted on another poll', () => {
    const now = new Date()

    beforeEach(() => {
 mock.timers.enable({ apis: ['Date'], now })
    })

    afterEach(() => {
      mock.timers.reset()
    })


    let poll_id

    beforeEach(async () => {
      const poll = await seneca.entity('sys/poll')
        .make$(Fixtures.poll())
        .save$()

      poll_id = poll.id
    })


    let another_poll_id

    beforeEach(async () => {
      const another_poll = await seneca.entity('sys/poll')
        .make$(Fixtures.poll())
        .save$()

      another_poll_id = another_poll.id
    })


    const voter_id = 'v123abc'
    const voter_type = 'sys/user'
    const vote_kind = 'red'
    const vote_code = 'mars'

    beforeEach(userUpvotesAnotherPollOnce)


    it("succeeds but does not undo the voter's other vote", (_t, done) => {
      const seneca_under_test = senecaUnderTest(seneca, done)

      const params = validParams()
      params.fields.poll_id = poll_id
      params.fields.voter_id = voter_id
      params.fields.voter_type = voter_type
      params.fields.kind = vote_kind
      params.fields.code = vote_code

      countVotes(seneca_under_test)
        .then(num_votes_initially => {
          assert.equal(num_votes_initially, 1)
        })
        .then(() => messageUndoVote(
          seneca_under_test,
          params
        ))
        .then(async (result) => {
          assert.deepEqual(result, {
            ok: true,
            data: {
              poll_stats: { num_upvotes: 0, num_downvotes: 0, num_total: 0 }
            }
          })

          assert.equal(await countVotes(seneca), 1)


          const [vote] = await seneca.entity('sys/vote')
            .list$({})

          assert.partialDeepStrictEqual(vote.data$(false), {
            poll_id: another_poll_id,
            voter_id,
            voter_type,
            type: 'up',
            undone_at: null
          })

          return done()
        })
        .catch(done)
    })

    async function userUpvotesAnotherPollOnce() {
      await seneca.entity('sys/vote')
        .make$(Fixtures.vote({
          poll_id: another_poll_id,
          voter_id,
          voter_type,
          kind: vote_kind,
          code: vote_code,
          type: 'up',
          created_at: yesterday(now)
        }))
        .save$()
    }
  })

  describe('the voter not previously voted, someone else did', () => {
    const now = new Date()

    beforeEach(() => {
 mock.timers.enable({ apis: ['Date'], now })
    })

    afterEach(() => {
      mock.timers.reset()
    })


    let poll_id

    beforeEach(async () => {
      const poll = await seneca.entity('sys/poll')
        .make$(Fixtures.poll())
        .save$()

      poll_id = poll.id
    })


    const another_voter_id = 'franksinatra123'
    const voter_id = 'v123abc'
    const voter_type = 'sys/user'
    const vote_kind = 'red'
    const vote_code = 'mars'

    beforeEach(anotherUserUpvotesOnce)

    it('does nothing', (_t, done) => {
      const seneca_under_test = senecaUnderTest(seneca, done)

      const params = validParams()
      params.fields.poll_id = poll_id
      params.fields.voter_id = voter_id
      params.fields.voter_type = voter_type
      params.fields.kind = vote_kind
      params.fields.code = vote_code

      countVotes(seneca_under_test)
        .then(num_votes_initially => {
          assert.equal(num_votes_initially, 1)
        })
        .then(() => messageUndoVote(
          seneca_under_test,
          params
        ))
        .then(async (result) => {
          assert.deepEqual(result, {
            ok: true,
            data: {
              poll_stats: { num_upvotes: 1, num_downvotes: 0, num_total: 1 }
            }
          })

          assert.equal(await countVotes(seneca), 1)


          const [vote] = await seneca.entity('sys/vote')
            .list$({})

          assert.partialDeepStrictEqual(vote.data$(false), {
            poll_id,
            voter_id: another_voter_id,
            voter_type,
            type: 'up',
            undone_at: null
          })


          return done()
        })
        .catch(done)
    })

    async function anotherUserUpvotesOnce() {
      await seneca.entity('sys/vote')
        .make$(Fixtures.vote({
          poll_id,
          voter_id: another_voter_id,
          voter_type,
          kind: vote_kind,
          code: vote_code,
          type: 'up',
          created_at: yesterday(now)
        }))
        .save$()
    }
  })

  describe('undoing an upvote', () => {
    const now = new Date()

    beforeEach(() => {
 mock.timers.enable({ apis: ['Date'], now })
    })

    afterEach(() => {
      mock.timers.reset()
    })


    let poll_id

    beforeEach(async () => {
      const poll = await seneca.entity('sys/poll')
        .make$(Fixtures.poll())
        .save$()

      poll_id = poll.id
    })


    const voter_id = 'v123abc'
    const voter_type = 'sys/user'
    const vote_kind = 'red'
    const vote_code = 'mars'

    beforeEach(userUpvotesOnce)

    beforeEach(userUpvotesAgain)

    it("undoes the user's current upvote", (_t, done) => {
      const seneca_under_test = senecaUnderTest(seneca, done)

      const params = validParams()
      params.fields.poll_id = poll_id
      params.fields.voter_id = voter_id
      params.fields.voter_type = voter_type
      params.fields.kind = vote_kind
      params.fields.code = vote_code

      countVotes(seneca_under_test)
        .then(num_votes_initially => {
          assert.equal(num_votes_initially, 2)
        })
        .then(() => messageUndoVote(
          seneca_under_test,
          params
        ))
        .then(async (result) => {
          assert.deepEqual(result, {
            ok: true,
            data: {
              poll_stats: { num_upvotes: 0, num_downvotes: 0, num_total: 0 }
            }
          })

          assert.equal(await countVotes(seneca), 2)


          const [vote, older_vote] = await seneca.entity('sys/vote')
            .list$({ sort$: { created_at: -1 } })

          assert.partialDeepStrictEqual(vote.data$(false), {
            poll_id,
            voter_id,
            voter_type,
            type: 'up',
            undone_at: now
          })

          assert.partialDeepStrictEqual(older_vote.data$(false), {
            poll_id,
            voter_id,
            voter_type,
            type: 'up',
            undone_at: null
          })


          return done()
        })
        .catch(done)
    })

    async function userUpvotesOnce() {
      await seneca.entity('sys/vote')
        .make$(Fixtures.vote({
          poll_id,
          voter_id,
          voter_type,
          kind: vote_kind,
          code: vote_code,
          type: 'up',
          created_at: yesterday(now)
        }))
        .save$()
    }

    async function userUpvotesAgain() {
      await seneca.entity('sys/vote')
        .make$(Fixtures.vote({
          poll_id,
          voter_id,
          voter_type,
          kind: vote_kind,
          code: vote_code,
          type: 'up',
          created_at: now
        }))
        .save$()
    }
  })

  describe('undoing a downvote', () => {
    const now = new Date()

    beforeEach(() => {
 mock.timers.enable({ apis: ['Date'], now })
    })

    afterEach(() => {
      mock.timers.reset()
    })


    let poll_id

    beforeEach(async () => {
      const poll = await seneca.entity('sys/poll')
        .make$(Fixtures.poll())
        .save$()

      poll_id = poll.id
    })


    const voter_id = 'v123abc'
    const voter_type = 'sys/user'
    const vote_kind = 'red'
    const vote_code = 'mars'

    beforeEach(userDownvotesOnce)

    beforeEach(userDownvotesAgain)

    it("undoes the user's current downvote", (_t, done) => {
      const seneca_under_test = senecaUnderTest(seneca, done)

      const params = validParams()
      params.fields.poll_id = poll_id
      params.fields.voter_id = voter_id
      params.fields.voter_type = voter_type
      params.fields.kind = vote_kind
      params.fields.code = vote_code

      countVotes(seneca_under_test)
        .then(num_votes_initially => {
          assert.equal(num_votes_initially, 2)
        })
        .then(() => messageUndoVote(
          seneca_under_test,
          params
        ))
        .then(async (result) => {
          assert.deepEqual(result, {
            ok: true,
            data: {
              poll_stats: { num_upvotes: 0, num_downvotes: 0, num_total: 0 }
            }
          })

          assert.equal(await countVotes(seneca), 2)


          const [vote, older_vote] = await seneca.entity('sys/vote')
            .list$({ sort$: { created_at: -1 } })

          assert.partialDeepStrictEqual(vote.data$(false), {
            poll_id,
            voter_id,
            voter_type,
            type: 'down',
            undone_at: now
          })

          assert.partialDeepStrictEqual(older_vote.data$(false), {
            poll_id,
            voter_id,
            voter_type,
            type: 'down',
            undone_at: null
          })


          return done()
        })
        .catch(done)
    })

    async function userDownvotesOnce() {
      await seneca.entity('sys/vote')
        .make$(Fixtures.vote({
          poll_id,
          voter_id,
          voter_type,
          kind: vote_kind,
          code: vote_code,
          type: 'down',
          created_at: yesterday(now)
        }))
        .save$()
    }

    async function userDownvotesAgain() {
      await seneca.entity('sys/vote')
        .make$(Fixtures.vote({
          poll_id,
          voter_id,
          voter_type,
          kind: vote_kind,
          code: vote_code,
          type: 'down',
          created_at: now
        }))
        .save$()
    }
  })

  describe('trying to undo an undone downvote', () => {
    /* NOTE: The logic for this scenario may be understood as follows. The
     * driving idea behind the logic, from the business perspective, is that
     * only the most recent vote on a given poll by a given voter counts.
     *
     * Assume Jimi upvotes once, then downvotes. Since Jimi's downvote is
     * most recent, we consider Jimi to have downvoted on a poll. Any of Jimi's
     * votes that came before it are completely void.
     *
     * Now assume that shortly thereafter Jimi undoes his most recent vote.
     * This action effectively undoes Jimi's downvote. Now assume that Jimi
     * tries to undo his most recent vote again. However, his most recent
     * vote is already void (i.e. "undone"), hence it just do nothing. And
     * nope we do not undo Jimi's upvote that was preceding the downvote.
     *
     */
    const now = new Date()

    beforeEach(() => {
 mock.timers.enable({ apis: ['Date'], now })
    })

    afterEach(() => {
      mock.timers.reset()
    })


    let poll_id

    beforeEach(async () => {
      const poll = await seneca.entity('sys/poll')
        .make$(Fixtures.poll())
        .save$()

      poll_id = poll.id
    })


    const voter_id = 'v123abc'
    const voter_type = 'sys/user'
    const vote_kind = 'red'
    const vote_code = 'mars'


    let upvote_id

    beforeEach(userUpvotes)


    let downvote_id

    beforeEach(userDownvotes)


    beforeEach(userCancelsHisVote)

    it('does not "undo" previous votes of the voter', (_t, done) => {
      const seneca_under_test = senecaUnderTest(seneca, done)

      const params = validParams()
      params.fields.poll_id = poll_id
      params.fields.voter_id = voter_id
      params.fields.voter_type = voter_type
      params.fields.kind = vote_kind
      params.fields.code = vote_code

      countVotes(seneca_under_test)
        .then(num_votes_initially => {
          assert.equal(num_votes_initially, 2)
        })
        .then(() => messageUndoVote(
          seneca_under_test,
          params
        ))
        .then(async (result) => {
          assert.deepEqual(result, {
            ok: true,
            data: {
              poll_stats: { num_upvotes: 0, num_downvotes: 0, num_total: 0 }
            }
          })

          assert.equal(await countVotes(seneca), 2)


          assert.ok(upvote_id, 'upvote_id')

          const upvote = await seneca.entity('sys/vote').load$(upvote_id)

          assert.ok(upvote, 'upvote')
          assert.equal(upvote.undone_at, null)


          assert.ok(downvote_id, 'downvote_id')

          const downvote = await seneca.entity('sys/vote').load$(downvote_id)

          assert.ok(downvote, 'downvote')
          assert.ok(isDate(downvote.undone_at))


          return done()
        })
        .catch(done)
    })

    async function userUpvotes() {
      const upvote = await seneca.entity('sys/vote')
        .make$(Fixtures.vote({
          poll_id,
          voter_id,
          voter_type,
          kind: vote_kind,
          code: vote_code,
          type: 'down',
          created_at: yesterday(now)
        }))
        .save$()

      upvote_id = upvote.id
    }

    async function userDownvotes() {
      const downvote = await seneca.entity('sys/vote')
        .make$(Fixtures.vote({
          poll_id,
          voter_id,
          voter_type,
          kind: vote_kind,
          code: vote_code,
          type: 'up',
          created_at: now
        }))
        .save$()

      downvote_id = downvote.id
    }

    async function userCancelsHisVote() {
      assert.ok(downvote_id, 'downvote_id')

      const downvote = await seneca.entity('sys/vote')
        .load$(downvote_id)

      assert.ok(downvote, 'downvote')

      await downvote
        .data$({ undone_at: new Date() })
        .save$()
    }
  })

  async function clearStore(seneca) {
    await seneca.entity('sys/vote').remove$({ all$: true })
    await seneca.entity('sys/poll').remove$({ all$: true })
  }

  async function countEntities(entity) {
    return entity.list$({ all$: true }).then(xs => xs.length)
  }

  async function countVotes(seneca) {
    return countEntities(seneca.entity('sys/vote'))
  }

  async function countPolls(seneca) {
    return countEntities(seneca.entity('sys/poll'))
  }
})
