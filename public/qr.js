// Draws QR codes with the bundled qrcode-generator (MIT, Kazuhiko Arase) — works with no internet.
qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']; // Wi-Fi names and passwords can have accents or emoji
function renderQr(el, text) {
  const qr = qrcode(0, 'M'); // 0 = pick the smallest size that fits
  qr.addData(String(text), 'Byte');
  qr.make();
  el.innerHTML = qr.createSvgTag({ cellSize: 8, margin: 0, scalable: true });
  const svg = el.querySelector('svg');
  svg.style.cssText = 'display:block;width:100%;height:auto';
  svg.setAttribute('shape-rendering', 'crispEdges');
}
