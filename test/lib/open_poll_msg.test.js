const { describe, it, beforeEach } = require('node:test')
const assert = require('node:assert/strict')
const { isDate } = require('node:util').types
const Seneca = require('seneca')
const Entities = require('@seneca/entity')
const VotePlugin = require('../../')
const MemStore = require('@seneca/mem-store')

describe('the OpenPoll action', () => {
  let seneca

  beforeEach(() => {
    seneca = makeSeneca()
  })

  function makeSeneca() {
    return Seneca({ log: 'test' })
      .use(Entities)
      .use(VotePlugin)
      .use(MemStore)
  }

  function senecaUnderTest(seneca, cb) {
    return seneca.test(cb)
  }

  async function countEntities(entity) {
    return entity.list$({}).then(xs => xs.length)
  }

  async function countPolls(seneca) {
    return countEntities(seneca.entity('sys/poll'))
  }

  function openPollPattern(params) {
    return { sys: 'vote', open: 'poll', ...params }
  }

  async function messageOpenPoll(seneca, params) {
    return seneca.post(openPollPattern(params))
  }

  describe('when the fields parameter is missing from the message', () => {
    it('responds with a validation error', (_t, done) => {
      messageOpenPoll(
        senecaUnderTest(seneca, done),

        {}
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

  describe('when the poll title parameter is missing from the message', () => {
    it('responds with a validation error', (_t, done) => {
      messageOpenPoll(
        senecaUnderTest(seneca, done),

        { fields: {} }
      )
        .then(result => {
          assert.deepEqual(result, {
            ok: false,
            why: 'invalid-field',
            details: {
              path: ['fields', 'title'],
              why_exactly: 'required'
            }
          })

          return done()
        })
        .catch(done)
    })
  })

  describe('when the poll with the given title does not exist', () => {
    const poll_title = 'Dolor Sit Amet'

    describe('normally', () => {
      it('creates a new poll with the given title', (_t, done) => {
        const seneca_under_test = senecaUnderTest(seneca, done)

        countPolls(seneca_under_test)
          .then(num_polls_initially => {
            assert.equal(num_polls_initially, 0)
          })
          .then(() => messageOpenPoll(
            seneca_under_test,
            { fields: { title: poll_title } }
          ))
          .then(async (result) => {
            assert.equal(await countPolls(seneca_under_test), 1)

            const { id, created_at } = result.data.poll

            assert.equal(typeof id, 'string')
            assert.ok(isDate(created_at))

            assert.deepEqual(result, {
              ok: true,
              data: {
                poll: {
                  id,
                  title: poll_title,
                  created_at,
                  updated_at: null
                }
              }
            })

            return done()
          })
          .catch(done)
      })
    })

    describe('when bombarded with messages to create a poll with the same title', () => {
      function bombardOpenPolls(args, done) {
        const seneca = args.seneca
        const num_calls = args.num_calls

        assert.ok(num_calls >= 0, 'num_calls')

        return new Promise((resolve, _reject) => {
          let cur_ncalls
          cur_ncalls = num_calls

          const onBombsAway = (err, _result) => err ? done(err) : cur_ncalls--


          const action_params = { fields: { title: poll_title } }

          for (let times = 0; times < num_calls; times++) {
            seneca.act(openPollPattern(action_params), onBombsAway)
          }

          return waitOnBombardmentToBeOver(resolve)


          function waitOnBombardmentToBeOver(cb) {
            if (cur_ncalls === 0) {
              return cb()
            }

            return setImmediate(() => waitOnBombardmentToBeOver(cb))
          }
        })
      }


      let seneca

      beforeEach(() => {
        seneca = makeSeneca()
      })

      it('does not result in a race condition', (_t, done) => {
        const seneca_under_test = senecaUnderTest(seneca, done)
        const num_calls = 3

        countPolls(seneca_under_test)
          .then(num_polls_initially => {
            assert.equal(num_polls_initially, 0)
          })
          .then(() => bombardOpenPolls({ seneca, num_calls }, done))
          .then(async () => {
            assert.equal(await countPolls(seneca_under_test), 1)

            return done()
          })
          .catch(done)
      })
    })
  })

  describe('when the poll with the given title already exists', () => {
    let poll_id

    const poll_title = 'Dolor Sit Amet'

    beforeEach(async () => {
      // TODO:
      // - [ ] Use a factory.
      // - [ ] Validate the shape of the poll.
      //
      const poll = await seneca.entity('sys/poll')
        .make$({
          title: poll_title,
          updated_at: null,
          created_at: new Date()
        })
        .save$()

      poll_id = poll.id
    })

    it('creates a new poll with the given title', (_t, done) => {
      const seneca_under_test = senecaUnderTest(seneca, done)

      countPolls(seneca_under_test)
        .then(num_polls_initially => {
          assert.equal(num_polls_initially, 1)
        })
        .then(() => messageOpenPoll(
          seneca_under_test,
          { fields: { title: poll_title } }
        ))
        .then(async (result) => {
          assert.equal(await countPolls(seneca_under_test), 1)

          const { id, created_at } = result.data.poll

            assert.equal(typeof id, 'string')
            assert.ok(isDate(created_at))

            assert.deepEqual(result, {
            ok: true,
            data: {
              poll: {
                id: poll_id,
                title: poll_title,
                created_at,
                updated_at: null
              }
            }
          })

          return done()
        })
        .catch(done)
    })
  })
})
