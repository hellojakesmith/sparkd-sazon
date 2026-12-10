const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    tenantId: {
      type: String,
      required: true,
      index: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    firstName: {
      type: String,
      trim: true,
    },
    lastName: {
      type: String,
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLogin: {
      type: Date,
    },
    // UTC date string "YYYY-MM-DD" of the user's most recent authenticated
    // request. Used as a compare-and-swap key so we fire exactly one
    // `user_daily_active` analytics event per user per UTC day.
    lastDailyActiveDate: {
      type: String,
      default: null,
    },
    refreshTokens: [
      {
        token: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],

    // Password reset — store a SHA-256 hash of the token so a DB leak doesn't
    // expose live reset links. Cleared on successful reset or when expired.
    passwordResetTokenHash: { type: String, default: null, select: false },
    passwordResetExpires:   { type: Date,   default: null, select: false },
    dietaryPreference: {
      type: String,
      enum: ['no_restrictions', 'vegetarian', 'vegan', 'pescatarian', 'keto', 'dairy_free', 'gluten_free', 'high_protein'],
      default: 'no_restrictions',
    },
    // Workout programs the user has purchased (stripe product IDs)
    // Free express workout is always included by default
    purchased_workout_products: {
      type: [String],
      default: ['sparkd_sazon_product_6'],
    },
    // Public handle — adjective-surname style, e.g. "clever-poincare"
    // Auto-generated on registration; globally unique across all tenants.
    username: {
      type: String,
      unique: true,
      sparse: true,       // allows existing docs without the field to coexist
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9_-]+$/, 'Username may only contain lowercase letters, numbers, underscores and hyphens'],
    },

    // Profile photo — stored in GridFS, served via /api/v1/auth/avatar/:userId
    profilePhotoFileId:      { type: mongoose.Schema.Types.ObjectId, default: null },
    profilePhotoContentType: { type: String, default: null },
    profilePhotoUrl:         { type: String, default: null },

    // Social graph (directed follow relationship)
    following: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: [],
    }],

    // External social-media handles (Instagram / TikTok / Facebook).
    // Stored as plain handles or full URLs; client decides how to render.
    socialLinks: {
      instagram: { type: String, default: null, trim: true },
      tiktok:    { type: String, default: null, trim: true },
      facebook:  { type: String, default: null, trim: true },
    },

    // Subscription summary — full detail lives in the Subscription collection.
    // The Apple fields here are a backup linkage so we can still locate a
    // user's Apple subscription if the dedicated Subscription record write
    // ever fails.
    subscription: {
      stripeSubscriptionId: { type: String },
      stripeCustomerId: { type: String },
      stripePriceId: { type: String },
      appleOriginalTransactionId: { type: String },
      appleProductId: { type: String },
      status: {
        type: String,
        enum: ['none', 'incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused', 'expired', 'revoked', 'in_grace_period', 'in_billing_retry'],
        default: 'none',
      },
      currentPeriodEnd: { type: Date },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (doc, ret) {
        delete ret.password;
        delete ret.refreshTokens;
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Create compound index for multi-tenancy
userSchema.index({ tenantId: 1, email: 1 }, { unique: true });

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }
  
  try {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (error) {
    next(error);
  }
});

// Compare password method
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Update last login
userSchema.methods.updateLastLogin = async function () {
  this.lastLogin = new Date();
  await this.save();
};

module.exports = mongoose.model('User', userSchema);
