const mongoose = require('mongoose');

let memoryServer = null;

/**
 * Connect to MongoDB using MONGO_URI, with an automatic mongodb-memory-server
 * fallback in development if local MongoDB is not running.
 */
async function connectDB(uri = process.env.MONGO_URI) {
  if (!uri) {
    throw new Error('MONGO_URI is not configured.');
  }

  mongoose.set('strictQuery', true);

  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
    return conn;
  } catch (err) {
    const isLocalDev =
      process.env.NODE_ENV === 'development' &&
      (uri.includes('localhost') || uri.includes('127.0.0.1'));

    if (!isLocalDev) {
      throw err;
    }

    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const memUri = memoryServer.getUri();
    console.warn(
      `Local MongoDB at ${uri} is not running. Started development fallback database via mongodb-memory-server.`
    );
    return mongoose.connect(memUri, { serverSelectionTimeoutMS: 5000 });
  }
}

async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
