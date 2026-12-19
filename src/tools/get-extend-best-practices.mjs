import { z } from 'zod';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { join } from 'path';
import { readFileSync, existsSync } from 'fs';
import { ensureCorpus, CORPUS_WEB } from '../examples-corpus.mjs';
import { parseSections, findSections } from '../knowledge.mjs';
import { corpusDir } from './search-extend-examples.mjs';
import { ok, err } from '../respond.mjs';

const execFileAsync = promisify(execFile);
const DOC_REL = 'docs/EXAMPLE_BEST_PRACTICES.md';
const RULES_REL = '.arcane-auditor/config.json';
const OVERRIDES_REL = '.arcane-auditor/README.md';
// Level-2 sections of the guide that are guidance in their own right rather than rule groups.
const GUIDE_SECTIONS = ['Before you submit', 'How the audit works', 'The "Before you deploy" contract', 'Before you deploy', 'Running the audit yourself', 'Messages from the tooling itself'];

export function register(server) {
  server.tool(
    'get_extend_best_practices',
    "Workday DevRel's own best-practices guide for Extend apps, served live from the official repo (Apache-2.0). It explains, rule by rule, the Arcane Auditor lint rules Workday runs on every example PR: portability (hardcoded ids/WIDs/API hosts), robustness (failOnStatusCodes, isCollection, session variables, security domains, grid paging with sortable/filterable), orchestration error handling, and PMD script hygiene. No arguments lists the rules, their configured severity and the guide sections; rule returns one explanation verbatim; keyword searches all of them; guide returns a checklist section such as Before you submit or Before you deploy; overrides: true returns Workday's reasons for each severity override. Cite these in design reviews instead of opinion.",
    {
      rule: z.string().optional().describe('Exact rule heading, e.g. "GridPagingWithSortableFilterableRule"'),
      keyword: z.string().optional().describe('Case-insensitive search across rule explanations, e.g. "grid", "endpoint", "security"'),
      guide: z.string().optional().describe('Exact guide section title, e.g. "Before you submit", "Before you deploy", "How the audit works"'),
      overrides: z.boolean().default(false).describe('Return the audit configuration README: the reason for each severity override and how catalog apps are judged'),
      refresh: z.boolean().default(false).describe('Fetch the latest corpus first'),
    },
    async ({ rule, keyword, guide, overrides, refresh }) => {
      const dir = corpusDir();
      try {
        await ensureCorpus(execFileAsync, dir, { refresh });
      } catch (e) {
        return err('CORPUS_UNAVAILABLE', `Could not clone/update the example corpus: ${e.message}`, 'Check network access and that git is installed.');
      }
      const docPath = join(dir, DOC_REL);
      if (!existsSync(docPath)) return err('DOC_MISSING', `${DOC_REL} is not in the corpus.`, 'Upstream may have moved it; search_extend_examples with extension "md".');

      const sections = parseSections(readFileSync(docPath, 'utf8'), { level: 3 }).filter((s) => s.title !== '_intro');
      let configured = {};
      try {
        configured = JSON.parse(readFileSync(join(dir, RULES_REL), 'utf8')).rules ?? {};
      } catch {
        /* rule config is optional context */
      }

      const guides = parseSections(readFileSync(docPath, 'utf8'), { level: 2 }).filter((g) => GUIDE_SECTIONS.includes(g.title));

      if (overrides) {
        const p = join(dir, OVERRIDES_REL);
        if (!existsSync(p)) return err('DOC_MISSING', `${OVERRIDES_REL} is not in the corpus.`, 'Upstream may have moved it.');
        return ok({ overrides_readme: readFileSync(p, 'utf8'), source: `${CORPUS_WEB}/${OVERRIDES_REL}`, attribution: 'Source: Workday/WorkdayDeveloperProgram (Apache-2.0)' });
      }

      if (guide) {
        const found = findSections(guides, { section: guide });
        if (found.length === 0) {
          return err('NO_MATCH', `No guide section titled '${guide}'.`, `Guide sections: ${guides.map((g) => g.title).join(' | ')}`);
        }
        return ok({ guide: found[0], source: `${CORPUS_WEB}/${DOC_REL}`, attribution: 'Source: Workday/WorkdayDeveloperProgram (Apache-2.0)' });
      }

      if (!rule && !keyword) {
        const explained = new Set(sections.map((s) => s.title));
        return ok({
          rules_explained: sections.map((s) => s.title),
          rules_configured_without_explanation: Object.keys(configured).filter((r) => !explained.has(r)),
          rules_explained_but_not_configured: sections.map((s) => s.title).filter((r) => Object.keys(configured).length > 0 && !(r in configured)),
          fix_strategy_overrides: Object.fromEntries(Object.entries(configured).filter(([, v]) => v?.fix_strategy_override).map(([k, v]) => [k, v.fix_strategy_override])),
          guide_sections: guides.map((g) => g.title),
          severity_overrides: Object.fromEntries(Object.entries(configured).filter(([, v]) => v?.severity_override).map(([k, v]) => [k, v.severity_override])),
          source: `${CORPUS_WEB}/${DOC_REL}`,
          hint: 'Pass rule for the full explanation, keyword to search, guide for a checklist section, or overrides: true for the reasons behind severity overrides.',
        });
      }
      const found = findSections(sections, { section: rule, keyword });
      if (found.length === 0) {
        return err('NO_MATCH', rule ? `No rule titled '${rule}'.` : `No rule mentions '${keyword}'.`, `Rules: ${sections.map((s) => s.title).join(', ')}`);
      }
      return ok({ rules: found, source: `${CORPUS_WEB}/${DOC_REL}`, attribution: 'Source: Workday/WorkdayDeveloperProgram (Apache-2.0)' });
    }
  );
}
