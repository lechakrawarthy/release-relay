import { connect } from './db.ts';
import { seedDemo } from './demo.ts';

const uri = process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/release_relay';
const { client, collection } = await connect(uri);
try {
  await seedDemo(collection);
  console.log('Demo releases are ready. Existing releases were preserved.');
} finally {
  await client.close();
}
