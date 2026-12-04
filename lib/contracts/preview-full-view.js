import { CONTRACT_PREVIEW_ACCESS_CODE } from "@/lib/contracts/preview-signing";

/** @param {unknown} s */
function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * UTF-8 → base64 (browser + Node). Undgår at rå HTML (med `</script>`) knækker
 * den ydre `<script>`-blok i fuld-visning-dokumentet.
 * @param {string} str
 */
function utf8ToBase64(str) {
  const input = String(str ?? "");
  if (typeof Buffer !== "undefined") {
    return Buffer.from(input, "utf8").toString("base64");
  }
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Multi-step live preview (e-mail → kode → dokument → underskrevet).
 *
 * @param {{
 *   emailHtml: string;
 *   documentHtml: string;
 *   clientName: string;
 *   contractLabel: string;
 *   signerName?: string;
 *   signerEmail?: string;
 *   signerTitle?: string;
 *   startStep?: 'email' | 'code' | 'document' | 'signed';
 * }} input
 */
export function buildContractFullPreviewHtml(input) {
  const code = CONTRACT_PREVIEW_ACCESS_CODE;
  const clientName = String(input.clientName ?? "Kunden");
  const contractLabel = String(input.contractLabel ?? "Aftale");
  const signerName = String(input.signerName ?? "").trim() || "Underskriver";
  const signerEmail = String(input.signerEmail ?? "").trim();
  const signerTitle = String(input.signerTitle ?? "").trim();
  const startStep = input.startStep ?? "email";

  const emailB64 = utf8ToBase64(input.emailHtml ?? "");
  const docB64 = utf8ToBase64(input.documentHtml ?? "");

  return `<!doctype html>
<html lang="da">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Preview · ${esc(contractLabel)}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
    background: #e8eaef;
    color: #171b22;
    min-height: 100vh;
  }
  .top {
    position: sticky; top: 0; z-index: 20;
    display: flex; flex-wrap: wrap; align-items: center; gap: 10px 16px;
    padding: 12px 16px;
    background: #fff;
    border-bottom: 1px solid #dfe1e5;
  }
  .brand { font-weight: 700; font-size: 13px; letter-spacing: -0.01em; }
  .brand small { display: block; font-size: 10px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; color: #82868e; }
  .steps { display: flex; flex-wrap: wrap; gap: 6px; flex: 1; justify-content: center; }
  .step-pill {
    border: 1px solid #dfe1e5; background: #f3f5f8; color: #595e66;
    border-radius: 999px; padding: 5px 11px; font-size: 11px; font-weight: 600;
  }
  .step-pill[aria-current="step"] { background: #eef1ff; border-color: #c8d0f5; color: #4a5ce0; }
  .step-pill.done { color: #0e9254; border-color: #b7e4c7; background: #dcf2e3; }
  .nav { display: flex; gap: 8px; margin-left: auto; }
  .nav button {
    border: 1px solid #dfe1e5; background: #fff; color: #171b22;
    border-radius: 8px; padding: 8px 14px; font-size: 12px; font-weight: 600; cursor: pointer;
  }
  .nav button:hover { border-color: #4a5ce0; color: #4a5ce0; }
  .nav button:disabled { opacity: 0.4; cursor: not-allowed; }
  .nav button.primary { background: #4a5ce0; border-color: #4a5ce0; color: #fff; }
  .nav button.primary:hover { background: #3d4ec9; color: #fff; }
  .hint { padding: 8px 16px; font-size: 12px; color: #595e66; background: #fafbfd; border-bottom: 1px solid #e5e7eb; }
  .hint code { font-family: ui-monospace, Menlo, Consolas, monospace; font-weight: 700; letter-spacing: 0.2em; color: #171b22; }
  .panel { display: none; padding: 16px; max-width: 920px; margin: 0 auto; }
  .panel.active { display: block; }
  .frame-wrap {
    background: #fff; border: 1px solid #dfe1e5; border-radius: 12px; overflow: hidden;
    min-height: 70vh;
  }
  iframe { width: 100%; min-height: 75vh; border: 0; background: #eef0f4; }
  .card {
    max-width: 440px; margin: 48px auto; background: #fff; border: 1px solid #dfe1e5;
    border-radius: 16px; padding: 28px; box-shadow: 0 8px 28px rgba(0,0,0,0.06);
  }
  .card h1 { margin: 8px 0 8px; font-size: 22px; letter-spacing: -0.02em; }
  .card p { margin: 0 0 12px; font-size: 14px; line-height: 1.55; color: #595e66; }
  .card label { display: block; font-size: 12px; font-weight: 600; color: #595e66; margin-top: 16px; }
  .card input[type="text"] {
    margin-top: 6px; width: 100%; border: 1px solid #dfe1e5; border-radius: 10px;
    padding: 12px 14px; font-size: 18px; font-family: ui-monospace, Menlo, Consolas, monospace;
    letter-spacing: 0.35em; color: #171b22;
  }
  .card .err { color: #c0392b; font-size: 12px; margin-top: 10px; min-height: 1.2em; }
  .sig-grid { display: grid; gap: 10px; margin-top: 16px; }
  @media (min-width: 640px) { .sig-grid { grid-template-columns: 1fr 1fr; } }
  .sig-grid label { margin-top: 0; }
  .sig-grid input {
    margin-top: 6px; width: 100%; border: 1px solid #dfe1e5; border-radius: 10px;
    padding: 10px 12px; font-size: 13px; color: #171b22; font-family: inherit; letter-spacing: normal;
  }
  .consent { display: flex; gap: 10px; align-items: flex-start; margin-top: 16px;
    padding: 12px; border: 1px solid #dfe1e5; border-radius: 10px; background: #fafbfd; font-size: 12px; line-height: 1.5; color: #595e66; }
  .ok-banner {
    background: #dcf2e3; color: #0e9254; border: 1px solid #b7e4c7; border-radius: 10px;
    padding: 10px 12px; font-size: 12px; font-weight: 600; margin-bottom: 14px;
  }
</style>
</head>
<body>
  <header class="top">
    <div class="brand">Searchmind<small>1337 OS · Live preview</small></div>
    <nav class="steps" aria-label="Preview-trin">
      <span class="step-pill" data-step-label="email">1. E-mail</span>
      <span class="step-pill" data-step-label="code">2. Adgangskode</span>
      <span class="step-pill" data-step-label="document">3. Dokument</span>
      <span class="step-pill" data-step-label="signed">4. Underskrevet</span>
    </nav>
    <div class="nav">
      <button type="button" id="btn-back">← Tilbage</button>
      <button type="button" class="primary" id="btn-next">Fortsæt →</button>
    </div>
  </header>
  <p class="hint" id="hint"></p>

  <section class="panel" data-panel="email">
    <div class="frame-wrap"><iframe id="email-frame" title="E-mail"></iframe></div>
  </section>

  <section class="panel" data-panel="code">
    <div class="card">
      <p style="margin:0;font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#82868e;">Searchmind</p>
      <h1>Bekræft adgang</h1>
      <p>Du er ved at åbne <strong style="color:#171b22">${esc(contractLabel)}</strong> for ${esc(clientName)}. Indtast adgangskoden fra e-mailen.</p>
      <label>Adgangskode (6 cifre)
        <input id="access-code" type="text" inputmode="numeric" maxlength="6" placeholder="••••••" autocomplete="one-time-code"/>
      </label>
      <p class="err" id="code-err"></p>
      <button type="button" id="btn-unlock" style="margin-top:14px;width:100%;border:0;border-radius:10px;padding:12px;background:#4a5ce0;color:#fff;font-weight:600;cursor:pointer;">Fortsæt</button>
      <button type="button" id="btn-fill-code" style="margin-top:8px;width:100%;border:0;background:transparent;color:#595e66;font-size:12px;font-weight:600;cursor:pointer;">Udfyld prøvekode ${esc(code)}</button>
    </div>
  </section>

  <section class="panel" data-panel="document">
    <div class="frame-wrap" style="margin-bottom:16px;"><iframe id="doc-frame" title="Kontrakt"></iframe></div>
    <div class="card" style="max-width:720px;margin:0 auto 32px;">
      <h1 style="font-size:18px;margin-top:0;">Underskriv aftalen</h1>
      <div class="sig-grid">
        <label>Fulde navn *
          <input id="signer-name" type="text" value="${esc(signerName)}"/>
        </label>
        <label>Titel / rolle
          <input id="signer-title" type="text" value="${esc(signerTitle)}"/>
        </label>
        <label>Virksomhed
          <input id="signer-company" type="text" value="${esc(clientName)}"/>
        </label>
        <label>E-mail
          <input id="signer-email" type="text" value="${esc(signerEmail)}" readonly style="opacity:0.75"/>
        </label>
      </div>
      <label class="consent">
        <input id="consent" type="checkbox" style="margin-top:2px"/>
        <span>Jeg bekræfter, at jeg er berettiget til at indgå aftalen, og at min elektroniske underskrift er bindende.</span>
      </label>
      <p class="err" id="sign-err"></p>
      <button type="button" id="btn-sign" style="margin-top:14px;width:100%;border:0;border-radius:10px;padding:12px;background:#4a5ce0;color:#fff;font-weight:600;cursor:pointer;">Underskriv aftalen</button>
    </div>
  </section>

  <section class="panel" data-panel="signed">
    <div class="card" style="max-width:720px;">
      <div class="ok-banner">Preview · aftalen er underskrevet (simuleret)</div>
      <h1>Aftalen er underskrevet</h1>
      <p>Tak. Din elektroniske underskrift er registreret for <strong style="color:#171b22">${esc(contractLabel)}</strong> (${esc(clientName)}).</p>
      <p id="signed-meta" style="font-size:13px;color:#595e66;"></p>
    </div>
    <div class="frame-wrap" style="margin-top:16px;"><iframe id="signed-frame" title="Underskrevet kontrakt"></iframe></div>
  </section>

<script>
(function () {
  var CODE = ${JSON.stringify(code)};
  var STEPS = ["email", "code", "document", "signed"];
  var step = ${JSON.stringify(startStep)};
  if (STEPS.indexOf(step) < 0) step = "email";
  var unlocked = step === "document" || step === "signed";

  function b64ToUtf8(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }

  var emailHtml = b64ToUtf8(${JSON.stringify(emailB64)});
  var docHtml = b64ToUtf8(${JSON.stringify(docB64)});

  var bridge = "<scr" + "ipt>(function(){document.addEventListener('click',function(e){var a=e.target&&e.target.closest&&e.target.closest('a');if(!a)return;var h=a.getAttribute('href')||'';if(h.indexOf('sm-preview-sign')===-1)return;e.preventDefault();try{parent.postMessage({type:'sm-full-preview-open-sign'},'*');}catch(err){}},true);})();</scr" + "ipt>";
  if (/<\\/body>/i.test(emailHtml)) {
    emailHtml = emailHtml.replace(/<\\/body>/i, bridge + "</body>");
  } else {
    emailHtml += bridge;
  }

  document.getElementById("email-frame").srcdoc = emailHtml;
  document.getElementById("doc-frame").srcdoc = docHtml;
  document.getElementById("signed-frame").srcdoc = docHtml;

  window.addEventListener("message", function (ev) {
    if (!ev.data || ev.data.type !== "sm-full-preview-open-sign") return;
    go("code");
  });

  function idx() { return STEPS.indexOf(step); }

  function render() {
    document.querySelectorAll(".panel").forEach(function (el) {
      el.classList.toggle("active", el.getAttribute("data-panel") === step);
    });
    document.querySelectorAll(".step-pill").forEach(function (el) {
      var s = el.getAttribute("data-step-label");
      var si = STEPS.indexOf(s);
      el.setAttribute("aria-current", s === step ? "step" : "false");
      el.classList.toggle("done", si >= 0 && si < idx());
    });
    var back = document.getElementById("btn-back");
    var next = document.getElementById("btn-next");
    back.disabled = idx() === 0;
    next.disabled = step === "signed";
    next.textContent = step === "document" ? "Spring til underskrevet →" : "Fortsæt →";
    var hint = document.getElementById("hint");
    if (step === "email") hint.innerHTML = "Klik «Åbn og underskriv aftalen» i e-mailen, eller brug Fortsæt. Prøvekode: <code>" + CODE + "</code>";
    else if (step === "code") hint.innerHTML = "Indtast prøvekoden <code>" + CODE + "</code> (eller «Udfyld prøvekode»).";
    else if (step === "document") hint.textContent = "Læs dokumentet, udfyld felter og underskriv — eller spring videre.";
    else hint.textContent = "Slutningen af kundens flow. Brug Tilbage for at se tidligere trin.";
  }

  function go(nextStep) {
    if (nextStep === "document" && !unlocked) {
      document.getElementById("code-err").textContent = "Lås op med adgangskoden først.";
      step = "code";
      render();
      return;
    }
    step = nextStep;
    render();
    window.scrollTo(0, 0);
  }

  function unlock() {
    var v = (document.getElementById("access-code").value || "").replace(/\\D/g, "");
    var err = document.getElementById("code-err");
    if (v !== CODE) {
      err.textContent = "Forkert kode. Brug prøvekoden " + CODE + ".";
      return;
    }
    err.textContent = "";
    unlocked = true;
    go("document");
  }

  function sign() {
    var err = document.getElementById("sign-err");
    var name = (document.getElementById("signer-name").value || "").trim();
    var ok = document.getElementById("consent").checked;
    if (name.length < 2) { err.textContent = "Angiv fulde navn"; return; }
    if (!ok) { err.textContent = "Du skal acceptere erklæringen"; return; }
    err.textContent = "";
    unlocked = true;
    var when = new Date().toLocaleString("da-DK", { dateStyle: "long", timeStyle: "short" });
    var title = document.getElementById("signer-title").value;
    document.getElementById("signed-meta").textContent =
      "Underskrevet af " + name + (title ? " · " + title : "") + " · " + when + " (preview)";
    go("signed");
  }

  document.getElementById("btn-back").addEventListener("click", function () {
    var i = idx();
    if (i > 0) go(STEPS[i - 1]);
  });
  document.getElementById("btn-next").addEventListener("click", function () {
    if (step === "email") go("code");
    else if (step === "code") unlock();
    else if (step === "document") go("signed");
  });
  document.getElementById("btn-unlock").addEventListener("click", unlock);
  document.getElementById("btn-fill-code").addEventListener("click", function () {
    document.getElementById("access-code").value = CODE;
    document.getElementById("code-err").textContent = "";
  });
  document.getElementById("btn-sign").addEventListener("click", sign);
  document.getElementById("access-code").addEventListener("keydown", function (e) {
    if (e.key === "Enter") unlock();
  });

  render();
})();
</script>
</body>
</html>`;
}

/**
 * Åbn genereret HTML i én ny fane uden blob-URL og uden at røre CRM-fanen.
 * @param {string} html
 * @returns {Window | null}
 */
export function openHtmlInNewTab(html) {
  const win = window.open("about:blank", "_blank");
  if (!win) return null;
  try {
    win.opener = null;
  } catch {
    /* ignore */
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  return win;
}
