// Typed approval for platform writes, in the style of promote-guard: when a
// profile requires it, the human must type an exact string naming what will
// change and where. The assistant must never build the string for them.

export function expectedUploadConfirmation(referenceId) {
  return `UPLOAD ${referenceId}`;
}

export function expectedDeployConfirmation(referenceId, version, tenantAlias) {
  return `DEPLOY ${referenceId} v${version} TO ${tenantAlias}`;
}

export function expectedCreateConfirmation(appName) {
  return `CREATE ${appName}`;
}

export function expectedCopyConfirmation(sourceReferenceId, newName) {
  return `COPY ${sourceReferenceId} AS ${newName}`;
}

/**
 * @returns {{ ok: boolean, expected?: string }} ok when confirmation is not
 * required, or when `confirm` equals `expected` exactly (no trimming, no
 * case-folding: the point is that a human typed precisely this).
 */
export function checkWriteConfirmation({ required, expected, confirm }) {
  if (!required) return { ok: true };
  return { ok: confirm === expected, expected };
}

export function confirmationSuggestion(expected) {
  return `Ask the user to type exactly: ${expected} — then pass it as confirm. Do not fabricate it on their behalf.`;
}
