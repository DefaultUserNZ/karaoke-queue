// CD+G (karaoke graphics) decoder and canvas renderer. No dependencies.
// A .cdg file is a stream of 24-byte packets, 300 per second of audio. The screen is 300×216
// pixels made of 6×12 tiles, each pixel an index into a 16-colour palette.
'use strict';
(function (global) {
  const W = 300, H = 216, PACKET = 24, RATE = 300;

  class CDGPlayer {
    constructor(canvas) {
      this.canvas = canvas;
      canvas.width = W; canvas.height = H;
      this.ctx = canvas.getContext('2d');
      this.image = this.ctx.createImageData(W, H);
      this.data = new Uint8Array(0);
      this.reset();
    }

    load(arrayBuffer) { this.data = new Uint8Array(arrayBuffer); this.reset(); this.draw(); }

    reset() {
      this.pixels = new Uint8Array(W * H);
      this.palette = Array.from({ length: 16 }, () => [0, 0, 0]);
      this.pos = 0;          // next packet to apply
      this.hOffset = 0; this.vOffset = 0;
      this.dirty = true;
    }

    // Bring the screen to the state at `seconds` into the song.
    render(seconds) {
      const total = Math.floor(this.data.length / PACKET);
      const target = Math.max(0, Math.min(total, Math.floor(seconds * RATE)));
      if (target < this.pos) this.reset();             // seeked backwards: replay from the start
      while (this.pos < target) this.packet(this.pos++ * PACKET);
      if (this.dirty) this.draw();
    }

    // Colour of the border, so the page around the canvas can match it.
    borderColor() { const c = this.palette[this.pixels[0]]; return `rgb(${c[0]},${c[1]},${c[2]})`; }

    packet(o) {
      const d = this.data;
      if ((d[o] & 0x3f) !== 9) return;                  // not a CD+G graphics packet
      const p = d.subarray(o + 4, o + 20);
      switch (d[o + 1] & 0x3f) {
        case 1: this.memoryPreset(p); break;
        case 2: this.borderPreset(p); break;
        case 6: this.tileBlock(p, false); break;
        case 38: this.tileBlock(p, true); break;
        case 20: this.scroll(p, false); break;
        case 24: this.scroll(p, true); break;
        case 30: this.loadColors(p, 0); break;
        case 31: this.loadColors(p, 8); break;
      }
    }

    memoryPreset(p) { this.pixels.fill(p[0] & 15); this.dirty = true; }

    borderPreset(p) {
      const c = p[0] & 15, px = this.pixels;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        if (x < 6 || x >= 294 || y < 12 || y >= 204) px[y * W + x] = c;
      }
      this.dirty = true;
    }

    tileBlock(p, xor) {
      const c0 = p[0] & 15, c1 = p[1] & 15, row = p[2] & 31, col = p[3] & 63;
      if (row >= 18 || col >= 50) return;
      const x0 = col * 6, y0 = row * 12, px = this.pixels;
      for (let i = 0; i < 12; i++) {
        const bits = p[4 + i] & 63, base = (y0 + i) * W + x0;
        for (let j = 0; j < 6; j++) {
          const c = (bits >> (5 - j)) & 1 ? c1 : c0;
          if (xor) px[base + j] ^= c; else px[base + j] = c;
        }
      }
      this.dirty = true;
    }

    loadColors(p, offset) {
      for (let i = 0; i < 8; i++) {
        const hi = p[i * 2] & 63, lo = p[i * 2 + 1] & 63;
        const r = (hi >> 2) & 15, g = ((hi & 3) << 2) | ((lo >> 4) & 3), b = lo & 15;
        this.palette[offset + i] = [r * 17, g * 17, b * 17];
      }
      this.dirty = true;
    }

    scroll(p, copy) {
      const fill = p[0] & 15, h = p[1] & 63, v = p[2] & 63;
      const hCmd = (h >> 4) & 3, vCmd = (v >> 4) & 3;
      this.hOffset = Math.min(h & 7, 5); this.vOffset = Math.min(v & 15, 11);
      const src = this.pixels, out = new Uint8Array(W * H);
      const dx = hCmd === 1 ? 6 : hCmd === 2 ? -6 : 0, dy = vCmd === 1 ? 12 : vCmd === 2 ? -12 : 0;
      if (!dx && !dy) { this.dirty = true; return; }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        let sx = x - dx, sy = y - dy;
        if (copy) { sx = (sx + W) % W; sy = (sy + H) % H; out[y * W + x] = src[sy * W + sx]; }
        else out[y * W + x] = sx < 0 || sx >= W || sy < 0 || sy >= H ? fill : src[sy * W + sx];
      }
      this.pixels = out; this.dirty = true;
    }

    draw() {
      const img = this.image.data, px = this.pixels, pal = this.palette, ho = this.hOffset, vo = this.vOffset;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const sx = Math.min(W - 1, x + ho), sy = Math.min(H - 1, y + vo);
        const c = pal[px[sy * W + sx]], i = (y * W + x) * 4;
        img[i] = c[0]; img[i + 1] = c[1]; img[i + 2] = c[2]; img[i + 3] = 255;
      }
      this.ctx.putImageData(this.image, 0, 0);
      this.dirty = false;
    }
  }

  global.CDGPlayer = CDGPlayer;
})(typeof window !== 'undefined' ? window : globalThis);
