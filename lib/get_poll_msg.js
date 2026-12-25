const Shapes = require('./shapes')
const Reply = require('./reply')

module.exports = function make_get_poll(options, valid) {
  const replies = new Reply(valid)

  const validateMessage = Shapes.makeValidator(valid, valid => {
    return Shapes.openObject(valid, {
      poll_id: Shapes.entityIdSchema(valid)
    })
  })

  async function get_poll(msg, reply) {
    try {
      const safe_params = validateMessage(msg)
      const { poll_id } = safe_params

      const poll = await this.entity('sys/poll').load$(poll_id)

      if (!poll) {
        return reply(null, replies.notFound({
          details: { what: 'poll' }
        }))
      }

      return reply(null, replies.ok({
        data: { poll: poll.data$(false) }
      }))
    } catch (err) {
      return replies.handleAppError(err, reply)
    }
  }

  return get_poll
}

