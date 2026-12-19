import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  expectedUploadConfirmation, expectedDeployConfirmation, expectedCreateConfirmation, expectedCopyConfirmation,
  checkWriteConfirmation, confirmationSuggestion,
} from '../src/write-guard.mjs';

test('expected strings name what changes and where', () => {
  assert.equal(expectedUploadConfirmation('myApp_abcdef'), 'UPLOAD myApp_abcdef');
  assert.equal(expectedDeployConfirmation('myApp_abcdef', '17', 'acme_dev1'), 'DEPLOY myApp_abcdef v17 TO acme_dev1');
  assert.equal(expectedCreateConfirmation('Vendor Onboarding'), 'CREATE Vendor Onboarding');
  assert.equal(expectedCopyConfirmation('myApp_abcdef', 'Vendor Onboarding V2'), 'COPY myApp_abcdef AS Vendor Onboarding V2');
});

test('silent on good: not required passes without a string; required passes on the exact string', () => {
  assert.deepEqual(checkWriteConfirmation({ required: false, expected: 'UPLOAD x', confirm: undefined }), { ok: true });
  assert.deepEqual(checkWriteConfirmation({ required: true, expected: 'UPLOAD myApp_abcdef', confirm: 'UPLOAD myApp_abcdef' }), { ok: true, expected: 'UPLOAD myApp_abcdef' });
});

test('fires on bad: missing, altered, re-cased or padded strings are refused when required', () => {
  const expected = expectedDeployConfirmation('myApp_abcdef', '17', 'acme_dev1');
  for (const confirm of [undefined, '', 'yes', 'DEPLOY myApp_abcdef v18 TO acme_dev1', 'DEPLOY myApp_abcdef v17 TO acme_dev2', 'deploy myapp_abcdef v17 to acme_dev1', ` ${expected}`, `${expected} `, 'DEPLOY myApp_abcdef vlatest TO acme_dev1']) {
    const r = checkWriteConfirmation({ required: true, expected, confirm });
    assert.equal(r.ok, false, JSON.stringify(confirm));
    assert.equal(r.expected, expected);
  }
  assert.match(confirmationSuggestion(expected), /type exactly: DEPLOY myApp_abcdef v17 TO acme_dev1 .*Do not fabricate/);
});
