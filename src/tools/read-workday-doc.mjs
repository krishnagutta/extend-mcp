import { z } from 'zod';
import { join } from 'path';
import { config } from '../config.mjs';
import { loadDoc, docIdFrom } from '../workday-docs.mjs';
import { ok, err } from '../respond.mjs';

export function register(server) {
  server.tool(
    'read_workday_doc',
    'Read one page of Workday\'s official Developer Site documentation as text, by the id from search_workday_docs (or a developer.workday.com documentation URL). Only that site is fetched. Cite the returned url and fetched_at when you rely on the page. A page proves what Workday documents, not how a given tenant behaves: runtime behaviour still needs a tenant check.',
    {
      doc: z.string().describe('Doc id from search_workday_docs (e.g. GUID-…-enHYPHENus) or a developer.workday.com documentation URL'),
      offset: z.number().int().min(0).default(0).describe('Character offset to start from, for long pages'),
      max_chars: z.number().int().min(500).max(60000).default(20000).describe('Maximum characters to return (default 20000)'),
      refresh: z.boolean().default(false).describe('Re-fetch the page instead of using the cached copy'),
    },
    async ({ doc, offset, max_chars, refresh }) => {
      const id = docIdFrom(doc);
      if (!id) {
        return err('INVALID_DOC', `'${doc}' is not a Developer Site doc id or documentation URL.`, 'Use search_workday_docs to find the id. Only developer.workday.com documentation is readable through this tool.');
      }

      let page;
      try {
        page = await loadDoc({
          fetchImpl: fetch,
          cacheDir: join(config.workDir, '.knowledge', 'workday-docs'),
          id,
          refresh,
        });
      } catch (e) {
        return err('DOC_UNAVAILABLE', `Could not read doc '${id}': ${e.message}`, 'Check the id with search_workday_docs, or retry with refresh: true.');
      }

      const slice = page.text.slice(offset, offset + max_chars);
      const nextOffset = offset + slice.length;
      return ok({
        id: page.id,
        title: page.title,
        url: page.url,
        fetched_at: page.fetchedAt,
        from_cache: page.fromCache,
        source_tier: 'Workday documentation (developer.workday.com)',
        total_chars: page.text.length,
        offset,
        ...(nextOffset < page.text.length ? { next_offset: nextOffset } : {}),
        text: slice,
      });
    }
  );
}
