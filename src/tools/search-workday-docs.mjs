import { z } from 'zod';
import { join } from 'path';
import { config } from '../config.mjs';
import { loadIndex, searchIndex, docUrl, INDEX_URL } from '../workday-docs.mjs';
import { ok, err } from '../respond.mjs';

export function register(server) {
  server.tool(
    'search_workday_docs',
    'Search the titles of Workday\'s official Developer Site documentation (about 1,400 pages: Extend components, limits, PMD scripting, orchestration, custom agents, Custom Agent Actions, AI widgets, AI Gateway, WDCLI, REST and WQL). Workday documentation is the top source tier: use this, then read_workday_doc, before asserting any Extend syntax, limit or behaviour. Every query word must appear in the page title, so search with one or two title words (e.g. "limits", "custom agent", "aiPrompt"). The index comes from Workday\'s public llms.txt and is cached for a day.',
    {
      query: z.string().describe('One or more words that must all appear in the page title'),
      limit: z.number().int().min(1).max(50).default(15).describe('Maximum results (default 15)'),
      refresh: z.boolean().default(false).describe('Re-fetch the index instead of using the cached copy'),
    },
    async ({ query, limit, refresh }) => {
      let index;
      try {
        index = await loadIndex({
          fetchImpl: fetch,
          cacheDir: join(config.workDir, '.knowledge', 'workday-docs'),
          refresh,
        });
      } catch (e) {
        return err('DOCS_INDEX_UNAVAILABLE', `Could not load ${INDEX_URL}: ${e.message}`, 'Check network access to developer.workday.com, then retry with refresh: true.');
      }

      const results = searchIndex(index.entries, query, { limit }).map((e) => ({ ...e, url: docUrl(e.id) }));
      return ok({
        query,
        total_pages_indexed: index.entries.length,
        index_fetched_at: index.fetchedAt,
        results,
        source_tier: 'Workday documentation (developer.workday.com)',
        hint: results.length
          ? 'Pass an id to read_workday_doc for the page text.'
          : 'No title contains every query word. Try fewer or different words; titles use Workday\'s own names.',
      });
    }
  );
}
