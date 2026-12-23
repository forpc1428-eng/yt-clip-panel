const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s || "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

const TARGET_STOCK = 20;
const IST_SLOTS = ["10:00", "15:30", "20:30"];
const PREFS_KEY = "ytclip_director_prefs_v1";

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
let latestRunId = null;
let autoSyncTimer = null;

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
  const hasPat = !!window.Vault.getSession().pat;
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
          <a href="${esc(url)}" target="_blank">YT ↗</a>
          ${hasPat ? `<button class="btn-ghost" style="padding:4px 8px;font-size:11px;" onclick="removeFromQueue('${esc(id)}')">✕</button>` : ""}
        </div>
      </div>`;
    })
    .join("");
}

function renderRecentClips(state) {
  const clips = [...(state.recent_clips || [])].reverse();
  // Fallback for older runs before recent_clips existed
  if (!clips.length && (state.history || []).length) {
    for (const h of [...state.history].reverse()) {
      clips.push({
        title: h.title,
        source_title: h.title,
        duration: "30-58",
        resolution: h.resolution || "1440x2560",
        drive_saved: !!h.drive_folder,
        drive_folder: h.drive_folder,
        youtube_scheduled: !!h.youtube_url,
        youtube_url: h.youtube_url,
        at: h.at,
      });
    }
  }

  $("clipsCountPill").textContent = `${clips.length} clip(s)`;
  if (!clips.length) {
    $("recentClipsList").innerHTML = `<div class="muted">No clips recorded yet — run a clip above to see live Drive &amp; YouTube links here!</div>`;
    return;
  }

  $("recentClipsList").innerHTML = clips
    .slice(0, 20)
    .map((c) => {
      const drvBadge = c.drive_saved
        ? `<span class="pill ok"><span class="dot"></span>Drive Saved</span>`
        : `<span class="pill"><span class="dot"></span>Drive Pending</span>`;
      const ytBadge = c.youtube_scheduled
        ? `<span class="pill ok"><span class="dot"></span>YT Scheduled</span>`
        : `<span class="pill"><span class="dot"></span>YT Not Scheduled</span>`;
      const drvVidLink = c.drive_file_link
        ? `<a href="${esc(c.drive_file_link)}" target="_blank">▶ Drive Video ↗</a>`
        : "";
      const drvFoldLink = c.drive_folder
        ? `<a href="${esc(c.drive_folder)}" target="_blank">📁 Folder ↗</a>`
        : "";
      const ytLink = c.youtube_url ? `<a href="${esc(c.youtube_url)}" target="_blank">🔥 YT Short ↗</a>` : "";
      const timeStr = c.publish_at_local ? ` · Publish: ${esc(c.publish_at_local)}` : "";
      return `<div class="row" style="align-items:flex-start;flex-direction:column;gap:6px;">
        <div style="display:flex;justify-content:space-between;width:100%;gap:8px;flex-wrap:wrap;">
          <b>${esc(c.title)}</b>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">${drvBadge}${ytBadge}</div>
        </div>
        <small>${esc(c.duration)}s · ${esc(c.resolution || "1440x2560")} · ${esc(c.picker || "AI")}${timeStr}</small>
        <div style="display:flex;gap:12px;flex-wrap:wrap;">${drvVidLink}${drvFoldLink}${ytLink}</div>
      </div>`;
    })
    .join("");
}

function renderModelHealth(mh) {
  const el = $("modelHealthList");
  const healthy = mh?.healthy_models || [];
  $("modelPill").textContent = healthy.length ? `${healthy.length} healthy` : "Not probed";
  $("modelPill").className = healthy.length ? "pill ok" : "pill";
  $("statAi").textContent = healthy.length ? `${healthy.length} OK` : "—";
  if (!mh?.results?.length) {
    el.innerHTML = `<div class="muted">Click <b>🧪 Test AI Models</b> to probe live Gemini models.</div>`;
    return;
  }
  el.innerHTML = mh.results
    .map(
      (r) => `<div class="row">
      <div>
        <div>${r.ok ? "🟢" : "🔴"} <code>${esc(r.model)}</code></div>
        <small>${r.ok ? `${r.latency_ms}ms` : esc((r.error || "Unavailable").slice(0, 80))}</small>
      </div>
      <span class="pill ${r.ok ? "ok" : ""}">${r.ok ? "LIVE" : "SKIP"}</span>
    </div>`
    )
    .join("");
}

async function renderLiveJobSteps(run) {
  if (!run) return;
  latestRunId = run.id;
  $("liveRunLink").href = run.html_url;
  const st = run.conclusion || run.status;
  $("liveRunPill").textContent = st;
  $("liveRunPill").className = st === "success" ? "pill ok" : st === "failure" ? "pill" : "pill warn";
  $("liveRunSummary").textContent = `${run.name} · ${run.status} (${run.conclusion || "running"}) · Started ${new Date(run.created_at).toLocaleString()}`;

  try {
    const jobsResp = await window.Vault.ghApi(`/actions/runs/${run.id}/jobs`);
    const job = (jobsResp.jobs || [])[0];
    if (job && job.steps) {
      $("liveSteps").innerHTML = job.steps
        .map((s) => {
          const cls = s.conclusion === "success" ? "done" : s.conclusion === "failure" ? "fail" : s.status === "in_progress" ? "run" : "";
          const ic = s.conclusion === "success" ? "✓" : s.conclusion === "failure" ? "✗" : s.status === "in_progress" ? "●" : "○";
          return `<span class="step-chip ${cls}">${ic} ${esc(s.name)}</span>`;
        })
        .join("");
    }
  } catch (_) {}
}

async function fetchLatestRunLog() {
  if (!latestRunId || !window.Vault.getSession().pat) return;
  const consoleEl = $("liveConsole");
  try {
    const jobsResp = await window.Vault.ghApi(`/actions/runs/${latestRunId}/jobs`);
    const job = (jobsResp.jobs || [])[0];
    if (!job) return;
    const sess = window.Vault.getSession();
    // GitHub redirects /actions/jobs/{id}/logs to a signed Azure blob URL
    const res = await fetch(`https://api.github.com/repos/${sess.repo}/actions/jobs/${job.id}/logs`, {
      headers: { Authorization: `Bearer ${sess.pat}` },
    });
    if (res.ok) {
      const txt = await res.text();
      const lines = txt.trim().split("\n");
      consoleEl.textContent = lines.slice(-120).join("\n");
      consoleEl.scrollTop = consoleEl.scrollHeight;
    } else {
      consoleEl.textContent = `Log not ready yet (HTTP ${res.status} — GitHub makes full logs available once step completes; steps above update live!).`;
    }
  } catch (e) {
    consoleEl.textContent = `Could not fetch log directly (${e.message}). Tap "Open Run on GitHub ↗" above to stream live.`;
  }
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
      window.Vault.ghApi("/actions/runs?per_page=8"),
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
    $("statPpd").textContent = `${cfg.schedule?.posts_per_day || 3}/day`;
    $("stockBar").style.width = `${pct}%`;
    $("stockCaption").textContent = `Buffer: ${future.length} of ${target} Shorts queued · Auto-refills every 6h from @MrBeast RSS & popular queue.`;

    renderSlots(st.last_scheduled_utc, cfg.schedule?.daily_slots_local || IST_SLOTS);
    renderQueue(q.videos || DEFAULT_QUEUE, st.processed_videos || {});
    renderRecentClips(st);

    const cl = st.cloud_live || {};
    const clTotal = Number(cl.total || 0);
    const clMade = Number(cl.made || 0);
    const clRem = Number(cl.remaining ?? Math.max(0, clTotal - clMade));
    const clPct = clTotal > 0 ? Math.min(100, Math.round((clMade / clTotal) * 100)) : 0;
    if ($("cloudLiveCounts")) {
      $("cloudLiveCounts").textContent = clTotal > 0
        ? `Made: ${clMade}/${clTotal} (${clPct}%) · Remaining: ${clRem}`
        : `Made: — · Remaining: —`;
      $("cloudLiveStage").textContent = cl.stage || "Idle";
      $("cloudLiveBar").style.width = `${clPct}%`;
    }

    $("cfg_stock").value = target;
    $("cfg_height").value = cfg.drive?.source_max_height || 2160;
    $("cfg_slots").value = (cfg.schedule?.daily_slots_local || IST_SLOTS).join(", ");
    $("cfg_count").value = cfg.clips?.default_count || 3;

    try {
      const mh = await window.Vault.ghGetJsonFile("state/model_health.json");
      renderModelHealth(mh.data);
    } catch (_) {
      renderModelHealth(null);
    }

    try {
      const secs = await window.Vault.listGitHubSecrets();
      const names = (secs.secrets || []).map((s) => s.name);
      $("secretBadges").innerHTML = names.length
        ? names.map((n) => `<span class="pill ok"><span class="dot"></span>${esc(n)}</span>`).join("")
        : `<span class="muted">No secrets visible.</span>`;
    } catch (_) {
      $("secretBadges").innerHTML = `<span class="muted">Use Classic Token (repo + workflow) to view &amp; save secrets here.</span>`;
    }

    const wfRuns = runs.workflow_runs || [];
    $("runCountPill").textContent = wfRuns[0] ? `${wfRuns[0].conclusion || wfRuns[0].status}` : "0 runs";
    $("runsList").innerHTML =
      wfRuns
        .map((r) => {
          const ic = r.conclusion === "success" ? "🟢" : r.conclusion === "failure" ? "🔴" : "🟡";
          return `<div class="row">
            <div><div>${ic} ${esc(r.name)}</div><small>${esc(r.status)} · ${esc(r.conclusion || "running")} · ${new Date(r.created_at).toLocaleString()}</small></div>
            <a href="${esc(r.html_url)}" target="_blank">Run ↗</a>
          </div>`;
        })
        .join("") || `<div class="muted">No cloud runs yet.</div>`;

    if (wfRuns[0]) {
      await renderLiveJobSteps(wfRuns[0]);
      if (wfRuns[0].status === "completed") {
        fetchLatestRunLog();
      } else {
        $("liveConsole").textContent = `Run #${wfRuns[0].run_number} is currently ${wfRuns[0].status} — ${cl.stage || "steps & Made/Remaining counts auto-refresh every 8s..."}`;
        setTimeout(() => syncAll(true), 8000);
      }
    }

    if (!quiet) toast("Synced live!", "ok");
  } catch (e) {
    $("connPill").innerHTML = `<span class="dot"></span>Auth Error`;
    $("connPill").className = "pill";
    if (!quiet) toast(e.message, "bad");
  }
}

async function connectGitHub() {
  const repo = $("connRepo").value.trim() || window.Vault.REPO_DEFAULT;
  const pat = $("connPat").value.trim();
  if (!pat) { toast("Paste your GitHub Classic Token first", "bad"); return; }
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
  if (!window.Vault.getSession().pat) { toast("Connect GitHub token in Key Vault below first", "bad"); return; }
  try {
    const modeEl = $("d_mode");
    const urlVal = $("d_url").value.trim();
    const modeVal = modeEl ? modeEl.value : (urlVal ? "url" : "cloud-batch");
    $("directorMsg").textContent = `Launching (${modeVal}) on GitHub Cloud...`;
    await window.Vault.ghApi("/actions/workflows/auto_clip_and_schedule.yml/dispatches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ref: "main",
        inputs: {
          mode: modeVal,
          video_url: urlVal,
          num_clips: String($("d_count").value || 30),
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
    $("directorMsg").textContent = "Launched! Live Pipeline Monitor below will update in ~8s.";
    toast("Clip workflow launched!", "ok");
    setTimeout(() => syncAll(true), 4000);
  } catch (e) {
    $("directorMsg").textContent = e.message;
    toast(e.message, "bad");
  }
}

async function quickRefillNow() {
  if ($("d_mode")) $("d_mode").value = "cloud-batch";
  $("d_url").value = "";
  await triggerClipWorkflow();
}

async function triggerModelProbe() {
  if (!window.Vault.getSession().pat) { toast("Connect GitHub token first", "bad"); return; }
  try {
    await window.Vault.ghApi("/actions/workflows/test-models.yml/dispatches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ref: "main" }),
    });
    toast("Model health probe started!", "ok");
    setTimeout(() => syncAll(true), 5000);
  } catch (e) {
    toast(e.message, "bad");
  }
}

async function addQueueLink() {
  const url = $("d_url").value.trim();
  if (!url) { toast("Paste a YouTube URL first", "bad"); return; }
  if (!window.Vault.getSession().pat) { toast("Connect GitHub token first", "bad"); return; }
  const m = url.match(/(?:v=|youtu\.be\/|shorts\/)([A-Za-z0-9_-]{11})/);
  if (!m) { toast("Invalid YouTube URL", "bad"); return; }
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

async function removeFromQueue(videoId) {
  if (!window.Vault.getSession().pat) { toast("Connect GitHub token first", "bad"); return; }
  try {
    const cur = await window.Vault.ghGetJsonFile("queue.json");
    cur.data.videos = (cur.data.videos || []).filter((v) => v.video_id !== videoId);
    await window.Vault.ghPutJsonFile("queue.json", cur.data, `chore: remove ${videoId} from queue`, cur.sha);
    toast(`Removed ${videoId}`, "ok");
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
    $("vaultMsg").textContent = `${secretName} encrypted & saved to GitHub Secrets!`;
    toast(`Saved ${secretName}!`, "ok");
    syncAll(true);
  } catch (e) {
    $("vaultMsg").textContent = e.message;
    toast(e.message, "bad");
  }
}

async function publishCloudPassVault() {
  const pass = $("sharePass").value;
  if (!window.Vault.getSession().pat) { toast("Connect GitHub token first", "bad"); return; }
  if (!pass || pass.length < 4) { toast("Passcode must be 4+ characters", "bad"); return; }
  try {
    $("cloudVaultMsg").textContent = "Encrypting & saving vault.enc.json for all devices...";
    await window.Vault.publishCloudVault(pass);
    $("sharePass").value = "";
    $("cloudVaultMsg").textContent = "Saved! Open this URL on any phone/PC and unlock with your passcode (~30s to propagate).";
    toast("Cross-device Cloud Vault saved!", "ok");
  } catch (e) {
    $("cloudVaultMsg").textContent = e.message;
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

async function makeShareLink() {
  const pass = $("sharePass").value;
  const sess = window.Vault.getSession();
  if (!sess.pat) { toast("Connect GitHub token first", "bad"); return; }
  if (!pass || pass.length < 4) { toast("Passcode must be 4+ characters", "bad"); return; }
  const blob = await window.Vault.encryptVaultObj({ repo: sess.repo, pat: sess.pat }, pass);
  $("shareOut").value = `${location.origin}${location.pathname}#access=${blob}`;
  $("shareOutWrap").style.display = "block";
  toast("Link created!", "ok");
}

function copyShareLink() {
  navigator.clipboard?.writeText($("shareOut").value);
  toast("Copied link!", "ok");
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

document.addEventListener("DOMContentLoaded", () => {
  window.Vault.loadSavedSession();
  loadPrefs();
  ["d_count", "d_min", "d_max", "d_ppd", "d_captions", "d_hook", "d_drive", "d_yt"].forEach((id) => {
    $(id)?.addEventListener("change", savePrefs);
  });
  checkAccessHash();
  syncAll(true);
  autoSyncTimer = setInterval(() => {
    if (window.Vault.getSession().pat) syncAll(true);
  }, 8000);
});
