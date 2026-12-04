/* Optional Google Drive transport. The app encrypts the snapshot before it reaches Drive. */
(function (global) {
  'use strict';

  /* Paste the web OAuth client ID here after registering this GitHub Pages origin. It is public, not a secret. */
  var CLIENT_ID = '370869797787-rpltgkhn85c04l08hgo56n4fke52l0vh.apps.googleusercontent.com';
  var FILE_NAME = 'tapp-encrypted-sync-v1.json';
  var SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
  var ITERATIONS = 310000;
  var identityLoading = null;

  function configured() { return !!(CLIENT_ID || global.TAPP_GOOGLE_CLIENT_ID); }
  function currentClientId() { return String(CLIENT_ID || global.TAPP_GOOGLE_CLIENT_ID || '').trim(); }
  function toBase64(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + 0x8000, bytes.length)));
    return global.btoa(bin);
  }
  function fromBase64(value) {
    var bin = global.atob(String(value || ''));
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function newSalt() {
    var bytes = new Uint8Array(16);
    global.crypto.getRandomValues(bytes);
    return toBase64(bytes);
  }
  function loadIdentity() {
    if (global.google && global.google.accounts && global.google.accounts.oauth2) return Promise.resolve();
    if (identityLoading) return identityLoading;
    identityLoading = new Promise(function (resolve, reject) {
      var script = global.document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = function () {
        if (global.google && global.google.accounts && global.google.accounts.oauth2) resolve();
        else reject(new Error('Google Identity Services did not initialize.'));
      };
      script.onerror = function () { reject(new Error('Google sign-in library could not be loaded.')); };
      global.document.head.appendChild(script);
    }).catch(function (error) { identityLoading = null; throw error; });
    return identityLoading;
  }
  function requestToken() {
    if (!configured()) return Promise.reject(new Error('Google OAuth Client ID is not configured.'));
    if (!global.google || !global.google.accounts || !global.google.accounts.oauth2) return Promise.reject(new Error('Google sign-in is not ready yet.'));
    return new Promise(function (resolve, reject) {
      var client = global.google.accounts.oauth2.initTokenClient({
        client_id: currentClientId(),
        scope: SCOPE,
        callback: function (response) {
          if (!response || response.error || !response.access_token) reject(new Error(response && response.error_description || response && response.error || 'Google authorization was cancelled.'));
          else resolve(response.access_token);
        },
        error_callback: function (error) { reject(new Error(error && error.message || 'Google authorization did not finish.')); }
      });
      client.requestAccessToken({ prompt: '' });
    });
  }
  async function driveRequest(url, token, options) {
    var init = Object.assign({}, options || {});
    init.headers = Object.assign({}, init.headers || {}, { Authorization: 'Bearer ' + token });
    var response = await global.fetch(url, init);
    if (!response.ok) throw new Error('Google Drive request failed (' + response.status + ').');
    return response;
  }
  async function read(token) {
    var params = new URLSearchParams({
      spaces: 'appDataFolder',
      q: "name = '" + FILE_NAME + "' and trashed = false",
      orderBy: 'modifiedTime desc',
      pageSize: '5',
      fields: 'files(id,name,modifiedTime,size)'
    });
    var result = await (await driveRequest('https://www.googleapis.com/drive/v3/files?' + params.toString(), token)).json();
    var file = result && result.files && result.files[0];
    if (!file) return null;
    var response = await driveRequest('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(file.id) + '?alt=media', token);
    var envelope;
    try { envelope = JSON.parse(await response.text()); }
    catch (e) { throw new Error('The encrypted Drive file is incomplete or unreadable.'); }
    return { id: file.id, envelope: envelope, modifiedTime: file.modifiedTime || '' };
  }
  async function deriveKey(passphrase, salt) {
    if (!global.crypto || !global.crypto.subtle) throw new Error('Secure encryption is unavailable in this browser.');
    var material = await global.crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    return global.crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: ITERATIONS, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function encrypt(payload, passphrase, saltBase64) {
    if (!passphrase || String(passphrase).length < 12) throw new Error('Use a sync passphrase of at least 12 characters.');
    var salt = saltBase64 ? fromBase64(saltBase64) : fromBase64(newSalt());
    if (salt.length !== 16) throw new Error('The Drive encryption salt is invalid.');
    var iv = new Uint8Array(12);
    global.crypto.getRandomValues(iv);
    var key = await deriveKey(String(passphrase), salt);
    var plain = new TextEncoder().encode(JSON.stringify(payload));
    if (plain.length > 4 * 1024 * 1024) throw new Error('The encrypted copy is larger than 4 MB.');
    var encrypted = await global.crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, plain);
    return {
      format: 'tapp-drive-aes-gcm-v1',
      kdf: { name: 'PBKDF2-SHA-256', iterations: ITERATIONS, salt: toBase64(salt) },
      cipher: { name: 'AES-256-GCM', iv: toBase64(iv), data: toBase64(new Uint8Array(encrypted)) },
      updatedAt: new Date().toISOString()
    };
  }
  async function decrypt(envelope, passphrase) {
    if (!envelope || envelope.format !== 'tapp-drive-aes-gcm-v1' || !envelope.kdf || !envelope.cipher || envelope.kdf.name !== 'PBKDF2-SHA-256' || envelope.kdf.iterations !== ITERATIONS || envelope.cipher.name !== 'AES-256-GCM') {
      throw new Error('The Drive file format is not supported.');
    }
    var salt = fromBase64(envelope.kdf.salt), iv = fromBase64(envelope.cipher.iv), encrypted = fromBase64(envelope.cipher.data);
    if (salt.length !== 16 || iv.length !== 12 || encrypted.length > 4 * 1024 * 1024 + 32) throw new Error('The encrypted Drive file is invalid.');
    var key = await deriveKey(String(passphrase || ''), salt);
    try {
      var plain = await global.crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, encrypted);
      return JSON.parse(new TextDecoder().decode(plain));
    } catch (e) { throw new Error('Could not decrypt the Drive copy. Check the sync passphrase.'); }
  }
  async function write(token, fileId, envelope) {
    var content = JSON.stringify(envelope);
    if (new TextEncoder().encode(content).length > 5 * 1024 * 1024) throw new Error('The encrypted copy is too large to upload.');
    if (fileId) {
      await driveRequest('https://www.googleapis.com/upload/drive/v3/files/' + encodeURIComponent(fileId) + '?uploadType=media', token, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: content
      });
      return fileId;
    }
    var boundary = 'tappSync' + toBase64((function () { var a = new Uint8Array(12); global.crypto.getRandomValues(a); return a; }())).replace(/[+/=]/g, '');
    var metadata = JSON.stringify({ name: FILE_NAME, mimeType: 'application/json', parents: ['appDataFolder'] });
    var body = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + metadata +
      '\r\n--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + content + '\r\n--' + boundary + '--';
    var created = await (await driveRequest('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', token, {
      method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body: body
    })).json();
    if (!created || !created.id) throw new Error('Google Drive did not return the new file ID.');
    return created.id;
  }

  global.TappDrive = Object.freeze({ configured: configured, loadIdentity: loadIdentity, requestToken: requestToken, newSalt: newSalt, encrypt: encrypt, decrypt: decrypt, read: read, write: write });
})(window);
