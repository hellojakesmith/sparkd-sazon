const mongoose = require('mongoose');

const pollOptionSchema = new mongoose.Schema(
  {
    label:     { type: String, required: true },
    voteCount: { type: Number, default: 0 },
  },
  { _id: true }
);

const communityPollSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },

    // Denormalised display fields
    userName:     { type: String, required: true },
    userInitials: { type: String, required: true },
    userPhotoUrl: { type: String, default: null },
    userUsername: { type: String, default: null },  // @handle for profile linking

    question:   { type: String, required: true },
    options:    { type: [pollOptionSchema], required: true, validate: [v => v.length >= 2 && v.length <= 6, 'Polls must have 2–6 options'] },
    totalVotes: { type: Number, default: 0 },
    endsAt:     { type: Date, required: true, index: true },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
  }
);

communityPollSchema.index({ createdAt: -1 });

// Virtual: is the poll still open?
communityPollSchema.virtual('isOpen').get(function () {
  return this.endsAt > new Date();
});

module.exports = mongoose.model('CommunityPoll', communityPollSchema);
