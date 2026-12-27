// The real Google side of the spike: sign-in (Google Identity Services token client) and
// Drive API v3 over fetch. fake-google.js has the same shape.

const API = 'https://www.googleapis.com';

const scripts = new Map();
function loadScript(src) {
  if (!scripts.has(src)) {
    scripts.set(
      src,
      new Promise((resolve, reject) => {
        const el = document.createElement('script');
        el.src = src;
        el.async = true;
        el.onload = resolve;
        el.onerror = () => reject(new Error(`could not load ${src}`));
        document.head.append(el);
      }),
    );
  }
  return scripts.get(src);
}

export function createRealGoogle(getClientId) {
  // Load the sign-in library up front: loading it on the click would use up the click's user
  // activation, and the browser would then block Google's popup.
  loadScript('https://accounts.google.com/gsi/client').catch(() => {});
  return {
    // Opens Google's sign-in/consent popup (or gets a token silently when prompt is '').
    async requestToken({ scope, prompt, loginHint }) {
      const clientId = getClientId();
      if (!clientId) throw new Error('enter the OAuth client ID in Settings first');
      await loadScript('https://accounts.google.com/gsi/client');
      return new Promise((resolve, reject) => {
        const client = google.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope,
          // Without this, Google adds scopes the account granted this client before to the token,
          // and the test would no longer show what drive.file alone allows.
          include_granted_scopes: false,
          prompt,
          login_hint: loginHint || undefined,
          callback: (resp) => {
            if (resp.error) reject(new Error(`${resp.error}${resp.error_description ? `: ${resp.error_description}` : ''}`));
            else resolve({ token: resp.access_token, grantedScope: resp.scope, expiresIn: resp.expires_in });
          },
          error_callback: (err) => reject(new Error(`sign-in ${err.type || 'failed'}`)),
        });
        client.requestAccessToken();
      });
    },

    async revoke(token) {
      await loadScript('https://accounts.google.com/gsi/client');
      return new Promise((resolve) => google.accounts.oauth2.revoke(token, resolve));
    },

    // One Drive API v3 request. `meta` is the JSON metadata, `media` the file content (a string);
    // with `media` it goes to the upload endpoint (multipart when there is metadata too).
    async drive(token, { method = 'GET', path, query = {}, meta, media }) {
      const upload = media !== undefined;
      const url = new URL(`${API}${upload ? '/upload' : ''}/drive/v3${path}`);
      for (const [k, v] of Object.entries(query)) url.searchParams.set(k, v);
      const headers = { Authorization: `Bearer ${token}` };
      let body;
      if (upload && meta) {
        const boundary = `spike${Math.random().toString(36).slice(2)}`;
        url.searchParams.set('uploadType', 'multipart');
        headers['Content-Type'] = `multipart/related; boundary=${boundary}`;
        body =
          `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
          `--${boundary}\r\nContent-Type: application/json\r\n\r\n${media}\r\n--${boundary}--`;
      } else if (upload) {
        url.searchParams.set('uploadType', 'media');
        headers['Content-Type'] = 'application/json';
        body = media;
      } else if (meta) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify(meta);
      }
      const res = await fetch(url, { method, headers, body });
      const text = await res.text();
      let data = text;
      try {
        data = JSON.parse(text);
      } catch {
        // not JSON: keep the text
      }
      return { ok: res.ok, status: res.status, data };
    },
  };
}
