function overlay() {
  return document.getElementById("lifeosLoadingOverlay");
}
function textEl() {
  return document.getElementById("lifeosLoadingText");
}

export function showLoading(text = "CALIBRATING") {
  const o = overlay();
  if (!o) return;
  const t = textEl();
  if (t) t.textContent = String(text || "CALIBRATING").toUpperCase();
  o.dataset.open = "true";
  o.setAttribute("aria-hidden", "false");
}

export function hideLoading() {
  const o = overlay();
  if (!o) return;
  o.dataset.open = "false";
  o.setAttribute("aria-hidden", "true");
}

