import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rules = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
const blueprint = JSON.parse(
  fs.readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf8'),
);

test('firestore.rules starts with rules_version 2 and default-deny safety net', () => {
  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('every collection in firebase-blueprint.json has an explicit match block in firestore.rules', () => {
  const requiredSegments = [
    'match /users/{userId}',
    'match /patientAccessPasses/{passKey}',
    'match /patientLinks/{linkUid}',
    'match /patients/{patientId}',
    'match /appointments/{appointmentId}',
    'match /routineTemplates/{templateId}',
    'match /exercises/{exerciseId}',
    'match /evolutions/{evolutionId}',
    'match /evaluations/{evaluationId}',
    'match /bodyCompositions/{recordId}',
    'match /jumpAssessments/{recordId}',
    'match /jumpVideos/{videoId}',
    'match /chunks/{chunkId}',
    'match /workoutLogs/{logId}',
    'match /reminders/{reminderId}',
    'match /dailyCheckIns/{checkInId}',
  ];
  for (const segment of requiredSegments) {
    assert.ok(rules.includes(segment), `Missing rule block for ${segment}`);
  }
  assert.equal(Object.keys(blueprint.firestore).length, requiredSegments.length);
});

test('Dirty Dozen security gates are present across rules', () => {
  // Verified email mandatory for admin and writes
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  // No blanket reads
  assert.doesNotMatch(rules, /allow read:\s*if isSignedIn\(\);/);
  assert.doesNotMatch(rules, /allow list:\s*if isSignedIn\(\);/);
  // Strict key validation & affectedKeys allowlisting
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  // Master Gate relational get() on subcollections
  assert.match(rules, /getPatientDoc\(patientId\)\.data/);
  // Temporal integrity with request.time
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  // Bounded days array in reminders
  assert.match(rules, /data\.days\.size\(\) <= 7/);
});
