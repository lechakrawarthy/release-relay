import type { Collection } from 'mongodb';
import type { Release } from '../shared/releases.ts';
import { createRelease, decide, updateCheck } from './domain.ts';

export async function seedDemo(collection: Collection<Release>) {
  let checkout = createRelease({
    title: 'Checkout reliability update',
    service: 'checkout-api',
    version: 'v2.8.0',
    environment: 'Production',
    owner: 'Maya Chen',
    description: 'Adds retry handling for transient payment provider failures and improves visibility into checkout errors.',
    rollbackTrigger: 'Checkout errors exceed 2% for 5 minutes after rollout.',
    rollbackSteps: '1. Disable the payment retry feature flag.\n2. Redeploy checkout-api v2.7.4.\n3. Verify checkout error rate and payment success metrics.',
    checks: [
      { label: 'Integration suite', owner: 'Maya Chen', required: true },
      { label: 'Payment smoke test', owner: 'Alex Rivera', required: true },
      { label: 'Rollback rehearsal', owner: 'Sam Patel', required: true },
      { label: 'Notify support', owner: 'Jordan Lee', required: false },
    ],
  }, 'demo-checkout');
  checkout = updateCheck(checkout, checkout.checks[0].id, {
    status: 'passed', evidence: '42 integration tests passed in the release candidate build.', actor: 'Maya Chen',
  });
  checkout = updateCheck(checkout, checkout.checks[2].id, {
    status: 'passed', evidence: 'Reverted to v2.7.4 in staging and confirmed checkout recovered.', actor: 'Sam Patel',
  });
  checkout = updateCheck(checkout, checkout.checks[1].id, {
    status: 'blocked', evidence: 'A retry in staging created a second payment authorization.', actor: 'Alex Rivera',
  });

  const search = createRelease({
    title: 'Search index refresh',
    service: 'catalog-search',
    version: 'v1.12.0',
    environment: 'Staging',
    owner: 'Sam Patel',
    description: 'Refreshes product search ranking with the latest catalog data.',
    rollbackTrigger: 'Top queries return fewer than five results or p95 latency exceeds 400 ms.',
    rollbackSteps: 'Point the read alias back to the previous search index and rerun the query suite.',
    checks: [{ label: 'Verify benchmark queries', owner: 'Sam Patel', required: true }],
  }, 'demo-search');

  let billing = createRelease({
    title: 'Billing dashboard patch',
    service: 'billing-web',
    version: 'v1.4.2',
    environment: 'Production',
    owner: 'Jordan Lee',
    description: 'Corrects the date range on monthly invoice exports.',
    rollbackTrigger: 'Invoice export differs from the expected date range.',
    rollbackSteps: 'Redeploy billing-web v1.4.1 and verify the latest invoice export.',
    checks: [{ label: 'Verify two monthly exports', owner: 'Jordan Lee', required: true }],
  }, 'demo-billing');
  billing = updateCheck(billing, billing.checks[0].id, {
    status: 'passed', evidence: 'November and December exports matched the expected range.', actor: 'Jordan Lee',
  });
  billing = decide(billing, { action: 'approve', actor: 'Jordan Lee', note: 'Both sample exports are correct.' });

  const fixtures = [checkout, search, billing];
  const now = Date.now();
  for (const [index, release] of fixtures.entries()) {
    release.activity.forEach((event, offset) => {
      event.at = new Date(now - index * 3_600_000 - (offset + 1) * 180_000).toISOString();
    });
    release.updatedAt = release.activity[0].at;
    release.createdAt = release.activity[release.activity.length - 1].at;
    await collection.updateOne({ id: release.id }, { $setOnInsert: release }, { upsert: true });
  }
}
