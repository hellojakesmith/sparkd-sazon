const mongoose = require('mongoose');

// Models whose indexes we want auto-reconciled on startup. Mongoose only
// CREATES missing indexes by default — it never drops or rewrites existing
// ones when the schema changes. syncIndexes() drops any live index that no
// longer matches the schema and rebuilds it. Add a model here when its
// index definition has been altered after the collection was already in use
// in production. Apple IAP fix: Subscription.stripeSubscriptionId went from
// `required + unique` to a partial-filter index, so the legacy non-sparse
// unique index has to go.
const MODELS_TO_SYNC_INDEXES = ['Subscription'];

const syncModelIndexes = async () => {
  for (const modelName of MODELS_TO_SYNC_INDEXES) {
    try {
      const model = mongoose.models[modelName] || mongoose.model(modelName);
      const dropped = await model.syncIndexes();
      if (dropped && dropped.length) {
        console.log(`🔧 Synced ${modelName} indexes (dropped: ${JSON.stringify(dropped)})`);
      }
    } catch (err) {
      // Index sync is best-effort. A failure here must not crash the app —
      // the worst case is the old index sticks around for one more boot.
      console.error(`⚠️  Failed to sync ${modelName} indexes:`, err?.message);
    }
  }
};

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);

    // Reconcile indexes after every model is loaded. Models register
    // themselves on first require, and the route files at the top of
    // server.js have already pulled them in by the time connectDB resolves.
    await syncModelIndexes();

    // Handle connection events
    mongoose.connection.on('error', (err) => {
      console.error('❌ MongoDB connection error:', err);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️  MongoDB disconnected');
    });

    // Graceful shutdown
    process.on('SIGINT', async () => {
      await mongoose.connection.close();
      console.log('MongoDB connection closed through app termination');
      process.exit(0);
    });

    return conn;
  } catch (error) {
    console.error('❌ Error connecting to MongoDB:', error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
