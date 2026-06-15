import { logout } from "../lib/auth.js";
import { navigate } from "../lib/router.js";
import { getAll, resetData, updateSettings } from "../lib/store.js";
import { setTheme } from "../lib/theme.js";
import { getToken } from "../lib/auth.js";
import { STAT_OPTIONS, DEVICE_OPTIONS, getPreference, setPreference, getDevice, setDevice, getStyle, setStyle, downloadLockScreen, shareLockScreen, renderLockScreen } from "../lib/lockScreen.js";
import { getSettings as getReflSettings, setSettings as setReflSettings, ensureNotificationPermission, startScheduler } from "../lib/reflections.js";
import { pushSupported, enablePush, disablePush, getPushPrefs, savePushPrefs, sendTestPush } from "../lib/push.js";

// Tiny API helper for the export feature
async function api(endpoint, method = "GET") {
  let token = getToken();
  if (!token) return null;
  try { const p = JSON.parse(token); if (p.token) token = p.token; } catch {}
  token = token.replace(/^"|"$/g, "").replace(/^Bearer\s+/i, "");
  try {
    const res = await fetch("/api" + endpoint, {
      method,
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch { return null; }
}

async function exportEverything() {
  const [habits, expenses, wallet, journals, bookmarks, wishlist, workouts, foods, supplements, products] = await Promise.all([
    api("/habits"), api("/expenses"), api("/wallet"), api("/journals"),
    api("/bookmarks"), api("/wishlist"), api("/workouts"), api("/foods"),
    api("/supplements"), api("/products"),
  ]);
  let bodyStats = {}, auraHistory = {};
  try { bodyStats   = JSON.parse(localStorage.getItem("lifeos_body_stats")   || "{}"); } catch {}
  try { auraHistory = JSON.parse(localStorage.getItem("lifeos_aura_history") || "{}"); } catch {}

  const archive = {
    exported_at: new Date().toISOString(),
    version: "1.0",
    user: localStorage.getItem("lifeos_user_name") || "user",
    onboarded: localStorage.getItem("lifeos_onboarded") === "1",
    body_stats: bodyStats,
    aura_history: auraHistory,
    data: { habits, expenses, wallet, journals, bookmarks, wishlist, workouts, foods, supplements, products },
  };

  const blob = new Blob([JSON.stringify(archive, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `lifeos-export-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function escapeHtml(s) {
  return String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

const TABS = [
  ["account",      "Account"],
  ["appearance",   "Appearance"],
  ["reflections",  "Reflections"],
  ["lockscreen",   "Lock screen"],
  ["yearly",       "Yearly"],
  ["ai",           "AI"],
  ["data",         "Data"],
];

export const settingsPage = {
  id: "settings",
  title: "Life OS — Settings",

  render(route) {
    const s = getAll();
    const tab = route?.params?.get("tab") || "account";

    return `
      <section class="fade-in-up" style="margin-bottom:36px;">
        <div class="eyebrow" style="margin-bottom:14px;">Settings</div>
        <h1 class="t-display">Configure.</h1>
        <p class="t-body" style="margin-top:14px;max-width:560px;">Identity, appearance, intelligence, and data. Make Life OS yours.</p>
      </section>

      <!-- Tab strip -->
      <section class="fade-in-up delay-1" style="margin-bottom:36px;">
        <div style="display:flex;gap:4px;background:var(--fill-04);padding:4px;border-radius:999px;border:1px solid var(--line-hairline);width:fit-content;">
          ${TABS.map(([id, label]) => {
            const active = id === tab;
            return `
              <button data-action="settings-tab" data-tab="${id}"
                style="padding:8px 18px;font-size:13px;font-weight:500;color:${active ? "var(--text-primary)" : "var(--text-secondary)"};background:${active ? "var(--fill-10)" : "transparent"};border:none;border-radius:999px;cursor:pointer;">
                ${label}
              </button>
            `;
          }).join("")}
        </div>
      </section>

      <section id="settingsBody" class="reveal">
        ${tab === "account"     ? accountSection(s)     : ""}
        ${tab === "appearance"  ? appearanceSection(s)  : ""}
        ${tab === "reflections" ? reflectionsSection()  : ""}
        ${tab === "lockscreen"  ? lockScreenSection()   : ""}
        ${tab === "yearly"      ? yearlySection()       : ""}
        ${tab === "ai"          ? aiSection(s)          : ""}
        ${tab === "data"        ? dataSection()         : ""}
      </section>
    `;
  },

  afterRender(route) {
    document.querySelector(".aurora-page")?.addEventListener("click", (e) => {
      const action = e.target.closest("[data-action]")?.getAttribute("data-action");
      if (!action) return;

      if (action === "settings-tab") {
        e.preventDefault();
        const tab = e.target.closest("[data-tab]")?.getAttribute("data-tab") || "account";
        const params = new URLSearchParams(route?.params || "");
        params.set("tab", tab);
        navigate("settings", params);
        return;
      }

      if (action === "settings-logout") {
        e.preventDefault();
        logout();
        navigate("login");
        return;
      }

      if (action === "settings-reset") {
        e.preventDefault();
        if (!confirm("Reset Life OS data to defaults? This restores demo state.")) return;
        resetData();
        return;
      }

      if (action === "settings-export") {
        e.preventDefault();
        const btn = e.target;
        const original = btn.textContent;
        btn.textContent = "Preparing…";
        btn.disabled = true;
        (async () => {
          try { await exportEverything(); }
          finally { btn.textContent = original; btn.disabled = false; }
        })();
        return;
      }

      if (action === "settings-onboard") {
        e.preventDefault();
        navigate("onboarding");
        return;
      }

      if (action === "settings-clear-cache") {
        e.preventDefault();
        if (!confirm("Clear local cache?\n\nThis removes your aura history, body stats, and onboarding flag from this device. Server data is untouched.")) return;
        localStorage.removeItem("lifeos_body_stats");
        localStorage.removeItem("lifeos_aura_history");
        localStorage.removeItem("lifeos_onboarded");
        location.reload();
        return;
      }

      if (action === "push-test") {
        e.preventDefault();
        const btn = e.target;
        const o = btn.textContent;
        btn.textContent = "Sending…"; btn.disabled = true;
        (async () => {
          try {
            const res = await enablePush(); // ensures this device is registered
            if (!res.ok) { alert("Enable notifications first (allow permission)."); return; }
            await sendTestPush();
            btn.textContent = "Sent ✓";
            setTimeout(() => { btn.textContent = o; }, 1500);
          } finally {
            btn.disabled = false;
            if (btn.textContent === "Sending…") btn.textContent = o;
          }
        })();
        return;
      }

      if (action === "settings-go-reflections") {
        e.preventDefault(); navigate("reflections"); return;
      }
      if (action === "settings-go-yearly") {
        e.preventDefault(); navigate("yearly_mirror"); return;
      }
      if (action === "settings-go-reset") {
        e.preventDefault(); navigate("reset"); return;
      }

      // Lock-screen pick — re-render in place (navigate() is a no-op when the
      // hash is already #/settings?tab=lockscreen, so use the state event).
      const lsRerender = () => window.dispatchEvent(new Event("lifeos:state"));
      if (action === "ls-pick") {
        e.preventDefault();
        const id = e.target.closest("[data-ls-id]")?.getAttribute("data-ls-id");
        if (id) { setPreference(id); lsRerender(); }
        return;
      }
      if (action === "ls-device") {
        e.preventDefault();
        const id = e.target.closest("[data-ls-device]")?.getAttribute("data-ls-device");
        if (id) { setDevice(id); lsRerender(); }
        return;
      }
      if (action === "ls-style") {
        e.preventDefault();
        const id = e.target.closest("[data-ls-style]")?.getAttribute("data-ls-style");
        if (id) { setStyle(id); lsRerender(); }
        return;
      }
      if (action === "ls-download") {
        e.preventDefault();
        const btn = e.target;
        const o = btn.textContent;
        btn.textContent = "Rendering…"; btn.disabled = true;
        (async () => {
          try { await downloadLockScreen(); }
          finally { btn.textContent = o; btn.disabled = false; }
        })();
        return;
      }
      if (action === "ls-share") {
        e.preventDefault();
        const btn = e.target;
        const o = btn.textContent;
        btn.textContent = "Preparing…"; btn.disabled = true;
        (async () => {
          try { await shareLockScreen(); }
          finally { btn.textContent = o; btn.disabled = false; }
        })();
        return;
      }
    });

    // Lock-screen live preview — render the actual wallpaper, scaled down.
    (async () => {
      const img = document.getElementById("lsPreviewImg");
      if (!img) return;
      try {
        const blob = await renderLockScreen();
        if (!blob || !document.getElementById("lsPreviewImg")) return;
        const url = URL.createObjectURL(blob);
        img.onload = () => {
          img.style.opacity = "1";
          document.getElementById("lsPreviewSpin")?.remove();
          setTimeout(() => URL.revokeObjectURL(url), 3000);
        };
        img.src = url;
      } catch {
        const spin = document.getElementById("lsPreviewSpin");
        if (spin) spin.textContent = "Preview unavailable";
      }
    })();

    // AI usage counter
    if (document.getElementById("aiCallsToday")) {
      api("/ai/usage").then(u => {
        const el = document.getElementById("aiCallsToday");
        if (!el) return;
        el.textContent = u && u.enabled === false ? "AI off (no key)" : `${u?.callsToday ?? 0} today`;
      });
    }

    // Prefill the habit-nudge time + monthly-card opt-in from server push prefs
    if (document.getElementById("reflHabitTime") || document.getElementById("monthlyCardToggle")) {
      getPushPrefs().then(p => {
        const ht = document.getElementById("reflHabitTime");
        if (ht && p?.habitTime) ht.value = p.habitTime;
        const mc = document.getElementById("monthlyCardToggle");
        if (mc) mc.checked = !!p?.monthlyCard;
      });
    }

    // Reflections schedule form — saves the local schedule (in-app banners)
    // AND registers real Web Push so nudges arrive with the app closed.
    document.getElementById("reflSettingsForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const morning = String(fd.get("morning") || "07:00");
      const evening = String(fd.get("evening") || "21:00");
      const habitTime = String(fd.get("habitTime") || "").trim() || null;
      const [mh, mm] = morning.split(":").map(Number);
      const [eh, em] = evening.split(":").map(Number);
      const notif = e.target.querySelector("#reflNotifToggle").checked;
      const monthlyCard = !!e.target.querySelector("#monthlyCardToggle")?.checked;

      // Either toggle needs a registered push subscription to deliver.
      const wantsPush = notif || monthlyCard;
      if (wantsPush) {
        if (pushSupported()) {
          const res = await enablePush();
          if (!res.ok) {
            alert(res.reason === "denied"
              ? "Notifications are blocked in your browser settings. Re-enable in site permissions."
              : "Couldn't enable push notifications on this browser.");
            e.target.querySelector("#reflNotifToggle").checked = false;
            e.target.querySelector("#monthlyCardToggle").checked = false;
            return;
          }
        } else {
          const perm = await ensureNotificationPermission();
          if (perm !== "granted") {
            alert("Notifications aren't supported on this browser.");
            e.target.querySelector("#reflNotifToggle").checked = false;
            e.target.querySelector("#monthlyCardToggle").checked = false;
            return;
          }
        }
      } else {
        disablePush();
      }

      setReflSettings({
        morningHour: mh, morningMinute: mm,
        eveningHour: eh, eveningMinute: em,
        notificationsEnabled: notif,
      });
      startScheduler();
      await savePushPrefs({ enabled: notif, morningTime: morning, eveningTime: evening, habitTime, monthlyCard });

      const btn = e.target.querySelector('button[type="submit"]');
      if (btn) { const o = btn.textContent; btn.textContent = "Saved ✓"; setTimeout(() => btn.textContent = o, 1200); }
    });

    document.getElementById("settingsProfileForm")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      updateSettings({
        profileName: String(fd.get("profileName") || "").trim() || "You",
        email:       String(fd.get("email") || "").trim() || "you@lifeos.local",
      });
    });

    document.getElementById("settingsAppearanceForm")?.addEventListener("change", (e) => {
      const theme = e.target.form.querySelector("input[name=theme]:checked")?.value || "auto";
      setTheme(theme); // applies instantly + persists
    });
  },
};

// ── Sections ────────────────────────────────────────────────────────────────

function settingsRow(label, control, hint) {
  return `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:24px;padding:18px 0;border-bottom:1px solid var(--line-hairline);">
      <div>
        <div style="font-size:15px;color:var(--text-primary);font-weight:500;">${label}</div>
        ${hint ? `<div class="t-meta" style="margin-top:2px;">${hint}</div>` : ""}
      </div>
      <div style="flex-shrink:0;">${control}</div>
    </div>
  `;
}

function accountSection(s) {
  return `
    <div class="tile tile-lg" style="margin-bottom:24px;">
      <div class="eyebrow" style="margin-bottom:18px;">Profile</div>
      <form id="settingsProfileForm" style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
        <div>
          <label class="field-label">Name</label>
          <input class="field" name="profileName" type="text" value="${escapeHtml(s.settings?.profileName || "")}" placeholder="Your name" />
        </div>
        <div>
          <label class="field-label">Email</label>
          <input class="field" name="email" type="email" value="${escapeHtml(s.settings?.email || "")}" placeholder="you@example.com" />
        </div>
        <div style="grid-column:1 / -1;">
          <button class="btn-primary" type="submit">Save</button>
        </div>
      </form>
    </div>

    <div class="tile tile-lg" style="margin-bottom:24px;">
      <div class="eyebrow" style="margin-bottom:8px;">90-Day Reset</div>
      ${settingsRow(
        "Life reset tracker",
        `<button class="btn-ghost" data-action="settings-go-reset" style="padding:6px 14px;font-size:12px;">Open →</button>`,
        "A 90-day rebuild — phases, weekly habits, milestones, and pillar scores compared Day 1 → 90."
      )}
    </div>

    <div class="tile tile-lg">
      <div class="eyebrow" style="margin-bottom:8px;">Session</div>
      ${settingsRow("Sign out", `<button class="btn-ghost" data-action="settings-logout" style="padding:6px 14px;font-size:12px;">Sign out</button>`, "End your current session on this device.")}
    </div>
  `;
}

function appearanceSection(s) {
  const theme = ["dark", "light", "auto"].includes(s.settings?.theme) ? s.settings.theme : "auto";
  const card = (value, label, preview) => `
    <label style="flex:1;display:flex;flex-direction:column;align-items:center;gap:10px;padding:16px;border:1px solid ${theme === value ? "var(--aurora-2)" : "var(--line-hairline)"};border-radius:var(--r-md);background:${theme === value ? "var(--fill-04)" : "transparent"};cursor:pointer;transition:all 0.2s var(--ease-out);">
      <input type="radio" name="theme" value="${value}" ${theme === value ? "checked" : ""} style="display:none;" />
      ${preview}
      <div style="font-size:13px;font-weight:500;color:var(--text-primary);">${label}</div>
    </label>`;
  const darkPrev = `
    <div style="width:120px;height:80px;background:#0a0a0a;border:1px solid var(--line-hairline);border-radius:8px;position:relative;overflow:hidden;">
      <div style="position:absolute;left:8px;top:8px;width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 32% 28%,#c4b5fd,#818cf8 50%,#1e1b4b 90%);"></div>
      <div style="position:absolute;right:8px;bottom:8px;width:60px;height:6px;border-radius:3px;background:rgba(255,255,255,0.4);"></div>
    </div>`;
  const lightPrev = `
    <div style="width:120px;height:80px;background:#f5f5f7;border:1px solid var(--line-hairline);border-radius:8px;position:relative;overflow:hidden;">
      <div style="position:absolute;left:8px;top:8px;width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 32% 28%,#c4b5fd,#5856d6 50%,#312e81 90%);"></div>
      <div style="position:absolute;right:8px;bottom:8px;width:60px;height:6px;border-radius:3px;background:rgba(0,0,0,0.25);"></div>
    </div>`;
  const autoPrev = `
    <div style="width:120px;height:80px;border:1px solid var(--line-hairline);border-radius:8px;position:relative;overflow:hidden;background:linear-gradient(105deg,#0a0a0a 50%,#f5f5f7 50%);">
      <div style="position:absolute;left:8px;top:8px;width:30px;height:30px;border-radius:50%;background:radial-gradient(circle at 32% 28%,#c4b5fd,#818cf8 50%,#1e1b4b 90%);"></div>
      <div style="position:absolute;right:8px;bottom:8px;width:60px;height:6px;border-radius:3px;background:linear-gradient(105deg,rgba(255,255,255,0.4) 35%,rgba(0,0,0,0.25) 35%);"></div>
    </div>`;
  return `
    <div class="tile tile-lg" style="margin-bottom:24px;">
      <div class="eyebrow" style="margin-bottom:6px;">Theme</div>
      <p class="t-meta" style="margin-bottom:18px;">Auto follows the time of day — light by day, easing to dark as the sun sets, with a warm dusk tint.</p>
      <form id="settingsAppearanceForm" style="display:flex;gap:12px;flex-wrap:wrap;">
        ${card("auto",  "Auto",  autoPrev)}
        ${card("light", "Light", lightPrev)}
        ${card("dark",  "Dark",  darkPrev)}
      </form>
    </div>

    <div class="tile tile-lg">
      <div class="eyebrow" style="margin-bottom:8px;">Typography</div>
      ${settingsRow("Display font", `<span class="t-meta">SF Pro · Inter</span>`, "System-native. Renders SF Pro on Apple devices.")}
      ${settingsRow("Number style", `<span class="t-meta">Tabular</span>`, "Numbers align in vertical columns.")}
    </div>
  `;
}

function aiSection() {
  return `
    <div class="tile tile-lg" style="margin-bottom:24px;">
      <div class="eyebrow" style="margin-bottom:8px;">AI usage</div>
      ${settingsRow("Gemini calls today", `<span class="t-meta" id="aiCallsToday">—</span>`, "Free-tier Gemini allows roughly 1,500 calls/day and ~15/minute (shared across this app). Normal use is a handful a day — well within it. <a href='https://ai.google.dev/gemini-api/docs/rate-limits' target='_blank' rel='noopener' style='color:var(--aurora-1);'>Live limits →</a>")}
    </div>

    <div class="tile tile-lg" style="margin-bottom:24px;">
      <div class="eyebrow" style="margin-bottom:8px;">Memory (Journal)</div>
      ${settingsRow("Voice polish", `<span class="t-meta">English · తెలుగు</span>`, "Tap ✦ Polish in the composer — Gemini fixes punctuation, paragraphs, and filler words without changing your meaning.")}
      ${settingsRow("Dictation language", `<span class="t-meta">EN / తెలుగు toggle</span>`, "Switch next to the mic in the composer. Your choice is remembered.")}
    </div>

    <div class="tile tile-lg">
      <div class="eyebrow" style="margin-bottom:8px;">Today (Aura & Insights)</div>
      ${settingsRow("Aura analysis", `<span class="t-meta">Gemini</span>`, "Your daily vibe and brief on the Today page are generated from habit, journal, and spending signals.")}
      ${settingsRow("How am I doing?", `<span class="t-meta">⌘K</span>`, "Ask from Spotlight for an AI synthesis of your week.")}
    </div>
  `;
}

function reflectionsSection() {
  const s = getReflSettings();
  const pad = (n) => String(n).padStart(2, "0");
  return `
    <div class="tile tile-lg" style="margin-bottom:24px;">
      <div class="eyebrow" style="margin-bottom:18px;">Daily ritual schedule</div>
      <p class="t-meta" style="margin-bottom:18px;">Two prompts a day. The morning sets your intention; the evening asks if today became that.</p>
      <form id="reflSettingsForm" style="display:grid;grid-template-columns:1fr 1fr;gap:16px;">
        <div>
          <label class="field-label">Morning prompt</label>
          <input name="morning" type="time" class="field" value="${pad(s.morningHour)}:${pad(s.morningMinute)}" />
        </div>
        <div>
          <label class="field-label">Evening prompt</label>
          <input name="evening" type="time" class="field" value="${pad(s.eveningHour)}:${pad(s.eveningMinute)}" />
        </div>
        <div>
          <label class="field-label">Habit nudge (optional)</label>
          <input name="habitTime" type="time" class="field" id="reflHabitTime" />
          <div class="t-meta" style="font-size:10px;margin-top:4px;">"N habits still open" — only sent if something's unchecked</div>
        </div>
        <div style="grid-column:1/-1;display:flex;gap:12px;align-items:start;border-top:1px solid var(--line-hairline);padding-top:18px;">
          <input type="checkbox" id="reflNotifToggle" name="notif" ${s.notificationsEnabled ? "checked" : ""} style="width:18px;height:18px;cursor:pointer;margin-top:2px;" />
          <label for="reflNotifToggle" style="font-size:14px;color:var(--text-primary);cursor:pointer;flex:1;">
            Push notifications at these times
            <div class="t-meta" style="margin-top:4px;">Real phone notifications — they arrive even when the app is closed. Saving asks for permission once.</div>
          </label>
        </div>
        <div style="grid-column:1/-1;display:flex;gap:12px;align-items:start;border-top:1px solid var(--line-hairline);padding-top:18px;">
          <input type="checkbox" id="monthlyCardToggle" style="width:18px;height:18px;cursor:pointer;margin-top:2px;" />
          <label for="monthlyCardToggle" style="font-size:14px;color:var(--text-primary);cursor:pointer;flex:1;">
            Monthly Aura card
            <div class="t-meta" style="margin-top:4px;">On the 1st, get a shareable card summarising your month — what changed, what you achieved. <a href="#/wrapped" style="color:var(--aurora-1);">Preview this month →</a></div>
          </label>
        </div>
        <div style="grid-column:1/-1;display:flex;gap:10px;align-items:center;">
          <button type="submit" class="btn-primary">Save schedule</button>
          <button type="button" class="btn-ghost" data-action="push-test" style="padding:10px 16px;font-size:12px;">Send test notification</button>
        </div>
      </form>
    </div>

    <div class="tile tile-lg">
      <div class="eyebrow" style="margin-bottom:8px;">Open Reflections</div>
      ${settingsRow(
        "View 30-day calendar and history",
        `<button class="btn-ghost" data-action="settings-go-reflections" style="padding:6px 14px;font-size:12px;">Open →</button>`,
        "Past intentions, verdicts, and notes."
      )}
    </div>
  `;
}

function lockScreenSection() {
  const current = getPreference();
  const device  = getDevice();
  const style   = getStyle();
  const seg = (action, idAttr, options, activeId) => `
    <div style="display:inline-flex;gap:4px;background:var(--fill-04);padding:4px;border-radius:999px;border:1px solid var(--line-hairline);">
      ${options.map(([id, label]) => {
        const a = id === activeId;
        return `<button data-action="${action}" data-${idAttr}="${id}"
          style="padding:7px 16px;font-size:12px;font-weight:500;font-family:inherit;border:none;border-radius:999px;cursor:pointer;
                 background:${a ? "var(--fill-10)" : "transparent"};color:${a ? "var(--text-primary)" : "var(--text-secondary)"};">${label}</button>`;
      }).join("")}
    </div>`;

  return `
    <div class="tile tile-lg" style="margin-bottom:24px;">
      <div style="display:grid;grid-template-columns:minmax(0,1fr) 150px;gap:32px;align-items:start;">
        <div>
          <div class="eyebrow" style="margin-bottom:18px;">Pick your stat</div>
          <p class="t-meta" style="margin-bottom:18px;">One number, rendered at your phone's native lock-screen resolution. Set it as your wallpaper to keep the goal in view.</p>

          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:20px;">
            ${STAT_OPTIONS.map(o => {
              const active = o.id === current;
              return `<button data-action="ls-pick" data-ls-id="${o.id}"
                style="text-align:left;padding:14px 16px;border-radius:12px;border:1px solid ${active ? "var(--aurora-2)" : "var(--line-hairline)"};background:${active ? "var(--fill-06)" : "var(--bg-elev-1)"};color:var(--text-primary);cursor:pointer;transition:all 0.2s var(--ease-out);font-family:inherit;">
                <div style="font-size:14px;font-weight:500;margin-bottom:2px;">${o.label}</div>
                <div class="t-meta" style="font-size:11px;">${o.sub}</div>
              </button>`;
            }).join("")}
          </div>

          <div style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:24px;align-items:center;">
            ${seg("ls-device", "ls-device", DEVICE_OPTIONS.map(d => [d.id, `${d.label} · ${d.w}×${d.h}`]), device.id)}
            ${seg("ls-style", "ls-style", [["dark", "Dark"], ["light", "Light"]], style)}
          </div>

          <div style="display:flex;gap:8px;">
            <button class="btn-primary" data-action="ls-download">Download PNG</button>
            <button class="btn-ghost" data-action="ls-share">Share</button>
          </div>
        </div>

        <!-- Live preview (phone-shaped) -->
        <div style="display:flex;flex-direction:column;align-items:center;gap:10px;">
          <div style="width:150px;aspect-ratio:${device.w} / ${device.h};border-radius:22px;border:1px solid var(--line-soft);overflow:hidden;background:var(--bg-elev-2);position:relative;">
            <img id="lsPreviewImg" alt="Lock screen preview" style="width:100%;height:100%;object-fit:cover;display:block;opacity:0;transition:opacity 0.4s var(--ease-out);">
            <div id="lsPreviewSpin" style="position:absolute;inset:0;display:grid;place-items:center;color:var(--text-quaternary);font-size:11px;">Rendering…</div>
          </div>
          <span class="t-meta" style="font-size:10px;">Live preview</span>
        </div>
      </div>
    </div>

    <div class="tile tile-lg">
      <div class="eyebrow" style="margin-bottom:8px;">How to set it</div>
      ${settingsRow("iPhone", `<span class="t-meta">Photos → Share → Use as Wallpaper</span>`, "Save the PNG to Photos first. iOS will layer the clock above the orb automatically.")}
      ${settingsRow("Android", `<span class="t-meta">Downloads → Set as wallpaper</span>`, "Open the PNG from your downloads and choose 'Lock screen'.")}
      ${settingsRow("Keep it fresh", `<span class="t-meta">Weekly</span>`, "The number is baked into the image — re-export weekly so it stays current.")}
    </div>
  `;
}

function yearlySection() {
  const signupISO = localStorage.getItem("lifeos_signup_date") || "";
  let signupNote = "Your account anniversary is unknown — your Yearly Mirror will surface manually.";
  if (signupISO) {
    const signup = new Date(signupISO);
    const next = new Date(signup);
    next.setFullYear(next.getFullYear() + Math.max(1, Math.ceil((Date.now() - signup.getTime()) / (365 * 86400000))));
    signupNote = `Your next Yearly Mirror auto-drops <b>${next.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</b>.`;
  }
  return `
    <div class="tile tile-lg" style="margin-bottom:24px;">
      <div class="eyebrow" style="margin-bottom:18px;">Yearly Mirror</div>
      <p class="t-body" style="margin-bottom:14px;color:var(--text-primary);max-width:560px;">A retrospective of your year — the highest day, the longest streak, the mood, the spending, the lines you held. Designed to be read once, shared if you want.</p>
      <p class="t-meta" style="margin-bottom:24px;">${signupNote}</p>
      <button class="btn-primary" data-action="settings-go-yearly">View now</button>
    </div>
  `;
}

function dataSection() {
  return `
    <div class="tile tile-lg" style="margin-bottom:24px;">
      <div class="eyebrow" style="margin-bottom:8px;">Export</div>
      ${settingsRow(
        "Download your data",
        `<button class="btn-primary" data-action="settings-export" style="padding:8px 16px;font-size:13px;">Export JSON</button>`,
        "All habits, expenses, journal entries, bookmarks, intents, body stats, and aura history. One file. Yours."
      )}
    </div>

    <div class="tile tile-lg" style="margin-bottom:24px;">
      <div class="eyebrow" style="margin-bottom:8px;">Setup</div>
      ${settingsRow(
        "Run onboarding again",
        `<button class="btn-ghost" data-action="settings-onboard" style="padding:6px 14px;font-size:12px;">Run setup</button>`,
        "The four-step welcome flow. Useful if you want to update your name."
      )}
    </div>

    <div class="tile tile-lg" style="border-color:rgba(251,113,133,0.2);">
      <div class="eyebrow" style="margin-bottom:8px;color:var(--danger);">Danger zone</div>
      ${settingsRow(
        "Clear local cache",
        `<button class="btn-ghost" data-action="settings-clear-cache" style="padding:6px 14px;font-size:12px;">Clear</button>`,
        "Aura history, body stats, onboarding flag. Server data is untouched."
      )}
      ${settingsRow(
        "Reset Life OS",
        `<button class="btn-ghost" data-action="settings-reset" style="padding:6px 14px;font-size:12px;color:var(--danger);border-color:rgba(251,113,133,0.3);">Reset</button>`,
        "Restores demo data on the server. Cannot be undone."
      )}
    </div>
  `;
}
