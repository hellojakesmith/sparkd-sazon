const mongoose = require('mongoose');

const macroSchema = new mongoose.Schema(
  {
    protein:  { type: Number, default: 0 },
    carbs:    { type: Number, default: 0 },
    fat:      { type: Number, default: 0 },
    calories: { type: Number, default: 0 },
    fiber:    { type: Number, default: 0 },
  },
  { _id: false }
);

const mealItemSchema = new mongoose.Schema(
  {
    foodItem: {
      id: String,
      name: String,
      brand: String,
      calories: Number,
      protein: Number,
      carbs: Number,
      fat: Number,
      fiber: Number,
      servingSize: Number,
      servingUnit: String,
    },
    quantity: Number,
  },
  { _id: false }
);

const communityPostSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    // Denormalised display fields — updated by a background job if user changes name/photo
    userName:       { type: String, required: true },
    userInitials:   { type: String, required: true },
    userPhotoUrl:   { type: String, default: null },
    userUsername:   { type: String, default: null },  // @handle for profile linking

    caption:    { type: String, default: '' },
    tab: {
      type: String,
      enum: ['Posts', 'Meals'],
      default: 'Posts',
      index: true,
    },

    // Media
    mediaType:            { type: String, enum: ['photo', 'video', null], default: null },
    mediaFileId:          { type: mongoose.Schema.Types.ObjectId, default: null },  // GridFS
    mediaFileIds:         { type: [mongoose.Schema.Types.ObjectId], default: [] },   // GridFS (multi-photo posts)
    mediaSource:          { type: String, enum: ['upload', 'recipe_reuse', null], default: null },
    mediaContentType:     { type: String, default: null },
    mediaContentTypes:    { type: [String], default: [] },
    mediaDuration:        { type: String, default: null },   // e.g. "0:42" for video
    // Video thumbnail — stored separately so <img> can show a poster without loading the full video
    thumbnailFileId:      { type: mongoose.Schema.Types.ObjectId, default: null },  // GridFS
    thumbnailContentType: { type: String, default: null },

    // Meal metadata (only relevant when tab === 'Meals')
    mealName: { type: String, default: null },
    servings: { type: Number, default: null },
    macros:   { type: macroSchema, default: null },
    mealItems:{ type: [mealItemSchema], default: [] },

    // Aggregate counts — kept in sync by the like/save routes
    likeCount:    { type: Number, default: 0 },
    commentCount: { type: Number, default: 0 },
    saveCount:    { type: Number, default: 0 },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
  }
);

// Compound index for paginated feed per tab
communityPostSchema.index({ tab: 1, createdAt: -1 });
communityPostSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model('CommunityPost', communityPostSchema);
