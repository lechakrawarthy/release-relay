import type { Collection } from 'mongodb';
import type { Release } from '../shared/releases.ts';
import { demoReleases } from '../shared/demo-releases.ts';

export async function seedDemo(collection: Collection<Release>) {
  for (const release of demoReleases()) {
    await collection.updateOne({ id: release.id }, { $setOnInsert: release }, { upsert: true });
  }
}
