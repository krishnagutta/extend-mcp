import { z } from 'zod';
import { config } from '../config.mjs';
import { listBundledDocs, readBundledDoc, searchBundledDocs, resolveBundledDocsDir, extractNote } from '../bundled-docs.mjs';
import { ok, err } from '../respond.mjs';

export function register(server) {
  server.tool(
    'get_extend_bundled_doc',
    'Read the authoring documents Workday ships inside the Developer CLI (the workday://docs/... set its Developer Agent uses): app structure, PMD components, grids, page types, navigation, scripting guide/reference/examples, business objects, security domains, tasks, business processes, cards, reports, attachments, mock data, endpoint auth, orchestrations, CLI reference, and agent components (.agent / .agentskill). Workday-authored and matched to a CLI version, so it ranks just below the Developer Site as a source. No arguments lists the documents; name returns one; query searches all of them. Served from a local extract folder, not from this repo.',
    {
      name: z.string().optional().describe('Document name, e.g. "docs/components/agent-components" or "extend-readme" (a workday:// prefix is accepted)'),
      query: z.string().optional().describe('Case-insensitive text to find across all documents, e.g. "tool-wids", "onMultiPartSend"'),
      offset: z.number().int().min(0).default(0).describe('Character offset when reading a long document'),
      max_chars: z.number().int().min(500).max(60000).default(20000).describe('Maximum characters to return (default 20000)'),
    },
    async ({ name, query, offset, max_chars }) => {
      const dir = resolveBundledDocsDir(process.env, config.workDir);
      const docs = listBundledDocs(dir);
      if (docs.length === 0) {
        return err(
          'BUNDLED_DOCS_MISSING',
          `No bundled-docs extract found at ${dir}.`,
          'Set EXTEND_BUNDLED_DOCS_DIR to a folder holding the extract (files named like docs__components__grid.md), or use search_workday_docs / read_workday_doc for the Developer Site instead.'
        );
      }
      const source = { tier: 'Workday-authored (documents bundled with the Workday Developer CLI)', extract: extractNote(dir) };

      if (name) {
        const doc = readBundledDoc(dir, name);
        if (!doc) {
          return err('NO_SUCH_DOC', `No bundled document named '${name}'.`, `Documents: ${docs.map((d) => d.name).join(', ')}`);
        }
        const slice = doc.text.slice(offset, offset + max_chars);
        const next = offset + slice.length;
        return ok({ name: doc.name, total_chars: doc.text.length, offset, ...(next < doc.text.length ? { next_offset: next } : {}), text: slice, source });
      }

      if (query) {
        const found = searchBundledDocs(dir, query);
        return ok({ query, total: found.matches.length, truncated: found.truncated, matches: found.matches, source });
      }

      return ok({ documents: docs, source, hint: 'Pass name for a document, or query to search all of them.' });
    }
  );
}
