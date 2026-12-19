// Shared MCP response envelopes. Every tool returns one of these two shapes;
// errors always include { error: true, code, message, suggestion }. When the
// registration has a profile label, every result carries it first, so a
// transcript always shows which connection produced it.

let profileLabel;

export function setProfileLabel(label) {
  profileLabel = label ? String(label) : undefined;
}

export function withProfile(data) {
  if (!profileLabel) return data;
  if (data && typeof data === 'object' && !Array.isArray(data)) return { profile: profileLabel, ...data };
  return { profile: profileLabel, result: data };
}

export function ok(data) {
  return { content: [{ type: 'text', text: JSON.stringify(withProfile(data), null, 2) }] };
}

export function err(code, message, suggestion) {
  return { content: [{ type: 'text', text: JSON.stringify(withProfile({ error: true, code, message, suggestion })) }] };
}
