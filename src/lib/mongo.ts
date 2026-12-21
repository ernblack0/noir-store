import { MongoClient, Db } from "mongodb";

const options = {
  maxPoolSize: 10,
  serverSelectionTimeoutMS: 8000,
};

declare global {
  // eslint-disable-next-line no-var
  var _noirMongoClient: Promise<MongoClient> | undefined;
  // eslint-disable-next-line no-var
  var _noirIndexesReady: Promise<void> | undefined;
}

/**
 * Reusable server-side MongoDB connection with caching.
 * The connection promise is stored on globalThis so Next.js dev hot-reloads
 * and serverless invocations reuse it instead of opening a new pool.
 */
export function getClient(): Promise<MongoClient> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not configured on the server.");
  }
  if (!global._noirMongoClient) {
    const client = new MongoClient(uri, options);
    global._noirMongoClient = client.connect().catch((err) => {
      global._noirMongoClient = undefined;
      throw err;
    });
  }
  return global._noirMongoClient;
}

export async function getDb(): Promise<Db> {
  const client = await getClient();
  return client.db(process.env.MONGODB_DB || "noir");
}

/** Creates indexes once per process. Safe to call on every request. */
export async function ensureIndexes(): Promise<void> {
  if (!global._noirIndexesReady) {
    global._noirIndexesReady = (async () => {
      const db = await getDb();
      await Promise.all([
        db.collection("users").createIndex({ email: 1 }, { unique: true }),
        db.collection("products").createIndex({ kind: 1, order: 1 }),
        db.collection("inventory").createIndex({ productId: 1, color: 1, size: 1 }, { unique: true }),
        db.collection("carts").createIndex({ userId: 1 }, { unique: true }),
        db.collection("favorites").createIndex({ userId: 1 }, { unique: true }),
        db.collection("orders").createIndex({ code: 1 }, { unique: true }),
        db.collection("orders").createIndex({ userId: 1, date: -1 }),
        db.collection("comments").createIndex({ productId: 1, date: -1 }),
        db.collection("tickets").createIndex({ date: -1 }),
        db.collection("categories").createIndex({ key: 1 }, { unique: true }),
      ]);
    })().catch((err) => {
      global._noirIndexesReady = undefined;
      throw err;
    });
  }
  return global._noirIndexesReady;
}
