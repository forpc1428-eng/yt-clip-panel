// WebCrypto PBKDF2 + AES-GCM device vault + NaCl SealedBox -> GitHub Secrets
const REPO_DEFAULT = "forpc1428-eng/yt-clip-automation";
const PANEL_REPO_DEFAULT = "forpc1428-eng/yt-clip-panel";
const DEVICE_KEY = "ytclip_vault_session_v1";
const PASS_VAULT_KEY = "ytclip_vault_enc_v1";

const _enc = new TextEncoder();
const _dec = new TextDecoder();
const b64uEnc = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
const b64uDec = (str) =>
  Uint8Array.from(atob(str.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function deriveAesKey(passcode, salt) {
  const base = await crypto.subtle.importKey("raw", _enc.encode(passcode), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 150000, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function encryptVaultObj(obj, passcode) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passcode, salt);
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, _enc.encode(JSON.stringify(obj)))
  );
  const out = new Uint8Array(28 + cipher.length);
  out.set(salt, 0);
  out.set(iv, 16);
  out.set(cipher, 28);
  return b64uEnc(out);
}

async function decryptVaultObj(blob, passcode) {
  const raw = b64uDec(blob);
  const key = await deriveAesKey(passcode, raw.slice(0, 16));
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(16, 28) }, key, raw.slice(28));
  return JSON.parse(_dec.decode(plain));
}

let session = { repo: REPO_DEFAULT, pat: "" };

function loadSavedSession() {
  try {
    const raw = localStorage.getItem(DEVICE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.pat) {
        session = { repo: parsed.repo || REPO_DEFAULT, pat: parsed.pat };
      }
    }
  } catch (_) {}
  return session;
}

function saveSession(repo, pat) {
  session = { repo: (repo || REPO_DEFAULT).trim(), pat: (pat || "").trim() };
  if (session.pat) {
    localStorage.setItem(DEVICE_KEY, JSON.stringify(session));
  } else {
    localStorage.removeItem(DEVICE_KEY);
  }
}

function getAuthHeaders(extra = {}) {
  const h = { Accept: "application/vnd.github+json", ...extra };
  if (session.pat) h.Authorization = `Bearer ${session.pat}`;
  return h;
}

async function ghApi(path, opts = {}) {
  const url = `https://api.github.com/repos/${session.repo}${path}`;
  const res = await fetch(url, {
    cache: "no-store",
    ...opts,
    headers: getAuthHeaders(opts.headers || {}),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    if (res.status === 403 && txt.includes("Resource not accessible by personal access token")) {
      throw new Error(
        `GitHub 403: Your token is missing permissions (need Classic Token with 'repo' + 'workflow', OR Fine-Grained Token with Actions R/W + Contents R/W + Secrets R/W on both repos).`
      );
    }
    throw new Error(`GitHub HTTP ${res.status}${txt ? ": " + txt.slice(0, 140) : ""}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

async function ghGetJsonFile(path) {
  const data = await ghApi(`/contents/${path}`);
  const bin = atob(data.content.replace(/\n/g, ""));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return { sha: data.sha, data: JSON.parse(_dec.decode(bytes)) };
}

async function ghPutJsonFile(path, obj, message, sha) {
  const raw = _enc.encode(JSON.stringify(obj, null, 2) + "\n");
  let bin = "";
  for (let i = 0; i < raw.length; i++) bin += String.fromCharCode(raw[i]);
  return ghApi(`/contents/${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, content: btoa(bin), ...(sha ? { sha } : {}) }),
  });
}

// Client-side NaCl SealedBox encryption (tweetnacl + blake2b) -> GitHub Actions Secrets
async function setGitHubSecret(secretName, secretValue) {
  if (!session.pat) throw new Error("Connect your GitHub token first.");
  if (!window.nacl || typeof window.blake2b !== "function") {
    throw new Error("Encryption library failed to load — refresh page.");
  }
  const pub = await ghApi("/actions/secrets/public-key");
  const pubBytes = Uint8Array.from(atob(pub.key), (c) => c.charCodeAt(0));
  const msgBytes = _enc.encode(secretValue);

  const eph = window.nacl.box.keyPair();
  const nonceInput = new Uint8Array(eph.publicKey.length + pubBytes.length);
  nonceInput.set(eph.publicKey, 0);
  nonceInput.set(pubBytes, eph.publicKey.length);
  const nonce = window.blake2b(nonceInput, null, 24);
  const cipher = window.nacl.box(msgBytes, nonce, pubBytes, eph.secretKey);

  const sealed = new Uint8Array(eph.publicKey.length + cipher.length);
  sealed.set(eph.publicKey, 0);
  sealed.set(cipher, eph.publicKey.length);

  let bin = "";
  for (let i = 0; i < sealed.length; i++) bin += String.fromCharCode(sealed[i]);
  const encrypted_value = btoa(bin);

  await ghApi(`/actions/secrets/${encodeURIComponent(secretName)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ encrypted_value, key_id: pub.key_id }),
  });
}

async function listGitHubSecrets() {
  return ghApi("/actions/secrets");
}

async function panelRepoApi(path, opts = {}) {
  const url = `https://api.github.com/repos/${PANEL_REPO_DEFAULT}${path}`;
  const res = await fetch(url, {
    cache: "no-store",
    ...opts,
    headers: getAuthHeaders(opts.headers || {}),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Panel Repo HTTP ${res.status}${txt ? ": " + txt.slice(0, 120) : ""}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

async function publishCloudVault(passcode) {
  if (!session.pat) throw new Error("Connect your GitHub token first.");
  const blob = await encryptVaultObj({ repo: session.repo, pat: session.pat }, passcode);
  let sha = null;
  try {
    const cur = await panelRepoApi("/contents/vault.enc.json");
    sha = cur.sha;
  } catch (_) {}
  const jsonStr = JSON.stringify({ v: 1, updatedAt: new Date().toISOString(), blob }, null, 2) + "\n";
  const raw = _enc.encode(jsonStr);
  let bin = "";
  for (let i = 0; i < raw.length; i++) bin += String.fromCharCode(raw[i]);
  await panelRepoApi("/contents/vault.enc.json", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "chore: update encrypted cross-device studio vault",
      content: btoa(bin),
      ...(sha ? { sha } : {}),
    }),
  });
}

async function revokeCloudVault() {
  if (!session.pat) throw new Error("Connect your GitHub token first.");
  const cur = await panelRepoApi("/contents/vault.enc.json");
  await panelRepoApi("/contents/vault.enc.json", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: "chore: revoke encrypted cross-device vault", sha: cur.sha }),
  });
}

window.Vault = {
  REPO_DEFAULT,
  PANEL_REPO_DEFAULT,
  PASS_VAULT_KEY,
  encryptVaultObj,
  decryptVaultObj,
  loadSavedSession,
  saveSession,
  getSession: () => session,
  ghApi,
  ghGetJsonFile,
  ghPutJsonFile,
  setGitHubSecret,
  listGitHubSecrets,
  publishCloudVault,
  revokeCloudVault,
};
