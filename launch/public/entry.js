function scanning() {
  return location.pathname === "/controller/" && new URLSearchParams(location.hash.slice(1)).has("token");
}

async function claimController(token) {
  document.documentElement.classList.add("pairing");
  const status = document.querySelector("#claim");
  const fragment = location.hash;
  let message = "This QR code is invalid or expired. Press K in the game and scan a new code.";
  if (token && new URLSearchParams(location.search).get("claimed") !== "1") {
    status.textContent = "Connecting to your game…";
    try {
      const response = await fetch("/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
        redirect: "error",
        signal: AbortSignal.timeout(12000)
      });
      if (response.ok && location.hash === fragment) {
        location.replace("/controller/?claimed=1" + fragment);
        return;
      }
      if (response.status >= 500 || response.status === 429) {
        message = "The game is busy. Wait a moment and scan the QR code again.";
      }
    } catch {
      message = "Couldn’t reach your game. Check your connection and scan the QR code again.";
    }
  }
  if (location.hash !== fragment) return;
  history.replaceState(null, "", location.pathname);
  status.textContent = message;
}

function openInvite() {
  if (scanning()) claimController(new URLSearchParams(location.hash.slice(1)).get("token"));
}
addEventListener("hashchange", openInvite);
openInvite();

function account(state) {
  const el = id => document.getElementById(id);
  const next = state.next;
  const callbackURL = "/account/?next=" + encodeURIComponent(next);
  const error = el("auth-error");
  const address = el("address");
  const otp = el("otp");

  async function request(path, body, fallback) {
    error.textContent = "";
    const controls = document.querySelectorAll("#login button,#signout");
    for (const button of controls) button.disabled = true;
    address.readOnly = otp.readOnly = true;
    try {
      const response = await fetch("/api/auth/" + path, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(15000)
      });
      if (response.ok) return response;
      if (response.status === 429) error.textContent = "Too many attempts. Wait a minute and try again.";
      else if (response.status >= 500) error.textContent = "Sign-in is unavailable right now. Try again shortly.";
      else error.textContent = fallback;
    } catch {
      error.textContent = "Couldn’t connect. Check your connection and try again.";
    } finally {
      for (const button of controls) button.disabled = false;
      address.readOnly = otp.readOnly = false;
    }
  }

  if (state.player) {
    document.title = "Choose how to play | The 6ix";
    el("member").hidden = false;
    el("driver").textContent = state.player.name;
    const target = next + (next.includes("?") ? "&" : "?") + "online=";
    el("drive").href = target + "0";
    el("join").href = target + "1";
    el("signout").onclick = async () => {
      if (await request("sign-out", {}, "Couldn’t sign out. Try again.")) location.replace(callbackURL);
    };
    return;
  }

  if (next === "/controller/") {
    document.title = "Phone controller | The 6ix";
    el("heading").textContent = "Connect your phone";
    el("manual").hidden = false;
  }
  el("login").hidden = false;
  el("providers").after(error);
  el("signin").hidden = !state.email;
  el("google").hidden = !state.google;
  el("divider").hidden = !state.google || !state.email;
  if (!state.google && !state.email) {
    error.textContent = "Sign-in is temporarily unavailable. Please try again later.";
    return;
  }
  if (new URLSearchParams(location.search).has("error")) {
    error.textContent = "Sign-in didn’t finish. Please try again.";
  }
  el("google").onclick = async () => {
    const failed = "Couldn’t start Google sign-in. Try again.";
    const response = await request("sign-in/social", { provider: "google", callbackURL }, failed);
    if (!response) return;
    const data = await response.json().catch(() => null);
    if (data?.url?.startsWith("https://accounts.google.com/")) location.assign(data.url);
    else error.textContent = failed;
  };
  function verification(show) {
    el("providers").hidden = show;
    el("verify").hidden = !show;
    (show ? otp : el("providers")).after(error);
    otp.value = "";
    otp.removeAttribute("aria-invalid");
    error.textContent = "";
    (show ? otp : address).focus();
  }
  async function send(event) {
    event.preventDefault();
    const email = address.value.trim();
    const response = await request("email-otp/send-verification-otp", { email, type: "sign-in" },
      "Couldn’t send a code. Check your email address and try again.");
    if (!response) return;
    el("sent").textContent = el("verify").hidden ? "We sent a code to" : "New code sent to";
    el("recipient").textContent = email;
    verification(true);
  }
  el("signin").onsubmit = send;
  el("change").onclick = () => verification(false);
  el("resend").onclick = send;
  el("verify").onsubmit = async event => {
    event.preventDefault();
    const response = await request("sign-in/email-otp", { email: address.value.trim(), otp: otp.value },
      "That code is incorrect or expired. Try again or request another code.");
    if (response) location.replace(callbackURL);
    else {
      otp.setAttribute("aria-invalid", "true");
      otp.focus();
      otp.select();
    }
  };
}
// a restored page can predate a sign-in or sign-out in this tab.
addEventListener("pageshow", event => {
  if (event.persisted && !scanning()) location.reload();
});
account(JSON.parse(document.getElementById("account-state").textContent));
