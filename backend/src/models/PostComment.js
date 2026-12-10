const mongoose = require('mongoose');

const postCommentSchema = new mongoose.Schema(
  {
    postId: { type: mongoose.Schema.Types.ObjectId, ref: 'CommunityPost', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    // Denormalised display fields
    userName:     { type: String, required: true },
    userInitials: { type: String, required: true },
    userPhotoUrl: { type: String, default: null },
    userUsername: { type: String, default: null },  // @handle for profile linking

    type: {
      type: String,
      enum: ['text', 'voice'],
      required: true,
    },

    // text comment
    text: { type: String, default: null },

    // voice note — stored in GridFS
    voiceFileId:      { type: mongoose.Schema.Types.ObjectId, default: null },
    voiceContentType: { type: String, default: null },
    voiceDuration:    { type: String, default: null },   // e.g. "0:12"

    likeCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

postCommentSchema.index({ postId: 1, createdAt: 1 });

module.exports = mongoose.model('PostComment', postCommentSchema);
