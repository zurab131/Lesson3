/** Системный размер шрифта: Android WebView умножает на него любой размер, и в пикселях тоже. */
export function readFontZoom(): void {
  const probe = document.createElement('i');
  probe.className = 'zoom-probe';
  document.body.append(probe);
  const zoom = parseFloat(getComputedStyle(probe).fontSize) / 100;
  probe.remove();
  if (zoom > 0) document.documentElement.style.setProperty('--zoom', String(zoom));
}
