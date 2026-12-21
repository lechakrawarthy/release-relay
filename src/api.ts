import type { Action, CheckStatus, NewRelease, Release, ReleaseSummary } from '../shared/releases.ts';

export class ApiError extends Error {
  readonly code?: string;

  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

async function request<T>(path: string, method = 'GET', body?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch('/api/releases' + path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError('Could not reach Release Relay. Check your connection and try again.');
  }
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload) {
    throw new ApiError(payload?.message ?? 'The server returned an unexpected response. Try again.', payload?.code);
  }
  return payload;
}

export const api = {
  list: (page: number, signal?: AbortSignal) => request<{ items: ReleaseSummary[]; hasMore: boolean }>(
    '?page=' + page, 'GET', undefined, signal,
  ),
  get: (id: string, signal?: AbortSignal) => request<Release>('/' + encodeURIComponent(id), 'GET', undefined, signal),
  create: (input: NewRelease) => request<Release>('', 'POST', input),
  check: (release: Release, id: string, input: { actor: string; status: CheckStatus; evidence: string }) =>
    request<Release>('/' + release.id + '/checks/' + id, 'PATCH', { ...input, revision: release.revision }),
  decide: (release: Release, action: Action, input: { actor: string; note: string }) =>
    request<Release>('/' + release.id + '/decisions', 'POST', { ...input, action, revision: release.revision }),
};
