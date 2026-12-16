import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

function loadRules(): string {
  const target = fs.existsSync(rulesPath) ? rulesPath : draftPath;
  return fs.readFileSync(target, 'utf8');
}

// Phase 0 Dirty Dozen security contract assertions against generated rules & blueprint
test('Firestore rules enforce default-deny catch-all and rules_version 2', () => {
  const rules = loadRules();
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;/);
});

test('Dirty Dozen #1-4: identity integrity, shadow fields, email_verified, and PII isolation', () => {
  const rules = loadRules();
  assert.match(rules, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rules, /data\.uid\s*==\s*request\.auth\.uid/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  assert.doesNotMatch(rules, /email\s*is\s*string/);
});

test('Dirty Dozen #5-6: no blanket list queries and ID poisoning guard present', () => {
  const rules = loadRules();
  assert.doesNotMatch(rules, /allow\s+list:\s*if\s+isSignedIn\(\)\s*;/);
  assert.doesNotMatch(rules, /allow\s+read:\s*if\s+isSignedIn\(\)\s*;/);
  assert.match(rules, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  assert.match(rules, /id\.size\(\)\s*<=\s*128/);
});

test('Dirty Dozen #7-12: bounds, server timestamps, immutability, Master Gate, and blueprint parity', () => {
  const rules = loadRules();
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
    firestore: Record<string, unknown>;
  };

  assert.match(rules, /isStr\(data\.text,\s*1,\s*400\)/);
  assert.match(rules, /request\.time/);
  assert.match(rules, /incoming\(\)\.ownerId\s*==\s*existing\(\)\.ownerId/);
  assert.match(rules, /match\s+\/tracks\/\{itemId\}[\s\S]*parentPlaylist\(playlistId\)/);
  assert.match(rules, /match\s+\/chatMessages\/\{messageId\}[\s\S]*allow\s+update:\s*if\s+false;/);

  // Every collection path in firebase-blueprint.json must exist in rules
  const expectedSegments = ['users', 'liked', 'history', 'queue', 'presence', 'chatMessages', 'playlists', 'tracks'];
  assert.ok(Object.keys(blueprint.firestore).length >= expectedSegments.length);
  for (const seg of expectedSegments) {
    assert.match(rules, new RegExp(`match\\s+/${seg}/`), `Missing match block for /${seg}/`);
  }

  // User profile editable fields (age, zodiacSign, bio) are strictly bounded
  assert.match(rules, /data\.age\s+is\s+int/);
  assert.match(rules, /isStr\(data\.zodiacSign,\s*0,\s*24\)/);
  assert.match(rules, /isStr\(data\.bio,\s*0,\s*280\)/);
});
