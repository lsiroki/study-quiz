// Drive spike: can the app keep a child's study data in the child's own Drive with the
// `drive.file` scope, does a supervised (Family Link) account get to sign in, and does Testing
// mode ask to sign in again after a week? See docs/setup.md.

import { createRealGoogle } from './google.js';
import { createFakeGoogle } from './fake-google.js';

const DEMO = new URLSearchParams(location.search).has('demo');
const STORAGE_KEY = 'study-quiz-spike';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FOLDER = 'application/vnd.google-apps.folder';
const PREFIX = 'Study Quiz Spike';
const TOPIC = 'Flüsse Europas';
const DAY = 24 * 60 * 60 * 1000;

// ---- state ---------------------------------------------------------------------------------

const blank = () => ({
  config: { clientId: '' },
  run: null, // { email, folderId, folderName, topicId, appJsonId, questionsId }
  consents: {}, // email -> ISO time of that account's first sign-in here
  results: [], // { ok: true|false|null, step, account, detail, at }
});

function load() {
  if (DEMO) return blank();
  try {
    return { ...blank(), ...JSON.parse(localStorage.getItem(STORAGE_KEY)) };
  } catch {
    return blank();
  }
}

const state = load();
const save = () => DEMO || localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

let session = null; // { token, email, grantedScope }
let pendingWeekCheck = null; // { email, days }

const google_ = DEMO ? createFakeGoogle() : createRealGoogle(() => state.config.clientId.trim());

// ---- helpers -------------------------------------------------------------------------------

const $ = (id) => document.getElementById(id);
const daysSince = (iso) => Math.floor((Date.now() - Date.parse(iso)) / DAY);

function record(ok, step, detail = '', account = session?.email) {
  state.results.push({ ok, step, account: account || '–', detail, at: new Date().toISOString() });
  save();
  render(true);
}

function errorText(res) {
  const msg = res.data?.error?.message || (typeof res.data === 'string' ? res.data.slice(0, 200) : '');
  return `HTTP ${res.status}${msg ? `: ${msg}` : ''}`;
}

async function drive(req) {
  if (!session) throw new Error('nobody is signed in: run step 1 first');
  const res = await google_.drive(session.token, req);
  if (!res.ok) throw new Error(errorText(res));
  return res.data;
}

// Runs one test step and records its outcome; `fn` returns the detail text or throws.
async function step(label, fn) {
  try {
    record(true, label, (await fn()) || '');
    return true;
  } catch (err) {
    record(false, label, err.message);
    return false;
  }
}

const q = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

const list = async (query) =>
  (await drive({ path: '/files', query: { q: `${query} and trashed = false`, fields: 'files(id,name,mimeType,createdTime)' } }))
    .files || [];

const createJson = (name, parentId, content) =>
  drive({
    method: 'POST',
    path: '/files',
    query: { fields: 'id,name' },
    meta: { name, parents: [parentId], mimeType: 'application/json' },
    media: JSON.stringify(content, null, 2),
  });

const createFolder = (name, parentId) =>
  drive({
    method: 'POST',
    path: '/files',
    query: { fields: 'id,name' },
    meta: { name, mimeType: FOLDER, ...(parentId ? { parents: [parentId] } : {}) },
  });

const readJson = (id) => drive({ path: `/files/${id}`, query: { alt: 'media' } });

// ---- 1. sign in ----------------------------------------------------------------------------

async function signIn({ prompt = 'select_account', loginHint } = {}) {
  const tok = await google_.requestToken({ scope: SCOPE, prompt, loginHint });
  session = { token: tok.token, grantedScope: tok.grantedScope, email: '?' };
  const about = await drive({ path: '/about', query: { fields: 'user(emailAddress,displayName)' } });
  session.email = about.user.emailAddress;
  if (!state.consents[session.email]) state.consents[session.email] = new Date().toISOString();
  save();
  return tok;
}

async function signInStep() {
  try {
    const tok = await signIn();
    const scopes = tok.grantedScope.replace(/https:\/\/www\.googleapis\.com\/auth\//g, '');
    const extra = tok.grantedScope.split(' ').filter((s) => s !== SCOPE && s.includes('/auth/drive'));
    if (extra.length) {
      record(false, 'Sign in', `token scopes: ${scopes}. It carries more than drive.file, so the test means less: revoke the app's access and sign in again`);
    } else {
      record(true, 'Sign in', `token scopes: ${scopes}`);
    }
  } catch (err) {
    session = null;
    record(false, 'Sign in', err.message, '–');
  }
}

// ---- 2. files ------------------------------------------------------------------------------

async function fileTests() {
  if (!session) throw new Error('sign in first (step 1)');
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const run = { email: session.email, folderName: `${PREFIX} ${stamp}` };
  const ok = await step('Create a folder in My Drive', async () => {
    run.folderId = (await createFolder(run.folderName)).id;
    return `"${run.folderName}"`;
  });
  if (!ok) return;
  state.run = run;
  save();
  await step('Create app.json in it', async () => {
    run.appJsonId = (await createJson('app.json', run.folderId, { version: 1, pinHash: 'spike', geminiKey: 'not a real key' })).id;
  });
  await step(`Create the topic folder "${TOPIC}"`, async () => {
    run.topicId = (await createFolder(TOPIC, run.folderId)).id;
  });
  save();
  if (!run.topicId) return;
  await step('Create questions.json in the topic folder', async () => {
    run.questionsId = (
      await createJson('questions.json', run.topicId, {
        version: 1,
        questions: [{ id: 'q-1', type: 'mc', prompt: 'Welcher Fluss fließt durch Budapest?', answer: 'Donau' }],
      })
    ).id;
  });
  save();
  await step('List the folder', async () => {
    const items = await list(`${q(run.folderId)} in parents`);
    if (items.length < 2) throw new Error(`${items.length} item(s), expected app.json and the topic folder`);
    return items.map((f) => f.name).join(', ');
  });
  await step('Read questions.json', async () => {
    const data = await readJson(run.questionsId);
    return `"${data.questions[0].prompt}"`;
  });
  await step('Change questions.json and read it back', async () => {
    const data = await readJson(run.questionsId);
    data.changedAt = new Date().toISOString();
    await drive({ method: 'PATCH', path: `/files/${run.questionsId}`, query: { fields: 'id' }, media: JSON.stringify(data, null, 2) });
    const back = await readJson(run.questionsId);
    if (back.changedAt !== data.changedAt) throw new Error('the change did not come back');
    return 'the change came back';
  });
  await step('Create progress.json in the topic folder', async () => {
    await createJson('progress.json', run.topicId, { version: 1, stars: 3, streak: 1 });
  });
}

// ---- 3. as a new device --------------------------------------------------------------------

async function findTest() {
  if (!session) throw new Error('sign in first (step 1)');
  let folder;
  const ok = await step('New device: find the test folder by name', async () => {
    const found = await list(`mimeType = ${q(FOLDER)} and name contains ${q(PREFIX)} and 'root' in parents`);
    if (!found.length) throw new Error('no test folder found: run step 2 first (with this account)');
    found.sort((a, b) => (b.createdTime || '').localeCompare(a.createdTime || '') || b.name.localeCompare(a.name));
    folder = found[0];
    return `${found.length} found, newest "${folder.name}"`;
  });
  if (!ok) return;
  await step('New device: read its question bank', async () => {
    const topic = (await list(`${q(folder.id)} in parents and mimeType = ${q(FOLDER)}`))[0];
    if (!topic) throw new Error('no topic folder in it');
    const bank = (await list(`${q(topic.id)} in parents and name = 'questions.json'`))[0];
    if (!bank) throw new Error(`no questions.json in "${topic.name}"`);
    const data = await readJson(bank.id);
    return `"${topic.name}": ${data.questions.length} question(s)`;
  });
}

// ---- 4. a week later -----------------------------------------------------------------------

async function weekCheck(email) {
  const days = daysSince(state.consents[email]);
  try {
    await signIn({ prompt: '', loginHint: email });
    pendingWeekCheck = { email, days };
  } catch (err) {
    session = null;
    record(false, `Week check: new token after ${days} day(s)`, err.message, email);
  }
  render();
}

function weekAnswer(askedAgain) {
  const { email, days } = pendingWeekCheck;
  pendingWeekCheck = null;
  record(
    null,
    `Week check: new token after ${days} day(s)`,
    askedAgain ? 'Google asked to sign in or approve again' : 'came silently, no prompt',
    email,
  );
}

// ---- results -------------------------------------------------------------------------------

function resultsText() {
  const lines = [`Study Quiz Drive spike – results (${new Date().toISOString().slice(0, 10)}${DEMO ? ', DEMO MODE' : ''})`, ''];
  for (const r of state.results) {
    const mark = r.ok === true ? 'OK  ' : r.ok === false ? 'FAIL' : 'NOTE';
    lines.push(`${mark} ${r.step} (${r.account}, ${r.at.slice(0, 16).replace('T', ' ')})${r.detail ? ` – ${r.detail}` : ''}`);
  }
  const consents = Object.entries(state.consents);
  if (consents.length) {
    lines.push('', 'First sign-in per account:');
    for (const [email, at] of consents) lines.push(`  ${email}: ${at.slice(0, 10)}`);
  }
  return lines.join('\n');
}

// ---- rendering -----------------------------------------------------------------------------

function render(fresh = false) {
  $('who').textContent = session ? session.email : 'nobody';
  const r = state.run;
  $('folder-info').textContent = r ? `Test folder: "${r.folderName}" in the Drive of ${r.email}.` : 'No test folder yet.';

  const body = $('results-body');
  body.replaceChildren(
    ...state.results.map((res, i) => {
      const tr = document.createElement('tr');
      tr.className = res.ok === true ? 'ok' : res.ok === false ? 'bad' : 'info';
      if (fresh && i === state.results.length - 1) tr.classList.add('fresh');
      const mark = res.ok === true ? '✓' : res.ok === false ? '✗' : '•';
      for (const [cls, text] of [
        ['mark', mark],
        ['step', res.step],
        ['account', res.account],
        ['detail', res.detail],
      ]) {
        const td = document.createElement('td');
        td.className = cls;
        td.textContent = text;
        tr.append(td);
      }
      return tr;
    }),
  );
  if (fresh) body.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });

  const entries = Object.entries(state.consents);
  $('consents').replaceChildren(
    ...(entries.length
      ? entries.map(([email, at]) => {
          const p = document.createElement('p');
          p.className = 'row';
          const label = document.createElement('span');
          label.textContent = `${email}: first sign-in ${at.slice(0, 10)}, ${daysSince(at)} day(s) ago`;
          const b = document.createElement('button');
          b.className = 'secondary';
          b.textContent = 'Get a new token without a prompt';
          b.onclick = () => weekCheck(email);
          p.append(label, b);
          return p;
        })
      : [Object.assign(document.createElement('p'), { className: 'note', textContent: 'No sign-ins yet.' })]),
  );
  $('week-question').hidden = !pendingWeekCheck;
}

// ---- wiring --------------------------------------------------------------------------------

function guard(button, fn) {
  return async () => {
    button.disabled = true;
    button.classList.add('busy');
    try {
      await fn();
    } catch (err) {
      record(false, button.textContent, err.message);
    } finally {
      button.disabled = false;
      button.classList.remove('busy');
      render();
    }
  };
}

function wire() {
  if (DEMO) {
    $('demo-banner').hidden = false;
    state.config.clientId = 'demo-client.apps.googleusercontent.com';
  }
  $('client-id').value = state.config.clientId;
  $('client-id').oninput = () => {
    state.config.clientId = $('client-id').value;
    save();
  };

  const on = (id, fn) => ($(id).onclick = guard($(id), fn));
  on('sign-in', signInStep);
  on('run-files', fileTests);
  on('run-find', findTest);
  on('sign-out', async () => {
    session = null;
  });
  on('revoke', async () => {
    if (!session) throw new Error('nobody is signed in');
    if (!confirm(`Revoke this app's access for ${session.email}? The week check for this account starts over.`)) return;
    await google_.revoke(session.token);
    delete state.consents[session.email];
    record(null, "Revoked the app's access");
    session = null;
    save();
  });
  $('week-yes').onclick = () => weekAnswer(true);
  $('week-no').onclick = () => weekAnswer(false);
  $('copy').onclick = async () => {
    const text = resultsText();
    $('results-text').value = text;
    $('results-text').hidden = false;
    try {
      await navigator.clipboard.writeText(text);
      $('copy').textContent = 'Copied – paste it on the card';
    } catch {
      $('results-text').select();
    }
  };
  $('reset').onclick = () => {
    if (!confirm('Forget the client ID, the test folder and all results in this browser?')) return;
    if (!DEMO) localStorage.removeItem(STORAGE_KEY);
    location.reload();
  };
  render();
}

wire();
