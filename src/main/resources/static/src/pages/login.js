import { login, register } from "../lib/auth.js";
import { navigate }        from "../lib/router.js";

export const loginPage = {
  id:    "login",
  title: "Life OS — Sign in",

  render() {
    return `
      <main style="min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;position:relative;overflow:hidden;background:var(--bg-canvas);">

        <!-- A single quiet orb in the background — the only ornament -->
        <div class="orb-glow" style="position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);width:520px;height:520px;opacity:0.55;pointer-events:none;animation:orb-pulse 6s ease-in-out infinite;"></div>

        <!-- Brand mark -->
        <div style="margin-bottom:36px;text-align:center;animation:fade-in-up 0.7s var(--ease-out) both;">
          <div class="orb" style="width:72px;height:72px;margin:0 auto 18px;box-shadow:0 0 60px var(--aurora-glow), inset -10px -12px 22px rgba(0,0,0,0.45);"></div>
          <h1 style="font-size:18px;font-weight:500;letter-spacing:-0.01em;color:var(--text-primary);margin:0;">Life OS</h1>
          <p style="font-size:13px;color:var(--text-tertiary);margin-top:6px;">Welcome back.</p>
        </div>

        <!-- Flip card -->
        <div class="perspective-1000" style="width:100%;max-width:380px;animation:fade-in-up 0.8s var(--ease-out) 0.12s both;">
          <input class="hidden" id="flip-toggle" type="checkbox" style="display:none;" />

          <div class="flip-card-inner preserve-3d" style="position:relative;width:100%;height:480px;transition:transform 0.7s var(--ease-out);">

            <!-- FRONT: Sign in -->
            <div class="backface-hidden login-face">
              <div>
                <h2 style="font-size:28px;font-weight:600;letter-spacing:-0.02em;color:var(--text-primary);margin-bottom:6px;">Sign in</h2>
                <p style="font-size:14px;color:var(--text-secondary);margin-bottom:28px;">Continue to your operating system.</p>

                <form id="lifeosLoginForm" style="display:flex;flex-direction:column;gap:14px;">
                  <div>
                    <label class="field-label">Username</label>
                    <input class="field" name="username" type="text" placeholder="chintu" required autocomplete="username" />
                  </div>

                  <div>
                    <label class="field-label">Password</label>
                    <input class="field" name="password" type="password" placeholder="••••••••" required autocomplete="current-password" />
                  </div>

                  <div id="loginError" style="display:none;font-size:13px;color:var(--danger);background:rgba(251,113,133,0.08);border:1px solid rgba(251,113,133,0.2);border-radius:var(--r-sm);padding:10px 12px;"></div>

                  <button class="btn-primary" type="submit" id="loginSubmitBtn" style="width:100%;justify-content:center;padding:13px;margin-top:6px;">
                    Sign in
                  </button>
                </form>
              </div>

              <div style="text-align:center;border-top:1px solid var(--line-hairline);padding-top:18px;margin-top:18px;">
                <span style="font-size:13px;color:var(--text-tertiary);">New to Life OS? </span>
                <label for="flip-toggle" style="font-size:13px;color:var(--aurora-1);cursor:pointer;font-weight:500;">Create account</label>
              </div>
            </div>

            <!-- BACK: Create account -->
            <div class="backface-hidden login-face" style="transform:rotateY(180deg);">
              <div>
                <h2 style="font-size:28px;font-weight:600;letter-spacing:-0.02em;color:var(--text-primary);margin-bottom:6px;">Create account</h2>
                <p style="font-size:14px;color:var(--text-secondary);margin-bottom:24px;">A few seconds.</p>

                <form id="lifeosSignupForm" style="display:flex;flex-direction:column;gap:12px;">
                  <div>
                    <label class="field-label">Username</label>
                    <input class="field" name="username" type="text" placeholder="chintu" required autocomplete="username" pattern="[a-zA-Z0-9_]+" title="Letters, numbers and underscores only" />
                  </div>
                  <div>
                    <label class="field-label">Email</label>
                    <input class="field" name="email" type="email" placeholder="you@example.com" required autocomplete="email" />
                  </div>
                  <div>
                    <label class="field-label">Password</label>
                    <input class="field" name="password" type="password" placeholder="At least 8 characters" required minlength="8" autocomplete="new-password" />
                  </div>

                  <div id="signupError" style="display:none;font-size:13px;color:var(--danger);background:rgba(251,113,133,0.08);border:1px solid rgba(251,113,133,0.2);border-radius:var(--r-sm);padding:10px 12px;"></div>
                  <div id="signupSuccess" style="display:none;font-size:13px;color:var(--success);background:rgba(52,211,153,0.08);border:1px solid rgba(52,211,153,0.2);border-radius:var(--r-sm);padding:10px 12px;"></div>

                  <button class="btn-primary" type="submit" id="signupSubmitBtn" style="width:100%;justify-content:center;padding:13px;margin-top:6px;">
                    Create account
                  </button>
                </form>
              </div>

              <div style="text-align:center;border-top:1px solid var(--line-hairline);padding-top:18px;margin-top:18px;">
                <span style="font-size:13px;color:var(--text-tertiary);">Already have one? </span>
                <label for="flip-toggle" style="font-size:13px;color:var(--aurora-1);cursor:pointer;font-weight:500;">Sign in</label>
              </div>
            </div>

          </div>
        </div>

        <p style="position:fixed;bottom:24px;left:0;right:0;text-align:center;font-size:11px;color:var(--text-quaternary);letter-spacing:0.02em;">Your data is private to you.</p>
      </main>
    `;
  },

  afterRender() {
    const loginForm  = document.getElementById("lifeosLoginForm");
    const signupForm = document.getElementById("lifeosSignupForm");

    loginForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd    = new FormData(loginForm);
      const btn   = document.getElementById("loginSubmitBtn");
      const errEl = document.getElementById("loginError");
      errEl.style.display = "none";
      btn.textContent = "Signing in…";
      btn.disabled = true;
      try {
        await login(fd.get("username"), fd.get("password"));
        navigate("dashboard");
      } catch (err) {
        errEl.textContent = err.message || "Wrong username or password.";
        errEl.style.display = "block";
        btn.textContent = "Sign in";
        btn.disabled = false;
      }
    });

    signupForm?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd        = new FormData(signupForm);
      const btn       = document.getElementById("signupSubmitBtn");
      const errEl     = document.getElementById("signupError");
      const successEl = document.getElementById("signupSuccess");
      errEl.style.display = "none";
      successEl.style.display = "none";
      const username = fd.get("username") || "";
      const password = fd.get("password") || "";

      if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        errEl.textContent = "Username may only contain letters, numbers, and underscores.";
        errEl.style.display = "block";
        return;
      }
      if (password.length < 8) {
        errEl.textContent = "Password must be at least 8 characters.";
        errEl.style.display = "block";
        return;
      }

      btn.textContent = "Creating account…";
      btn.disabled = true;
      try {
        await register(username, fd.get("email"), password);
        successEl.textContent = "Account created. Flip back and sign in.";
        successEl.style.display = "block";
        signupForm.reset();
      } catch (err) {
        errEl.textContent = err.message || "Couldn't create account. Try again.";
        errEl.style.display = "block";
      } finally {
        btn.textContent = "Create account";
        btn.disabled = false;
      }
    });
  },
};
