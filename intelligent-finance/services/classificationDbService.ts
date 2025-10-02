import { openDB, DBSchema, IDBPDatabase } from 'idb';

const DB_NAME = 'infin-classification-cache';
const STORE_NAME = 'classifications';
const DB_VERSION = 1;

interface ClassificationDB extends DBSchema {
  [STORE_NAME]: {
    key: string; // transaction description
    value: string; // categoryId
  };
}

let dbPromise: Promise<IDBPDatabase<ClassificationDB>> | null = null;

const getDb = (): Promise<IDBPDatabase<ClassificationDB>> => {
  if (!dbPromise) {
    dbPromise = openDB<ClassificationDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore(STORE_NAME);
      },
    });
  }
  return dbPromise;
};

export const classificationDbService = {
  async get(description: string): Promise<string | undefined> {
    const db = await getDb();
    return db.get(STORE_NAME, description.toLowerCase().trim());
  },

  async set(description: string, categoryId: string): Promise<void> {
    const db = await getDb();
    await db.put(STORE_NAME, categoryId, description.toLowerCase().trim());
  },

  async delete(description: string): Promise<void> {
    const db = await getDb();
    await db.delete(STORE_NAME, description.toLowerCase().trim());
  },
};
