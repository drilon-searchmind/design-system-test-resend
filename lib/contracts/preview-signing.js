/** Fiktiv adgangskode der altid virker i live preview af kontrakt-flowet. */
export const CONTRACT_PREVIEW_ACCESS_CODE = "133701";

/** Hash/href på CTA i e-mail-preview (fanget via postMessage). */
export const CONTRACT_PREVIEW_SIGN_HASH = "#sm-preview-sign";

/** `postMessage` type fra e-mail-iframe → send-modal. */
export const CONTRACT_PREVIEW_MESSAGE_TYPE = "sm-contract-preview-sign";

/**
 * Gør e-mail-preview CTA klikbar: poster til parent i stedet for at navigere.
 * @param {string} html
 */
export function withContractPreviewBridge(html) {
  const bridge = `<script>
(function () {
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a") : null;
    if (!a) return;
    var href = a.getAttribute("href") || "";
    if (href.indexOf("sm-preview-sign") === -1) return;
    e.preventDefault();
    try {
      parent.postMessage({ type: ${JSON.stringify(CONTRACT_PREVIEW_MESSAGE_TYPE)} }, "*");
    } catch (err) {}
  }, true);
})();
</script>`;
  if (String(html).includes("</body>")) {
    return String(html).replace(/<\/body>/i, `${bridge}</body>`);
  }
  return `${html}${bridge}`;
}
