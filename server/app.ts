import express from 'express';
import type { ErrorRequestHandler } from 'express';
import type { Collection } from 'mongodb';
import { z, ZodError } from 'zod';
import type { Release } from '../shared/releases.ts';
import { releaseStore } from './db.ts';
import {
  checkSchema, createRelease, createSchema, decide, decisionSchema, deleteSchema, releaseIdSchema, RequestError, updateCheck,
} from './domain.ts';

const pageSchema = z.coerce.number().int().min(1).max(10_000).default(1);

export function createApp(collection: Collection<Release>, staticDirectory?: string) {
  const app = express();
  const store = releaseStore(collection);
  const api = express.Router();

  app.disable('x-powered-by');
  app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  api.use(express.json({ limit: '32kb' }));

  api.get('/releases', async (request, response) => {
    response.json(await store.list(pageSchema.parse(request.query.page)));
  });

  api.post('/releases', async (request, response) => {
    const input = createSchema.parse(request.body);
    const release = await store.insert(createRelease(input));
    response.location('/api/releases/' + release.id).status(201).json(release);
  });

  api.get('/releases/:id', async (request, response) => {
    response.json(await store.get(request.params.id));
  });

  api.delete('/releases/:id', async (request, response) => {
    const id = releaseIdSchema.parse(request.params.id);
    deleteSchema.parse(request.body);
    await store.remove(id);
    response.status(204).end();
  });

  api.patch('/releases/:id/checks/:checkId', async (request, response) => {
    const input = checkSchema.parse(request.body);
    const { id, checkId } = request.params;
    response.json(await store.change(id, input.revision, (release) => updateCheck(release, checkId, input)));
  });

  api.post('/releases/:id/decisions', async (request, response) => {
    const input = decisionSchema.parse(request.body);
    response.json(await store.change(request.params.id, input.revision, (release) => decide(release, input)));
  });

  api.use((_request, response) => {
    response.status(404).json({ message: 'API route not found.' });
  });

  app.use('/api', api);
  if (staticDirectory) app.use(express.static(staticDirectory));

  const handleError: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    if (error instanceof ZodError) {
      const issue = error.issues[0];
      const field = issue?.path.length ? issue.path.join('.') + ': ' : '';
      response.status(400).json({ message: field + (issue?.message ?? 'Invalid input.') });
      return;
    }
    if (error instanceof RequestError) {
      response.status(error.status).json({ message: error.message, code: error.code });
      return;
    }
    if ((error instanceof SyntaxError || error instanceof URIError) && 'status' in error && error.status === 400) {
      response.status(400).json({ message: error instanceof URIError ? 'Invalid URL.' : 'Send a valid JSON request.' });
      return;
    }
    if (error instanceof Error && 'status' in error && error.status === 413) {
      response.status(413).json({ message: 'The request is too large.' });
      return;
    }
    console.error(error instanceof Error ? error.name : 'Unexpected API error');
    response.status(500).json({ message: 'Something went wrong. Try again.' });
  };
  app.use(handleError);
  return app;
}
