const makeGetPoll = require('./lib/get_poll_msg')
const makeOpenPoll = require('./lib/open_poll_msg')
const makeCastVote = require('./lib/cast_vote_msg')
const Shapes = require('./lib/shapes')

const seneca_vote = function seneca_vote(options = {}) {
  const seneca = this
  const { valid } = seneca

  seneca.add('sys:vote,open:poll', makeOpenPoll(options, valid))
  seneca.add('sys:vote,get:poll', makeGetPoll(options, valid))
  seneca.add('sys:vote,vote:*', makeCastVote(options, valid))
}

module.exports = seneca_vote

module.exports.defaults = ({ valid }) => ({
  allow_negative_num_total_votes: Shapes.flag(valid, false),

  // By vote kind, vote code and entity name: the field of the entity that
  // the poll rating is saved to.
  dependents: valid.Skip(
    Shapes.byName(
      valid,
      Shapes.byName(valid, {
        totals: valid.Required(
          Shapes.byName(valid, { field: Shapes.fieldNameSchema(valid) }),
        ),
      }),
    ),
  ),
})

module.exports.errors = {
  not_found: '<%=what%> not found',
}
