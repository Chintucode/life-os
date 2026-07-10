import { consumeIntent } from "../components/commandPalette.js";
import { showUndoToast } from "../components/undoToast.js";
import { getToken } from "../lib/auth.js";
import { celebrateDebtCleared } from "../lib/celebrate.js";
import { askAmount, confirmAction } from "../components/promptModal.js";

// ── API ────────────────────────────────────────────────────────────────────
async function api(endpoint, method = "GET", body = null) {
  let token = getToken();
  if (!token) return null;
  try { const p = JSON.parse(token); if (p.token) token = p.token; } catch {}
  token = token.replace(/^"|"$/g, "").replace(/^Bearer\s+/i, "");
  const opts = { method, headers: { Authorization: `Bearer ${token}` } };
  if (body) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
  try {
    const res = await fetch("/api" + endpoint, opts);
    if (res.status === 403) { localStorage.removeItem("lifeos_token"); location.reload(); return null; }
    if (!res.ok) return null;
    return method !== "DELETE" && method !== "PUT" ? await res.json() : { ok: true };
  } catch { return null; }
}

// ── Helpers ────────────────────────────────────────────────────────────────
function escapeHtml(s) { return String(s || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;"); }
function fmtINR(n) { return "₹" + Math.round(Number(n || 0)).toLocaleString("en-IN"); }
function monthKey(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; }
function todayKey() { return new Date().toISOString().slice(0, 10); }
function tickerTo(el, target, opts = {}) {
  if (!el) return;
  const dur = opts.duration ?? 1000;
  const start = performance.now();
  const ease = (t) => 1 - Math.pow(1 - t, 4);
  function frame(now) {
    const t = Math.min(1, (now - start) / dur);
    el.textContent = Math.round(target * ease(t)).toLocaleString("en-IN");
    if (t < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

const CATEGORY_KEYWORDS = {
  food:        ["swiggy","zomato","food","eat","restaurant","lunch","dinner","breakfast","chai","coffee","pizza","burger","biryani","cafe"],
  transport:   ["uber","ola","rapido","petrol","fuel","metro","bus","auto","taxi","cab","parking"],
  housing:     ["rent","maintenance","society","electricity","gas","water","internet","wifi","broadband","bills","utilities","pg"],
  clothes:     ["clothes","shirt","jeans","shoes","kurta","dress","saree","fashion","myntra","ajio","footwear","sneakers"],
  electronics: ["phone","laptop","earphones","headphones","charger","amazon","flipkart","gadget","keyboard","mouse","monitor"],
  health:      ["medicine","pharmacy","doctor","hospital","gym","supplement","protein","vitamin","medical","apollo"],
  savings:     ["sip","mutual fund","gold","fd","fixed deposit","ppf","investment","stocks","zerodha","groww"],
  random:      [],
};

function categoryFromTitle(text) {
  const lower = String(text || "").toLowerCase();
  for (const [cat, kws] of Object.entries(CATEGORY_KEYWORDS)) {
    if (kws.some(kw => lower.includes(kw))) return cat;
  }
  return "random";
}

const CATEGORY_LABEL = {
  food: "Food", transport: "Transport", housing: "Housing", clothes: "Clothing",
  electronics: "Electronics", health: "Health", savings: "Savings", random: "Other",
};
const CATEGORY_DEFAULT_PCT = [
  { id: "housing",     label: "Housing",     pct: 25 },
  { id: "food",        label: "Food",        pct: 20 },
  { id: "transport",   label: "Transport",   pct: 10 },
  { id: "savings",     label: "Savings",     pct: 20 },
  { id: "health",      label: "Health",      pct: 8  },
  { id: "clothes",     label: "Clothing",    pct: 7  },
  { id: "electronics", label: "Electronics", pct: 5  },
  { id: "random",      label: "Other",       pct: 5  },
];

function paidOffPct(d) { return (!d.principal || d.principal === 0) ? 0 : Math.min(100, Math.round(((d.principal - d.remaining) / d.principal) * 100)); }

// ── Page ───────────────────────────────────────────────────────────────────
export const treasuryPage = {
  id: "treasury",
  title: "Life OS — Wallet",

  render() {
    return `
      <!-- Hero — month spend -->
      <section class="fade-in-up" style="margin-bottom:48px;">
        <div class="eyebrow" style="margin-bottom:14px;">Wallet · <span id="walletMonth">—</span></div>
        <div id="treasuryHeroRow" style="display:flex;align-items:end;justify-content:space-between;gap:24px;flex-wrap:wrap;">
          <div>
            <h1 style="font-size:clamp(56px,7vw,88px);font-weight:600;letter-spacing:-0.03em;line-height:1;font-variant-numeric:tabular-nums;color:var(--text-primary);">
              <span style="color:var(--text-tertiary);font-weight:500;">₹</span><span id="heroMonthSpend">0</span>
            </h1>
            <p class="t-body" style="margin-top:14px;" id="heroLine">Loading your wallet…</p>
          </div>
          <button class="btn-primary" data-action="exp-add-open">+ Add expense</button>
        </div>
      </section>

      <!-- Three glass tiles — Capital · Today · Saved -->
      <section id="treasuryStatsGrid" class="reveal" style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:56px;">
        <div class="tile tile-lg is-magnetic">
          <div class="eyebrow" style="margin-bottom:10px;">Available capital</div>
          <div style="display:flex;align-items:baseline;gap:6px;">
            <span class="t-num" style="color:var(--text-tertiary);font-size:24px;">₹</span>
            <span class="t-num" id="capitalNum" style="font-size:40px;">0</span>
          </div>
          <p class="t-meta" style="margin-top:8px;" id="capitalSub">Income minus EMIs minus today's spend.</p>
        </div>
        <div class="tile tile-lg is-magnetic">
          <div class="eyebrow" style="margin-bottom:10px;">Spent today</div>
          <div style="display:flex;align-items:baseline;gap:6px;">
            <span class="t-num" style="color:var(--text-tertiary);font-size:24px;">₹</span>
            <span class="t-num" id="todayNum" style="font-size:40px;">0</span>
          </div>
          <p class="t-meta" style="margin-top:8px;" id="todaySub">No transactions yet.</p>
        </div>
        <div class="tile tile-lg is-magnetic">
          <div class="eyebrow" style="margin-bottom:10px;">Saved this month</div>
          <div style="display:flex;align-items:baseline;gap:6px;">
            <span class="t-num" style="color:var(--text-tertiary);font-size:24px;">₹</span>
            <span class="t-num" id="savedNum" style="font-size:40px;">0</span>
          </div>
          <p class="t-meta" style="margin-top:8px;" id="savedSub">Tracked toward goals.</p>
        </div>
      </section>

      <!-- Income / Budget editor — collapsed to a summary row once configured;
           expands via "Edit" or automatically on first run -->
      <section class="reveal" style="margin-bottom:56px;">

        <!-- Collapsed summary (shown when wallet is configured) -->
        <div id="walletSummaryRow" class="tile" style="display:none;align-items:center;justify-content:space-between;gap:20px;flex-wrap:wrap;padding:18px 24px;">
          <div style="display:flex;gap:32px;flex-wrap:wrap;">
            <div><div class="eyebrow" style="font-size:10px;margin-bottom:4px;">Income</div><div class="t-num" style="font-size:18px;" id="walletSumIncome">—</div></div>
            <div><div class="eyebrow" style="font-size:10px;margin-bottom:4px;">Budget</div><div class="t-num" style="font-size:18px;" id="walletSumBudget">—</div></div>
            <div><div class="eyebrow" style="font-size:10px;margin-bottom:4px;">Savings target</div><div class="t-num" style="font-size:18px;" id="walletSumSavings">—</div></div>
          </div>
          <button class="btn-ghost" data-action="wallet-edit-open" style="padding:8px 18px;font-size:13px;">Edit</button>
        </div>

        <!-- Expanded editor (first run, or after tapping Edit) -->
        <div id="walletEditorCard" class="tile tile-lg" style="display:none;">
          <div class="eyebrow" id="walletEditorTitle" style="margin-bottom:16px;">Set up your wallet · 30 seconds</div>
          <div style="display:flex;align-items:center;justify-content:space-between;gap:24px;flex-wrap:wrap;">
            <div style="display:flex;gap:32px;align-items:center;flex-wrap:wrap;">
              <div>
                <div class="eyebrow" style="margin-bottom:6px;">Monthly income</div>
                <input type="number" id="incomeInput" class="field" style="width:150px;font-size:18px;font-weight:500;" placeholder="0" />
              </div>
              <div>
                <div class="eyebrow" style="margin-bottom:6px;">Monthly budget</div>
                <input type="number" id="budgetInput" class="field" style="width:150px;font-size:18px;font-weight:500;" placeholder="0" />
                <div class="t-meta" style="font-size:10px;margin-top:4px;">Drives the Today page's daily bar</div>
              </div>
              <div>
                <div class="eyebrow" style="margin-bottom:6px;">Savings target</div>
                <input type="number" id="savingsInput" class="field" style="width:150px;font-size:18px;font-weight:500;" placeholder="0" />
              </div>
            </div>
            <button class="btn-primary" data-action="wallet-save" style="padding:10px 18px;">Save</button>
          </div>
        </div>

      </section>

      <!-- Where it went — actual spend by category, no percentage theory -->
      <section class="reveal" style="margin-bottom:56px;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:20px;">
          <h3 class="t-h3">Where it went</h3>
          <span class="t-meta" id="whereSubtitle">this month vs last</span>
        </div>
        <div id="whereGrid" class="tile" style="padding:6px 22px;">
          <div style="padding:24px 0;text-align:center;color:var(--text-tertiary);">Loading…</div>
        </div>
      </section>

      <!-- Debts -->
      <section class="reveal" style="margin-bottom:56px;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:20px;">
          <h3 class="t-h3">Debt timeline</h3>
          <button class="btn-link" data-action="debt-add-open">+ Add debt</button>
        </div>
        <div id="debtSummary"></div>
        <div style="margin-bottom:16px;">
          <div style="display:flex;gap:8px;align-items:flex-start;">
            <textarea id="debtNLInline" class="field" rows="2" placeholder="I owe my friend Anil ₹60,000 by March. EMI ₹5,000." style="flex:1;resize:none;font-size:14px;"></textarea>
            <button class="btn-primary" data-action="debt-parse-inline" style="padding:11px 16px;white-space:nowrap;flex-shrink:0;">Parse with AI</button>
          </div>
          <span id="debtParseInlineStatus" class="t-meta" style="display:none;margin-top:6px;">Thinking…</span>
        </div>
        <div id="debtList" style="display:flex;flex-direction:column;gap:10px;"></div>
      </section>

      <!-- Credit — people who owe YOU money -->
      <section class="reveal" style="margin-bottom:56px;">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:20px;">
          <h3 class="t-h3">Credit</h3>
          <span class="t-meta" id="creditTotal">owed to you</span>
        </div>
        <div class="tile" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:14px 16px;margin-bottom:14px;">
          <input id="creditWho"  class="field" placeholder="Who owes you? (Anil, cousin…)" style="flex:2;min-width:160px;font-size:14px;" autocomplete="off">
          <input id="creditAmt"  class="field" type="number" min="1" placeholder="₹ Amount" style="flex:1;min-width:110px;font-size:14px;" inputmode="decimal">
          <input id="creditWhen" class="field" placeholder="Expected (optional)" style="flex:1;min-width:130px;font-size:14px;" autocomplete="off">
          <button class="btn-primary" data-action="credit-add" style="padding:11px 18px;flex-shrink:0;">Add</button>
        </div>
        <div id="creditList" style="display:flex;flex-direction:column;gap:10px;"></div>
      </section>

      <!-- Recent transactions -->
      <section class="reveal">
        <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:20px;">
          <h3 class="t-h3">Recent</h3>
          <span class="t-meta" id="recentCount">—</span>
        </div>
        <div id="recentList" class="tile" style="padding:0;overflow:hidden;">
          <div style="padding:24px;text-align:center;color:var(--text-tertiary);">Loading…</div>
        </div>
      </section>

      <!-- Add expense modal -->
      <div id="expModal" class="lifeos-overlay" data-open="false" aria-hidden="true">
        <div style="max-width:440px;margin:14vh auto 0;padding:0 20px;">
          <div style="background:var(--bg-elev-2);border:1px solid var(--line-soft);border-radius:var(--r-lg);overflow:hidden;animation:spot-rise 0.32s var(--ease-out);">
            <div style="padding:24px;">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:20px;">
                <h3 class="t-h3">Add expense</h3>
                <button data-action="exp-add-close" style="background:none;border:none;color:var(--text-tertiary);font-size:18px;cursor:pointer;padding:4px;">✕</button>
              </div>
              <form id="expForm" style="display:flex;flex-direction:column;gap:12px;">
                <div>
                  <label class="field-label">Title</label>
                  <input name="title" required class="field" placeholder="Swiggy lunch" autocomplete="off" />
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                  <div>
                    <label class="field-label">Amount (₹)</label>
                    <input name="amount" type="number" min="0" step="1" required class="field" placeholder="240" />
                  </div>
                  <div>
                    <label class="field-label">Category</label>
                    <select name="category" class="field" style="appearance:none;background-image:url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%226%22><path fill=%22%23a1a1a6%22 d=%22M0 0h10L5 6z%22/></svg>');background-repeat:no-repeat;background-position:right 14px center;padding-right:34px;">
                      <option value="">Auto-detect</option>
                      ${Object.keys(CATEGORY_LABEL).map(k => `<option value="${k}">${CATEGORY_LABEL[k]}</option>`).join("")}
                    </select>
                  </div>
                </div>
                <button type="submit" class="btn-primary" style="width:100%;justify-content:center;padding:13px;margin-top:8px;">Add</button>
              </form>
            </div>
          </div>
        </div>
      </div>

      <!-- Add debt modal (with AI parse) -->
      <div id="debtModal" class="lifeos-overlay" data-open="false" aria-hidden="true">
        <div style="max-width:520px;margin:12vh auto 0;padding:0 20px;">
          <div style="background:var(--bg-elev-2);border:1px solid var(--line-soft);border-radius:var(--r-lg);overflow:hidden;animation:spot-rise 0.32s var(--ease-out);">
            <div style="padding:24px;">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px;">
                <h3 class="t-h3">Add debt</h3>
                <button data-action="debt-add-close" style="background:none;border:none;color:var(--text-tertiary);font-size:18px;cursor:pointer;padding:4px;">✕</button>
              </div>
              <p class="t-meta" style="margin-bottom:20px;">Type it in natural language — Gemini parses it.</p>

              <div style="margin-bottom:14px;">
                <label class="field-label">Tell me about it</label>
                <textarea id="debtNL" class="field" rows="3" placeholder="I owe my friend Anil ₹60,000 by March. EMI ₹5,000."></textarea>
                <button class="btn-ghost" data-action="debt-parse" style="padding:6px 14px;font-size:12px;margin-top:8px;display:inline-flex;align-items:center;gap:6px;">
                  <span class="material-symbols-outlined" style="font-size:16px;">auto_fix_high</span>
                  Parse with AI
                </button>
                <span id="debtParseStatus" class="t-meta" style="margin-left:8px;display:none;">Thinking…</span>
              </div>

              <form id="debtForm" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                <div style="grid-column:1/-1;">
                  <label class="field-label">Label</label>
                  <input name="label" required class="field" placeholder="Bike loan" />
                </div>
                <div>
                  <label class="field-label">Lender</label>
                  <input name="lender" class="field" placeholder="HDFC, Anil, etc." />
                </div>
                <div>
                  <label class="field-label">Type</label>
                  <select name="type" class="field" style="appearance:none;">
                    <option value="Payable">I owe</option>
                    <option value="Receivable">They owe me</option>
                  </select>
                </div>
                <div>
                  <label class="field-label">Principal (₹)</label>
                  <input name="principal" type="number" required class="field" placeholder="60000" />
                </div>
                <div>
                  <label class="field-label">Remaining (₹)</label>
                  <input name="remaining" type="number" required class="field" placeholder="60000" />
                </div>
                <div>
                  <label class="field-label">EMI / month</label>
                  <input name="emi" type="number" class="field" placeholder="5000" />
                </div>
                <div>
                  <label class="field-label">Target date</label>
                  <input name="targetDate" type="text" class="field" placeholder="Mar 2026" />
                </div>
                <div style="grid-column:1/-1;">
                  <button type="submit" class="btn-primary" style="width:100%;justify-content:center;padding:13px;margin-top:8px;">Save debt</button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async afterRender() {
    // ── Load all data in parallel ──────────────────────────────────────
    let wallet = { income: 0, budget: 0, savings: 0, categories: [], debts: [] };
    let expenses = [];
    let walletEditing = false; // true while the user has the editor expanded

    async function loadAll() {
      const [walletRes, expRes] = await Promise.all([api("/wallet"), api("/expenses")]);
      wallet = (walletRes && typeof walletRes === "object") ? walletRes : wallet;
      if (!Array.isArray(wallet.categories) || !wallet.categories.length) wallet.categories = CATEGORY_DEFAULT_PCT;
      if (!Array.isArray(wallet.debts)) wallet.debts = [];
      expenses = expRes || [];
      renderAll();
    }

    function renderAll() {
      const ym = monthKey();
      const today = todayKey();

      // Hero
      const monthSpend = expenses
        .filter(e => String(e.date || "").startsWith(ym))
        .reduce((s, e) => s + Number(e.amount || 0), 0);
      const todaySpend = expenses
        .filter(e => String(e.date || "").startsWith(today))
        .reduce((s, e) => s + Number(e.amount || 0), 0);

      const monthName = new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
      document.getElementById("walletMonth").textContent = monthName;
      tickerTo(document.getElementById("heroMonthSpend"), monthSpend);

      const heroLine = document.getElementById("heroLine");
      const incomeNum = Number(wallet.income || 0);
      if (incomeNum > 0) {
        const pct = Math.round((monthSpend / incomeNum) * 100);
        const remaining = Math.max(0, incomeNum - monthSpend);
        heroLine.innerHTML = `<b>${pct}%</b> of monthly income spent · <b>${fmtINR(remaining)}</b> left.`;
      } else {
        heroLine.innerHTML = `Set your monthly income below to see runway.`;
      }

      // Capital / Today / Saved
      const totalDebtEmi = (wallet.debts || []).reduce((s, d) => s + Number(d.emi || 0), 0);
      const capital = Math.max(0, incomeNum - monthSpend - totalDebtEmi);
      tickerTo(document.getElementById("capitalNum"), capital);
      tickerTo(document.getElementById("todayNum"),   todaySpend);
      tickerTo(document.getElementById("savedNum"),   Number(wallet.savings || 0));

      const todaySub = document.getElementById("todaySub");
      const txCount = expenses.filter(e => String(e.date || "").startsWith(today)).length;
      todaySub.textContent = txCount === 0 ? "No transactions yet." : txCount === 1 ? "One transaction today." : `${txCount} transactions today.`;

      const capitalSub = document.getElementById("capitalSub");
      capitalSub.textContent = totalDebtEmi > 0 ? `After ${fmtINR(totalDebtEmi)} in EMIs and this month's spend.` : `Income minus this month's spend.`;

      // Income/Budget/Savings — collapsed summary once configured, else setup card
      document.getElementById("incomeInput").value   = wallet.income   || "";
      document.getElementById("budgetInput").value   = wallet.budget   || "";
      document.getElementById("savingsInput").value  = wallet.savings  || "";
      const configured = Number(wallet.income||0) > 0 || Number(wallet.budget||0) > 0 || Number(wallet.savings||0) > 0;
      const summaryRow = document.getElementById("walletSummaryRow");
      const editorCard = document.getElementById("walletEditorCard");
      const editorTtl  = document.getElementById("walletEditorTitle");
      if (summaryRow && editorCard) {
        const showEditor = walletEditing || !configured;
        editorCard.style.display = showEditor ? "block" : "none";
        summaryRow.style.display = showEditor ? "none" : "flex";
        if (editorTtl) editorTtl.textContent = configured ? "Edit wallet" : "Set up your wallet · 30 seconds";
        if (!showEditor) {
          const se = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v > 0 ? fmtINR(v) : "—"; };
          se("walletSumIncome",  Number(wallet.income  || 0));
          se("walletSumBudget",  Number(wallet.budget  || 0));
          se("walletSumSavings", Number(wallet.savings || 0));
        }
      }

      // Where it went
      renderWhereItWent(expenses, ym);

      // Debts (what you owe) + Credit (what's owed to you)
      renderDebts(wallet);
      renderCredit(wallet);

      // Recent
      renderRecent(expenses);
    }

    // "Where it went" — actual ₹ per category this month, biggest first, with a
    // vs-last-month delta. No percentages to configure; it just tells the truth.
    function renderWhereItWent(expenses, ym) {
      const grid = document.getElementById("whereGrid");
      const prevDate = new Date(); prevDate.setDate(1); prevDate.setMonth(prevDate.getMonth() - 1);
      const prevYm = monthKey(prevDate);

      const sumBy = (prefix) => {
        const m = {};
        expenses.filter(e => String(e.date || "").startsWith(prefix))
          .forEach(e => { const c = e.category || "random"; m[c] = (m[c] || 0) + Number(e.amount || 0); });
        return m;
      };
      const cur  = sumBy(ym);
      const last = sumBy(prevYm);

      const ids = Object.keys(cur).sort((a, b) => (cur[b] || 0) - (cur[a] || 0));
      if (!ids.length) {
        grid.innerHTML = `<div style="padding:24px 0;text-align:center;color:var(--text-tertiary);">Nothing spent yet this month. A quiet wallet.</div>`;
        return;
      }
      const maxSpent = Math.max(...ids.map(i => cur[i]), 1);
      const total = ids.reduce((s, i) => s + cur[i], 0);

      grid.innerHTML = ids.map((id, idx) => {
        const spent = cur[id];
        const prev  = last[id] || 0;
        const delta = prev > 0 ? Math.round(((spent - prev) / prev) * 100) : null;
        const deltaHtml = delta === null
          ? `<span class="t-meta" style="font-size:11px;">${prev === 0 && Object.keys(last).length ? "new" : "—"}</span>`
          : delta === 0
            ? `<span class="t-meta" style="font-size:11px;">±0%</span>`
            : delta > 0
              ? `<span style="font-size:11px;color:var(--danger);">▴ ${delta}%</span>`
              : `<span style="font-size:11px;color:var(--success);">▾ ${Math.abs(delta)}%</span>`;
        return `
          <div style="display:flex;align-items:center;gap:16px;padding:15px 0;${idx < ids.length - 1 ? "border-bottom:1px solid var(--line-hairline);" : ""}">
            <span style="width:96px;flex-shrink:0;font-size:14px;font-weight:500;color:var(--text-primary);">${escapeHtml(CATEGORY_LABEL[id] || id)}</span>
            <div class="bar-track" style="flex:1;">
              <span class="bar-fill bar-fill-aurora" style="width:${Math.max(3, Math.round((spent / maxSpent) * 100))}%;"></span>
            </div>
            <span class="t-num" style="width:88px;text-align:right;flex-shrink:0;font-size:15px;">${fmtINR(spent)}</span>
            <span style="width:56px;text-align:right;flex-shrink:0;">${deltaHtml}</span>
          </div>`;
      }).join("") + `
        <div style="display:flex;justify-content:space-between;padding:14px 0 10px;border-top:1px solid var(--line-soft);margin-top:2px;">
          <span class="t-meta">Total</span>
          <span class="t-num" style="font-size:15px;">${fmtINR(total)}</span>
        </div>`;
    }

    // Months until a debt clears at its EMI pace → "free by Mar 2027"
    function debtFreeBy(d) {
      const rem = Number(d.remaining || 0), emi = Number(d.emi || 0);
      if (rem <= 0 || emi <= 0) return null;
      const months = Math.ceil(rem / emi);
      const dt = new Date(); dt.setMonth(dt.getMonth() + months);
      return dt.toLocaleDateString("en-US", { month: "short", year: "numeric" });
    }

    function renderDebts(wallet) {
      const list = document.getElementById("debtList");
      const summary = document.getElementById("debtSummary");
      // This section is payables only — receivables live in the Credit section.
      const debts = (wallet.debts || []).filter(d => d.type !== "Receivable");
      if (!debts.length) {
        if (summary) summary.innerHTML = "";
        list.innerHTML = `<div class="tile" style="text-align:center;color:var(--text-tertiary);">No debts tracked. A clean ledger.</div>`;
        return;
      }

      // Summary strip — the whole picture at a glance
      const payable    = debts;
      const owedTotal  = payable.reduce((s, d) => s + Number(d.remaining || 0), 0);
      const emiLoad    = payable.reduce((s, d) => s + Number(d.emi || 0), 0);
      // Debt-free date = the slowest active payable's payoff month. Only shown
      // when every active payable has an EMI (otherwise the date is unknowable).
      const active = payable.filter(d => Number(d.remaining || 0) > 0);
      let lastFree = null;
      if (payable.length && !active.length) lastFree = "Cleared ✓";
      else if (active.length && active.every(d => Number(d.emi || 0) > 0)) {
        const slowest = active.reduce((a, b) =>
          Math.ceil(Number(a.remaining) / Number(a.emi)) >= Math.ceil(Number(b.remaining) / Number(b.emi)) ? a : b);
        lastFree = debtFreeBy(slowest);
      }
      if (summary) summary.innerHTML = `
        <div class="tile" style="display:flex;gap:36px;flex-wrap:wrap;padding:18px 24px;margin-bottom:14px;">
          <div><div class="eyebrow" style="font-size:10px;margin-bottom:4px;">You owe</div><div class="t-num" style="font-size:20px;">${fmtINR(owedTotal)}</div></div>
          ${emiLoad > 0 ? `<div><div class="eyebrow" style="font-size:10px;margin-bottom:4px;">EMI load</div><div class="t-num" style="font-size:20px;">${fmtINR(emiLoad)}<span class="t-meta" style="font-size:11px;">/mo</span></div></div>` : ""}
          ${lastFree ? `<div><div class="eyebrow" style="font-size:10px;margin-bottom:4px;">Debt-free by</div><div class="t-num" style="font-size:20px;color:var(--aurora-1);">${lastFree}</div></div>` : ""}
        </div>`;

      list.innerHTML = debts.map(d => {
        const pct = paidOffPct(d);
        const isReceivable = d.type === "Receivable";
        const cleared = Number(d.remaining || 0) <= 0;
        const freeBy = debtFreeBy(d);
        return `
          <div class="tile is-magnetic" style="padding:24px;${cleared ? "opacity:0.65;" : ""}">
            <div style="display:flex;align-items:start;justify-content:space-between;gap:16px;margin-bottom:14px;">
              <div>
                <div class="eyebrow" style="margin-bottom:8px;">${isReceivable ? "Receivable" : "Payable"}${d.lender ? " · " + escapeHtml(d.lender) : ""}</div>
                <div style="font-size:18px;font-weight:500;color:var(--text-primary);">${escapeHtml(d.label || "Untitled")}${cleared ? ` <span style="color:var(--success);font-size:13px;">· Cleared ✓</span>` : ""}</div>
              </div>
              <div style="text-align:right;">
                <div class="t-num" style="font-size:28px;color:${isReceivable ? "var(--success)" : "var(--text-primary)"};">${fmtINR(d.remaining)}</div>
                <div class="t-meta" style="margin-top:2px;">remaining</div>
              </div>
            </div>
            ${d.principal ? `
              <div class="bar-track bar-track-lg" style="margin-bottom:8px;">
                <span class="bar-fill bar-fill-aurora" style="width:${pct}%;"></span>
              </div>
              <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-tertiary);">
                <span>${pct}% cleared</span>
                <span>${d.emi ? "EMI " + fmtINR(d.emi) + "/mo" : ""}${freeBy ? ` · free by ${freeBy}` : d.targetDate ? ` · target ${escapeHtml(d.targetDate)}` : ""}</span>
              </div>
            ` : ""}
            <div style="margin-top:14px;display:flex;gap:10px;align-items:center;">
              ${!isReceivable && !cleared ? `
                <button class="btn-ghost" style="font-size:12px;padding:7px 16px;" data-action="debt-pay" data-id="${d.id}">
                  Log payment${d.emi ? ` · ${fmtINR(d.emi)}` : ""}
                </button>` : ""}
              ${isReceivable && !cleared ? `
                <button class="btn-ghost" style="font-size:12px;padding:7px 16px;" data-action="debt-pay" data-id="${d.id}">
                  Log received
                </button>` : ""}
              <button class="btn-link" style="font-size:12px;color:var(--text-tertiary);" data-action="debt-delete" data-id="${d.id}">Remove</button>
            </div>
          </div>
        `;
      }).join("");
    }

    // Credit — receivables as a simple people-ledger: who, how much, by when.
    function renderCredit(wallet) {
      const list = document.getElementById("creditList");
      const totalEl = document.getElementById("creditTotal");
      const credits = (wallet.debts || []).filter(d => d.type === "Receivable");

      const open = credits.filter(c => Number(c.remaining || 0) > 0);
      const total = open.reduce((s, c) => s + Number(c.remaining || 0), 0);
      if (totalEl) totalEl.innerHTML = open.length
        ? `<b style="color:var(--success);">${fmtINR(total)}</b> owed to you · ${open.length} ${open.length === 1 ? "person" : "people"}`
        : "owed to you";

      if (!credits.length) {
        list.innerHTML = `<div class="tile" style="text-align:center;color:var(--text-tertiary);">No one owes you right now. Add a person above when you lend.</div>`;
        return;
      }

      list.innerHTML = credits.map(c => {
        const settled = Number(c.remaining || 0) <= 0;
        const partial = !settled && Number(c.principal || 0) > Number(c.remaining || 0);
        return `
          <div class="tile is-magnetic" style="display:flex;align-items:center;gap:16px;padding:18px 22px;${settled ? "opacity:0.6;" : ""}">
            <div style="width:38px;height:38px;border-radius:50%;flex-shrink:0;display:grid;place-items:center;
                        background:${settled ? "var(--fill-06)" : "rgba(52,211,153,0.12)"};
                        color:${settled ? "var(--text-tertiary)" : "var(--success)"};font-weight:600;font-size:15px;">
              ${escapeHtml((c.lender || c.label || "?").trim().charAt(0).toUpperCase())}
            </div>
            <div style="flex:1;min-width:0;">
              <div style="font-size:15px;font-weight:600;color:var(--text-primary);">
                ${escapeHtml(c.lender || c.label || "Someone")}${settled ? ` <span style="color:var(--success);font-size:12px;">· Settled ✓</span>` : ""}
              </div>
              <div class="t-meta" style="margin-top:2px;">
                ${c.label && c.lender ? escapeHtml(c.label) + " · " : ""}${c.targetDate ? `expected ${escapeHtml(c.targetDate)}` : partial ? `of ${fmtINR(c.principal)} lent` : "no date set"}
              </div>
            </div>
            <div class="t-num" style="font-size:20px;flex-shrink:0;color:${settled ? "var(--text-tertiary)" : "var(--success)"};">${fmtINR(c.remaining)}</div>
            <div style="display:flex;gap:8px;flex-shrink:0;align-items:center;">
              ${!settled ? `
                <button class="btn-ghost" style="font-size:12px;padding:7px 14px;" data-action="credit-received" data-id="${c.id}">Received</button>
                <button class="btn-ghost" style="font-size:12px;padding:7px 14px;color:var(--success);border-color:rgba(52,211,153,0.3);" data-action="credit-settle" data-id="${c.id}">Settle ✓</button>
              ` : ""}
              <button class="btn-link" style="font-size:11px;color:var(--text-tertiary);" data-action="debt-delete" data-id="${c.id}">Remove</button>
            </div>
          </div>`;
      }).join("");
    }

    function renderRecent(expenses) {
      const list = document.getElementById("recentList");
      const recentCount = document.getElementById("recentCount");
      const sorted = [...expenses].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 12);
      recentCount.textContent = `${expenses.length} this month`;
      if (!sorted.length) {
        list.innerHTML = `<div style="padding:32px;text-align:center;color:var(--text-tertiary);">No expenses yet.</div>`;
        return;
      }
      list.innerHTML = sorted.map(e => {
        const cat = CATEGORY_LABEL[e.category || "random"] || "Other";
        const dateStr = new Date(e.date).toLocaleDateString("en-US", { month: "short", day: "numeric" });
        return `
          <div style="display:flex;align-items:center;gap:14px;padding:16px 22px;border-bottom:1px solid var(--line-hairline);">
            <div style="flex:1;min-width:0;">
              <div style="font-size:14px;font-weight:500;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(e.title || "Expense")}</div>
              <div class="t-meta" style="margin-top:2px;">${dateStr} · ${cat}</div>
            </div>
            <div class="t-num" style="font-size:16px;flex-shrink:0;">${fmtINR(e.amount)}</div>
            <button data-action="exp-delete" data-id="${e.id}" class="btn-link" style="font-size:11px;color:var(--text-tertiary);flex-shrink:0;">Delete</button>
          </div>
        `;
      }).join("");
    }

    // ── Modals ─────────────────────────────────────────────────────────
    const expModal  = document.getElementById("expModal");
    const debtModal = document.getElementById("debtModal");
    const expForm   = document.getElementById("expForm");
    const debtForm  = document.getElementById("debtForm");

    const openExp  = () => { expModal.dataset.open = "true"; expModal.setAttribute("aria-hidden", "false"); setTimeout(() => expForm.elements.title?.focus(), 60); };
    const closeExp = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); expModal.dataset.open = "false"; expModal.setAttribute("aria-hidden", "true"); expForm.reset(); };
    const openDebt = () => { debtModal.dataset.open = "true"; debtModal.setAttribute("aria-hidden", "false"); setTimeout(() => document.getElementById("debtNL")?.focus(), 60); };
    const closeDebt= () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); debtModal.dataset.open = "false"; debtModal.setAttribute("aria-hidden", "true"); debtForm.reset(); document.getElementById("debtNL").value = ""; };

    expModal.addEventListener("click", (e)  => { if (e.target === expModal)  closeExp(); });
    debtModal.addEventListener("click", (e) => { if (e.target === debtModal) closeDebt(); });

    // ── Click delegation ───────────────────────────────────────────────
    document.querySelector(".aurora-page")?.addEventListener("click", async (e) => {
      const action = e.target.closest("[data-action]")?.getAttribute("data-action");
      if (!action) return;

      if (action === "exp-add-open")   { e.preventDefault(); openExp();  return; }
      if (action === "exp-add-close")  { e.preventDefault(); closeExp(); return; }
      if (action === "debt-add-open")  { e.preventDefault(); openDebt(); return; }
      if (action === "debt-add-close") { e.preventDefault(); closeDebt();return; }

      if (action === "wallet-edit-open") {
        e.preventDefault();
        walletEditing = true;
        renderAll();
        document.getElementById("incomeInput")?.focus();
        return;
      }

      if (action === "wallet-save") {
        e.preventDefault();
        const income  = Number(document.getElementById("incomeInput").value || 0);
        const budget  = Number(document.getElementById("budgetInput").value || 0);
        const savings = Number(document.getElementById("savingsInput").value || 0);
        wallet = { ...wallet, income, budget, savings };
        await api("/wallet", "POST", wallet);
        walletEditing = false; // re-collapse to the summary row
        showUndoToast("Wallet saved");
        renderAll();
        return;
      }

      if (action === "credit-add") {
        e.preventDefault();
        const who  = document.getElementById("creditWho")?.value.trim();
        const amt  = Number(document.getElementById("creditAmt")?.value || 0);
        const when = document.getElementById("creditWhen")?.value.trim();
        if (!who || !amt || amt <= 0) { showUndoToast("Enter a name and amount"); return; }
        wallet.debts = [...(wallet.debts || []), {
          id: "d_" + Date.now(),
          label: "Lent",
          lender: who,
          type: "Receivable",
          principal: amt,
          remaining: amt,
          emi: 0,
          targetDate: when || "",
        }];
        await api("/wallet", "POST", wallet);
        document.getElementById("creditWho").value = "";
        document.getElementById("creditAmt").value = "";
        document.getElementById("creditWhen").value = "";
        renderAll();
        showUndoToast(`${who} owes you ${fmtINR(amt)}`);
        return;
      }

      if (action === "credit-received") {
        e.preventDefault();
        const id = e.target.closest("[data-id]")?.getAttribute("data-id");
        const c = (wallet.debts || []).find(x => String(x.id) === String(id));
        if (!c) return;
        const amt = await askAmount({
          title: "Log received",
          message: `How much did ${c.lender || "they"} give back?`,
          value: Math.round(Number(c.remaining || 0)),
          confirmLabel: "Log",
        });
        if (!amt) return;
        c.remaining = Math.max(0, Number(c.remaining || 0) - amt);
        await api("/wallet", "POST", wallet);
        renderAll();
        if (c.remaining <= 0) { showUndoToast(`${c.lender || "Credit"} settled 🎉`); celebrateDebtCleared(c); }
        else showUndoToast(`${fmtINR(amt)} received · ${fmtINR(c.remaining)} pending`);
        return;
      }

      if (action === "credit-settle") {
        e.preventDefault();
        const id = e.target.closest("[data-id]")?.getAttribute("data-id");
        const c = (wallet.debts || []).find(x => String(x.id) === String(id));
        if (!c) return;
        const ok = await confirmAction({
          title: "Settle in full?",
          message: `Mark ${fmtINR(c.remaining)} from ${c.lender || "them"} as fully received?`,
          confirmLabel: "Settle",
        });
        if (!ok) return;
        c.remaining = 0;
        await api("/wallet", "POST", wallet);
        renderAll();
        celebrateDebtCleared(c);
        return;
      }

      if (action === "debt-pay") {
        e.preventDefault();
        const id = e.target.closest("[data-id]")?.getAttribute("data-id");
        const d = (wallet.debts || []).find(x => String(x.id) === String(id));
        if (!d) return;
        let amt = Number(d.emi || 0);
        if (!amt) {
          amt = await askAmount({
            title: d.type === "Receivable" ? "Log received" : "Log payment",
            message: `How much was ${d.type === "Receivable" ? "received" : "paid"} toward ${d.label || "this"}?`,
            confirmLabel: "Log",
          });
          if (!amt) return;
        }
        d.remaining = Math.max(0, Number(d.remaining || 0) - amt);
        await api("/wallet", "POST", wallet);
        renderAll();
        if (d.remaining <= 0) { showUndoToast(`${d.label || "Debt"} cleared 🎉`); celebrateDebtCleared(d); }
        else showUndoToast(`${fmtINR(amt)} logged · ${fmtINR(d.remaining)} left`);
        return;
      }

      if (action === "exp-delete") {
        e.preventDefault();
        const id = e.target.closest("[data-id]")?.getAttribute("data-id");
        if (!id) return;
        if (!await confirmAction({ title: "Delete this expense?", confirmLabel: "Delete", danger: true })) return;
        await api(`/expenses/${id}`, "DELETE");
        expenses = expenses.filter(x => x.id != id);
        renderAll();
        showUndoToast("Expense removed");
        return;
      }

      if (action === "debt-delete") {
        e.preventDefault();
        const id = e.target.closest("[data-id]")?.getAttribute("data-id");
        if (!id) return;
        if (!await confirmAction({ title: "Delete this debt?", confirmLabel: "Delete", danger: true })) return;
        wallet.debts = (wallet.debts || []).filter(d => d.id !== id);
        await api("/wallet", "POST", wallet);
        renderAll();
        showUndoToast("Debt removed");
        return;
      }

      if (action === "debt-parse-inline") {
        e.preventDefault();
        const text = document.getElementById("debtNLInline")?.value.trim();
        if (!text) return;
        const status = document.getElementById("debtParseInlineStatus");
        if (status) status.style.display = "inline";
        const res = await api("/ai/parse-debt", "POST", { text });
        if (status) status.style.display = "none";
        if (res) {
          openDebt();
          setTimeout(() => {
            document.getElementById("debtNL").value = text;
            for (const [k, v] of Object.entries(res)) {
              const f = debtForm.elements[k];
              if (f && v != null) f.value = v;
            }
          }, 80);
          showUndoToast("Parsed — review and save");
        } else {
          showUndoToast("Parse failed — try again");
        }
        return;
      }

      if (action === "debt-parse") {
        e.preventDefault();
        const text = document.getElementById("debtNL").value.trim();
        if (!text) return;
        const status = document.getElementById("debtParseStatus");
        status.style.display = "inline";
        const res = await api("/ai/parse-debt", "POST", { text });
        status.style.display = "none";
        if (res) {
          for (const [k, v] of Object.entries(res)) {
            const f = debtForm.elements[k];
            if (f && v != null) f.value = v;
          }
          showUndoToast("Parsed");
        }
        return;
      }
    });

    expForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(expForm);
      const title = String(fd.get("title")).trim();
      const amount = Number(fd.get("amount"));
      const category = String(fd.get("category") || "").trim() || categoryFromTitle(title);
      if (!title || !amount) return;
      const payload = { title, amount, category, currency: "₹", date: new Date().toISOString() };
      const saved = await api("/expenses", "POST", payload);
      closeExp();
      if (saved) {
        expenses.unshift(saved);
        renderAll();
        showUndoToast(`${fmtINR(amount)} · ${CATEGORY_LABEL[category] || category}`);
      }
    });

    debtForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(debtForm);
      const debt = {
        id: "d_" + Date.now(),
        label:      String(fd.get("label")).trim(),
        lender:     String(fd.get("lender") || "").trim(),
        type:       String(fd.get("type") || "Payable"),
        principal:  Number(fd.get("principal") || 0),
        remaining:  Number(fd.get("remaining") || 0),
        emi:        Number(fd.get("emi") || 0),
        targetDate: String(fd.get("targetDate") || "").trim(),
      };
      if (!debt.label || !debt.principal) return;
      wallet.debts = [...(wallet.debts || []), debt];
      await api("/wallet", "POST", wallet);
      closeDebt();
      renderAll();
      showUndoToast("Debt added");
    });

    if (consumeIntent()?.type === "addExpense") openExp();
    loadAll();
  },
};
