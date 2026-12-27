// A simulated Google for demo mode (spike/index.html?demo): a made-up child's account and an
// in-memory Drive, with the same shape as google.js. Under drive.file the app sees only the
// files it created in that account, as Google documents it.

const ACCOUNTS = [{ email: 'child@example.com', name: 'Child' }];

function choose(title, options) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    const heading = document.createElement('p');
    heading.innerHTML = `<strong>${title}</strong><br><small>(simulated Google)</small>`;
    dialog.append(heading);
    const close = (value) => {
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    for (const opt of [...options, { label: 'Cancel', value: null }]) {
      const b = document.createElement('button');
      b.className = 'secondary';
      b.textContent = opt.label;
      b.onclick = () => close(opt.value);
      dialog.append(b);
    }
    document.body.append(dialog);
    dialog.showModal();
  });
}

const notFound = (id) => ({ ok: false, status: 404, data: { error: { code: 404, message: `File not found: ${id}.` } } });

export function createFakeGoogle() {
  const files = new Map(); // id -> { id, name, mimeType, parents, owner, content, createdTime }
  const tokens = new Map(); // token -> email
  let seq = 0;

  // Every file here was made by this app, so under drive.file it sees those of the signed-in user.
  const appSees = (email, file) => !!file && file.owner === email;
  const meta = (f) => ({ id: f.id, name: f.name, mimeType: f.mimeType, createdTime: f.createdTime });

  function matches(file, q) {
    const re = /'((?:[^'\\]|\\.)*)'\s+in\s+parents|(\w+)\s*(=|contains)\s*(?:'((?:[^'\\]|\\.)*)'|(true|false))/g;
    const unq = (s) => s.replace(/\\(.)/g, '$1');
    for (const m of q.matchAll(re)) {
      if (m[1] !== undefined && !file.parents.includes(m[1] === 'root' ? `root:${file.owner}` : unq(m[1]))) return false;
      const [field, op, value] = [m[2], m[3], m[4] !== undefined ? unq(m[4]) : undefined];
      if (field === 'name' && (op === '=' ? file.name !== value : !file.name.includes(value))) return false;
      if (field === 'mimeType' && file.mimeType !== value) return false;
    }
    return true;
  }

  return {
    async requestToken({ scope, prompt, loginHint }) {
      await new Promise((r) => setTimeout(r, 250));
      let email = loginHint;
      if (prompt !== '' || !email) {
        email = await choose(
          'Choose an account',
          ACCOUNTS.map((a) => ({ label: `${a.name} · ${a.email}`, value: a.email })),
        );
      }
      if (!email) throw new Error('sign-in popup_closed');
      const token = `fake-${++seq}`;
      tokens.set(token, email);
      return { token, grantedScope: scope, expiresIn: 3599 };
    },

    async revoke(token) {
      tokens.delete(token);
    },

    async drive(token, { method = 'GET', path, query = {}, meta: m, media }) {
      await new Promise((r) => setTimeout(r, 120));
      const email = tokens.get(token);
      if (!email) return { ok: false, status: 401, data: { error: { code: 401, message: 'Invalid Credentials' } } };
      const id = path.split('/')[2];

      if (path === '/about') {
        const a = ACCOUNTS.find((x) => x.email === email);
        return { ok: true, status: 200, data: { user: { emailAddress: email, displayName: a.name } } };
      }
      if (path === '/files' && method === 'GET') {
        const list = [...files.values()].filter((f) => appSees(email, f) && matches(f, query.q || ''));
        return { ok: true, status: 200, data: { files: list.map(meta) } };
      }
      if (path === '/files' && method === 'POST') {
        const parentId = m.parents?.[0] || `root:${email}`;
        if (m.parents?.[0] && !appSees(email, files.get(parentId))) return notFound(parentId);
        const f = {
          id: `f${++seq}${Math.random().toString(36).slice(2, 8)}`,
          name: m.name,
          mimeType: m.mimeType || 'application/json',
          parents: [parentId],
          owner: email,
          content: media,
          createdTime: new Date().toISOString(),
        };
        files.set(f.id, f);
        return { ok: true, status: 200, data: meta(f) };
      }

      const file = files.get(id);
      if (!appSees(email, file)) return notFound(id);
      if (method === 'PATCH') {
        file.content = media;
        return { ok: true, status: 200, data: meta(file) };
      }
      if (query.alt === 'media') return { ok: true, status: 200, data: JSON.parse(file.content) };
      return { ok: true, status: 200, data: meta(file) };
    },
  };
}
