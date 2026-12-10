const mongoose = require('mongoose');

const pollVoteSchema = new mongoose.Schema(
  {
    pollId:   { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityPoll', required: true },
    userId:   { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    optionId: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  { timestamps: true }
);

// One vote per user per poll
pollVoteSchema.index({ pollId: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('PollVote', pollVoteSchema);
