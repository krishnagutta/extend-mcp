import { z } from 'zod';
import { join } from 'path';
import { existsSync, writeFileSync, mkdirSync } from 'fs';
import { config } from '../config.mjs';
import { slugify, checkLearningSafety, formatLearning, STATUSES } from '../learnings.mjs';
import { ok, err } from '../respond.mjs';


export function register(server) {
  server.tool(
    'log_extend_learning',
    'Record a development learning as one file in the learnings base (docs/knowledge/learnings/ by default, or EXTEND_LEARNINGS_DIR). Use after any failure that cost a build, or when a rule turns out to be wrong (corrections are themselves learnings — pass corrects). Content is scrubbed: credentials, bearer tokens, and configured tenant values are refused because this repo is public. Tag verification honestly: a green build proves parsing, not runtime behavior.',
    {
      title: z.string().min(5).describe('Short imperative summary (e.g. "Explicit limit required on collection reads")'),
      what_happened: z.string().describe('The observed failure or surprise, concretely'),
      root_cause: z.string().describe('Why it happened'),
      rule: z.string().describe('The rule that prevents a repeat'),
      tags: z.array(z.string()).default([]).describe('Lowercase topic tags (e.g. ["pmd", "build", "rest-api"])'),
      verification: z.enum(['unverified', 'build-verified', 'runtime-verified']).default('unverified').describe('build-verified = a build proved it; runtime-verified = observed in a running tenant'),
      status: z.enum(STATUSES).optional().describe('Where the claim comes from: verified = read in Workday documentation or Workday-authored code; public-unverified = forum post, community example or other public source not yet confirmed; inference = your own reasoning. Set it whenever the learning rests on a source rather than on your own build or tenant run.'),
      source: z.string().optional().describe('The source behind status: document title, repo path or forum topic number, with the date read (no tenant values)'),
      evidence: z.string().optional().describe('Build ids, file paths, or links that back this up (no tenant values)'),
      corrects: z.string().optional().describe('Slug of an earlier learning this one corrects'),
    },
    async ({ title, what_happened, root_cause, rule, tags, verification, status, source, evidence, corrects }) => {
      const sensitiveValues = [config.prodTenant, ...config.safeTenants, config.clientId, config.clientSecret].filter(Boolean);
      const combined = [title, what_happened, root_cause, rule, evidence, source, ...tags].filter(Boolean).join('\n');
      const safety = checkLearningSafety(combined, { sensitiveValues });
      if (!safety.ok) {
        return err(
          'SENSITIVE_CONTENT',
          `Learning refused by scrub: ${safety.violations.join(', ')}. This repo is public.`,
          'Rewrite with placeholders (<TENANT>, <SECRET>) — never real tenant aliases or credential material.'
        );
      }

      const date = new Date().toISOString().slice(0, 10);
      const slug = `${date}-${slugify(title)}`;
      const path = join(config.learningsDir, `${slug}.md`);
      if (existsSync(path)) {
        return err('DUPLICATE_SLUG', `A learning '${slug}' already exists.`, 'Pick a more specific title, or pass corrects to amend it.');
      }

      mkdirSync(config.learningsDir, { recursive: true });
      writeFileSync(path, formatLearning({ title, date, tags, verification, status, source, corrects, what_happened, root_cause, rule, evidence }), 'utf8');

      return ok({
        slug,
        path,
        verification,
        ...(status ? { status } : {}),
        note: 'One file per learning; commit it so teammates get it. Promote stable rules into extend-patterns.md after verification.',
      });
    }
  );
}
