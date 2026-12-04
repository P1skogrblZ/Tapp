import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';

const source = await readFile(new URL('../drive-sync.js', import.meta.url), 'utf8');
const calls = [];
const sandbox = {
  crypto: webcrypto,
  TextEncoder,
  TextDecoder,
  URLSearchParams,
  Uint8Array,
  Object,
  Promise,
  Date,
  Math,
  btoa,
  atob,
  fetch: async (url, options = {}) => {
    calls.push({ url: String(url), options });
    return { ok: true, json: async () => ({ files: [{ id: 'drive-file-1', modifiedTime: '2026-12-05T00:00:00Z' }] }), text: async () => JSON.stringify(testEnvelope) };
  }
};
sandbox.window = sandbox;
vm.runInNewContext(source, sandbox, { filename: 'drive-sync.js' });
const drive = sandbox.TappDrive;
assert.equal(drive.configured(), true, 'sync uses the configured public OAuth client ID');

const phrase = 'correct horse battery staple';
const salt = drive.newSalt();
const payload = { format: 'tapp-drive-state-v1', data: { sessions: { '2026-12-04': { exercises: [] } } }, checksum: 'test' };
let testEnvelope = await drive.encrypt(payload, phrase, salt);
const roundTrip = await drive.decrypt(testEnvelope, phrase);
assert.deepEqual(JSON.parse(JSON.stringify(roundTrip)), payload, 'encrypted state survives a round trip');
await assert.rejects(() => drive.decrypt(testEnvelope, 'a different phrase'), /decrypt/i, 'wrong passphrase is rejected');
const altered = structuredClone(testEnvelope);
altered.cipher.data = (altered.cipher.data[0] === 'A' ? 'B' : 'A') + altered.cipher.data.slice(1);
await assert.rejects(() => drive.decrypt(altered, phrase), /decrypt/i, 'altered ciphertext fails authentication');
const secondEnvelope = await drive.encrypt(payload, phrase, salt);
assert.notEqual(secondEnvelope.cipher.iv, testEnvelope.cipher.iv, 'each save uses a fresh AES-GCM nonce');

testEnvelope = secondEnvelope;
const remote = await drive.read('test-access-token');
assert.equal(remote.id, 'drive-file-1');
assert.equal(calls[0].options.headers.Authorization, 'Bearer test-access-token');
assert.match(calls[0].url, /spaces=appDataFolder/);
assert.match(calls[0].url, /tapp-encrypted-sync-v1\.json/);

calls.length = 0;
sandbox.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), options });
  return { ok: true, json: async () => ({ id: 'created-file' }) };
};
assert.equal(await drive.write('test-access-token', null, testEnvelope), 'created-file');
assert.match(calls[0].options.headers['Content-Type'], /multipart\/related/);
assert.match(calls[0].options.body, /"parents":\["appDataFolder"\]/);
assert.match(calls[0].options.body, /tapp-drive-aes-gcm-v1/);

calls.length = 0;
sandbox.fetch = async (url, options = {}) => { calls.push({ url: String(url), options }); return { ok: true }; };
await drive.write('test-access-token', 'drive-file-1', testEnvelope);
assert.equal(calls[0].options.method, 'PATCH');
assert.match(calls[0].url, /uploadType=media/);

console.log('PASS local AES-GCM encryption and decryption');
console.log('PASS wrong passphrases and modified ciphertext are rejected');
console.log('PASS every save uses a fresh nonce');
console.log('PASS Drive reads use the appDataFolder and carry OAuth only in the header');
console.log('PASS first upload creates a hidden appDataFolder file');
console.log('PASS later uploads update the existing encrypted file');
