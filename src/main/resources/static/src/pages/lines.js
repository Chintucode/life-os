import {
  getDefinitions, addLine, deleteLine, archiveLine,
  setStatus, getTodayStatus, lastNDays, streakOf, summary,
} from "../lib/lines.js";

function escapeHtml(s) { return String(s || "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;"); }

const SUGGESTIONS = [
  "No phone in bed",
  "No food delivery this week",
  "No social media before noon",
  "No spending on clothes this month",
  "No alcohol on weekdays",
  "No work after 9pm",
];

export const linesPage = {
  id: "lines",
  title: "Life OS — Lines",

  render() {
    const defs = getDefinitions();
    const todayStatus = getTodayStatus();
    const s = summary(30);

    return `
      <!-- Hero -->
      <section class="fade-in-up" style="display:flex;align-items:end;justify-content:space-between;gap:24px;margin-bottom:48px;flex-wrap:wrap;">
        <div>
          <div class="eyebrow" style="margin-bottom:14px;">Lines</div>
          <h1 class="t-display">Lines you<br><span style="color:var(--text-tertiary);">don't cross.</span></h1>
          <p class="t-body" style="margin-top:14px;max-width:520px;">
            ${defs.length === 0 ? "Constraints, not goals. The smallest thing you don't want to do."
              : `<b>${defs.length}</b> line${defs.length === 1 ? "" : "s"} · <b>${s.keptRate}%</b> kept across the last 30 days`}
          </p>
        </div>
        <button class="btn-primary" data-action="line-add-open">+ Add line</button>
      </section>

      ${defs.length === 0 ? renderEmpty() : `
        <!-- Today's check-ins -->
        <section class="reveal" style="margin-bottom:56px;">
          <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:20px;">
            <h3 class="t-h3">Today</h3>
            <span class="t-meta">${Object.keys(todayStatus).length} of ${defs.length} answered</span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${defs.map(line => {
              const status = todayStatus[line.id]; // "kept" | "broke" | undefined
              const streak = streakOf(line.id);
              return `
                <div class="tile is-magnetic" data-line-row="${line.id}" style="display:flex;align-items:center;gap:18px;padding:20px 24px;${status==="kept" ? "border-color:rgba(52,211,153,0.25);background:linear-gradient(135deg,rgba(52,211,153,0.05),transparent 60%);" : status==="broke" ? "border-color:rgba(251,113,133,0.25);background:linear-gradient(135deg,rgba(251,113,133,0.05),transparent 60%);" : ""}">
                  <div style="flex:1;min-width:0;">
                    <div style="font-size:16px;font-weight:500;color:var(--text-primary);line-height:1.35;margin-bottom:6px;">${escapeHtml(line.text)}</div>
                    ${streak > 0 ? `<div class="t-meta">🜂 ${streak}-day streak</div>` : `<div class="t-meta">No streak yet</div>`}
                  </div>
                  <div style="display:flex;gap:6px;flex-shrink:0;">
                    <button data-action="line-kept" data-line-id="${line.id}"
                      style="padding:8px 16px;border-radius:999px;border:1px solid ${status==="kept" ? "transparent" : "var(--line-hairline)"};background:${status==="kept" ? "var(--success)" : "var(--fill-04)"};color:${status==="kept" ? "var(--bg-canvas)" : "var(--text-secondary)"};font-size:12px;font-weight:500;cursor:pointer;transition:all 0.2s var(--ease-out);">
                      Kept
                    </button>
                    <button data-action="line-broke" data-line-id="${line.id}"
                      style="padding:8px 16px;border-radius:999px;border:1px solid ${status==="broke" ? "transparent" : "var(--line-hairline)"};background:${status==="broke" ? "var(--danger)" : "var(--fill-04)"};color:${status==="broke" ? "var(--bg-canvas)" : "var(--text-secondary)"};font-size:12px;font-weight:500;cursor:pointer;transition:all 0.2s var(--ease-out);">
                      Broke
                    </button>
                    <button data-action="line-delete" data-line-id="${line.id}" class="btn-link" style="font-size:12px;color:var(--text-tertiary);padding:8px;" title="Delete">×</button>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </section>

        <!-- 30-day grid per line -->
        <section class="reveal" style="margin-bottom:56px;">
          <h3 class="t-h3" style="margin-bottom:20px;">Last 30 days</h3>
          <div style="display:flex;flex-direction:column;gap:14px;">
            ${defs.map(line => {
              const days = lastNDays(30);
              return `
                <div class="tile" style="padding:18px 22px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                    <div style="font-size:14px;font-weight:500;color:var(--text-primary);">${escapeHtml(line.text)}</div>
                  </div>
                  <div style="display:grid;grid-template-columns:repeat(30,1fr);gap:3px;">
                    ${days.map(d => {
                      const v = d.log[line.id];
                      let bg, title;
                      if (v === "kept")  { bg = "rgba(52,211,153,0.55)";  title = `${d.date} · kept`; }
                      else if (v === "broke") { bg = "rgba(251,113,133,0.45)"; title = `${d.date} · broke`; }
                      else                { bg = "var(--fill-04)"; title = `${d.date} · no answer`; }
                      return `<div title="${title}" style="aspect-ratio:1;border-radius:3px;background:${bg};"></div>`;
                    }).join("")}
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        </section>
      `}

      <!-- Add modal -->
      <div id="lineModal" class="lifeos-overlay" data-open="false" aria-hidden="true">
        <div style="max-width:460px;margin:14vh auto 0;padding:0 20px;">
          <div style="background:var(--bg-elev-2);border:1px solid var(--line-soft);border-radius:var(--r-lg);overflow:hidden;animation:spot-rise 0.32s var(--ease-out);">
            <div style="padding:24px;">
              <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:6px;">
                <h3 class="t-h3">New line</h3>
                <button data-action="line-add-close" style="background:none;border:none;color:var(--text-tertiary);font-size:18px;cursor:pointer;padding:4px;">✕</button>
              </div>
              <p class="t-meta" style="margin-bottom:20px;">A constraint, not a goal. Phrase it as a "no" or "before".</p>
              <form id="lineForm">
                <input id="lineInput" name="text" required class="field" placeholder="No phone in bed" autocomplete="off"
                  style="font-size:18px;padding:14px;font-weight:500;letter-spacing:-0.005em;" />
                <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:14px;">
                  ${SUGGESTIONS.map(s => `
                    <button type="button" data-line-suggest="${escapeHtml(s)}"
                      style="padding:6px 12px;border-radius:999px;border:1px solid var(--line-hairline);background:transparent;color:var(--text-secondary);font-size:12px;cursor:pointer;transition:all 0.2s var(--ease-out);">
                      ${escapeHtml(s)}
                    </button>
                  `).join("")}
                </div>
                <button type="submit" class="btn-primary" style="width:100%;justify-content:center;padding:13px;margin-top:18px;">Add line</button>
              </form>
            </div>
          </div>
        </div>
      </div>
    `;
  },

  afterRender() {
    const root = document.querySelector(".aurora-page");
    const modal = document.getElementById("lineModal");
    const form  = document.getElementById("lineForm");

    // Remove stale listener from previous rerender to prevent accumulation
    if (root._linesClickHandler) root.removeEventListener("click", root._linesClickHandler);

    const openModal  = () => { modal.dataset.open = "true"; modal.setAttribute("aria-hidden", "false"); setTimeout(() => document.getElementById("lineInput")?.focus(), 60); };
    const closeModal = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); modal.dataset.open = "false"; modal.setAttribute("aria-hidden", "true"); form?.reset(); };

    function rerender() {
      root.innerHTML = linesPage.render();
      linesPage.afterRender();
      document.querySelectorAll(".reveal:not(.is-visible)").forEach(el => el.classList.add("is-visible"));
    }

    const clickHandler = (e) => {
      const action = e.target.closest("[data-action]")?.getAttribute("data-action");
      const sugg   = e.target.closest("[data-line-suggest]")?.getAttribute("data-line-suggest");

      if (sugg) { document.getElementById("lineInput").value = sugg; document.getElementById("lineInput").focus(); return; }
      if (!action) return;

      if (action === "line-add-open")  { e.preventDefault(); openModal(); return; }
      if (action === "line-add-close") { e.preventDefault(); closeModal(); return; }

      if (action === "line-kept" || action === "line-broke") {
        e.preventDefault();
        const id = e.target.closest("[data-line-id]")?.getAttribute("data-line-id");
        if (!id) return;
        const newStatus = action === "line-kept" ? "kept" : "broke";
        const current = getTodayStatus()[id];
        const finalStatus = current === newStatus ? null : newStatus;
        setStatus(id, finalStatus);

        // In-place update — no full page flash
        const row = document.querySelector(`[data-line-row="${id}"]`);
        if (row) {
          row.style.borderColor = finalStatus === "kept" ? "rgba(52,211,153,0.25)" : finalStatus === "broke" ? "rgba(251,113,133,0.25)" : "";
          row.style.background  = finalStatus === "kept" ? "linear-gradient(135deg,rgba(52,211,153,0.05),transparent 60%)" : finalStatus === "broke" ? "linear-gradient(135deg,rgba(251,113,133,0.05),transparent 60%)" : "";
          const keptBtn  = row.querySelector('[data-action="line-kept"]');
          const brokeBtn = row.querySelector('[data-action="line-broke"]');
          if (keptBtn) {
            keptBtn.style.background   = finalStatus === "kept"  ? "var(--success)"              : "var(--fill-04)";
            keptBtn.style.color        = finalStatus === "kept"  ? "var(--bg-canvas)"            : "var(--text-secondary)";
            keptBtn.style.borderColor  = finalStatus === "kept"  ? "transparent"                 : "var(--line-hairline)";
          }
          if (brokeBtn) {
            brokeBtn.style.background  = finalStatus === "broke" ? "var(--danger)"               : "var(--fill-04)";
            brokeBtn.style.color       = finalStatus === "broke" ? "var(--bg-canvas)"            : "var(--text-secondary)";
            brokeBtn.style.borderColor = finalStatus === "broke" ? "transparent"                 : "var(--line-hairline)";
          }
        }
        return;
      }

      if (action === "line-delete") {
        e.preventDefault();
        const id = e.target.closest("[data-line-id]")?.getAttribute("data-line-id");
        if (!id) return;
        if (!confirm("Delete this line? Past kept/broke history is preserved.")) return;
        deleteLine(id);
        rerender();
        return;
      }
    };

    root._linesClickHandler = clickHandler;
    root.addEventListener("click", clickHandler);

    modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

    form?.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = String(new FormData(form).get("text") || "").trim();
      if (!text) return;
      addLine(text);
      closeModal();
      rerender();
    });
  },
};

function renderEmpty() {
  return `
    <section class="reveal" style="margin-bottom:48px;">
      <div class="tile tile-lg" style="padding:48px;text-align:center;">
        <p class="t-body" style="max-width:440px;margin:0 auto 24px;color:var(--text-primary);">
          Lines are constraints — things you don't want to do. They're easier to keep than goals because <i>not breaking</i> feels more sacred than <i>achieving</i>.
        </p>
        <p class="t-meta">Click <b>+ Add line</b> above to start.</p>
      </div>
    </section>
  `;
}
