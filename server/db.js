import mongoose from 'mongoose';

let isConnected = false;

export const connectDB = async () => {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri || uri === 'YOUR_MONGODB_ATLAS_URI_HERE') {
    console.warn('[DB] No valid MONGODB_URI — running in memory-only mode.');
    return false;
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 8000,
      socketTimeoutMS: 45000,
    });
    isConnected = true;
    console.log('[DB] MongoDB Atlas connected:', mongoose.connection.name);
    return true;
  } catch (err) {
    console.error('[DB] Connection failed:', err.message);
    return false;
  }
};

export const getDBStatus = () => isConnected;

export default mongoose;
