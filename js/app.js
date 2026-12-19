const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

const TARGET_STOCK = 20;
const IST_SLOTS = ["10:00", "15:30", "20:30"];
const DEFAULT_QUEUE = [
  { video_id: "hUYP14z7zOQ", title: "I Recreated Video Games in Real Life", views: 50000000, clips: 3 },
  { video_id: "plN7JMbadRg", title: "Eat Everything In A Grocery Store, Win $1,000,000", views: 388000000, clips: 3 },
  { video_id: "RE3_PGwDwhw", title: "Lose 150 Lbs Together, Win $250,000", views: 221000000, clips: 3 },
  { video_id: "gTKS8SAwUzE", title: "I Survived The Most Extreme Places On Earth", views: 161000000, clips: 3 },
  { video_id: "GpQSUjNsNm0", title: "7 Days Stranded in The Arctic", views: 157000000, clips: 3 },
  { video_id: "Af6i6ChAVTw", title: "Last To Leave Mansion, Keeps It", views: 151000000, clips: 3 },
  { video_id: "6C-xmYnZ_Rc", title: "Drive Around Earth In Lamborghini, Keep It!", views: 147000000, clips: 3 },
  { video_id: "Qtl8lJwbd4g", title: "Escape 100 Cops, Win $500,000", views: 145000000, clips: 3 },
  { video_id: "AaMdXZMvT3w", title: "Survive 30 Days On An Island With Your Ex, Win $250,000", views: 130000000, clips: 3 },
  { video_id: "q6fgVVmdpgY", title: "Last Person Standing Wins $250,000", views: 124000000, clips: 3 },
  { video_id: "iYlODtkyw_I", title: "Survive 30 Days Chained To A Stranger, Win $250,000", views: 118000000, clips: 3 },
  { video_id: "_c2e1NcI3Sc", title: "Beat Professional Athlete, Win $100,000", views: 112000000, clips: 3 },
  { video_id: "__fmDj0ZJ1Q", title: "50 YouTube Legends Fight For $1,000,000", views: 101000000, clips: 3 },
  { video_id: "lVylRtlPOIE", title: "I Granted 100 Kids Their Biggest Wish!", views: 84000000, clips: 2 },
];

let toastTimer = null;
function toast(msg, tone = "info") {
  const el = $("toast");
  el.textContent = msg;
  el.style.borderColor =
    tone === "ok" ? "rgba(52,211,153,.55)" : tone === "bad" ? "rgba(251,113,133,.6)" : "rgba(255,209,102,.45)";
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}

function fmtViews(v) {
  if (!v) return "custom";
  return v >= 1e6 ? `${Math.round(v / 1e6)}M views` : `${v} views`;
}

function switchTab(name) {
  document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${name}`));
}

function renderSlots(lastIso, slotsInput) {
  const slots = (slotsInput && slotsInput.length ? slotsInput : IST_SLOTS).slice(0, 6);
  const now = Date.now();
  let floor = now + 30 * 60000;
  if (lastIso) {
    const ldt = new Date(lastIso).getTime() + 5 * 60000;
    if (ldt > floor) floor = ldt;
  }
  const ist = 5.5 * 3600000;
  const out = [];
  for (let d = 0; d < 12 && out.length < 6; d++) {
    const b = new Date(floor + ist + d * 86400000);
    const y = b.getUTCFullYear(), m = b.getUTCMonth(), day = b.getUTCDate();
    for (const hhmm of slots) {
      const [hh, mm] = hhmm.split(":").map(Number);
      if (isNaN(hh) || isNaN(mm)) continue;
      const utcMs = Date.UTC(y, m, day, hh, mm) - ist;
      if (utcMs >= floor && out.length < 6) {
        const dt = new Date(utcMs + ist);
        const dayStr = dt.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
        const h12 = hh % 12 || 12;
        const ap = hh >= 12 ? "PM" : "AM";
        out.push(`<div class="slot">Slot #${out.length + 1}<b>${dayStr} · ${h12}:${String(mm).padStart(2, "0")} ${ap} IST</b></div>`);
      }
    }
  }
  $("slotList").innerHTML = out.join("");
}

function renderQueue(videos, processed = {}) {
  $("queueCount").textContent = `${videos.length} videos`;
  $("statQueue").textContent = videos.length;
  $("queueList").innerHTML = videos
    .map((v) => {
      const id = v.video_id;
      const url = v.url || `https://www.youtube.com/watch?v=${id}`;
      const done = !!processed[id];
      return `<div class="row">
        <div>
          <div>${done ? "✅ " : ""}${esc(v.title || id)}</div>
          <small>${fmtViews(v.views)} · ${v.clips || 3} clips</small>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <a href="${esc(url)}" target="_blank">YouTube ↗</a>
          ${window.Vault.getSession().pat ? `<button class="btn-ghost" style="padding:4px 8px;font-size:11px;" onclick="removeFromQueue('${esc(id)}')">✕</button>` : ""}
        </div>
      </div>`;
    })
    .join("");
}

function renderModelHealth(mh) {
  const el = $("modelHealthList");
  const healthy = mh?.healthy_models || [];
  $("modelPill").textContent = healthy.length ? `${healthy.length} healthy` : "Not probed yet";
  $("modelPill").className = healthy.length ? "pill ok" : "pill";
  if (!mh?.results?.length) {
    el.innerHTML = `<div class="muted">Tap <b>Test AI Keys &amp; Models</b> above to probe live Gemini models on GitHub Actions.</div>`;
    return;
  }
  el.innerHTML = mh.results
    .map(
      (r) => `<div class="row">
      <div>
        <div>${r.ok ? "🟢" : "🔴"} <code>${esc(r.model)}</code></div>
        <small>${r.ok ? `Latency: ${r.latency_ms}ms` : esc((r.error || "Unavailable").slice(0, 90))}</small>
      </div>
      <span class="pill ${r.ok ? "ok" : ""}">${r.ok ? "LIVE" : "SKIP"}</span>
    </div>`
    )
    .join("");
}

async function syncAll(quiet = false) {
  renderSlots(null, IST_SLOTS);
  renderQueue(DEFAULT_QUEUE, {});
  const sess = window.Vault.getSession();
  $("connRepo").value = sess.repo;
  if (!sess.pat) {
    $("connPill").innerHTML = `<span class="dot"></span>Offline Preview`;
    $("connPill").className = "pill warn";
    return;
  }
  $("connPat").value = sess.pat;

  try {
    const [stWrap, qWrap, cfgWrap, runs] = await Promise.all([
      window.Vault.ghGetJsonFile("state.json"),
      window.Vault.ghGetJsonFile("queue.json"),
      window.Vault.ghGetJsonFile("config.json"),
      window.Vault.ghApi("/actions/runs?per_page=10"),
    ]);

    $("connPill").innerHTML = `<span class="dot"></span>Live Connected`;
    $("connPill").className = "pill ok";

    const st = stWrap.data;
    const q = qWrap.data;
    const cfg = cfgWrap.data;

    const target = Number(cfg.clips?.target_stock || TARGET_STOCK);
    const now = Date.now();
    const future = (st.scheduled_items || []).filter((x) => new Date(x.publish_at_utc).getTime() > now);
    const pct = Math.min(100, Math.round((future.length / target) * 100));

    $("statStock").textContent = `${future.length}/${target}`;
    $("statDone").textContent = Object.keys(st.processed_videos || {}).length;
    $("statPpd").textContent = `${cfg.schedule?.posts_per_day || 3}/day`;
    $("stockBar").style.width = `${pct}%`;
    $("stockCaption").textContent = `Scheduled buffer: ${future.length} of ${target} Shorts queued · Auto-refills every 6h from @MrBeast RSS & popular queue.`;

    renderSlots(st.last_scheduled_utc, cfg.schedule?.daily_slots_local || IST_SLOTS);
    renderQueue(q.videos || DEFAULT_QUEUE, st.processed_videos || {});

    $("cfg_stock").value = target;
    $("cfg_height").value = cfg.drive?.source_max_height || 2160;
    $("cfg_slots").value = (cfg.schedule?.daily_slots_local || IST_SLOTS).join(", ");
    $("cfg_count").value = cfg.clips?.default_count || 3;

    // Model health (optional file)
    try {
      const mh = await window.Vault.ghGetJsonFile("state/model_health.json");
      renderModelHealth(mh.data);
    } catch (_) {
      renderModelHealth(null);
    }

    // Secrets inventory
    try {
      const secs = await window.Vault.listGitHubSecrets();
      const names = (secs.secrets || []).map((s) => s.name);
      $("secretBadges").innerHTML = names.length
        ? names.map((n) => `<span class="pill ok"><span class="dot"></span>${esc(n)}</span>`).join(" ")
        : `<span class="muted">No secrets visible (check Secrets read permission on token).</span>`;
    } catch (_) {
      $("secretBadges").innerHTML = `<span class="muted">Add <b>Secrets: Read &amp; Write</b> scope to your GitHub token to list &amp; save keys here.</span>`;
    }

    // Runs & scheduled list
    const wfRuns = runs.workflow_runs || [];
    $("runCountPill").textContent = wfRuns[0] ? `${wfRuns[0].conclusion || wfRuns[0].status}` : "0 runs";
    const rows = [];
    for (const s of future.slice(0, 8)) {
      rows.push(`<div class="row"><div><div>${esc(s.title)}</div><small>Scheduled · ${new Date(s.publish_at_utc).toLocaleString()}</small></div><a href="${esc(s.url)}" target="_blank">Short ↗</a></div>`);
    }
    for (const r of wfRuns) {
      const icon = r.conclusion === "success" ? "🟢" : r.conclusion === "failure" ? "🔴" : "🟡";
      rows.push(`<div class="row"><div><div>${icon} ${esc(r.name)}</div><small>${esc(r.status)} · ${esc(r.conclusion || "running")} · ${new Date(r.created_at).toLocaleString()}</small></div><a href="${esc(r.html_url)}" target="_blank">Log ↗</a></div>`);
    }
    $("runsList").innerHTML = rows.join("") || `<div class="muted">No cloud runs yet.</div>`;

    if (!quiet) toast("Synced live with GitHub!", "ok");
  } catch (e) {
    $("connPill").innerHTML = `<span class="dot"></span>Auth Error`;
    $("connPill").className = "pill";
    if (!quiet) toast(`Sync failed: ${e.message}`, "bad");
  }
}

async function connectGitHub() {
  const repo = $("connRepo").value.trim() || window.Vault.REPO_DEFAULT;
  const pat = $("connPat").value.trim();
  if (!pat) { toast("Paste your GitHub Fine-Grained Token first", "bad"); return; }
  window.Vault.saveSession(repo, pat);
  await syncAll(false);
}

function disconnectGitHub() {
  window.Vault.saveSession(window.Vault.REPO_DEFAULT, "");
  $("connPat").value = "";
  $("connPill").innerHTML = `<span class="dot"></span>Offline Preview`;
  $("connPill").className = "pill warn";
  toast("Disconnected on this device");
}

async function triggerClipWorkflow() {
  const sess = window.Vault.getSession();
  if (!sess.pat) { switchTab("vault"); toast("Connect GitHub token in Key Vault first", "bad"); return; }
  try {
    $("directorMsg").textContent = "Launching GitHub Actions workflow...";
    await window.Vault.ghApi("/actions/workflows/auto_clip_and_schedule.yml/dispatches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ref: "main",
        inputs: {
          video_url: $("d_url").value.trim(),
          num_clips: String($("d_count").value || 3),
          min_sec: String($("d_min").value || 30),
          max_sec: String($("d_max").value || 58),
          captions: $("d_captions").checked,
          hook_overlay: $("d_hook").checked,
          drive_upload: $("d_drive").checked,
          yt_schedule: $("d_yt").checked,
          posts_per_day: String($("d_ppd").value || 3),
          force: $("d_force").checked,
        },
      }),
    });
    $("directorMsg").textContent = "Launched on GitHub Cloud! Check Runs tab in ~10s.";
    toast("Clip workflow launched!", "ok");
    setTimeout(() => syncAll(true), 5000);
  } catch (e) {
    $("directorMsg").textContent = `Error: ${e.message}`;
    toast(e.message, "bad");
  }
}

async function triggerModelProbe() {
  if (!window.Vault.getSession().pat) { toast("Connect GitHub token first", "bad"); return; }
  try {
    await window.Vault.ghApi("/actions/workflows/test-models.yml/dispatches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ref: "main" }),
    });
    toast("Model health probe started! Check Runs tab.", "ok");
    setTimeout(() => syncAll(true), 6000);
  } catch (e) {
    toast(`Probe failed: ${e.message}`, "bad");
  }
}

async function addQueueLink() {
  const url = $("d_url").value.trim();
  if (!url) { toast("Paste a YouTube URL first", "bad"); return; }
  if (!window.Vault.getSession().pat) { switchTab("vault"); toast("Connect GitHub token first", "bad"); return; }
  const m = url.match(/(?:v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/);
  if (!m) { toast("Invalid YouTube URL (need 11-char ID)", "bad"); return; }
  const vid = m[1];
  try {
    const cur = await window.Vault.ghGetJsonFile("queue.json");
    const list = cur.data.videos || [];
    if (list.some((x) => x.video_id === vid)) { toast("Video already in queue!"); return; }
    list.unshift({ video_id: vid, url, title: `Custom (${vid})`, views: 0, clips: Number($("d_count").value || 3), priority: 0 });
    cur.data.videos = list;
    await window.Vault.ghPutJsonFile("queue.json", cur.data, `feat: add ${vid} via control panel`, cur.sha);
    $("directorMsg").textContent = `Added ${vid} to top of queue!`;
    toast("Added to queue!", "ok");
    syncAll(true);
  } catch (e) {
    toast(e.message, "bad");
  }
}

async function saveConfig() {
  if (!window.Vault.getSession().pat) { toast("Connect GitHub token first", "bad"); return; }
  try {
    const cur = await window.Vault.ghGetJsonFile("config.json");
    const cfg = cur.data;
    const slots = $("cfg_slots").value.split(",").map((s) => s.trim()).filter(Boolean);
    cfg.clips.target_stock = Number($("cfg_stock").value || 20);
    cfg.clips.default_count = Number($("cfg_count").value || 3);
    cfg.drive.source_max_height = Number($("cfg_height").value || 2160);
    cfg.schedule.daily_slots_local = slots.length ? slots : IST_SLOTS;
    cfg.schedule.posts_per_day = cfg.schedule.daily_slots_local.length;
    await window.Vault.ghPutJsonFile("config.json", cfg, "chore: update settings via control panel", cur.sha);
    toast("Saved config.json live!", "ok");
    syncAll(true);
  } catch (e) {
    toast(e.message, "bad");
  }
}

async function saveSecretFromInput(inputId, secretName) {
  const val = $(inputId).value.trim();
  if (!val) { toast(`Paste value for ${secretName} first`, "bad"); return; }
  try {
    $("vaultMsg").textContent = `Encrypting ${secretName} with NaCl SealedBox...`;
    await window.Vault.setGitHubSecret(secretName, val);
    $(inputId).value = "";
    $("vaultMsg").textContent = `${secretName} encrypted & saved directly to GitHub Secrets!`;
    toast(`Saved ${secretName}!`, "ok");
    syncAll(true);
  } catch (e) {
    $("vaultMsg").textContent = `Error: ${e.message}`;
    toast(e.message, "bad");
  }
}

async function makeShareLink() {
  const pass = $("sharePass").value;
  const sess = window.Vault.getSession();
  if (!sess.pat) { toast("Connect GitHub token first", "bad"); return; }
  if (!pass || pass.length < 4) { toast("Passcode must be 4+ characters", "bad"); return; }
  const blob = await window.Vault.encryptVaultObj({ repo: sess.repo, pat: sess.pat }, pass);
  const url = `${location.origin}${location.pathname}#access=${blob}`;
  $("shareOut").value = url;
  $("shareOutWrap").style.display = "block";
  toast("Encrypted mobile link created!", "ok");
}

function copyShareLink() {
  navigator.clipboard?.writeText($("shareOut").value);
  toast("Copied link!", "ok");
}

async function publishCloudPassVault() {
  const pass = $("sharePass").value;
  if (!window.Vault.getSession().pat) { toast("Connect GitHub token first", "bad"); return; }
  if (!pass || pass.length < 4) { toast("Passcode must be 4+ characters", "bad"); return; }
  try {
    $("cloudVaultMsg").textContent = "Encrypting & saving vault.enc.json for all devices...";
    await window.Vault.publishCloudVault(pass);
    $("sharePass").value = "";
    $("cloudVaultMsg").textContent = "Saved! Open this URL on any phone/PC and unlock with your passcode (live in ~30s).";
    toast("Cross-device Cloud Vault saved!", "ok");
  } catch (e) {
    $("cloudVaultMsg").textContent = `Error: ${e.message}`;
    toast(e.message, "bad");
  }
}

async function deleteCloudPassVault() {
  if (!confirm("Delete encrypted vault.enc.json from all devices?")) return;
  try {
    await window.Vault.revokeCloudVault();
    $("cloudVaultMsg").textContent = "Cloud Vault revoked.";
    toast("Cloud Vault revoked", "ok");
  } catch (e) {
    toast(e.message, "bad");
  }
}

async function checkAccessHash() {
  const m = location.hash.match(/access=([A-Za-z0-9_-]+)/);
  if (m) {
    $("unlockBanner").style.display = "block";
    window.__pendingBlob = m[1];
    return;
  }
  if (window.Vault.getSession().pat) return;
  try {
    const res = await fetch(`./vault.enc.json?t=${Date.now()}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      if (data?.blob) {
        $("unlockBanner").style.display = "block";
        window.__pendingBlob = data.blob;
      }
    }
  } catch (_) {}
}

async function unlockFromHash() {
  const pass = $("unlockPass").value;
  try {
    const obj = await window.Vault.decryptVaultObj(window.__pendingBlob, pass);
    window.Vault.saveSession(obj.repo, obj.pat);
    history.replaceState(null, "", location.pathname);
    $("unlockBanner").style.display = "none";
    toast("Studio unlocked on this device!", "ok");
    syncAll(false);
  } catch (_) {
    toast("Wrong passcode", "bad");
  }
}

const PREFS_KEY = "ytclip_director_prefs_v1";

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    if (p.count) $("d_count").value = p.count;
    if (p.min) $("d_min").value = p.min;
    if (p.max) $("d_max").value = p.max;
    if (p.ppd) $("d_ppd").value = p.ppd;
    if (typeof p.captions === "boolean") $("d_captions").checked = p.captions;
    if (typeof p.hook === "boolean") $("d_hook").checked = p.hook;
    if (typeof p.drive === "boolean") $("d_drive").checked = p.drive;
    if (typeof p.yt === "boolean") $("d_yt").checked = p.yt;
  } catch (_) {}
}

function savePrefs() {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({
      count: Number($("d_count").value || 3),
      min: Number($("d_min").value || 30),
      max: Number($("d_max").value || 58),
      ppd: Number($("d_ppd").value || 3),
      captions: $("d_captions").checked,
      hook: $("d_hook").checked,
      drive: $("d_drive").checked,
      yt: $("d_yt").checked,
    }));
  } catch (_) {}
}

async function quickRefillNow() {
  if (!window.Vault.getSession().pat) { switchTab("vault"); toast("Connect GitHub token in Key Vault first", "bad"); return; }
  $("d_url").value = "";
  await triggerClipWorkflow();
}

async function removeFromQueue(videoId) {
  if (!window.Vault.getSession().pat) { switchTab("vault"); toast("Connect GitHub token first", "bad"); return; }
  try {
    const cur = await window.Vault.ghGetJsonFile("queue.json");
    cur.data.videos = (cur.data.videos || []).filter((v) => v.video_id !== videoId);
    await window.Vault.ghPutJsonFile("queue.json", cur.data, `chore: remove ${videoId} from queue`, cur.sha);
    toast(`Removed ${videoId} from queue`, "ok");
    syncAll(true);
  } catch (e) {
    toast(e.message, "bad");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  window.Vault.loadSavedSession();
  loadPrefs();
  ["d_count", "d_min", "d_max", "d_ppd", "d_captions", "d_hook", "d_drive", "d_yt"].forEach((id) => {
    $(id)?.addEventListener("change", savePrefs);
  });
  document.querySelectorAll(".tab").forEach((b) => b.addEventListener("click", () => switchTab(b.dataset.tab)));
  checkAccessHash();
  syncAll(true);
});
