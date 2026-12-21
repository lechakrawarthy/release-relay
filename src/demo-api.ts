import { ZodError } from 'zod';
import { demoReleases } from '../shared/demo-releases.ts';
import { INITIAL_REVISION } from '../shared/releases.ts';
import type { Release, ReleaseSummary } from '../shared/releases.ts';
import {
  checkSchema, createRelease, createSchema, decide, decisionSchema, RequestError, updateCheck,
} from '../server/domain.ts';
import { ApiError } from './api-error.ts';
import type { httpApi } from './api.ts';
import { demoStorageKey } from './demo-session.ts';

function read(): Release[] {
  const saved = sessionStorage.getItem(demoStorageKey);
  if (saved !== null) return JSON.parse(saved) as Release[];
  const releases = demoReleases();
  write(releases);
  return releases;
}

function write(releases: Release[]) {
  sessionStorage.setItem(demoStorageKey, JSON.stringify(releases));
}

function find(releases: Release[], id: string) {
  const release = releases.find((item) => item.id === id);
  if (!release) throw new ApiError('Release not found.', undefined, 404);
  return release;
}

function update(snapshot: Release, transform: (current: Release) => Release) {
  const releases = read();
  const current = find(releases, snapshot.id);
  if (current.revision !== snapshot.revision) {
    throw new ApiError('This release changed. Review the latest state and try again.', 'stale_release', 409);
  }
  const updated = transform(current);
  write(releases.map((item) => item.id === snapshot.id ? updated : item));
  return updated;
}

function perform<T>(operation: () => T, signal?: AbortSignal): Promise<T> {
  return Promise.resolve().then(() => {
    signal?.throwIfAborted();
    try {
      return operation();
    } catch (error) {
      if (error instanceof RequestError) throw new ApiError(error.message, error.code, error.status);
      if (error instanceof ZodError) {
        const issue = error.issues[0];
        const field = issue?.path.length ? issue.path.join('.') + ': ' : '';
        throw new ApiError(field + (issue?.message ?? 'Invalid input.'), undefined, 400);
      }
      throw error;
    }
  });
}

export const demoApi: typeof httpApi = {
  list: (page, signal) => perform(() => {
    const pageSize = 25;
    const rows = read()
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
      .slice((page - 1) * pageSize, page * pageSize + 1);
    const items: ReleaseSummary[] = rows.slice(0, pageSize).map(
      ({ activity, rollbackSteps, rollbackTrigger, description, ...summary }) => summary,
    );
    return { items, hasMore: rows.length > pageSize };
  }, signal),

  get: (id, signal) => perform(() => find(read(), id), signal),

  create: (input) => perform(() => {
    const release = createRelease(createSchema.parse(input));
    write([release, ...read()]);
    return release;
  }),

  remove: ({ id, revision }) => perform(() => {
    const releases = read();
    const release = find(releases, id);
    if (release.revision !== INITIAL_REVISION || revision !== INITIAL_REVISION) {
      throw new ApiError('Only untouched releases can be deleted.', 'stale_release', 409);
    }
    write(releases.filter((item) => item.id !== id));
  }),

  check: (release, id, input) => perform(() => update(
    release, (current) => updateCheck(current, id, checkSchema.parse({ ...input, revision: release.revision })),
  )),

  decide: (release, action, input) => perform(() => update(
    release, (current) => decide(current, decisionSchema.parse({ ...input, action, revision: release.revision })),
  )),
};
