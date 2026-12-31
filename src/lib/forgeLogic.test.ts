import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CREATOR_REPLY,
  OTHER_APP_URL,
  OWNER_EMAIL,
  formatBluetoothError,
  getCreatorReply,
  getInitials,
  inferEmoMood,
  isCreatorQuestion,
  resolveAccentTheme,
  resolveRealmId,
  safeMailtoHref,
  sanitizeAvatarUrl,
  shouldAutoSkipSplash,
} from './forgeLogic';

test('isCreatorQuestion matches creator variations accurately', () => {
  assert.equal(isCreatorQuestion('Who is your creator?'), true);
  assert.equal(isCreatorQuestion('who made you'), true);
  assert.equal(isCreatorQuestion('Hey Emo, who built you?'), true);
  assert.equal(isCreatorQuestion('who created emo'), true);
  assert.equal(isCreatorQuestion('who is emo creator?'), true);
  assert.equal(isCreatorQuestion('Who programmed you'), true);
  assert.equal(isCreatorQuestion('Who made Forge?'), true);
  assert.equal(isCreatorQuestion('How do I wire HC-05 to Arduino Uno?'), false);
  assert.equal(isCreatorQuestion('Create a button for LED on'), false);
});

test('getCreatorReply always returns exact K Jagan Akash attribution', () => {
  const res = getCreatorReply();
  assert.equal(res.reply, CREATOR_REPLY);
  assert.equal(res.reply, 'I was created by K Jagan Akash.');
  assert.equal(res.mood, 'celebrating');
});

test('resolveAccentTheme returns matching palette or Ocean Blue default', () => {
  assert.equal(resolveAccentTheme('ocean').primary, '#0284C7');
  assert.equal(resolveAccentTheme('teal').id, 'teal');
  assert.equal(resolveAccentTheme('rose').primary, '#E11D48');
  assert.equal(resolveAccentTheme('unknown').id, 'ocean');
  assert.equal(resolveAccentTheme(null).id, 'ocean');
});

test('resolveRealmId falls back to coral sea default', () => {
  assert.equal(resolveRealmId('aurora'), 'aurora');
  assert.equal(resolveRealmId('forest'), 'forest');
  assert.equal(resolveRealmId('invalid'), 'coral');
  assert.equal(resolveRealmId(undefined), 'coral');
});

test('getInitials handles single, multi-word, and empty names', () => {
  assert.equal(getInitials('K Jagan Akash'), 'KA');
  assert.equal(getInitials('Akash'), 'AK');
  assert.equal(getInitials(''), 'F');
});

test('sanitizeAvatarUrl accepts safe sources and rejects dangerous protocols', () => {
  assert.equal(sanitizeAvatarUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeAvatarUrl('http://insecure.example/a.png'), null);
  assert.equal(
    sanitizeAvatarUrl('https://lh3.googleusercontent.com/a/avatar.png'),
    'https://lh3.googleusercontent.com/a/avatar.png'
  );
  assert.equal(
    sanitizeAvatarUrl('/src/assets/images/emo_mascot_avatar_1798174030309.jpg'),
    '/src/assets/images/emo_mascot_avatar_1798174030309.jpg'
  );
  assert.equal(
    sanitizeAvatarUrl('data:image/png;base64,iVBORw0KGgo='),
    'data:image/png;base64,iVBORw0KGgo='
  );
});

test('shouldAutoSkipSplash checks autostart param', () => {
  assert.equal(shouldAutoSkipSplash('?autostart=1'), true);
  assert.equal(shouldAutoSkipSplash('?foo=bar'), false);
  assert.equal(shouldAutoSkipSplash(''), false);
});

test('safeMailtoHref includes owner email, STL files, and no paid plans context', () => {
  const href = safeMailtoHref({
    serviceType: '3D STL Files & Printable Parts',
    title: 'Line Follower Chassis',
  });
  assert.ok(href.startsWith(`mailto:${OWNER_EMAIL}?subject=`));
  const decoded = decodeURIComponent(href);
  assert.ok(decoded.includes('Akash Solutions'));
  assert.ok(decoded.includes('STL files'));
  assert.ok(decoded.includes('no paid plans'));
  assert.equal(OTHER_APP_URL, 'https://lumina-skillverse.base44.app');
});

test('inferEmoMood chooses expressive moods for creator, questions, and technical answers', () => {
  assert.equal(inferEmoMood('I was created by K Jagan Akash.', 'Who is your creator?'), 'celebrating');
  assert.equal(inferEmoMood('Awesome work building that!'), 'celebrating');
  assert.equal(inferEmoMood('That depends on your orbit. Want an example?', 'Explain orbits'), 'curious');
  assert.equal(inferEmoMood('Here is how it works:', 'Why is the sky blue?'), 'curious');
  assert.equal(inferEmoMood('Step 1: install the package.\n```python\nprint(1)\n```', 'Sort a list'), 'thinking');
  assert.equal(inferEmoMood('The capital of France is Paris.', 'Capital of France'), 'happy');
});

test('formatBluetoothError returns actionable guidance for iframe, cancel, unsupported, and GATT drop', () => {
  const sec = formatBluetoothError(
    { name: 'SecurityError', message: 'Access to the feature "bluetooth" is disallowed by permissions policy.' },
    { isEmbedded: true, serialSupported: true }
  );
  assert.equal(sec.needsNewTab, true);
  assert.equal(sec.suggestSerial, true);
  assert.match(sec.message, /preview frame/i);

  const cancelled = formatBluetoothError({ name: 'NotFoundError', message: 'User cancelled the requestDevice() chooser.' });
  assert.equal(cancelled.needsNewTab, false);
  assert.match(cancelled.message, /No Bluetooth device was selected/i);

  const unsup = formatBluetoothError({ name: 'NotSupportedError' }, { isEmbedded: false, serialSupported: true });
  assert.equal(unsup.needsNewTab, false);
  assert.equal(unsup.suggestSerial, true);
  assert.match(unsup.message, /does not expose Web Bluetooth/i);

  const drop = formatBluetoothError({ name: 'NetworkError', message: 'GATT Server is disconnected.' });
  assert.equal(drop.needsNewTab, false);
  assert.match(drop.message, /connection dropped/i);
});

