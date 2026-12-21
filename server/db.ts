import { MongoClient, MongoServerError } from 'mongodb';
import type { Collection } from 'mongodb';
import { INITIAL_REVISION } from '../shared/releases.ts';
import type { Release, ReleaseSummary } from '../shared/releases.ts';
import { RequestError } from './domain.ts';

export async function connect(uri: string) {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    await client.connect();
    const collection = client.db().collection<Release>('releases');
    await collection.createIndex({ id: 1 }, { unique: true });
    await collection.createIndex({ updatedAt: -1, id: 1 });
    return { client, collection };
  } catch (error) {
    await client.close();
    throw error;
  }
}

export function releaseStore(collection: Collection<Release>) {
  async function get(id: string): Promise<Release> {
    const release = await collection.findOne({ id }, { projection: { _id: 0 } });
    if (!release) throw new RequestError(404, 'Release not found.');
    return release;
  }

  return {
    async list(page: number) {
      const pageSize = 25;
      const rows = await collection.find({}, {
        projection: { _id: 0, activity: 0, description: 0, rollbackSteps: 0, rollbackTrigger: 0 },
      }).sort({ updatedAt: -1, id: 1 }).skip((page - 1) * pageSize)
        .limit(pageSize + 1).toArray();
      const items: ReleaseSummary[] = rows.slice(0, pageSize);
      return { items, hasMore: rows.length > pageSize };
    },
    get,
    async remove(id: string) {
      const result = await collection.deleteOne({ id, revision: INITIAL_REVISION });
      if (result.deletedCount === 1) return;
      await get(id);
      throw new RequestError(409, 'Only untouched releases can be deleted.', 'stale_release');
    },
    async insert(release: Release) {
      try {
        // The driver can add _id to its input. Keep the public response separate.
        await collection.insertOne({ ...release });
        return release;
      } catch (error) {
        if (error instanceof MongoServerError && error.code === 11000) {
          throw new RequestError(409, 'That release already exists.');
        }
        throw error;
      }
    },
    async change(id: string, revision: number, transform: (current: Release) => Release) {
      const current = await get(id);
      const conflict = () => new RequestError(409, 'This release changed. Review the latest state and try again.', 'stale_release');
      if (current.revision !== revision) throw conflict();

      const updated = transform(current);
      // Match the exact snapshot used for validation, then commit the state and event together.
      const result = await collection.replaceOne({ id, revision }, updated);
      if (result.matchedCount !== 1) throw conflict();
      return updated;
    },
  };
}
