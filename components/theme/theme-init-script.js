/**
 * Runs before interactive paint — theme + density from localStorage (no flash).
 * Default theme: dark (DESIGN.md). Density default: compact.
 */

export function themeInitScriptInnerHtml() {
  return `(function(){try{var kt='apex-theme',t=localStorage.getItem(kt);if(t!=='light'&&t!=='dark')t='dark';document.documentElement.setAttribute('data-theme',t);var kd='apex-density',d=localStorage.getItem(kd);if(d==='spacious')document.documentElement.setAttribute('data-density','spacious');else document.documentElement.setAttribute('data-density','compact')}catch(_){document.documentElement.setAttribute('data-theme','dark');document.documentElement.setAttribute('data-density','compact')}})();`;
}
