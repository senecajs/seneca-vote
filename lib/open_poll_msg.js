const Assert = require('./assert')
const Shapes = require('./shapes')
const Reply = require('./reply')

module.exports = function make_open_poll(options, valid) {
  const replies = new Reply(valid)

  const validateMessage = Shapes.makeValidator(valid, valid => {
    return Shapes.openObject(valid, {
      fields: Shapes.openObject(valid, {
        title: Shapes.text(valid, 255)
      })
    })
  })

  async function open_poll(msg, reply) {
    try {
      const safe_params = validateMessage(msg)
      const { fields: { title: poll_title } } = safe_params

      const opened_poll = await doOpenPoll({ poll_title },
        { seneca: this }, options)

      return reply(null, replies.ok({
        data: { poll: opened_poll.data$(false) }
      }))
    } catch (err) {
      return replies.handleAppError(err, reply)
    }
  }


  async function doOpenPoll(args, ctx, options = {}) {
    Assert.object(args, 'args')
    Assert.object(ctx, 'ctx')
    Assert.object(options, 'options')

    const { seneca } = ctx
    const { poll_title } = args

    const existing_poll = await seneca.entity('sys/poll')
      .load$({ title: poll_title })

    if (existing_poll) {
      return existing_poll
    }

    const poll_attributes = {
      title: poll_title,
      created_at: new Date(),
      updated_at: null
    }

    await seneca.entity('sys/poll')
      .data$(poll_attributes)
      .save$({ upsert$: ['title'] })

    // NOTE: Another message can have opened the poll in the meantime. The poll
    // then has the attributes of that message, except for the title.
    //
    const new_poll = await seneca.entity('sys/poll')
      .load$({ title: poll_title })

    return new_poll
  }


  return open_poll
}

