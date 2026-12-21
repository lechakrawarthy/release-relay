import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { checkLabels, INITIAL_REVISION } from '../shared/releases.ts';
import type { Action, Activity, CheckStatus, NewRelease, Release } from '../shared/releases.ts';

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) => z.string().trim().max(max);
const revision = z.number().int().nonnegative();

export const createSchema = z.strictObject({
  title: text(90),
  service: text(60),
  version: text(40),
  environment: z.enum(['Production', 'Staging']),
  owner: text(60),
  description: text(1200),
  rollbackTrigger: text(400),
  rollbackSteps: text(1600),
  checks: z.array(z.strictObject({
    label: text(90),
    owner: text(60),
    required: z.boolean(),
  })).min(1).max(12).refine(
    (checks) => checks.some((check) => check.required),
    'Add at least one required check.',
  ).refine(
    (checks) => new Set(checks.map((check) => check.label.toLowerCase())).size === checks.length,
    'Check names must be unique.',
  ),
});

export const checkSchema = z.strictObject({
  revision,
  status: z.enum(['pending', 'passed', 'blocked']),
  evidence: optionalText(500),
  actor: text(60),
}).refine((input) => input.status === 'pending' || input.evidence.length > 0, {
  path: ['evidence'],
  message: 'Add evidence when passing or blocking a check.',
});

export const decisionSchema = z.strictObject({
  revision,
  action: z.enum(['approve', 'hold', 'rollback']),
  actor: text(60),
  note: text(500),
});

export const releaseIdSchema = z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/);
export const deleteSchema = z.strictObject({ revision: z.literal(INITIAL_REVISION) });

export class RequestError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function activity(kind: Activity['kind'], title: string, detail: string, actor: string): Activity {
  return { id: randomUUID(), kind, title, detail, actor, at: new Date().toISOString() };
}

export function createRelease(input: NewRelease, id: string = randomUUID()): Release {
  const created = activity('created', 'Release created', '', input.owner);
  return {
    ...input,
    id,
    revision: INITIAL_REVISION,
    status: 'reviewing',
    createdAt: created.at,
    updatedAt: created.at,
    checks: input.checks.map((check) => ({ ...check, id: randomUUID(), status: 'pending', evidence: '' })),
    activity: [created],
  };
}

function withActivity(release: Release, event: Activity): Release {
  return {
    ...release,
    revision: release.revision + 1,
    updatedAt: event.at,
    activity: [event, ...release.activity].slice(0, 100),
  };
}

export function updateCheck(
  release: Release,
  id: string,
  input: { status: CheckStatus; evidence: string; actor: string },
): Release {
  if (release.status === 'approved' || release.status === 'rolled_back') {
    throw new RequestError(409, 'Checks are locked after approval.');
  }
  const check = release.checks.find((item) => item.id === id);
  if (!check) throw new RequestError(404, 'Check not found.');
  if (check.status === input.status && check.evidence === input.evidence) {
    throw new RequestError(409, 'The check already has this status and evidence.');
  }
  const event = activity('check', check.label + ' · ' + checkLabels[input.status], input.evidence, input.actor);
  return withActivity({
    ...release,
    checks: release.checks.map((item) => item.id === id
      ? { ...item, status: input.status, evidence: input.evidence }
      : item),
  }, event);
}

const decisions: Record<Action, { status: Release['status']; title: string }> = {
  approve: { status: 'approved', title: 'Go decision recorded' },
  hold: { status: 'on_hold', title: 'No-go decision recorded' },
  rollback: { status: 'rolled_back', title: 'Rollback recorded' },
};

export function decide(release: Release, input: { action: Action; actor: string; note: string }): Release {
  if (input.action === 'rollback') {
    if (release.status !== 'approved') {
      throw new RequestError(409, 'Only an approved release can be rolled back.');
    }
  } else if (release.status === 'approved' || release.status === 'rolled_back') {
    throw new RequestError(409, 'A go or rollback decision has already been recorded.');
  } else if (input.action === 'hold' && release.status === 'on_hold') {
    throw new RequestError(409, 'This release is already on hold.');
  }

  if (input.action === 'approve') {
    const unfinished = release.checks.filter((check) => check.required && check.status !== 'passed');
    if (unfinished.length > 0) {
      const names = unfinished.map((check) => check.label).join(', ');
      throw new RequestError(409, 'Required checks must pass: ' + names + '.', 'checks_incomplete');
    }
  }

  const decision = decisions[input.action];
  return withActivity(
    { ...release, status: decision.status },
    activity(input.action, decision.title, input.note, input.actor),
  );
}
