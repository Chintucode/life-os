import { navigate } from "../lib/router.js";
import { getToken } from "../lib/auth.js";
import { addHabit } from "../lib/store.js";

async function api(endpoint, method = "GET", body = null) {
  let token = getToken();
  if (!token) return null;
  try { const p = JSON.parse(token); if (p.token) token = p.token; } catch {}
  token = token.replace(/^"|"$/g, "").replace(/^Bearer\s+/i, "");
  const opts = { method, headers: { Authorization: `Bearer ${token}` } };
  if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
  try {
    const res = await fetch("/api" + endpoint, opts);
    if (!res.ok) return null;
    return method !== "DELETE" && method !== "PUT" ? await res.json() : { ok: true };
  } catch { return null; }
}

export const onboardingPage = {
  id: "onboarding",
  title: "Life OS — Welcome",

  render() {
    return `
      <main id="onboardRoot" style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;position:relative;overflow:hidden;background:var(--bg-canvas);">

        <!-- Background orb (continuous, calm) -->
        <div class="orb-glow" style="position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);width:680px;height:680px;opacity:0.45;pointer-events:none;animation:orb-pulse 6s ease-in-out infinite;"></div>

        <!-- Step indicator -->
        <div id="stepDots" style="position:absolute;top:32px;left:0;right:0;display:flex;justify-content:center;gap:8px;z-index:2;">
          ${[0,1,2,3].map(i => `<span class="step-dot" data-step-i="${i}" style="width:6px;height:6px;border-radius:50%;background:var(--fill-15);transition:all 0.3s var(--ease-out);"></span>`).join("")}
        </div>

        <!-- Skip link -->
        <button data-action="onboard-skip" style="position:absolute;top:32px;right:32px;background:none;border:none;color:var(--text-tertiary);font-size:13px;cursor:pointer;z-index:2;">Skip →</button>

        <!-- Step container -->
        <div id="stepWrap" style="width:100%;max-width:540px;text-align:center;position:relative;z-index:1;">

          <!-- STEP 0: Welcome -->
          <div class="onboard-step" data-step="0">
            <div class="orb" style="width:120px;height:120px;margin:0 auto 36px;box-shadow:0 0 80px var(--aurora-glow), inset -14px -16px 30px rgba(0,0,0,0.5);"></div>
            <h1 class="t-display" style="font-size:56px;margin-bottom:18px;">Welcome to Life&nbsp;OS.</h1>
            <p class="t-body" style="font-size:17px;max-width:440px;margin:0 auto 40px;">
              Habits, money, journal, intentions — all in one quiet place.
              Let's set you up in thirty seconds.
            </p>
            <button class="btn-primary" data-action="onboard-next" style="padding:13px 28px;font-size:14px;">Get started →</button>
          </div>

          <!-- STEP 1: Name -->
          <div class="onboard-step" data-step="1" style="display:none;">
            <div class="eyebrow" style="margin-bottom:18px;">Step 1 of 3</div>
            <h1 class="t-display" style="font-size:48px;margin-bottom:14px;">What should I call you?</h1>
            <p class="t-body" style="margin-bottom:36px;">A first name's enough.</p>
            <input id="onboardName" class="field" type="text" placeholder="Chintu" autocomplete="given-name"
              style="font-size:24px;font-weight:500;text-align:center;padding:18px;max-width:360px;margin:0 auto 28px;display:block;" />
            <div style="display:flex;gap:8px;justify-content:center;">
              <button class="btn-ghost" data-action="onboard-back">Back</button>
              <button class="btn-primary" data-action="onboard-next-name">Continue →</button>
            </div>
          </div>

          <!-- STEP 2: First habit -->
          <div class="onboard-step" data-step="2" style="display:none;">
            <div class="eyebrow" style="margin-bottom:18px;">Step 2 of 3</div>
            <h1 class="t-display" style="font-size:44px;margin-bottom:14px;">Start with one small thing.</h1>
            <p class="t-body" style="margin-bottom:36px;max-width:440px;margin-left:auto;margin-right:auto;">
              The biggest changes start with the smallest habits. What's yours?
            </p>
            <input id="onboardHabit" class="field" type="text" placeholder="Read 10 minutes" autocomplete="off"
              style="font-size:22px;font-weight:500;text-align:center;padding:18px;max-width:420px;margin:0 auto 14px;display:block;" />
            <div style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;max-width:480px;margin:0 auto 32px;">
              ${["Read 10 min","Walk 5,000 steps","No phone in bed","Drink 2L water","Sleep by 11pm","Stretch 5 min"].map(s => `
                <button data-action="onboard-suggest" data-suggest="${s}"
                  style="padding:6px 12px;border-radius:999px;border:1px solid var(--line-hairline);background:transparent;color:var(--text-secondary);font-size:12px;cursor:pointer;transition:all 0.2s var(--ease-out);">
                  ${s}
                </button>
              `).join("")}
            </div>
            <div style="display:flex;gap:8px;justify-content:center;">
              <button class="btn-ghost" data-action="onboard-back">Back</button>
              <button class="btn-primary" data-action="onboard-next-habit">Continue →</button>
            </div>
          </div>

          <!-- STEP 3: All set -->
          <div class="onboard-step" data-step="3" style="display:none;">
            <div class="orb" style="width:140px;height:140px;margin:0 auto 36px;box-shadow:0 0 100px var(--aurora-glow), inset -16px -18px 34px rgba(0,0,0,0.5);"></div>
            <h1 class="t-display" style="font-size:64px;margin-bottom:14px;">You're all set, <span id="finalName" style="color:var(--text-primary);">friend</span>.</h1>
            <p class="t-body" style="font-size:17px;max-width:480px;margin:0 auto 40px;">
              Your Life OS is ready. Today is yours.
            </p>
            <button class="btn-primary" data-action="onboard-finish" style="padding:14px 32px;font-size:15px;">
              Open my dashboard →
            </button>
          </div>

        </div>
      </main>
    `;
  },

  afterRender() {
    let step = 0;
    let name = (localStorage.getItem("lifeos_user_name") || "").trim();
    let habit = "";

    const root = document.getElementById("onboardRoot");
    const dots = document.querySelectorAll(".step-dot");

    function renderStep(n) {
      step = n;
      document.querySelectorAll(".onboard-step").forEach(el => {
        const i = Number(el.getAttribute("data-step"));
        if (i === n) {
          el.style.display = "";
          el.style.animation = "fade-in-up 0.6s var(--ease-out) both";
        } else {
          el.style.display = "none";
        }
      });
      // Step dots
      dots.forEach((d, i) => {
        const active = i <= n;
        d.style.background = active ? "var(--text-primary)" : "var(--fill-15)";
        d.style.transform  = (i === n) ? "scale(1.4)" : "scale(1)";
      });
      // Pre-populate fields
      if (n === 1) {
        const nameInput = document.getElementById("onboardName");
        if (nameInput) { nameInput.value = name; setTimeout(() => nameInput.focus(), 100); }
      }
      if (n === 2) {
        const habitInput = document.getElementById("onboardHabit");
        if (habitInput) { habitInput.value = habit; setTimeout(() => habitInput.focus(), 100); }
      }
      if (n === 3) {
        const fn = document.getElementById("finalName");
        if (fn) fn.textContent = name || "friend";
      }
    }

    async function finishOnboarding() {
      // Persist name
      if (name) localStorage.setItem("lifeos_user_name", name);
      // Persist habit (best-effort, non-blocking)
      if (habit) {
        try { await addHabit(habit, 7, "🎯"); } catch { await api("/habits", "POST", { name: habit, targetPerWeek: 7, emoji: "🎯" }); }
      }
      // Mark onboarded
      localStorage.setItem("lifeos_onboarded", "1");
      navigate("dashboard");
    }

    root.addEventListener("click", async (e) => {
      const action = e.target.closest("[data-action]")?.getAttribute("data-action");
      if (!action) return;

      if (action === "onboard-next") { e.preventDefault(); renderStep(1); return; }
      if (action === "onboard-back") { e.preventDefault(); renderStep(Math.max(0, step - 1)); return; }

      if (action === "onboard-next-name") {
        e.preventDefault();
        const v = document.getElementById("onboardName")?.value?.trim() || "";
        if (!v) {
          const inp = document.getElementById("onboardName");
          if (inp) { inp.style.borderColor = "var(--danger)"; setTimeout(() => inp.style.borderColor = "", 1500); inp.focus(); }
          return;
        }
        name = v;
        renderStep(2);
        return;
      }

      if (action === "onboard-next-habit") {
        e.preventDefault();
        habit = document.getElementById("onboardHabit")?.value?.trim() || "";
        // Allow skipping habit — they can add later
        renderStep(3);
        return;
      }

      if (action === "onboard-suggest") {
        e.preventDefault();
        const s = e.target.closest("[data-suggest]")?.getAttribute("data-suggest") || "";
        const inp = document.getElementById("onboardHabit");
        if (inp) { inp.value = s; inp.focus(); }
        return;
      }

      if (action === "onboard-finish") {
        e.preventDefault();
        await finishOnboarding();
        return;
      }

      if (action === "onboard-skip") {
        e.preventDefault();
        if (!confirm("Skip setup? You can run it again from Settings.")) return;
        localStorage.setItem("lifeos_onboarded", "1");
        navigate("dashboard");
        return;
      }
    });

    // Enter advances steps
    root.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      if (step === 1) { e.preventDefault(); root.querySelector('[data-action="onboard-next-name"]')?.click(); }
      else if (step === 2) { e.preventDefault(); root.querySelector('[data-action="onboard-next-habit"]')?.click(); }
    });

    renderStep(0);
  },
};
