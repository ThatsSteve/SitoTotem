// Copied from studio/assets/js/engine.js by _tools/sync-studio.mjs: change it there, then copy again.
import { tela } from './textures.js';

// Il motore dello Studio render: compone una vista passo dopo passo sulla scheda grafica.
// Ogni passo prende l'immagine composta fin li' e ne cambia una zona. Quattro modi:
//   copia   l'immagine cosi' com'e'
//   delta   un render gia' fatto, portato da un colore all'altro:  out = render + mappa * (nuovo - reso)
//   tinta   colore o trama nuovi con luci e ombre dell'immagine (la regola dei livelli "Colore" + "Luminosita'" dei PSD)
//   scambio un pezzo preso da un altro render (cerchi, pinze, finiture), con la sua trasparenza

const VS = `#version 300 es
in vec2 aPos; out vec2 vUv;
uniform bool uFlip;
void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos.x, uFlip ? -aPos.y : aPos.y, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uPrev, uSrc, uMap, uMask, uTile;
uniform int uMode;
uniform bool uHasMask, uLayer, uHasTile, uShadePrev, uHasMap, uHasSrc;
uniform vec3 uFrom, uTo, uColor;
uniform float uScale, uYref, uCap, uGamma, uSpec;
uniform mat3 uH; uniform vec2 uRep, uSize; uniform vec4 uBox;
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 srgb(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec4 prev = texture(uPrev, vUv);
  vec2 px = vUv * uSize;
  float m = uHasMask ? texture(uMask, vUv).r : 1.0;
  m *= step(uBox.x, px.x) * step(px.x, uBox.z) * step(uBox.y, px.y) * step(px.y, uBox.w);
  vec3 c;
  if (uMode == 0) { c = texture(uSrc, vUv).rgb; m = 1.0; }
  else if (uMode == 1) { c = (uHasSrc ? texture(uSrc, vUv).rgb : prev.rgb) + texture(uMap, vUv).r * uScale * (uTo - uFrom); }
  else if (uMode == 2) {
    vec3 sh = uShadePrev ? prev.rgb : texture(uSrc, vUv).rgb;
    float Y = dot(lin(sh), vec3(0.2126, 0.7152, 0.0722));
    vec3 alb = lin(uColor);
    if (uHasTile) { vec3 p = uH * vec3(px, 1.0); alb = lin(texture(uTile, p.xy / p.z * uRep).rgb); }
    c = srgb(alb * min(pow(Y / uYref, uGamma), uCap) + max(Y - uCap * uYref, 0.0) * uSpec);
  } else if (uMode == 4) {
    // vernice lucida su una base nera: la foto e' quasi solo riflesso (resta com'e'); il colore scelto arriva con la luce
    // diffusa, stimata a parte (mappa sfocata della luce sulla carrozzeria). Nero resta la foto, i colori chiari si accendono.
    vec3 rifl = lin(texture(uSrc, vUv).rgb);
    c = srgb(lin(uColor) * texture(uMap, vUv).r * uScale + rifl);
  } else { vec4 a = texture(uSrc, vUv); c = a.rgb + (uHasMap ? texture(uMap, vUv).r * uScale * (uTo - uFrom) : vec3(0.0)); m = a.a; }
  c = clamp(c, 0.0, 1.0);
  o = uLayer ? vec4(c, m) : vec4(mix(prev.rgb, c, m), 1.0);
}`;

const FS_BLIT = `#version 300 es
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uPrev;
void main() { o = vec4(texture(uPrev, vUv).rgb, 1.0); }`;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, 'aPos');
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const info = gl.getActiveUniform(p, i);
    u[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}

const images = new Map(); // indirizzo -> Promise<ImageBitmap>, condivisa tra i motori
export function loadImage(url) {
  if (url.startsWith('tex:')) return tela(url.slice(4));        // trama generata, non un file
  if (!images.has(url)) {
    images.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.blob(); })
      .then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })));
    if (images.size > 260) images.delete(images.keys().next().value);
  }
  return images.get(url);
}

const yrefs = new Map();
/** La luminanza di riferimento di una zona: il 75° percentile dentro la maschera, in luce lineare. */
export async function yref(shadeUrl, maskUrl, box) {
  const key = `${shadeUrl}|${maskUrl}|${box ?? ''}`;
  if (yrefs.has(key)) return yrefs.get(key);
  const [sh, mk] = await Promise.all([loadImage(shadeUrl), maskUrl ? loadImage(maskUrl) : null]);
  const k = Math.min(1, 480 / sh.width);
  const w = Math.max(1, Math.round(sh.width * k)), h = Math.max(1, Math.round(sh.height * k));
  const cv = new OffscreenCanvas(w, h), cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(sh, 0, 0, w, h);
  const a = cx.getImageData(0, 0, w, h).data;
  let mdata = null;
  if (mk) { cx.clearRect(0, 0, w, h); cx.drawImage(mk, 0, 0, w, h); mdata = cx.getImageData(0, 0, w, h).data; }
  const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const ys = [];
  const b = box ? box.map((v) => v * k) : null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (mdata && mdata[i] < 128) continue;
    if (b && (x < b[0] || x > b[2] || y < b[1] || y > b[3])) continue;
    ys.push(0.2126 * lin(a[i]) + 0.7152 * lin(a[i + 1]) + 0.0722 * lin(a[i + 2]));
  }
  ys.sort((p, q) => p - q);
  const v = ys.length > 10 ? Math.max(ys[Math.floor(ys.length * 0.75)], 1e-4) : 0.18;
  yrefs.set(key, v);
  return v;
}

/** Matrice che porta un pixel dell'immagine nel piano di un quadrilatero (0..1 su entrambi i lati). */
export function quadToUnit(q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
  // dal quadrato all'immagine, per righe
  const M = [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
  const [a, b, c, d, e, f, i, j, k] = M;
  const A = e * k - f * j, B = c * j - b * k, C = b * f - c * e, D = f * i - d * k, E = a * k - c * i, F = c * d - a * f,
    G = d * j - e * i, Hh = b * i - a * j, K = a * e - b * d;
  return [A, B, C, D, E, F, G, Hh, K]; // dall'immagine al quadrato, per righe (a meno di un fattore)
}

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) throw new Error('Questo browser non offre WebGL2: lo Studio non può comporre i render.');
    this.gl = gl;
    this.main = program(gl, VS, FS);
    this.blit = program(gl, VS, FS_BLIT);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.tex = new Map();
    this.fbo = [];
    this.size = [0, 0];
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.ticket = 0;
  }

  async texture(url, tile) {
    const key = url + (tile ? `#${tile}` : '');
    if (this.tex.has(key)) { const t = this.tex.get(key); this.tex.delete(key); this.tex.set(key, t); return t; }
    const bmp = await loadImage(url);
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    if (tile) {
      const wrap = tile === 'specchio' ? gl.MIRRORED_REPEAT : gl.REPEAT;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this.tex.set(key, t);
    if (this.tex.size > 90) { const [old, tt] = this.tex.entries().next().value; gl.deleteTexture(tt); this.tex.delete(old); }
    return t;
  }

  resize(w, h) {
    if (this.size[0] === w && this.size[1] === h) return;
    const gl = this.gl;
    this.canvas.width = w; this.canvas.height = h;
    for (const f of this.fbo) { gl.deleteFramebuffer(f.fb); gl.deleteTexture(f.tex); }
    this.fbo = [0, 1, 2].map(() => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { fb, tex };
    });
    this.size = [w, h];
  }

  /** Prepara tutte le immagini dei passi (i tempi morti stanno qui), poi li disegna in un colpo. */
  async render(view, passes, { layers = false } = {}) {
    const ticket = ++this.ticket;
    const need = await Promise.all(passes.map(async (p) => ({
      src: p.src ? await this.texture(p.src) : null,
      map: p.map ? await this.texture(p.map) : null,
      mask: p.mask ? await this.texture(p.mask) : null,
      tile: p.tile ? await this.texture(p.tile.url, p.tile.specchio ? 'specchio' : 'ripeti') : null,
      yref: p.mode === 'tinta' ? (await yref(p.yrefFrom, p.yrefMask ?? p.mask, p.yrefMask ? null : p.box)) * (p.esposizione ?? 1) : 1,
    })));
    if (ticket !== this.ticket) return null;   // nel frattempo e' stata chiesta un'altra immagine
    const gl = this.gl, { p: prog, u } = this.main, [w, h] = [view.w, view.h];
    this.resize(w, h);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.BLEND);
    gl.useProgram(prog);
    gl.uniform1i(u.uPrev, 0); gl.uniform1i(u.uSrc, 1); gl.uniform1i(u.uMap, 2); gl.uniform1i(u.uMask, 3); gl.uniform1i(u.uTile, 4);
    gl.uniform2f(u.uSize, w, h);
    gl.uniform1i(u.uFlip, 0);
    const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t ?? null); };
    let cur = 0;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[0].fb);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    const out = [];
    const MODES = { copia: 0, delta: 1, tinta: 2, scambio: 3, lucida: 4 };
    passes.forEach((p, i) => {
      const n = need[i];
      const draw = (target, layer) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
        bind(0, this.fbo[cur].tex); bind(1, n.src); bind(2, n.map); bind(3, n.mask); bind(4, n.tile);
        gl.uniform1i(u.uMode, MODES[p.mode]);
        gl.uniform1i(u.uHasMask, n.mask ? 1 : 0);
        gl.uniform1i(u.uLayer, layer ? 1 : 0);
        gl.uniform1i(u.uHasTile, n.tile ? 1 : 0);
        gl.uniform1i(u.uHasMap, n.map ? 1 : 0);
        gl.uniform1i(u.uHasSrc, n.src ? 1 : 0);
        gl.uniform1i(u.uShadePrev, p.shadePrev ? 1 : 0);
        gl.uniform3fv(u.uFrom, p.from ?? [0, 0, 0]); gl.uniform3fv(u.uTo, p.to ?? [0, 0, 0]); gl.uniform3fv(u.uColor, p.color ?? [0.5, 0.5, 0.5]);
        gl.uniform1f(u.uScale, p.scale ?? 2); gl.uniform1f(u.uYref, n.yref); gl.uniform1f(u.uCap, p.cap ?? 1.8); gl.uniform1f(u.uGamma, p.gamma ?? 1); gl.uniform1f(u.uSpec, p.spec ?? 1);
        const H = p.H ?? [1, 0, 0, 0, 1, 0, 0, 0, 1];
        gl.uniformMatrix3fv(u.uH, false, [H[0], H[3], H[6], H[1], H[4], H[7], H[2], H[5], H[8]]);
        gl.uniform2fv(u.uRep, p.rep ?? [1, 1]);
        gl.uniform4fv(u.uBox, p.box ?? [-1, -1, 1e6, 1e6]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      if (layers) {
        draw(this.fbo[2], true);
        const px = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        out.push({ nome: p.nome ?? p.mode, mode: p.mode, rgba: px });
      }
      const next = cur === 0 ? 1 : 0;
      draw(this.fbo[next], false);
      cur = next;
    });
    this.last = cur;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(this.blit.p);
    gl.uniform1i(this.blit.u.uPrev, 0); gl.uniform1i(this.blit.u.uFlip, 1);
    bind(0, this.fbo[cur].tex);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return layers ? out : true;
  }

  /** I pixel dell'immagine composta, dall'alto in basso (RGBA). */
  pixels() {
    const gl = this.gl, [w, h] = this.size, px = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[this.last].fb);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return px;
  }

  blob(type = 'image/png', quality) {
    return new Promise((res) => this.canvas.toBlob(res, type, quality));
  }
}
