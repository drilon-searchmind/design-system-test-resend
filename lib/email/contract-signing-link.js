/**
 * Inject personal signing URL / access code into contract e-mail copy.
 * @param {string} body
 * @param {{ signingUrl?: string; accessCode?: string }} vars
 */
export function injectContractSigningLink(body, vars = {}) {
  const url = String(vars.signingUrl ?? "").trim();
  const code = String(vars.accessCode ?? "").trim();
  let out = String(body ?? "");

  if (url) {
    out = out
      .replace(/\[ Klik her for at underskrive \]/gi, url)
      .replace(/\{\{signingUrl\}\}/g, url)
      .replace(/\{\{surveyUrl\}\}/g, url);
  }
  if (code) {
    out = out.replace(/\{\{accessCode\}\}/g, code);
  }
  return out;
}

/**
 * Escape HTML text nodes.
 * @param {unknown} s
 */
function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Plain text body → paragraphs (skip URL/code lines that the branded layout already shows).
 * @param {string} text
 * @param {{ signingUrl?: string; accessCode?: string }} vars
 */
function bodyParagraphsHtml(text, vars) {
  const url = String(vars.signingUrl ?? "").trim();
  const code = String(vars.accessCode ?? "").trim();
  const lines = injectContractSigningLink(String(text ?? ""), vars)
    .replace(/\r\n/g, "\n")
    .split("\n");

  /** @type {string[]} */
  const paras = [];
  /** @type {string[]} */
  let buf = [];

  const flush = () => {
    if (!buf.length) return;
    const joined = buf.join(" ").trim();
    buf = [];
    if (!joined) return;
    if (url && joined.includes(url)) return;
    if (code && (joined === code || joined.includes(`Adgangskode: ${code}`))) return;
    if (/^(åbn linket|læs og underskriv|her er|adgangskode)/i.test(joined) && url) return;
    paras.push(`<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#1a1d24;">${esc(joined)}</p>`);
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    if (url && (line === url || line.includes(url))) continue;
    if (code && (line === code || line === `Adgangskode: ${code}` || line === `Din adgangskode: ${code}`)) continue;
    buf.push(line);
  }
  flush();
  return paras.join("");
}

/**
 * GetAccept-style branded HTML e-mail for contract signing.
 * @param {string} text
 * @param {{
 *   signingUrl?: string;
 *   accessCode?: string;
 *   clientName?: string;
 *   contractLabel?: string;
 *   senderName?: string;
 *   expiresLabel?: string;
 * }} [vars]
 */
export function contractSigningTextToHtml(text, vars = {}) {
  const url = String(vars.signingUrl ?? "").trim();
  const code = String(vars.accessCode ?? "").trim();
  const clientName = String(vars.clientName ?? "").trim();
  const contractLabel = String(vars.contractLabel ?? "Samarbejdsaftale").trim();
  const senderName = String(vars.senderName ?? "Searchmind").trim();
  const expiresLabel = String(vars.expiresLabel ?? "30 dage").trim();

  const safeHref = url.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  const paragraphs = bodyParagraphsHtml(text, vars);

  const cta =
    url ?
      `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 4px;">
  <tr>
    <td style="border-radius:10px;background:#4a5ce0;">
      <a href="${safeHref}" style="display:inline-block;padding:14px 28px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;letter-spacing:-0.01em;">
        Åbn og underskriv aftalen
      </a>
    </td>
  </tr>
</table>
<p style="margin:10px 0 0;font-size:12px;line-height:1.45;color:#82868e;">
  Eller kopiér linket:<br/>
  <a href="${safeHref}" style="color:#4a5ce0;word-break:break-all;text-decoration:underline;">${esc(url)}</a>
</p>`
    : "";

  const codeBlock =
    code ?
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:22px 0 8px;border:1px solid #dfe1e5;border-radius:12px;background:#f3f5f8;">
  <tr>
    <td style="padding:16px 18px;">
      <p style="margin:0 0 6px;font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#82868e;">Adgangskode</p>
      <p style="margin:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:28px;font-weight:700;letter-spacing:0.28em;color:#171b22;">${esc(code)}</p>
      <p style="margin:8px 0 0;font-size:12px;line-height:1.45;color:#595e66;">Indtast koden på underskriftssiden for at åbne dokumentet.</p>
    </td>
  </tr>
</table>`
    : "";

  return `<!doctype html>
<html lang="da">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/></head>
<body style="margin:0;padding:0;background:#eef0f4;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef0f4;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid #dfe1e5;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:22px 28px 18px;border-bottom:1px solid #dfe1e5;background:#fafbfd;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;font-weight:700;color:#171b22;letter-spacing:-0.02em;">
                    Searchmind
                    <span style="display:block;font-size:10px;font-weight:600;letter-spacing:0.1em;text-transform:uppercase;color:#82868e;margin-top:2px;">1337 OS · Elektronisk underskrift</span>
                  </td>
                  <td align="right" style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:11px;font-weight:600;color:#4a5ce0;white-space:nowrap;">
                    Afventer underskrift
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 8px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
              <p style="margin:0 0 6px;font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#4a5ce0;">Dokument til underskrift</p>
              <h1 style="margin:0 0 6px;font-size:22px;line-height:1.25;font-weight:650;letter-spacing:-0.02em;color:#171b22;">${esc(contractLabel)}</h1>
              ${clientName ? `<p style="margin:0 0 18px;font-size:14px;color:#595e66;">Til <strong style="color:#171b22;font-weight:600;">${esc(clientName)}</strong></p>` : `<div style="height:12px;"></div>`}
              ${paragraphs}
              <div style="margin:22px 0;padding:18px 18px 16px;border:1px solid #dfe1e5;border-radius:12px;background:#fafbfd;">
                <p style="margin:0 0 12px;font-size:13px;line-height:1.5;color:#595e66;">Dokumentet åbnes sikkert i browseren — samme oplevelse som et PDF-aftaledokument med vilkår og pristabel.</p>
                ${cta}
              </div>
              ${codeBlock}
              <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#82868e;">Linket udløber om ${esc(expiresLabel)}. Har du spørgsmål, så svar på denne mail eller kontakt ${esc(senderName)}.</p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;border-top:1px solid #dfe1e5;">
              <p style="margin:0;font-size:11px;line-height:1.5;color:#82868e;">
                Sendt via Searchmind 1337 OS. Simpel elektronisk underskrift (eIDAS SES). Åbninger og underskrift logges som bevis.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}
