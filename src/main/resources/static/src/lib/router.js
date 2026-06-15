export function parseHash() {
  // Supported:
  //  - #/dashboard
  //  - #/aura?range=week
  //  - #dashboard (legacy)
  const raw = (location.hash || "").replace(/^#/, "");
  const normalized = raw.startsWith("/") ? raw.slice(1) : raw;
  const [pathPart, queryPart] = normalized.split("?");

  const id = (pathPart || "").trim() || "dashboard";
  const params = new URLSearchParams(queryPart || "");
  return { id, params };
}

export function navigate(id, params) {
  const qs = params ? `?${params.toString()}` : "";
  location.hash = `#/${id}${qs}`;
}

