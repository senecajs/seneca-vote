const { describe, it, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const Seneca = require('seneca')
const Entities = require('@seneca/entity')
const Fixtures = require('../support/fixtures')
const PollRating = require('../../lib/poll_rating')
const { NotFoundError } = require('../../lib/errors')

describe('PollRating service', () => {
  let seneca

  beforeEach(() => {
    seneca = Seneca({ log: 'test' })
      .use(Entities)
  })

  function senecaUnderTest(seneca, cb) {
    return seneca.test(cb)
  }


  const vote_kind = 'red'
  const vote_code = 'mars'
  const save_to_field = '_rating'

  const options = {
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

  describe('denormalizeToEntities', () => {
    describe('when an entity with the given id exists', () => {
      let poll_id

      beforeEach(async () => {
        const poll = await seneca.entity('sys/poll')
          .make$(Fixtures.poll())
          .save$()

        poll_id = poll.id
      })

      describe('requested vote kind does not match the one specified in the plugin options', () => {
        it('does not save the rating', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)

          const rating = 37
          const entities = { 'sys/poll': poll_id }

          PollRating.denormalizeToEntities(
            { rating, entities, vote_kind: 'nope', vote_code },
            { seneca: seneca_under_test },
            options
          )
            .then(async () => {
              const poll = await seneca.entity('sys/poll').load$(poll_id)

              assert.equal(save_to_field in poll, false)

              return done()
            })
            .catch(done)
        })
      })

      describe('requested vote code does not match the one specified in the plugin options', () => {
        it('does not save the rating', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)

          const rating = 37
          const entities = { 'sys/poll': poll_id }

          PollRating.denormalizeToEntities(
            { rating, entities, vote_kind, vote_code: 'nope' },
            { seneca: seneca_under_test },
            options
          )
            .then(async () => {
              const poll = await seneca.entity('sys/poll').load$(poll_id)

              assert.equal(save_to_field in poll, false)

              return done()
            })
            .catch(done)
        })
      })

      describe('when the requested entity is not listed in the plugin options', () => {
        let vote_id

        beforeEach(async () => {
          const vote = await seneca.entity('sys/vote')
            .make$(Fixtures.vote())
            .save$()

          vote_id = vote.id
        })

        it('does not save the rating', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)

          const rating = 37
          const entities = { 'sys/vote': vote_id }

          PollRating.denormalizeToEntities(
            { rating, entities, vote_kind, vote_code },
            { seneca: seneca_under_test },
            options
          )
            .then(async () => {
              const vote = await seneca.entity('sys/vote').load$(vote_id)

              assert.equal(save_to_field in vote, false)

              return done()
            })
            .catch(done)
        })
      })

      describe('kind and code match, entity exists, field is null', () => {
        const options = {
          dependents: {
            [vote_kind]: {
              [vote_code]: {
                totals: {
                  'sys/poll': { field: null }
                }
              }
            }
          }
        }

        it('does not save the rating', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)

          const rating = 37
          const entities = { 'sys/poll': poll_id }

          PollRating.denormalizeToEntities(
            { rating, entities, vote_kind, vote_code },
            { seneca: seneca_under_test },
            options
          )
            .then(async () => {
              const poll = await seneca.entity('sys/poll').load$(poll_id)
              assert.equal(save_to_field in poll, false)

              return done()
            })
            .catch(done)
        })
      })

      describe('both kind and code match, and the entity exists', () => {
        it('saves the rating to the entity', (_t, done) => {
          const seneca_under_test = senecaUnderTest(seneca, done)

          const rating = 37
          const entities = { 'sys/poll': poll_id }

          PollRating.denormalizeToEntities(
            { rating, entities, vote_kind, vote_code },
            { seneca: seneca_under_test },
            options
          )
            .then(async () => {
              const poll = await seneca.entity('sys/poll').load$(poll_id)

              assert.equal(poll[save_to_field], rating)

              return done()
            })
            .catch(done)
        })
      })
    })

    describe('when an entity with the given id does not exist', () => {
      it('throws an error', (_t, done) => {
        const seneca_under_test = senecaUnderTest(seneca, done)

        const rating = 37
        const entities = { 'sys/poll': 'idonotexist' }

        PollRating.denormalizeToEntities(
          { rating, entities, vote_kind, vote_code },
          { seneca: seneca_under_test },
          options
        )
          .then(async () => {
            done(new Error('Expected an error to be thrown'))
          })
          .catch(err => {
            if (err instanceof NotFoundError) {
              assert.equal(err.message, 'sys/poll')
              return done()
            }

            return done(err)
          })
      })
    })
  })
})
