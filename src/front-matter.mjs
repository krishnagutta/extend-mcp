// Minimal YAML front-matter reader for agent component files (`.agent`,
// `.agentskill`): a `---` delimited block of top-level keys whose values are
// scalars, lists of scalars, lists of small maps (tool-wids) or one nested map
// (metadata). It reports structure for the schema index; it is not a YAML
// parser and does not try to be one.

function scalar(raw) {
  const v = raw.trim();
  if (v === '') return '';
  const quoted = v.match(/^(['"])(.*)\1$/);
  if (quoted) return quoted[2];
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
  return v;
}

/**
 * @returns {{ data: object, body: string } | undefined} undefined when the
 * text has no closed front-matter block.
 */
export function parseFrontMatter(text) {
  const m = String(text ?? '').match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/);
  if (!m) return undefined;

  const data = {};
  let key = null; // current top-level key
  let item = null; // current list-item map under `key`
  let nestedKey = null; // current key inside a nested map under `key`

  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const indent = line.match(/^ */)[0].length;
    const t = line.trim();

    const top = indent === 0 && !t.startsWith('- ') ? t.match(/^([A-Za-z0-9_.-]+):\s*(.*)$/) : null;
    if (top) {
      key = top[1];
      item = null;
      nestedKey = null;
      data[key] = top[2] === '' ? null : scalar(top[2]);
      continue;
    }
    if (key === null) continue;

    if (t.startsWith('- ')) {
      const rest = t.slice(2);
      const kv = rest.match(/^([A-Za-z0-9_.-]+):\s*(.*)$/);
      // A list under a nested map key (metadata: / tags: / - a) attaches there.
      const holder = nestedKey && data[key] && typeof data[key] === 'object' && !Array.isArray(data[key]) ? data[key] : data;
      const slot = holder === data ? key : nestedKey;
      if (!Array.isArray(holder[slot])) holder[slot] = [];
      if (kv) {
        item = { [kv[1]]: scalar(kv[2]) };
        holder[slot].push(item);
      } else {
        item = null;
        holder[slot].push(scalar(rest));
      }
      continue;
    }

    const kv = t.match(/^([A-Za-z0-9_.-]+):\s*(.*)$/);
    if (!kv) continue;
    if (item && indent > 0) {
      item[kv[1]] = scalar(kv[2]); // continuation of a list-item map
    } else if (indent > 0) {
      if (data[key] === null || typeof data[key] !== 'object' || Array.isArray(data[key])) data[key] = {};
      nestedKey = kv[1];
      data[key][nestedKey] = kv[2] === '' ? null : scalar(kv[2]);
    }
  }
  return { data, body: m[2] };
}
