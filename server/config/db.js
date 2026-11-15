// db.js — connects to MongoDB using the URL in .env
// Owner: Whole team (shared)

import mongoose from 'mongoose';

export default async function connectDB() {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error('MONGO_URI is missing. Copy server/.env.example to server/.env and fill it in.');
    process.exit(1);
  }
  try {
    await mongoose.connect(uri, {
      // Some networks silently drop database connections; the next request on one then hangs and fails
      // with ECONNRESET. Closing idle connections after a minute, and giving up on a dead one after 20 s
      // (the driver then retries on a fresh connection), makes these failures rarer and shorter.
      maxIdleTimeMS: 60000,
      socketTimeoutMS: 20000,
      serverSelectionTimeoutMS: 15000,
      family: 4, // IPv4: avoids slow or broken IPv6 routes to Atlas on some Windows networks
    });
    console.log(`MongoDB connected: ${mongoose.connection.name}`);
  } catch (err) {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  }
}
