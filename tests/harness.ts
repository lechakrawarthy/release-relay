import { once } from 'node:events';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../server/app.ts';
import { connect } from '../server/db.ts';

export async function startHarness(staticDirectory?: string) {
  const mongo = await MongoMemoryServer.create();
  try {
    const { client, collection } = await connect(mongo.getUri('release_relay_tests'));
    const server = createApp(collection, staticDirectory).listen(0, '127.0.0.1');
    try {
      await once(server, 'listening');
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('HTTP server has no TCP address.');
      return {
        client,
        collection,
        base: 'http://127.0.0.1:' + address.port,
        async close() {
          try {
            await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
          } finally {
            try { await client.close(); } finally { await mongo.stop(); }
          }
        },
      };
    } catch (error) {
      server.close();
      await client.close();
      throw error;
    }
  } catch (error) {
    await mongo.stop();
    throw error;
  }
}
