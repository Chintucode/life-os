import { consumeIntent } from "../components/commandPalette.js";
import { showUndoToast } from "../components/undoToast.js";
import { getToken } from "../lib/auth.js";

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

function escapeHtml(s) {
  return String(s || "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
function fmtINR(n) { return "₹" + Number(n || 0).toLocaleString("en-IN"); }

const PRIORITY_DOT = {
  High:   "var(--danger)",
  Medium: "var(--aurora-2)",
  Low:    "var(--text-tertiary)",
};

export const mindlabPage = {
  id: "mindlab",
  title: "Life OS — Intent",

  render() {
    return `
      <!-- Hero -->
      <section class="fade-in-up" style="display:flex;align-items:end;justify-content:space-between;gap:24px;margin-bottom:48px;">
        <div>
          <div class="eyebrow" style="margin-bottom:14px;">Intent</div>
          <h1 class="t-display">Things you're<br><span style="color:var(--text-tertiary);">moving toward.</span></h1>
          <p class="t-body" style="margin-top:14px;max-width:520px;" id="intentSummary">—</p>
        </div>
        <button class="btn-primary" data-action="wish-add-open">+ Capture</button>
      </section>

      <!-- Tag pills -->
      <section class="fade-in-up delay-1" id="intentFilters" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:32px;">
        <span class="t-meta">Loading…</span>
      </section>

      <!-- Hero card (highest priority) -->
      <section id="intentHero" class="reveal" style="margin-bottom:32px;"></section>

      <!-- Grid -->
      <section id="intentGrid" class="reveal" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;margin-bottom:32px;"></section>

      <!-- Add modal -->
      <div id="wishModal" class="lifeos-overlay" data-open="false" aria-hidden="true">
        <div style="max-width:460px;margin:10vh auto 0;padding:0 20px;">
          <div style="background:var(--bg-elev-2);border:1px solid var(--line-soft);border-radius:var(--r-lg);overflow:hidden;animation:spot-rise 0.32s var(--ease-out);">
            <div style="padding:24px;">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:24px;">
                <div>
                  <h3 class="t-h3">Capture intent</h3>
                  <p class="t-meta" style="margin-top:4px;">Log it before you act on it.</p>
                </div>
                <button data-action="wish-add-close" style="background:none;border:none;color:var(--text-tertiary);font-size:18px;cursor:pointer;padding:4px;">✕</button>
              </div>

              <form id="wishAddForm" style="display:flex;flex-direction:column;gap:14px;">
                <div>
                  <label class="field-label">Item</label>
                  <input id="wishName" name="name" type="text" required class="field" placeholder="Sony WH-1000XM5" autocomplete="off" />
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                  <div>
                    <label class="field-label">Price (₹)</label>
                    <input id="wishPrice" name="price" type="number" min="0" step="1" required class="field" placeholder="29990" />
                  </div>
                  <div>
                    <label class="field-label">Category</label>
                    <input id="wishCat" name="cat" type="text" required class="field" placeholder="Tech, Books…" />
                  </div>
                </div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
                  <div>
                    <label class="field-label">Priority</label>
                    <select id="wishPriority" name="priority" class="field" style="appearance:none;background-image:url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%226%22><path fill=%22%23a1a1a6%22 d=%22M0 0h10L5 6z%22/></svg>');background-repeat:no-repeat;background-position:right 14px center;padding-right:34px;">
                      <option value="Low">Low — someday</option>
                      <option value="Medium" selected>Medium — would be nice</option>
                      <option value="High">High — active target</option>
                    </select>
                  </div>
                  <div>
                    <label class="field-label">Link</label>
                    <input id="wishUrl" name="url" type="url" class="field" placeholder="https://…" />
                  </div>
                </div>
                <button type="submit" class="btn-primary" style="width:100%;justify-content:center;padding:13px;margin-top:8px;">Save to intent</button>
              </form>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async afterRender() {
    const modal = document.getElementById("wishModal");
    const form  = document.getElementById("wishAddForm");

    let items = [];
    let currentCat = "All";

    async function loadData() {
      items = (await api("/wishlist")) || [];
      renderUI();
    }

    function renderUI() {
      const filtersEl = document.getElementById("intentFilters");
      const heroEl    = document.getElementById("intentHero");
      const gridEl    = document.getElementById("intentGrid");
      const summary   = document.getElementById("intentSummary");

      const cats = ["All", ...new Set(items.map(i => i.cat).filter(Boolean))];
      filtersEl.innerHTML = cats.map(c => {
        const active = c === currentCat;
        return `<button data-action="wish-filter" data-cat="${escapeHtml(c)}"
          style="padding:6px 14px;border-radius:999px;border:1px solid ${active ? "transparent" : "var(--line-hairline)"};background:${active ? "var(--text-primary)" : "transparent"};color:${active ? "var(--bg-canvas)" : "var(--text-secondary)"};font-size:12px;font-weight:500;cursor:pointer;transition:all 0.2s var(--ease-out);">
          ${escapeHtml(c)}
        </button>`;
      }).join("");

      const display = currentCat === "All" ? items : items.filter(i => i.cat === currentCat);
      const totalValue = display.reduce((s, i) => s + Number(i.price || 0), 0);
      summary.innerHTML = display.length ? `<b>${display.length}</b> intent${display.length === 1 ? "" : "s"} · <b>${fmtINR(totalValue)}</b> total potential` : `Capture something you've been thinking about.`;

      // Hero card — top priority item
      const hero = display.find(i => (i.priority || "").toLowerCase() === "high") || display[0];
      if (hero) {
        heroEl.innerHTML = `
          <div class="tile tile-lg is-magnetic" style="display:grid;grid-template-columns:1fr 1fr;gap:32px;align-items:center;padding:36px;">
            <div>
              <div class="eyebrow" style="margin-bottom:10px;">
                <span style="display:inline-block;width:6px;height:6px;border-radius:50%;background:${PRIORITY_DOT[hero.priority] || "var(--text-tertiary)"};margin-right:6px;vertical-align:middle;"></span>
                ${escapeHtml(hero.priority || "Medium")} priority · ${escapeHtml(hero.cat || "—")}
              </div>
              <h2 class="t-h1" style="margin-bottom:16px;">${escapeHtml(hero.name)}</h2>
              <div style="display:flex;align-items:baseline;gap:6px;margin-bottom:24px;">
                <span class="t-num" style="color:var(--text-tertiary);font-size:24px;">₹</span>
                <span class="t-num-xl">${Number(hero.price || 0).toLocaleString("en-IN")}</span>
              </div>
              ${hero.url ? `<a href="${escapeHtml(hero.url)}" target="_blank" rel="noopener" class="btn-primary" style="text-decoration:none;">Visit listing →</a>` : ""}
              <button data-action="wish-buy" data-wish-id="${hero.id}" class="btn-ghost" style="margin-left:8px;">Mark as bought</button>
              <button data-action="wish-delete" data-wish-id="${hero.id}" class="btn-link" style="margin-left:14px;color:var(--text-tertiary);">Remove</button>
            </div>
            <div class="orb-stage" style="height:240px;">
              <div class="orb-glow" style="width:280px;height:280px;opacity:0.4;"></div>
              <div class="orb" style="width:200px;height:200px;"></div>
            </div>
          </div>
        `;
      } else {
        heroEl.innerHTML = "";
      }

      // Grid — everything else
      const others = display.filter(i => i !== hero);
      if (!others.length && !hero) {
        gridEl.innerHTML = `<div class="tile" style="grid-column:1/-1;text-align:center;padding:48px;color:var(--text-tertiary);">Nothing yet. Capture an intent above.</div>`;
        return;
      }
      gridEl.innerHTML = others.map(i => `
        <div class="tile is-magnetic" style="display:flex;flex-direction:column;justify-content:space-between;height:200px;position:relative;">
          <div>
            <div class="eyebrow" style="margin-bottom:10px;">
              <span style="display:inline-block;width:5px;height:5px;border-radius:50%;background:${PRIORITY_DOT[i.priority] || "var(--text-tertiary)"};margin-right:5px;vertical-align:middle;"></span>
              ${escapeHtml(i.cat || "General")}
            </div>
            <div style="font-size:16px;font-weight:500;color:var(--text-primary);line-height:1.35;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(i.name)}</div>
          </div>
          <div style="display:flex;align-items:end;justify-content:space-between;gap:12px;border-top:1px solid var(--line-hairline);padding-top:14px;margin-top:14px;">
            <div>
              <div class="t-num" style="font-size:22px;">${fmtINR(i.price)}</div>
            </div>
            <div style="display:flex;gap:8px;">
              ${i.url ? `<a href="${escapeHtml(i.url)}" target="_blank" rel="noopener" class="btn-link" style="font-size:12px;">Visit ↗</a>` : ""}
              <button data-action="wish-buy" data-wish-id="${i.id}" class="btn-link" style="font-size:12px;color:var(--success);">Bought</button>
              <button data-action="wish-delete" data-wish-id="${i.id}" class="btn-link" style="font-size:12px;color:var(--text-tertiary);">Remove</button>
            </div>
          </div>
        </div>
      `).join("");
    }

    // Auto-scrape on URL paste
    const urlInput = document.getElementById("wishUrl");
    urlInput?.addEventListener("blur", async (e) => {
      const url = e.target.value.trim();
      if (!url || !url.startsWith("http")) return;
      showUndoToast("Scraping product…");
      const data = await api("/scrape", "POST", { url });
      if (data) {
        const t = document.getElementById("wishName");
        const p = document.getElementById("wishPrice");
        if (data.name && data.name !== "Preview unavailable") t.value = data.name;
        if (data.price && data.price !== "0") {
          p.value = data.price;
          showUndoToast("Auto-filled from page");
        }
      }
    });

    const openModal  = () => { modal.dataset.open = "true"; modal.setAttribute("aria-hidden", "false"); setTimeout(() => document.getElementById("wishName")?.focus(), 60); };
    const closeModal = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); modal.dataset.open = "false"; modal.setAttribute("aria-hidden", "true"); form.reset(); };

    document.querySelector(".aurora-page")?.addEventListener("click", async (e) => {
      const action = e.target.closest("[data-action]")?.getAttribute("data-action");
      if (!action) return;

      if (action === "wish-add-open")  { e.preventDefault(); openModal(); return; }
      if (action === "wish-add-close") { e.preventDefault(); closeModal(); return; }

      if (action === "wish-filter") {
        e.preventDefault();
        currentCat = e.target.closest("[data-cat]").getAttribute("data-cat");
        renderUI();
        return;
      }

      if (action === "wish-buy") {
        e.preventDefault();
        const id = e.target.closest("[data-wish-id]")?.getAttribute("data-wish-id");
        if (!id) return;
        const item = items.find(i => i.id == id);
        if (!item) return;
        if (!confirm(`Mark "${item.name}" as bought?\n\nThis will add ${fmtINR(item.price)} as a "${item.cat || "Other"}" expense and remove it from Intent.`)) return;

        // Create the expense
        const expense = {
          title:    item.name,
          amount:   Number(item.price || 0),
          category: (item.cat || "random").toLowerCase(),
          currency: "₹",
          date:     new Date().toISOString(),
        };
        await api("/expenses", "POST", expense);

        // Remove from wishlist
        items = items.filter(x => x.id != id);
        renderUI();
        await api(`/wishlist/${id}`, "DELETE");
        showUndoToast(`Bought · ${fmtINR(expense.amount)} expense added`);
        return;
      }

      if (action === "wish-delete") {
        e.preventDefault();
        const id = e.target.closest("[data-wish-id]")?.getAttribute("data-wish-id");
        if (!id) return;
        items = items.filter(i => i.id != id);
        renderUI();
        await api(`/wishlist/${id}`, "DELETE");
        showUndoToast("Removed");
        return;
      }
    });

    modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const payload = {
        name:     String(fd.get("name")).trim(),
        price:    Number(fd.get("price")),
        cat:      String(fd.get("cat")).trim(),
        priority: String(fd.get("priority")),
        url:      String(fd.get("url") || "").trim(),
        date:     new Date().toISOString().split("T")[0],
      };
      if (!payload.name || !payload.price) return;
      closeModal();
      const saved = await api("/wishlist", "POST", payload);
      if (saved && saved.id) {
        items.unshift(saved);
        renderUI();
        showUndoToast("Intent captured");
      }
    });

    if (consumeIntent()?.type === "addWishlist") openModal();
    loadData();
  },
};
