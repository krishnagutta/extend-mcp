import { z } from 'zod';
import { searchLearnings, STATUSES } from '../learnings.mjs';
import { ok } from '../respond.mjs';
import { config } from '../config.mjs';

const MAX_FULL_BODIES = 10;

export function register(server) {
  server.tool(
    'get_extend_learnings',
    'Query the learnings base (full-text query, tag, verification and source-status filters — AND-ed). A learning with status public-unverified or inference still needs confirming against Workday documentation or a tenant before it is relied on. Check here BEFORE debugging a build failure or writing an unfamiliar component: past failures with their prevention rules live here. No filters lists every learning.',
    {
      query: z.string().optional().describe('Full-text, case-insensitive (searches title, tags, body)'),
      tag: z.string().optional().describe('Exact tag (e.g. "build", "pmd", "rest-api")'),
      verification: z.enum(['unverified', 'build-verified', 'runtime-verified']).optional(),
      status: z.enum(STATUSES).optional().describe('Source status: verified, public-unverified or inference (learnings logged before 2026-12 have none)'),
    },
    async ({ query, tag, verification, status }) => {
      const entries = searchLearnings(config.learningsDir, { query, tag, verification, status });
      const full = entries.length <= MAX_FULL_BODIES;

      return ok({
        total: entries.length,
        learnings: entries.map((e) =>
          full
            ? e
            : { slug: e.slug, title: e.title, date: e.date, tags: e.tags, verification: e.verification, ...(e.status ? { status: e.status } : {}) }
        ),
        ...(full ? {} : { note: `Over ${MAX_FULL_BODIES} matches — summaries only. Narrow with query/tag to get full bodies.` }),
      });
    }
  );
}
