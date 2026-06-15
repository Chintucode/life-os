const TOKEN_KEY = "lifeos_token";

export function isAuthed() {
  return Boolean(localStorage.getItem(TOKEN_KEY));
}

// We will use this later to attach the token to Habits and Treasury requests
export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export async function login(username, password) {
  // Notice the clean relative URL! No IP addresses needed.
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password })
  });

  if (!response.ok) {
    throw new Error("Invalid credentials or server offline");
  }

  // ✨ THE FIX: Parse as JSON and extract ONLY the token!
  const data = await response.json();
  localStorage.setItem(TOKEN_KEY, data.token);

  return true;
}

export async function register(username, email, password) {
  const response = await fetch("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, email, password })
  });

  if (!response.ok) {
      const err = await response.text();
      throw new Error(err);
  }
  return true;
}

export function logout() {
  localStorage.removeItem(TOKEN_KEY);
}