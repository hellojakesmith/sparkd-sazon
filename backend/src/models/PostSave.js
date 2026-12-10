const mongoose = require('mongoose');

const postSaveSchema = new mongoose.Schema(
  {
    postId: { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityPost', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true }
);

// One save per user per post
postSaveSchema.index({ postId: 1, userId: 1 }, { unique: true });
postSaveSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('PostSave', postSaveSchema);
