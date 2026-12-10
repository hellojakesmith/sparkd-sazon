const mongoose = require('mongoose');

const workoutSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    body_part: { type: String, trim: true },
    category: { type: String, trim: true },
    muscle_group: { type: String, trim: true },
    source_video_url: { type: String },
    source_thumbnail_url: { type: String },
    video_file_id: { type: mongoose.Schema.Types.ObjectId },
    thumbnail_file_id: { type: mongoose.Schema.Types.ObjectId },
    video_content_type: { type: String, default: 'video/mp4' },
    thumbnail_content_type: { type: String, default: 'image/jpeg' },
    asset_keys: {
      video_asset_key: { type: String },
      thumbnail_asset_key: { type: String },
    },
    // Workout section grouping (e.g. 'warmup', 'strength', 'cooldown')
    section: { type: String, trim: true, default: 'strength' },
    // Suggested sets & reps
    sets: { type: Number },
    reps: { type: Number },
    reps_note: { type: String, trim: true }, // e.g. "each leg"
    // Stripe product this exercise belongs to — controls access
    stripe_product_id: { type: String, trim: true, index: true },
    // Optional: duration in seconds, tags, etc.
    duration_seconds: { type: Number },
    tags: [{ type: String }],
  },
  { timestamps: true }
);

workoutSchema.index({ source_video_url: 1 }, { unique: true, sparse: true });
workoutSchema.index({ title: 1 });
workoutSchema.index({ body_part: 1 });
workoutSchema.index({ category: 1 });

module.exports = mongoose.model('Workout', workoutSchema);
