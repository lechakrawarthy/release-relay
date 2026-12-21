import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { connect } from './db.ts';

const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/release_relay';
const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '127.0.0.1';

try {
  const { client, collection } = await connect(uri);
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  const server = createApp(collection, dist).listen(port, host, () => {
    console.log('Release Relay listening on http://' + host + ':' + port);
  });
  server.once('error', async (error) => {
    console.error('Could not start HTTP server:', error.message);
    await client.close();
    process.exitCode = 1;
  });
  const shutdown = () => server.close(() => { void client.close(); });
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (error) {
  console.error('Could not connect to MongoDB:', error instanceof Error ? error.name : 'Unknown error');
  process.exitCode = 1;
}
