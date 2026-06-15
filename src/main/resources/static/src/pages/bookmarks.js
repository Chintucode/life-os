import { consumeIntent } from "../components/commandPalette.js";
import { navigate } from "../lib/router.js";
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
function getDomain(u) { try { return new URL(u).hostname.replace("www.", ""); } catch { return ""; } }

export const bookmarksPage = {
  id: "bookmarks",
  title: "Life OS — Library",

  render(route) {
    return `
      <!-- Hero -->
      <section class="fade-in-up" style="display:flex;align-items:end;justify-content:space-between;gap:24px;margin-bottom:48px;">
        <div>
          <div class="eyebrow" style="margin-bottom:14px;">Library</div>
          <h1 class="t-display">${(route?.params?.get("tag") && route.params.get("tag") !== "All") ? escapeHtml(route.params.get("tag")) : "Saved."}</h1>
          <p class="t-body" style="margin-top:14px;max-width:520px;" id="libCount">—</p>
        </div>
        <button class="btn-primary" data-action="bm-add-open">+ Save link</button>
      </section>

      <!-- Search -->
      <section class="fade-in-up delay-1" style="margin-bottom:24px;">
        <div style="display:flex;align-items:center;gap:12px;background:var(--bg-elev-1);border:1px solid var(--line-hairline);border-radius:var(--r-md);padding:14px 18px;">
          <span class="material-symbols-outlined" style="font-size:18px;color:var(--text-tertiary);">search</span>
          <input id="bmSearch" placeholder="Search by title or domain…" style="flex:1;background:transparent;border:none;outline:none;font-size:15px;color:var(--text-primary);font-family:inherit;" />
          <span class="t-meta" id="bmSearchHint" style="display:none;">Press Esc to clear</span>
        </div>
      </section>

      <!-- Tag pills -->
      <section class="fade-in-up delay-2" id="bmFilters" style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:32px;">
        <span class="t-meta">Loading tags…</span>
      </section>

      <!-- Grid -->
      <section id="bmGrid" class="reveal" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px;">
        <div class="tile" style="grid-column:1/-1;text-align:center;color:var(--text-tertiary);">Loading library…</div>
      </section>

      <!-- Add modal -->
      <div id="bmModal" class="lifeos-overlay" data-open="false" aria-hidden="true">
        <div style="max-width:440px;margin:14vh auto 0;padding:0 20px;">
          <div style="background:var(--bg-elev-2);border:1px solid var(--line-soft);border-radius:var(--r-lg);overflow:hidden;animation:spot-rise 0.32s var(--ease-out);">
            <div id="scrapeLoader" style="height:2px;background:var(--aurora-2);width:100%;transform:translateX(-100%);transition:transform 0.5s var(--ease-out);"></div>

            <div style="padding:24px;">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:24px;">
                <div>
                  <h3 class="t-h3">Save link</h3>
                  <p class="t-meta" style="margin-top:4px;">Paste a URL — AI fills the rest.</p>
                </div>
                <button data-action="bm-add-close" style="background:none;border:none;color:var(--text-tertiary);font-size:18px;cursor:pointer;padding:4px;">✕</button>
              </div>

              <form id="bmAddForm" style="display:flex;flex-direction:column;gap:14px;">
                <div>
                  <label class="field-label">URL</label>
                  <input id="bmUrl" name="url" type="url" required class="field" placeholder="https://…" autocomplete="off" />
                </div>
                <div>
                  <label class="field-label">Title</label>
                  <input id="bmTitle" name="title" type="text" required class="field" placeholder="Bookmark name" />
                </div>
                <div>
                  <label class="field-label">Tag</label>
                  <input id="bmTag" name="tag" type="text" class="field" placeholder="Design, Tech, Read later…" />
                </div>
                <button type="submit" class="btn-primary" style="width:100%;justify-content:center;padding:13px;margin-top:8px;">Save to library</button>
              </form>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  async afterRender(route) {
    const modal = document.getElementById("bmModal");
    const form  = document.getElementById("bmAddForm");
    const searchInput = document.getElementById("bmSearch");

    let items = [];
    let currentTag = route?.params?.get("tag") || "All";
    let currentQuery = (route?.params?.get("q") || "").trim();
    if (searchInput) searchInput.value = currentQuery;

    async function loadData() {
      const res = await api("/bookmarks");
      items = res || [];
      renderUI();
    }

    function renderUI() {
      const filtersEl = document.getElementById("bmFilters");
      const gridEl    = document.getElementById("bmGrid");
      const countEl   = document.getElementById("libCount");

      // Tags
      const tags = ["All", ...new Set(items.map(i => i.tag).filter(Boolean))];
      filtersEl.innerHTML = tags.map(t => {
        const active = t === currentTag;
        return `<button data-action="bm-filter" data-tag="${escapeHtml(t)}"
          style="padding:6px 14px;border-radius:999px;border:1px solid ${active ? "transparent" : "var(--line-hairline)"};background:${active ? "var(--text-primary)" : "transparent"};color:${active ? "var(--bg-canvas)" : "var(--text-secondary)"};font-size:12px;font-weight:500;cursor:pointer;transition:all 0.2s var(--ease-out);">
          ${escapeHtml(t)}
        </button>`;
      }).join("");

      // Filter
      let display = currentTag === "All" ? items : items.filter(b => b.tag === currentTag);
      if (currentQuery) {
        const q = currentQuery.toLowerCase();
        display = display.filter(b =>
          (b.title || "").toLowerCase().includes(q) ||
          (b.url   || "").toLowerCase().includes(q) ||
          (b.tag   || "").toLowerCase().includes(q)
        );
      }

      countEl.textContent = `${display.length} saved · ${items.length} total`;

      if (!display.length) {
        gridEl.innerHTML = `<div class="tile" style="grid-column:1/-1;text-align:center;padding:48px;color:var(--text-tertiary);">No links here yet. Save your first.</div>`;
        return;
      }

      gridEl.innerHTML = display.map(b => {
        const domain = getDomain(b.url);
        const icon = domain ? `https://www.google.com/s2/favicons?domain=${domain}&sz=64` : "";
        return `
          <a href="${escapeHtml(b.url)}" target="_blank" rel="noopener"
            class="tile is-magnetic"
            style="display:flex;flex-direction:column;justify-content:space-between;text-decoration:none;color:inherit;cursor:pointer;height:170px;">
            <div style="display:flex;align-items:start;justify-content:space-between;gap:12px;margin-bottom:14px;">
              <div style="width:32px;height:32px;border-radius:8px;background:var(--bg-elev-2);display:flex;align-items:center;justify-content:center;flex-shrink:0;overflow:hidden;border:1px solid var(--line-hairline);">
                ${icon ? `<img src="${icon}" style="width:18px;height:18px;object-fit:contain;" alt="" />` : `<span class="material-symbols-outlined" style="font-size:16px;color:var(--text-tertiary);">link</span>`}
              </div>
              <button data-action="bm-delete" data-bm-id="${b.id}" class="bm-del" style="background:none;border:none;color:var(--text-tertiary);font-size:18px;cursor:pointer;opacity:0;transition:opacity 0.2s;padding:4px;">×</button>
            </div>
            <div style="flex:1;">
              <div style="font-size:15px;font-weight:500;color:var(--text-primary);line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin-bottom:4px;">${escapeHtml(b.title)}</div>
              <div class="t-meta" style="font-size:12px;">${escapeHtml(domain || b.url)}</div>
            </div>
            <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line-hairline);">
              <span style="display:inline-block;padding:3px 8px;background:var(--fill-04);border-radius:6px;font-size:10px;letter-spacing:0.06em;color:var(--text-secondary);">${escapeHtml(b.tag || "General")}</span>
            </div>
          </a>
        `;
      }).join("");

      gridEl.querySelectorAll("a.tile").forEach(card => {
        card.addEventListener("mouseenter", () => card.querySelector(".bm-del").style.opacity = "1");
        card.addEventListener("mouseleave", () => card.querySelector(".bm-del").style.opacity = "0");
      });
    }

    // ── Auto-fill scraper ────────────────────────────────────────────────
    const urlInput = document.getElementById("bmUrl");
    urlInput?.addEventListener("blur", async (e) => {
      const url = e.target.value.trim();
      const titleInput = document.getElementById("bmTitle");
      if (url && url.startsWith("http") && !titleInput.value) {
        const loader = document.getElementById("scrapeLoader");
        if (loader) { loader.style.transform = "translateX(0)"; }
        const data = await api("/scrape", "POST", { url });
        if (data?.name && data.name !== "Preview unavailable") {
          titleInput.value = data.name;
          showUndoToast("Title auto-filled");
        }
        if (loader) { setTimeout(() => loader.style.transform = "translateX(-100%)", 400); }
      }
    });

    // ── Modal control ─────────────────────────────────────────────────────
    const openModal  = () => { modal.dataset.open = "true"; modal.setAttribute("aria-hidden", "false"); setTimeout(() => document.getElementById("bmUrl")?.focus(), 60); };
    const closeModal = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); modal.dataset.open = "false"; modal.setAttribute("aria-hidden", "true"); form.reset(); };

    // ── Click delegation ─────────────────────────────────────────────────
    document.querySelector(".aurora-page")?.addEventListener("click", async (e) => {
      const action = e.target.closest("[data-action]")?.getAttribute("data-action");
      if (!action) return;

      if (action === "bm-add-open")  { e.preventDefault(); openModal(); return; }
      if (action === "bm-add-close") { e.preventDefault(); closeModal(); return; }

      if (action === "bm-filter") {
        e.preventDefault();
        currentTag = e.target.closest("[data-tag]").getAttribute("data-tag");
        const params = new URLSearchParams(route?.params || "");
        params.set("tag", currentTag);
        navigate("bookmarks", params);
        return;
      }

      if (action === "bm-delete") {
        e.preventDefault();
        e.stopPropagation();
        const id = e.target.closest("[data-bm-id]")?.getAttribute("data-bm-id");
        if (!id || !confirm("Delete this bookmark?")) return;
        await api(`/bookmarks/${id}`, "DELETE");
        items = items.filter(i => String(i.id) !== String(id));
        renderUI();
        showUndoToast("Bookmark removed");
        return;
      }
    });

    searchInput?.addEventListener("input", (e) => {
      currentQuery = e.target.value.trim();
      const params = new URLSearchParams(route?.params || "");
      if (currentQuery) params.set("q", currentQuery); else params.delete("q");
      navigate("bookmarks", params, true);
      renderUI();
    });

    modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const payload = {
        title: String(fd.get("title")).trim(),
        url:   String(fd.get("url")).trim(),
        tag:   String(fd.get("tag")).trim() || "General",
        date:  new Date().toISOString(),
      };
      if (!payload.title || !payload.url) return;
      const saved = await api("/bookmarks", "POST", payload);
      closeModal();
      if (saved) {
        items.unshift(saved);
        renderUI();
        showUndoToast("Saved to library");
      }
    });

    if (consumeIntent()?.type === "addBookmark") openModal();
    loadData();
  },
};
