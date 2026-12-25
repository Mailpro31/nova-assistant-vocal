// node --test tests/demo-request.test.mjs — aucun e-mail réel n'est envoyé.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import handler from '../api/demo-request.mjs';

let sent = 0;
globalThis.fetch = async () => ((sent += 1), { ok: true });
Object.assign(process.env, { RESEND_API_KEY: 'test', DEMO_INBOX: 'a@b.test', DEMO_FROM: 'c@d.test' });

const SITE = 'https://www.novaspeak.app';
const lead = {
  organisation: 'École', kind: 'education', seats: '1-50', idp: 'none',
  timeline: 'exploring', contact_name: 'Essai', contact_email: 'essai@ecole.test',
};

async function post(headers, body = {}) {
  let status = 200;
  let location = '';
  const res = {
    setHeader() {},
    status(code) { status = code; return this; },
    json() {},
    redirect(code, to) { status = code; location = to; },
  };
  const req = {
    method: 'POST',
    headers: { host: 'www.novaspeak.app', 'content-type': 'application/x-www-form-urlencoded', ...headers },
    body: { ...lead, ...body },
  };
  await handler(req, res);
  return `${status} ${location}`.trim();
}

test('une page tierce ne peut pas créer de demande', async () => {
  for (const headers of [
    { origin: 'https://example.org', referer: 'https://example.org/' },
    { origin: 'null' },
    { origin: 'https://www.novaspeak.app.example.org' },
    { referer: 'https://example.org/' },
    {},
  ]) {
    assert.equal(await post(headers), '403');
  }
  assert.equal(sent, 0);
});

test('le formulaire du site passe, avec ou sans JavaScript', async () => {
  const ok = '303 /demo.html#envoye';
  assert.equal(await post({ origin: SITE, 'x-real-ip': '1.1.1.1' }), ok);
  assert.equal(await post({ referer: `${SITE}/demo`, 'x-real-ip': '1.1.1.1' }), ok);
  assert.equal(
    await post({ origin: SITE, 'x-real-ip': '1.1.1.1', 'content-type': 'application/json' }),
    '200',
  );
  assert.equal(sent, 3);
});

test('les envois répétés sont freinés, par adresse IP et par e-mail', async () => {
  sent = 0;
  for (let i = 0; i < 8; i += 1) {
    await post({ origin: SITE, 'x-real-ip': '2.2.2.2' }, { contact_email: `ip${i}@ecole.test` });
  }
  assert.equal(sent, 5);
  sent = 0;
  for (let i = 0; i < 8; i += 1) {
    await post({ origin: SITE, 'x-real-ip': `3.3.3.${i}` }, { contact_email: 'Meme@ecole.test' });
  }
  assert.equal(sent, 5);
  const json = { origin: SITE, 'x-real-ip': '2.2.2.2', 'content-type': 'application/json' };
  assert.equal(await post(json), '429');
});
