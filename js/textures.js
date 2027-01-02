// =========================================================================
// 镇平县第一高级中学 · 3D 校园漫游（超清重制版 v6）
// js/textures.js — 1024–2048px 超清 PBR 法线/粗糙度/金属度贴图 + 16x 各向异性 + 防黑边植物叶片
// =========================================================================
(function () {
  'use strict';

  let maxAniso = 16;
  function setMaxAnisotropy(val) {
    maxAniso = Math.max(4, Math.min(16, val || 16));
  }

  function setupTex(cvs, repeatX, repeatY, isColor) {
    const tex = new THREE.CanvasTexture(cvs);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (repeatX !== undefined && repeatY !== undefined) tex.repeat.set(repeatX, repeatY);
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }

  // Fast crisp deterministic PRNG for sharp reproducible detail
  function makeRng(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  function addNoise(ctx, w, h, count, alphaMax, sizeMax, rng) {
    const r = rng || Math.random;
    for (let i = 0; i < count; i++) {
      const dark = r() > 0.5;
      const a = r() * alphaMax;
      ctx.fillStyle = dark ? `rgba(0,0,0,${a.toFixed(3)})` : `rgba(255,255,255,${a.toFixed(3)})`;
      ctx.fillRect(r() * w, r() * h, 1 + r() * sizeMax, 1 + r() * sizeMax);
    }
  }

  // Sobel Heightmap -> Crisp Tangent-Space Normal Map
  function heightToNormalCanvas(heightCanvas, strength = 2.8) {
    const w = heightCanvas.width, h = heightCanvas.height;
    const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    const octx = out.getContext('2d');
    const dstImg = octx.createImageData(w, h);
    const dst = dstImg.data;
    const getH = (x, y) => src[((((y % h) + h) % h) * w + (((x % w) + w) % w)) * 4] / 255;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tl = getH(x - 1, y - 1), t = getH(x, y - 1), tr = getH(x + 1, y - 1);
        const l  = getH(x - 1, y),                         r  = getH(x + 1, y);
        const bl = getH(x - 1, y + 1), b = getH(x, y + 1), br = getH(x + 1, y + 1);
        const dx = (tr + 2 * r + br - tl - 2 * l - bl) * strength;
        const dy = (bl + 2 * b + br - tl - 2 * t - tr) * strength;
        const inv = 1.0 / Math.hypot(dx, dy, 1.0);
        const idx = (y * w + x) * 4;
        dst[idx]     = Math.round((-dx * inv * 0.5 + 0.5) * 255);
        dst[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
        dst[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
        dst[idx + 3] = 255;
      }
    }
    octx.putImageData(dstImg, 0, 0);
    return out;
  }

  // Alpha bleed dilation: prevents dark/gray mipmap halos around alpha-cutout leaves & grass!
  function applyAlphaColorBleed(cvs, fillR, fillG, fillB) {
    const ctx = cvs.getContext('2d');
    const img = ctx.getImageData(0, 0, cvs.width, cvs.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 8) {
        d[i] = fillR; d[i + 1] = fillG; d[i + 2] = fillB;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // =========================================================================
  // 1. ULTRA-HD 1024x1024 MASONRY WALL & ARCHITECTURAL FACADE PBR BUNDLES
  // =========================================================================
  function createMasonryWallBundle(baseHex = '#d3a697', mortarHex = '#a98578', tileW = 48, tileH = 20) {
    const w = 1024, h = 1024;
    const rng = makeRng(10241);
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const hcvs = document.createElement('canvas'); hcvs.width = w; hcvs.height = h;
    const hctx = hcvs.getContext('2d');
    const rcvs = document.createElement('canvas'); rcvs.width = w; rcvs.height = h;
    const rctx = rcvs.getContext('2d');

    ctx.fillStyle = mortarHex; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#5a5a5a'; hctx.fillRect(0, 0, w, h);
    rctx.fillStyle = 'rgb(245,245,245)'; rctx.fillRect(0, 0, w, h);

    // Individual ceramic-stone facade bricks with subtle shade/roughness variation
    const baseC = new THREE.Color(baseHex);
    const rows = Math.ceil(h / tileH);
    const cols = Math.ceil(w / tileW);
    for (let r = 0; r < rows; r++) {
      const y = r * tileH;
      const off = (r % 2) * (tileW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * tileW + off;
        const delta = (rng() - 0.5) * 0.11;
        const rc = Math.min(255, Math.max(0, Math.round((baseC.r + delta) * 255)));
        const gc = Math.min(255, Math.max(0, Math.round((baseC.g + delta * 0.9) * 255)));
        const bc = Math.min(255, Math.max(0, Math.round((baseC.b + delta * 0.85) * 255)));
        ctx.fillStyle = `rgb(${rc},${gc},${bc})`;
        ctx.fillRect(x + 2.2, y + 2.2, tileW - 4.0, tileH - 4.0);
        // Subtle top bevel highlight & bottom shadow for crisp ceramic-stone depth
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x + 2.2, y + 2.2, tileW - 4.0, 2.2);
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(x + 2.2, y + tileH - 4.0, tileW - 4.0, 2.0);

        const hv = Math.round(186 + rng() * 52);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x + 2.2, y + 2.2, tileW - 4.0, tileH - 4.0);
        // Subtle recessed mortar shadow AO border for crisp brick relief
        ctx.strokeStyle = 'rgba(28, 18, 14, 0.14)';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(x + 2.2, y + 2.2, tileW - 4.0, tileH - 4.0);

        const rv = Math.round(198 + rng() * 46);
        rctx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rctx.fillRect(x + 2.2, y + 2.2, tileW - 4.0, tileH - 4.0);
      }
    }
    addNoise(ctx, w, h, 22000, 0.052, 2, rng);
    addNoise(hctx, w, h, 14000, 0.085, 2, rng);

    return {
      map: setupTex(cvs, 1, 1, true),
      normalMap: setupTex(heightToNormalCanvas(hcvs, 3.0), 1, 1, false),
      roughnessMap: setupTex(rcvs, 1, 1, false)
    };
  }

  // Ultra-HD 1024x512 Building Facade (Crisp Masonry + Deep Classroom Interior + Mirror Glass!)
  function createFacadeBundle(opts) {
    const {
      wallColor = '#d3a697',
      plinthColor = '#887870',
      bandColor = '#efe4dc',
      accentColor = '#9b6b5c',
      floors = 5,
      cols = 10,
      winTop = '#6c9db0',
      winBot = '#19303c',
      frameColor = '#253238',
      nightGlow = '#ffde8a',
      style = 'teach'
    } = opts;

    const w = 1024, h = 512;
    const rng = makeRng(floors * 997 + cols * 37);
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const hcvs = document.createElement('canvas'); hcvs.width = w; hcvs.height = h;
    const hctx = hcvs.getContext('2d');
    const rcvs = document.createElement('canvas'); rcvs.width = w; rcvs.height = h;
    const rctx = rcvs.getContext('2d');
    const mcvs = document.createElement('canvas'); mcvs.width = w; mcvs.height = h;
    const mctx = mcvs.getContext('2d');
    const ecvs = document.createElement('canvas'); ecvs.width = w; ecvs.height = h;
    const ectx = ecvs.getContext('2d');

    ctx.fillStyle = wallColor; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#c8c8c8'; hctx.fillRect(0, 0, w, h);
    rctx.fillStyle = 'rgb(232,232,232)'; rctx.fillRect(0, 0, w, h);
    mctx.fillStyle = 'rgb(8,8,8)'; mctx.fillRect(0, 0, w, h);
    ectx.fillStyle = '#000000'; ectx.fillRect(0, 0, w, h);

    // Crisp individual stone/brick courses across 1024x512 wall
    const bH = 8, bW = 24;
    const baseC = new THREE.Color(wallColor);
    for (let y = 0; y < h; y += bH) {
      const off = ((y / bH) % 2) * (bW * 0.5);
      for (let x = -bW; x < w; x += bW) {
        const d = (rng() - 0.5) * 0.055;
        ctx.fillStyle = `rgb(${Math.round((baseC.r + d) * 255)},${Math.round((baseC.g + d) * 255)},${Math.round((baseC.b + d) * 255)})`;
        ctx.fillRect(x + off + 1, y + 1, bW - 2, bH - 2);
        const hv = Math.round(188 + rng() * 34);
        hctx.fillStyle = `rgb(${hv},${hv},${hv})`;
        hctx.fillRect(x + off + 1, y + 1, bW - 2, bH - 2);
      }
    }
    addNoise(ctx, w, h, 10000, 0.035, 2, rng);

    const fh = h / floors;
    const cw = w / cols;

    // Ground dressed-stone plinth with beveled ashlar blocks & damp-proof base darkening
    ctx.fillStyle = plinthColor; ctx.fillRect(0, h - fh * 0.9, w, fh * 0.9);
    hctx.fillStyle = '#dcdcdc'; hctx.fillRect(0, h - fh * 0.9, w, fh * 0.9);
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2;
    for (let c = 0; c < cols * 2; c++) {
      ctx.beginPath(); ctx.moveTo(c * cw / 2, h - fh * 0.9); ctx.lineTo(c * cw / 2, h); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(20,16,14,0.22)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, h - fh * 0.45); ctx.lineTo(w, h - fh * 0.45); ctx.stroke();
    const baseAO = ctx.createLinearGradient(0, h - fh * 0.36, 0, h);
    baseAO.addColorStop(0, 'rgba(18,16,14,0.0)');
    baseAO.addColorStop(1, 'rgba(18,16,14,0.34)');
    ctx.fillStyle = baseAO; ctx.fillRect(0, h - fh * 0.36, w, fh * 0.36);

    // Subtle vertical rain-weathering streaks for authentic photographic realism
    for (let s = 0; s < 38; s++) {
      const sx = rng() * w, sw = 10 + rng() * 28, sh = 40 + rng() * 140;
      const wg = ctx.createLinearGradient(0, 0, 0, sh);
      wg.addColorStop(0, 'rgba(38, 30, 24, 0.09)');
      wg.addColorStop(1, 'rgba(38, 30, 24, 0.0)');
      ctx.fillStyle = wg;
      ctx.fillRect(sx, 0, sw, sh);
    }

    if (style === 'library') {
      ctx.fillStyle = '#f2efe9'; ctx.fillRect(0, 0, w, h);
      hctx.fillStyle = '#e8e8e8'; hctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 24) {
        ctx.fillStyle = '#294859'; ctx.fillRect(x + 7, fh * 0.12, 14, h - fh * 0.24);
        hctx.fillStyle = '#222222'; hctx.fillRect(x + 7, fh * 0.12, 14, h - fh * 0.24);
        rctx.fillStyle = 'rgb(20,20,20)'; rctx.fillRect(x + 7, fh * 0.12, 14, h - fh * 0.24);
        mctx.fillStyle = 'rgb(205,205,205)'; mctx.fillRect(x + 7, fh * 0.12, 14, h - fh * 0.24);
        ctx.fillStyle = '#fbfaf7'; ctx.fillRect(x, 0, 7, h);
        hctx.fillStyle = '#ffffff'; hctx.fillRect(x, 0, 7, h);
        if (rng() > 0.35) { ectx.fillStyle = '#ffeab0'; ectx.fillRect(x + 7, fh * 0.18, 12, h - fh * 0.36); }
      }
      for (let r = 0; r < floors; r++) {
        ctx.fillStyle = '#e4dfd6'; ctx.fillRect(0, r * fh, w, 14);
        hctx.fillStyle = '#ffffff'; hctx.fillRect(0, r * fh, w, 14);
      }
      return {
        map: setupTex(cvs, 1, 1, true),
        normalMap: setupTex(heightToNormalCanvas(hcvs, 3.2), 1, 1, false),
        roughnessMap: setupTex(rcvs, 1, 1, false),
        metalnessMap: setupTex(mcvs, 1, 1, false),
        emissiveMap: setupTex(ecvs, 1, 1, true)
      };
    }

    for (let r = 0; r < floors; r++) {
      const y = r * fh;
      const isGround = (r === floors - 1);

      // Floor string-course + soft architectural downward AO gradient
      ctx.fillStyle = accentColor; ctx.fillRect(0, y, w, 4);
      ctx.fillStyle = bandColor; ctx.fillRect(0, y + 4, w, 9);
      hctx.fillStyle = '#ffffff'; hctx.fillRect(0, y, w, 13);
      const beltAO = ctx.createLinearGradient(0, y + 13, 0, y + 32);
      beltAO.addColorStop(0, 'rgba(20,14,12,0.28)');
      beltAO.addColorStop(1, 'rgba(20,14,12,0.0)');
      ctx.fillStyle = beltAO; ctx.fillRect(0, y + 13, w, 19);

      for (let c = 0; c < cols; c++) {
        const x = c * cw;

        if (style === 'dorm') {
          const px = cw * 0.08, py = fh * 0.15, ww = cw * 0.84, wh = fh * 0.74;
          // Deep shaded balcony alcove interior
          const alcG = ctx.createLinearGradient(0, y + py, 0, y + py + wh);
          alcG.addColorStop(0, '#362b26'); alcG.addColorStop(1, '#5d4d46');
          ctx.fillStyle = alcG; ctx.fillRect(x + px, y + py, ww, wh);
          hctx.fillStyle = '#121212'; hctx.fillRect(x + px, y + py, ww, wh);

          // Sliding glass balcony doors (mirror glossy)
          const dg = ctx.createLinearGradient(0, y + py, 0, y + py + wh * 0.85);
          dg.addColorStop(0, winTop); dg.addColorStop(0.5, '#355c6e'); dg.addColorStop(1, winBot);
          ctx.fillStyle = dg; ctx.fillRect(x + px + 8, y + py + 6, ww * 0.62, wh * 0.86);
          rctx.fillStyle = 'rgb(22,22,22)'; rctx.fillRect(x + px + 8, y + py + 6, ww * 0.62, wh * 0.86);
          mctx.fillStyle = 'rgb(200,200,200)'; mctx.fillRect(x + px + 8, y + py + 6, ww * 0.62, wh * 0.86);

          // Soft pleated dormer curtains & sliding aluminum door frame
          ctx.fillStyle = rng() > 0.45 ? 'rgba(255,244,228,0.34)' : 'rgba(220,236,252,0.28)';
          ctx.fillRect(x + px + 10, y + py + 8, ww * 0.17, wh * 0.80);
          ctx.fillStyle = 'rgba(180,165,150,0.20)';
          ctx.fillRect(x + px + 14, y + py + 8, 3, wh * 0.80);
          ctx.fillRect(x + px + 21, y + py + 8, 3, wh * 0.80);
          ctx.fillStyle = '#d1d5db'; ctx.fillRect(x + px + 8 + ww * 0.31, y + py + 6, 3.5, wh * 0.86);
          ctx.strokeStyle = '#334155'; ctx.lineWidth = 3; ctx.strokeRect(x + px + 8, y + py + 6, ww * 0.62, wh * 0.86);

          // Crisp detailed AC outdoor unit with fan grille
          const ax = x + px + ww * 0.73, ay = y + py + wh * 0.40, aw = ww * 0.23, ah = wh * 0.36;
          ctx.fillStyle = '#e5e7eb'; ctx.fillRect(ax, ay, aw, ah);
          ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5; ctx.strokeRect(ax, ay, aw, ah);
          hctx.fillStyle = '#dcdcdc'; hctx.fillRect(ax, ay, aw, ah);
          ctx.fillStyle = '#374151';
          ctx.beginPath(); ctx.arc(ax + aw * 0.42, ay + ah * 0.5, Math.min(aw, ah) * 0.34, 0, Math.PI * 2); ctx.fill();

          if (!isGround) {
            ctx.fillStyle = '#eee7df'; ctx.fillRect(x + px - 2, y + py + wh * 0.63, ww + 4, wh * 0.37);
            hctx.fillStyle = '#f6f6f6'; hctx.fillRect(x + px - 2, y + py + wh * 0.63, ww + 4, wh * 0.37);
            rctx.fillStyle = 'rgb(225,225,225)'; rctx.fillRect(x + px - 2, y + py + wh * 0.63, ww + 4, wh * 0.37);
            mctx.fillStyle = 'rgb(10,10,10)'; mctx.fillRect(x + px - 2, y + py + wh * 0.63, ww + 4, wh * 0.37);
            ctx.fillStyle = '#ffffff'; ctx.fillRect(x + px - 2, y + py + wh * 0.55, ww + 4, 5);
          }

          if (rng() > 0.34) {
            ectx.fillStyle = rng() > 0.25 ? nightGlow : '#e0f2fe';
            ectx.fillRect(x + px + 10, y + py + 8, ww * 0.58, wh * 0.48);
          }
          continue;
        }

        // Crisp 1024px Recessed Classroom Windows with Interior Ceiling Lights & Reflections!
        const padX = 0.11, padY = 0.18;
        const ww = cw * (1 - padX * 2), wh = fh * 0.64;
        const wx = x + cw * padX, wy = y + fh * padY;

        // Concrete sunshade lintel + deep drop shadow
        ctx.fillStyle = '#f2ece5'; ctx.fillRect(wx - 4, wy - 9, ww + 8, 8);
        hctx.fillStyle = '#ffffff'; hctx.fillRect(wx - 4, wy - 9, ww + 8, 8);
        ctx.fillStyle = 'rgba(0,0,0,0.34)'; ctx.fillRect(wx - 2, wy - 1, ww + 4, 7);

        // Deep dark recessed aluminum window surround
        ctx.fillStyle = frameColor; ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
        hctx.fillStyle = '#101010'; hctx.fillRect(wx, wy, ww, wh);

        // Glass gradient + classroom interior depth (ceiling strip lights + subtle blinds!)
        const gg = ctx.createLinearGradient(0, wy, 0, wy + wh);
        gg.addColorStop(0, winTop); gg.addColorStop(0.42, '#356072'); gg.addColorStop(1, winBot);
        ctx.fillStyle = gg; ctx.fillRect(wx, wy, ww, wh);
        rctx.fillStyle = 'rgb(18,18,18)'; rctx.fillRect(wx, wy, ww, wh);
        mctx.fillStyle = 'rgb(215,215,215)'; mctx.fillRect(wx, wy, ww, wh);

        // Interior classroom ceiling light grid + subtle blackboard/desk silhouettes!
        ctx.fillStyle = 'rgba(240, 248, 255, 0.32)';
        ctx.fillRect(wx + ww * 0.14, wy + wh * 0.10, ww * 0.72, 3);
        ctx.fillRect(wx + ww * 0.22, wy + wh * 0.23, ww * 0.56, 2);
        ctx.fillStyle = 'rgba(12, 24, 34, 0.28)';
        ctx.fillRect(wx + ww * 0.12, wy + wh * 0.74, ww * 0.76, wh * 0.24);
        ctx.fillStyle = 'rgba(24, 48, 42, 0.34)';
        ctx.fillRect(wx + ww * 0.24, wy + wh * 0.48, ww * 0.52, wh * 0.20);
        // Varied venetian blinds or pulled curtain per bay
        if (rng() > 0.35) {
          const bDrop = 0.24 + rng() * 0.58;
          ctx.fillStyle = 'rgba(248,242,232,0.20)';
          ctx.fillRect(wx + 2, wy + 2, ww * 0.22, wh * bDrop);
        }
        // Crisp diagonal sky glint
        ctx.fillStyle = 'rgba(255,255,255,0.26)';
        ctx.beginPath(); ctx.moveTo(wx + ww * 0.08, wy); ctx.lineTo(wx + ww * 0.36, wy); ctx.lineTo(wx + ww * 0.14, wy + wh); ctx.lineTo(wx, wy + wh); ctx.closePath(); ctx.fill();

        // Crisp 3-pane aluminum mullions & transom bars
        ctx.fillStyle = frameColor;
        ctx.fillRect(wx + ww * 0.33, wy, 3.2, wh);
        ctx.fillRect(wx + ww * 0.67, wy, 3.2, wh);
        ctx.fillRect(wx, wy + wh * 0.64, ww, 3.5);
        hctx.fillStyle = '#909090';
        hctx.fillRect(wx + ww * 0.33, wy, 3.2, wh);
        hctx.fillRect(wx + ww * 0.67, wy, 3.2, wh);
        hctx.fillRect(wx, wy + wh * 0.64, ww, 3.5);

        // Crisp bevel window sill
        ctx.fillStyle = bandColor; ctx.fillRect(wx - 5, wy + wh + 2, ww + 10, 6);
        hctx.fillStyle = '#ffffff'; hctx.fillRect(wx - 5, wy + wh + 2, ww + 10, 6);

        if (rng() < 0.64) {
          ectx.fillStyle = rng() > 0.35 ? '#eef6ff' : '#ffe8a8';
          ectx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        }
      }
    }

    return {
      map: setupTex(cvs, 1, 1, true),
      normalMap: setupTex(heightToNormalCanvas(hcvs, 3.4), 1, 1, false),
      roughnessMap: setupTex(rcvs, 1, 1, false),
      metalnessMap: setupTex(mcvs, 1, 1, false),
      emissiveMap: setupTex(ecvs, 1, 1, true)
    };
  }

  // Ultra-HD 1024x1024 Reflective Blue-Green Curtain Wall with Visible Interior Floors! (Photos 1, 2, 3)
  function createGateCurtainWallBundle() {
    const w = 1024, h = 1024;
    const rng = makeRng(7711);
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const hcvs = document.createElement('canvas'); hcvs.width = w; hcvs.height = h;
    const hctx = hcvs.getContext('2d');
    const rcvs = document.createElement('canvas'); rcvs.width = w; rcvs.height = h;
    const rctx = rcvs.getContext('2d');
    const mcvs = document.createElement('canvas'); mcvs.width = w; mcvs.height = h;
    const mctx = mcvs.getContext('2d');
    const ecvs = document.createElement('canvas'); ecvs.width = w; ecvs.height = h;
    const ectx = ecvs.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#85b2bc'); grad.addColorStop(0.45, '#4b7882'); grad.addColorStop(1, '#1d3942');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#242424'; hctx.fillRect(0, 0, w, h);
    rctx.fillStyle = 'rgb(14,14,14)'; rctx.fillRect(0, 0, w, h);
    mctx.fillStyle = 'rgb(225,225,225)'; mctx.fillRect(0, 0, w, h);
    ectx.fillStyle = '#000'; ectx.fillRect(0, 0, w, h);

    const floors = 5, cols = 8;
    const fh = h / floors, cw = w / cols;
    for (let r = 0; r < floors; r++) {
      const y = r * fh;
      // Frosted pale blue-gray inter-floor spandrel slab
      ctx.fillStyle = '#a4bcc1'; ctx.fillRect(0, y, w, fh * 0.14);
      hctx.fillStyle = '#ececec'; hctx.fillRect(0, y, w, fh * 0.15);
      rctx.fillStyle = 'rgb(105,105,105)'; rctx.fillRect(0, y, w, fh * 0.15);
      // Interior office ceiling lights peeking subtly behind transparent glass
      ctx.fillStyle = 'rgba(245, 250, 235, 0.18)';
      ctx.fillRect(16, y + fh * 0.22, w - 32, 6);
      ctx.fillStyle = '#203237';
      ctx.fillRect(0, y + fh * 0.14, w, 7);
      ctx.fillRect(0, y + fh * 0.48, w, 5);
      ctx.fillRect(0, y + fh * 0.78, w, 4);
      hctx.fillStyle = '#ffffff';
      hctx.fillRect(0, y + fh * 0.48, w, 5);

      for (let c = 0; c < cols; c++) {
        const x = c * cw;
        ctx.fillStyle = '#1b2e33'; ctx.fillRect(x, y, 8, fh);
        hctx.fillStyle = '#ffffff'; hctx.fillRect(x, y, 8, fh);
        rctx.fillStyle = 'rgb(90,90,90)'; rctx.fillRect(x, y, 8, fh);
        if ((r + c) % 3 === 0) {
          ctx.fillStyle = 'rgba(235,250,255,0.16)'; ctx.fillRect(x + 8, y + fh * 0.16, cw - 9, fh * 0.8);
        }
        if (rng() > 0.4) {
          ectx.fillStyle = '#ffeab0'; ectx.fillRect(x + 10, y + fh * 0.2, cw - 14, fh * 0.72);
        }
      }
    }
    return {
      map: setupTex(cvs, 1, 1, true),
      normalMap: setupTex(heightToNormalCanvas(hcvs, 3.0), 1, 1, false),
      roughnessMap: setupTex(rcvs, 1, 1, false),
      metalnessMap: setupTex(mcvs, 1, 1, false),
      emissiveMap: setupTex(ecvs, 1, 1, true)
    };
  }

  // =========================================================================
  // 2. ULTRA-HD 1024x1024 BOTANICAL FOLIAGE, BARK & 3D GRASS BLADE TEXTURES
  // =========================================================================
  function createBroadleafSprayTexture() {
    const s = 1024;
    const rng = makeRng(42199);
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, s, s);

    // Fine branching woody twigs with bark shading
    ctx.strokeStyle = '#473425'; ctx.lineCap = 'round';
    [
      [512, 920, 512, 230, 12], [512, 720, 220, 420, 8], [512, 700, 804, 400, 8],
      [512, 520, 280, 210, 6.5], [512, 500, 744, 220, 6.5],
      [340, 540, 160, 620, 5], [684, 530, 864, 620, 5],
      [380, 350, 230, 340, 4], [644, 340, 794, 330, 4]
    ].forEach(([x1, y1, x2, y2, lw]) => {
      ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    });

    // ~340 crisp, intricate, smaller botanical oval leaves with midribs, lateral veins & sunlit tips!
    const greens = ['#1f4b1d', '#295d23', '#346e2a', '#417f31', '#4f9139', '#60a341', '#73b34b'];
    for (let i = 0; i < 340; i++) {
      const a = rng() * Math.PI * 2;
      const dist = Math.pow(rng(), 0.58) * 395;
      const lx = 512 + Math.cos(a) * dist;
      const ly = 500 + Math.sin(a) * dist * 0.96;
      const ang = a + (rng() - 0.5) * 1.3;
      const rw = 26 + rng() * 26;
      const rh = 11 + rng() * 11;

      const hBias = Math.max(0, Math.min(1, 1 - (ly - 100) / 780));
      const idx = Math.min(greens.length - 1, Math.floor((hBias * 0.65 + rng() * 0.42) * greens.length));

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);

      // Subtle shaded lower half + sunlit upper half per leaf
      const lg = ctx.createLinearGradient(0, -rh, 0, rh);
      lg.addColorStop(0, greens[Math.min(greens.length - 1, idx + 1)]);
      lg.addColorStop(1, greens[Math.max(0, idx - 1)]);
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(-rw, 0);
      ctx.quadraticCurveTo(-rw * 0.1, -rh * 1.35, rw, 0);
      ctx.quadraticCurveTo(-rw * 0.1, rh * 1.35, -rw, 0);
      ctx.closePath();
      ctx.fill();

      // Crisp dark leaf edge contour + pale sunlit midrib & lateral veins
      ctx.strokeStyle = 'rgba(20, 48, 16, 0.35)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.strokeStyle = 'rgba(220, 250, 170, 0.36)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-rw * 0.85, 0); ctx.lineTo(rw * 0.85, 0); ctx.stroke();
      ctx.lineWidth = 0.9;
      for (let v = -0.45; v <= 0.45; v += 0.3) {
        ctx.beginPath(); ctx.moveTo(rw * v, 0); ctx.lineTo(rw * (v + 0.25), -rh * 0.6); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(rw * v, 0); ctx.lineTo(rw * (v + 0.25), rh * 0.6); ctx.stroke();
      }
      ctx.restore();
    }

    applyAlphaColorBleed(cvs, 58, 108, 44);
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return tex;
  }

  function createWillowFrondTexture() {
    const s = 1024;
    const rng = makeRng(88311);
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, s, s);
    const cols = ['#4e8936', '#619e43', '#74b34e', '#86c55b', '#3e732b'];

    // 36 slender cascading weeping willow curtains — dense at crown top, airy swaying tips below!
    for (let st = 0; st < 36; st++) {
      const sx = 34 + (st / 35) * 956 + (rng() - 0.5) * 20;
      const topY = 10 + rng() * 68;
      const botY = 660 + rng() * 345;
      const sway = (rng() - 0.5) * 68;
      ctx.strokeStyle = st % 3 === 0 ? '#688c42' : '#537735';
      ctx.lineWidth = 2.4 + rng() * 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, topY);
      ctx.quadraticCurveTo(sx + sway * 0.45, (topY + botY) * 0.48, sx + sway, botY);
      ctx.stroke();

      for (let y = topY + 14; y < botY - 8; y += 14) {
        const t = (y - topY) / (botY - topY);
        const cx = sx + sway * t * t;
        const leafLen = (1.0 - t * 0.34) * (22 + rng() * 12);
        const leafW = 3.6 + rng() * 1.8;
        [-1, 1].forEach((side) => {
          ctx.save();
          ctx.translate(cx, y);
          ctx.rotate(Math.PI / 2 + side * (0.28 + rng() * 0.32));
          ctx.fillStyle = cols[Math.floor(rng() * cols.length)];
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(leafLen * 0.45, -leafW, leafLen, 0);
          ctx.quadraticCurveTo(leafLen * 0.45, leafW, 0, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        });
      }
    }
    applyAlphaColorBleed(cvs, 86, 136, 56);
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createPineBoughTexture() {
    const s = 1024;
    const rng = makeRng(31911);
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, s, s);
    const cols = ['#1a422a', '#235334', '#2d653e', '#387648', '#153622'];
    for (let b = 0; b < 18; b++) {
      const a = (b / 18) * Math.PI * 2 + (rng() - 0.5) * 0.22;
      const len = 280 + rng() * 170;
      ctx.strokeStyle = '#3d2f22'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(512, 512); ctx.lineTo(512 + Math.cos(a) * len, 512 + Math.sin(a) * len); ctx.stroke();
      for (let d = 36; d < len; d += 10) {
        const bx = 512 + Math.cos(a) * d, by = 512 + Math.sin(a) * d;
        const nLen = 36 + (1 - d / len) * 52;
        [-1, 1].forEach((side) => {
          ctx.strokeStyle = cols[Math.floor(rng() * cols.length)]; ctx.lineWidth = 4.2;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + side * 0.65) * nLen, by + Math.sin(a + side * 0.65) * nLen); ctx.stroke();
        });
      }
    }
    applyAlphaColorBleed(cvs, 34, 78, 50);
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createBambooSprayTexture() {
    const s = 1024;
    const rng = makeRng(77177);
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, s, s);
    const cols = ['#38762d', '#4c8e38', '#60a442', '#2b5e22', '#75b54e'];
    for (let c = 0; c < 5; c++) {
      const bx = 170 + c * 170 + (rng() - 0.5) * 45;
      ctx.strokeStyle = '#5a8b3a'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(bx, 1010); ctx.lineTo(bx + (rng() - 0.5) * 40, 50); ctx.stroke();
      for (let ny = 920; ny > 100; ny -= 128) {
        ctx.strokeStyle = '#cfe0a4'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(bx - 8, ny); ctx.lineTo(bx + 8, ny); ctx.stroke();
        for (let l = 0; l < 9; l++) {
          const side = l % 2 === 0 ? 1 : -1;
          const ang = side * (0.28 + rng() * 0.92) + (side < 0 ? Math.PI : 0);
          ctx.save(); ctx.translate(bx, ny); ctx.rotate(ang);
          ctx.fillStyle = cols[Math.floor(rng() * cols.length)];
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(54, -12, 110 + rng() * 34, 0); ctx.quadraticCurveTo(54, 12, 0, 0); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      }
    }
    applyAlphaColorBleed(cvs, 68, 122, 52);
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // Crisp 512x512 3D Ground Grass Tuft Card (gives real 3D grass blades around tree bases & paths!)
  function createGrassTuftTexture() {
    const s = 512;
    const rng = makeRng(55123);
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, s, s);
    const cols = ['#386b2d', '#498237', '#5a9641', '#6ca84b', '#2e5c24'];
    for (let i = 0; i < 42; i++) {
      const bx = 48 + (i / 41) * 416 + (rng() - 0.5) * 16;
      const topY = 55 + rng() * 210;
      const bend = (rng() - 0.5) * 115;
      const w = 7 + rng() * 7;
      ctx.fillStyle = cols[Math.floor(rng() * cols.length)];
      ctx.beginPath();
      ctx.moveTo(bx - w, 512);
      ctx.quadraticCurveTo(bx + bend * 0.45 - w * 0.3, (512 + topY) / 2, bx + bend, topY);
      ctx.quadraticCurveTo(bx + bend * 0.45 + w * 0.3, (512 + topY) / 2, bx + w, 512);
      ctx.closePath();
      ctx.fill();
    }
    applyAlphaColorBleed(cvs, 68, 118, 50);
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // Ultra-HD 1024x1024 Deeply Fissured Organic Tree Bark Diffuse + Normal Map
  function createBarkBundle() {
    const w = 1024, h = 1024;
    const rng = makeRng(99123);
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const hcvs = document.createElement('canvas'); hcvs.width = w; hcvs.height = h;
    const hctx = hcvs.getContext('2d');

    ctx.fillStyle = '#574435'; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#8e8e8e'; hctx.fillRect(0, 0, w, h);

    // Organic vertical bark ridges & dark deep fissures
    for (let i = 0; i < 420; i++) {
      const x = rng() * w, y = rng() * h, len = 60 + rng() * 220;
      const isFissure = rng() > 0.46;
      ctx.strokeStyle = isFissure ? 'rgba(26,18,12,0.58)' : 'rgba(138,116,96,0.38)';
      hctx.strokeStyle = isFissure ? '#1a1a1a' : '#ececec';
      const lw = isFissure ? (3 + rng() * 6) : (5 + rng() * 10);
      ctx.lineWidth = lw; hctx.lineWidth = lw;
      const bend = (rng() - 0.5) * 18;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + bend, y + len * 0.5, x + bend * 0.4, y + len); ctx.stroke();
      hctx.beginPath(); hctx.moveTo(x, y); hctx.quadraticCurveTo(x + bend, y + len * 0.5, x + bend * 0.4, y + len); hctx.stroke();
    }
    // Subtle moss/lichen flecks & horizontal bark rings
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = 'rgba(92, 118, 72, 0.16)';
      ctx.beginPath(); ctx.ellipse(rng() * w, rng() * h, 8 + rng() * 18, 4 + rng() * 10, 0, 0, Math.PI * 2); ctx.fill();
    }
    addNoise(ctx, w, h, 14000, 0.055, 2, rng);
    return {
      map: setupTex(cvs, 1, 1, true),
      normalMap: setupTex(heightToNormalCanvas(hcvs, 3.8), 1, 1, false)
    };
  }

  // =========================================================================
  // 3. GENSHIN-STYLE ANIME 1024x1024 FACE (Golden-Ratio Almond Jewel Eyes & Clear Brows!)
  // =========================================================================
  function createStudentFaceTexture(isGirl, eyesClosed = false, eyeTheme = 0) {
    const s = 1024;
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    const skin = isGirl ? '#fff0e8' : '#fceae0';
    ctx.fillStyle = skin; ctx.fillRect(0, 0, s, s);

    // 清透额头柔光与微妙脸颊轮廓暖晕
    const foreGlow = ctx.createRadialGradient(512, 220, 24, 512, 260, 290);
    foreGlow.addColorStop(0, 'rgba(255,254,252,0.45)');
    foreGlow.addColorStop(1, 'rgba(255,254,252,0)');
    ctx.fillStyle = foreGlow; ctx.fillRect(180, 20, 664, 420);

    // 柔美蜜桃腮红（位置校准于杏仁眼下方 y=568）
    const blush = (cx, cy) => {
      const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 102);
      g.addColorStop(0, isGirl ? 'rgba(255,148,162,0.34)' : 'rgba(246,162,152,0.18)');
      g.addColorStop(1, 'rgba(255,148,162,0)');
      ctx.fillStyle = g; ctx.fillRect(cx - 102, cy - 102, 204, 204);
      if (isGirl) {
        ctx.fillStyle = 'rgba(255,255,255,0.48)';
        ctx.beginPath(); ctx.ellipse(cx - 16, cy - 10, 9, 4.5, -0.18, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + 12, cy - 4, 5.5, 3.0, -0.18, 0, Math.PI * 2); ctx.fill();
      }
    };
    blush(254, 568); blush(770, 568);

    // 宝石虹膜配色：0=苍穹蓝、1=琥珀金、2=雷光紫、3=碧玉青
    const palettes = [
      { top: '#0f285e', mid: '#2d7ce8', bot: '#7ce8ff', glow: '#e0fcff', pupil: '#09183a' },
      { top: '#542810', mid: '#cc741c', bot: '#ffe26a', glow: '#fff9d6', pupil: '#2e1406' },
      { top: '#351a5c', mid: '#844acc', bot: '#e2a4ff', glow: '#faf0ff', pupil: '#1d0b36' },
      { top: '#0c3f32', mid: '#229c78', bot: '#7bf7c2', glow: '#e2fff2', pupil: '#07211a' }
    ];
    const pal = palettes[eyeTheme % palettes.length];

    // 清晰舒展眉毛（y=335..368，绝不被空气刘海吞没！）
    ctx.strokeStyle = isGirl ? '#5b392c' : '#2a3759';
    ctx.lineWidth = isGirl ? 11 : 15; ctx.lineCap = 'round';
    if (isGirl) {
      ctx.beginPath(); ctx.moveTo(192, 360); ctx.quadraticCurveTo(306, 326, 412, 352); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(612, 352); ctx.quadraticCurveTo(718, 326, 832, 360); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(188, 364); ctx.quadraticCurveTo(308, 332, 420, 356); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(604, 356); ctx.quadraticCurveTo(716, 332, 836, 364); ctx.stroke();
    }

    // 标准一眼眼距（x=304 与 x=720，y=468），斜上扬精雕杏仁宝石眼！
    [304, 720].forEach((ex, idx) => {
      const side = idx === 0 ? -1 : 1; // -1=画面左眼(外眼角向左), +1=画面右眼(外眼角向右)
      const ey = 468;
      if (eyesClosed) {
        ctx.strokeStyle = '#261a1b'; ctx.lineWidth = isGirl ? 17 : 15; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - side * 84, ey + 8);
        ctx.quadraticCurveTo(ex, ey - 32, ex + side * 90, ey + 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(248,148,162,0.34)'; ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(ex - side * 72, ey - 10);
        ctx.quadraticCurveTo(ex, ey - 46, ex + side * 74, ey - 14);
        ctx.stroke();
        return;
      }

      const rx = isGirl ? 104 : 96;
      const ry = isGirl ? 88 : 74;

      // 流畅上扬杏仁眼框路径
      const drawAlmondPath = () => {
        ctx.beginPath();
        ctx.moveTo(ex - side * (rx * 0.94), ey + ry * 0.16);
        ctx.bezierCurveTo(
          ex - side * (rx * 0.56), ey - ry * 1.12,
          ex + side * (rx * 0.62), ey - ry * 1.18,
          ex + side * (rx * 1.04), ey - ry * 0.18
        );
        ctx.bezierCurveTo(
          ex + side * (rx * 0.72), ey + ry * 1.02,
          ex - side * (rx * 0.60), ey + ry * 0.98,
          ex - side * (rx * 0.94), ey + ry * 0.16
        );
        ctx.closePath();
      };

      ctx.save();
      drawAlmondPath();
      ctx.clip();

      // 眼白及上部清透淡紫蓝眼睑投影
      const sg = ctx.createLinearGradient(0, ey - ry, 0, ey + ry);
      sg.addColorStop(0.0, '#c8d2ec');
      sg.addColorStop(0.28, '#f8fbff');
      sg.addColorStop(1.0, '#ffffff');
      ctx.fillStyle = sg; ctx.fillRect(ex - rx * 1.1, ey - ry * 1.1, rx * 2.2, ry * 2.2);

      // 5 层宝石虹膜渐变
      const irX = isGirl ? 64 : 60;
      const irY = isGirl ? 72 : 62;
      const ig = ctx.createLinearGradient(0, ey - irY, 0, ey + irY);
      ig.addColorStop(0.0, pal.top);
      ig.addColorStop(0.28, pal.mid);
      ig.addColorStop(0.76, pal.bot);
      ig.addColorStop(1.0, pal.glow);
      ctx.fillStyle = ig;
      ctx.beginPath(); ctx.ellipse(ex, ey + 6, irX, irY, 0, 0, Math.PI * 2); ctx.fill();

      // 虹膜外圈深邃包边
      ctx.strokeStyle = pal.top; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.ellipse(ex, ey + 6, irX - 2, irY - 2, 0, 0, Math.PI * 2); ctx.stroke();

      // 放射状细微宝石星纹
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2.5;
      for (let r = 0; r < 14; r++) {
        const ang = (r / 14) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(ex + Math.cos(ang) * irX * 0.42, ey + 6 + Math.sin(ang) * irY * 0.42);
        ctx.lineTo(ex + Math.cos(ang) * irX * 0.88, ey + 6 + Math.sin(ang) * irY * 0.88);
        ctx.stroke();
      }

      // 底部发光晶月牙
      ctx.fillStyle = pal.glow; ctx.globalAlpha = 0.86;
      ctx.beginPath(); ctx.ellipse(ex, ey + irY * 0.56, irX * 0.72, irY * 0.28, 0, 0, Math.PI); ctx.fill();
      ctx.globalAlpha = 1.0;

      // 精致菱形深瞳孔
      const pW = irX * 0.34, pH = irY * 0.40, py = ey + 2;
      ctx.fillStyle = pal.pupil;
      ctx.beginPath();
      ctx.moveTo(ex, py - pH); ctx.lineTo(ex + pW, py); ctx.lineTo(ex, py + pH); ctx.lineTo(ex - pW, py);
      ctx.closePath(); ctx.fill();

      // 上睫毛柔和遮影
      ctx.fillStyle = 'rgba(20, 16, 40, 0.24)';
      ctx.fillRect(ex - rx * 1.1, ey - ry * 1.1, rx * 2.2, ry * 0.56);

      // 主大圆高光 + 左下辅高光 + 右下四角星光！
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(ex - 26, ey - 20, 22, 16, -0.32, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.beginPath(); ctx.arc(ex - 30, ey + 24, 9.5, 0, Math.PI * 2); ctx.fill();
      const sx = ex + side * 22, sy = ey + 28, sr = isGirl ? 16 : 13;
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.beginPath();
      ctx.moveTo(sx, sy - sr);
      ctx.quadraticCurveTo(sx + sr * 0.18, sy - sr * 0.18, sx + sr, sy);
      ctx.quadraticCurveTo(sx + sr * 0.18, sy + sr * 0.18, sx, sy + sr);
      ctx.quadraticCurveTo(sx - sr * 0.18, sy + sr * 0.18, sx - sr, sy);
      ctx.quadraticCurveTo(sx - sr * 0.18, sy - sr * 0.18, sx, sy - sr);
      ctx.closePath(); ctx.fill();
      ctx.restore();

      // 暖粉/浅珊瑚眼影晕染
      ctx.strokeStyle = isGirl ? 'rgba(232,126,120,0.40)' : 'rgba(198,128,118,0.20)';
      ctx.lineWidth = isGirl ? 15 : 9; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - side * (rx * 0.88), ey - ry * 0.06);
      ctx.bezierCurveTo(
        ex - side * (rx * 0.50), ey - ry * 1.24,
        ex + side * (rx * 0.66), ey - ry * 1.28,
        ex + side * (rx * 1.12), ey - ry * 0.30
      );
      ctx.stroke();

      // 内细外粗精致上睫毛与外眼角双尾睫
      ctx.strokeStyle = '#201618'; ctx.lineWidth = isGirl ? 24 : 20; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - side * (rx * 0.94), ey + ry * 0.14);
      ctx.bezierCurveTo(
        ex - side * (rx * 0.56), ey - ry * 1.12,
        ex + side * (rx * 0.62), ey - ry * 1.18,
        ex + side * (rx * 1.06), ey - ry * 0.20
      );
      ctx.stroke();
      ctx.lineWidth = isGirl ? 10 : 8;
      ctx.beginPath();
      ctx.moveTo(ex + side * (rx * 0.96), ey - ry * 0.32);
      ctx.lineTo(ex + side * (rx * 1.24), ey - ry * 0.56);
      ctx.stroke();
      if (isGirl) {
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(ex + side * (rx * 0.90), ey - ry * 0.52);
        ctx.lineTo(ex + side * (rx * 1.14), ey - ry * 0.78);
        ctx.stroke();
      }

      // 柔和下眼线、卧蚕提亮与优雅双眼皮褶线
      ctx.strokeStyle = '#5c403c'; ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(ex - side * (rx * 0.54), ey + ry * 0.78);
      ctx.quadraticCurveTo(ex, ey + ry * 0.96, ex + side * (rx * 0.58), ey + ry * 0.70);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(ex - side * (rx * 0.42), ey + ry * 1.06);
      ctx.quadraticCurveTo(ex, ey + ry * 1.18, ex + side * (rx * 0.44), ey + ry * 1.02);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(130, 86, 76, 0.52)'; ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(ex - side * (rx * 0.56), ey - ry * 0.94);
      ctx.quadraticCurveTo(ex + side * (rx * 0.08), ey - ry * 1.38, ex + side * (rx * 0.78), ey - ry * 0.92);
      ctx.stroke();
    });

    // 精致鼻尖微投影与鼻梁高光（y=578，取代生硬独立球鼻！）
    ctx.fillStyle = 'rgba(255,253,250,0.74)';
    ctx.beginPath(); ctx.ellipse(512, 548, 5.5, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(168,108,96,0.44)';
    ctx.beginPath(); ctx.moveTo(510, 574); ctx.lineTo(518, 586); ctx.lineTo(506, 588); ctx.closePath(); ctx.fill();

    // 优雅小巧动漫微笑唇（y=678，女生甜美樱粉、男生清爽自信）
    ctx.strokeStyle = isGirl ? 'rgba(232,120,136,0.52)' : 'rgba(210,132,124,0.34)';
    ctx.lineWidth = 5.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(486, 672);
    ctx.quadraticCurveTo(512, 680, 538, 672);
    ctx.stroke();
    ctx.strokeStyle = isGirl ? '#c85a6a' : '#b2625a';
    ctx.lineWidth = isGirl ? 9.5 : 8.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(470, 676);
    ctx.quadraticCurveTo(512, isGirl ? 712 : 700, 554, 676);
    ctx.stroke();
    ctx.fillStyle = isGirl ? 'rgba(255,160,175,0.42)' : 'rgba(235,155,150,0.24)';
    ctx.beginPath(); ctx.ellipse(512, 708, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.beginPath(); ctx.ellipse(517, 706, 7.5, 2.4, 0, 0, Math.PI * 2); ctx.fill();

    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createAnimeJacketTexture(primaryHex = '#1e429f', isGirl = false) {
    const w = 1024, h = 1024;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');

    if (isGirl) {
      // Crisp Academy Sailor/Blazer Crisp Ivory-White Body with Navy Trim & Gold Buttons
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, w, h);
      const vg = ctx.createLinearGradient(0, 0, 0, h);
      vg.addColorStop(0, 'rgba(220,232,248,0.28)'); vg.addColorStop(0.5, 'rgba(255,255,255,0)'); vg.addColorStop(1, 'rgba(186,204,230,0.32)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
      // Sailor navy V-collar & double crisp white trim lines at front (u=0.5)
      ctx.fillStyle = '#1b3668';
      ctx.beginPath(); ctx.moveTo(w * 0.34, 0); ctx.lineTo(w * 0.50, 340); ctx.lineTo(w * 0.66, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(w * 0.36, 0); ctx.lineTo(w * 0.50, 308); ctx.lineTo(w * 0.64, 0); ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(w * 0.382, 0); ctx.lineTo(w * 0.50, 276); ctx.lineTo(w * 0.618, 0); ctx.stroke();
      // Back square sailor flap around u=0 & u=1
      ctx.fillStyle = '#1b3668'; ctx.fillRect(0, 0, w * 0.14, 290); ctx.fillRect(w * 0.86, 0, w * 0.14, 290);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 240, w * 0.14, 12); ctx.fillRect(w * 0.86, 240, w * 0.14, 12);
      ctx.fillRect(0, 266, w * 0.14, 6); ctx.fillRect(w * 0.86, 266, w * 0.14, 6);
      // Tailored vertical princess seams & soft waist dart shading
      ctx.strokeStyle = 'rgba(110,136,174,0.44)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(w * 0.42, 340); ctx.lineTo(w * 0.40, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.58, 340); ctx.lineTo(w * 0.60, h); ctx.stroke();
      ctx.fillStyle = 'rgba(148,168,198,0.16)';
      ctx.fillRect(w * 0.24, 520, w * 0.12, h - 610);
      ctx.fillRect(w * 0.64, 520, w * 0.12, h - 610);
      // Bottom navy ribbon trim & crisp golden waist accents
      ctx.fillStyle = '#1b3668'; ctx.fillRect(0, h - 62, w, 62);
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, h - 76, w, 14);
      ctx.fillStyle = '#facc15'; ctx.fillRect(0, h - 86, w, 8);
      // Gold embroidered Zhenping High School emblem on left chest
      const cx = w * 0.59, cy = 365;
      ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 6; ctx.stroke();
      ctx.fillStyle = '#fef08a'; ctx.font = 'bold 24px "SimHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('一高', cx, cy + 2);
    } else {
      // Genshin-style Academy Prince Blue-and-White Tailored Blazer/Sport Jacket
      ctx.fillStyle = primaryHex; ctx.fillRect(0, 0, w, h);
      // Clean crisp white upper chest yoke & sporty gold-edged piping
      ctx.fillStyle = '#f5f8fc'; ctx.fillRect(0, 88, w, 250);
      ctx.fillStyle = '#0f254f'; ctx.fillRect(0, 338, w, 34);
      ctx.fillStyle = '#eab308'; ctx.fillRect(0, 372, w, 10);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 382, w, 10);
      // Clean solid white upper shirt V-front covering ALL the way to y=0 (zero dark collar-seam triangle!)
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.moveTo(w * 0.415, 0); ctx.lineTo(w * 0.50, 384); ctx.lineTo(w * 0.585, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(15,35,75,0.14)';
      ctx.beginPath(); ctx.moveTo(w * 0.422, 0); ctx.lineTo(w * 0.436, 0); ctx.lineTo(w * 0.50, 378); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w * 0.578, 0); ctx.lineTo(w * 0.564, 0); ctx.lineTo(w * 0.50, 378); ctx.closePath(); ctx.fill();
      // Gold lapel piping along V-edge
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(w * 0.422, 0); ctx.lineTo(w * 0.50, 374); ctx.lineTo(w * 0.578, 0); ctx.stroke();
      // Tailored gold double-breasted buttons with soft drop shadows
      [440, 560, 680].forEach((by) => {
        ctx.fillStyle = 'rgba(10,18,40,0.35)';
        ctx.beginPath(); ctx.arc(w * 0.472 + 2, by + 3, 12.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(w * 0.528 + 2, by + 3, 12.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.beginPath(); ctx.arc(w * 0.472, by, 12, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(w * 0.528, by, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath(); ctx.arc(w * 0.469, by - 3, 4, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(w * 0.525, by - 3, 4, 0, Math.PI * 2); ctx.fill();
      });
      // Angled welt pockets & pocket flaps
      ctx.strokeStyle = 'rgba(10,18,38,0.40)'; ctx.lineWidth = 5;
      ctx.strokeRect(w * 0.34, h * 0.60, w * 0.11, h * 0.16);
      ctx.strokeRect(w * 0.55, h * 0.60, w * 0.11, h * 0.16);
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.fillRect(w * 0.338, h * 0.598, w * 0.114, 18);
      ctx.fillRect(w * 0.548, h * 0.598, w * 0.114, 18);
      // Crest on left chest
      const cx = w * 0.59, cy = 248;
      ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.arc(cx, cy, 38, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#facc15'; ctx.lineWidth = 6.5; ctx.stroke();
      ctx.fillStyle = '#fef08a'; ctx.font = 'bold 26px "SimHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('一高', cx, cy + 2);
      // Dark navy waistband with crisp gold trim
      ctx.fillStyle = '#152238'; ctx.fillRect(0, h - 78, w, 78);
      ctx.fillStyle = '#facc15'; ctx.fillRect(0, h - 86, w, 8);
    }

    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createAnimeSkirtTexture(baseHex = '#1b2c52') {
    const w = 512, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, w, h);
    // 16 crisp alternating pleat light/shadow bands
    const pleatW = w / 16;
    for (let i = 0; i < 16; i++) {
      const g = ctx.createLinearGradient(i * pleatW, 0, (i + 1) * pleatW, 0);
      g.addColorStop(0.0, 'rgba(8,14,32,0.42)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.10)');
      g.addColorStop(0.85, 'rgba(255,255,255,0.03)');
      g.addColorStop(1.0, 'rgba(8,14,32,0.42)');
      ctx.fillStyle = g; ctx.fillRect(i * pleatW, 0, pleatW, h);
    }
    // Signature crisp twin white academy skirt hem stripes
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, h - 76, w, 16);
    ctx.fillRect(0, h - 46, w, 10);
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createAnimeHairTexture(baseHex = '#2a2232', tipHex = '#4f4668') {
    const w = 512, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    // 柔和自然发根 -> 丝绸主发色 -> 通透亮发梢（避免顶部纯黑割裂）
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, baseHex);
    g.addColorStop(0.42, baseHex);
    g.addColorStop(1.0, tipHex);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

    // 微妙水平丝绸光泽带
    const hg = ctx.createLinearGradient(0, h * 0.26, 0, h * 0.44);
    hg.addColorStop(0.0, 'rgba(255,255,255,0)');
    hg.addColorStop(0.5, 'rgba(255,255,255,0.12)');
    hg.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg; ctx.fillRect(0, h * 0.26, w, h * 0.18);

    // 240 条细密柔顺发丝高光与阴影 striations
    const rng = makeRng(13131);
    for (let i = 0; i < 240; i++) {
      const x = rng() * w;
      const bright = rng() > 0.48;
      ctx.strokeStyle = bright ? 'rgba(255,255,255,0.11)' : 'rgba(8,10,20,0.17)';
      ctx.lineWidth = 1.2 + rng() * 2.8;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.quadraticCurveTo(x + (rng() - 0.5) * 6, h * 0.5, x + (rng() - 0.5) * 3, h);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // =========================================================================
  // 3.5 HERO COUTURE — 1K 提瓦特式宝石瞳 / 织金礼服 / 星纹百褶裙 / 飘带披风
  // =========================================================================
  function drawStar4(ctx, x, y, r, rot = 0, color = '#ffffff', alpha = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.globalAlpha *= alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.quadraticCurveTo(r * 0.16, -r * 0.16, r, 0);
    ctx.quadraticCurveTo(r * 0.16, r * 0.16, 0, r);
    ctx.quadraticCurveTo(-r * 0.16, r * 0.16, -r, 0);
    ctx.quadraticCurveTo(-r * 0.16, -r * 0.16, 0, -r);
    ctx.fill();
    ctx.restore();
  }

  function drawSparkleField(ctx, w, h, count, seed, color, alphaMax = 0.7, yMin = 0, yMax = 1) {
    const rng = makeRng(seed);
    for (let i = 0; i < count; i++) {
      const x = rng() * w;
      const y = (yMin + rng() * (yMax - yMin)) * h;
      const r = 2.2 + Math.pow(rng(), 2.2) * 9;
      drawStar4(ctx, x, y, r, rng() * 0.8, color, alphaMax * (0.25 + rng() * 0.75));
    }
  }

  // 主角专用 1024×1024 面部贴图：更大更通透的宝石虹膜、双层睫毛、柔润唇妆与清透鼻梁高光
  // =========================================================================
  // v25 · 全新主角脸部
  // 舍弃旧的双圆眼/大星芒画法：改为清透瓷肌、舒展杏仁眼、柔和渐变虹膜、
  // 纤长睫毛、自然眉峰、水润花瓣唇。完全程序化绘制，不依赖外部图片。
  // =========================================================================
  function createHeroFaceTexture(isGirl, eyesClosed = false, eyeTheme = 0) {
    const S = 1024;
    const cvs = document.createElement('canvas'); cvs.width = S; cvs.height = S;
    const ctx = cvs.getContext('2d');
    const girl = !!isGirl;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const rgba = (hex, a) => {
      const n = parseInt(hex.slice(1), 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    };
    // 椭圆径向渐变：用于腮红、眼影、肌肤柔光
    const softEllipse = (cx, cy, rx, ry, stops) => {
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(Math.max(0.001, rx), Math.max(0.001, ry));
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      stops.forEach((st) => g.addColorStop(st[0], st[1]));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, 1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };
    // 沿三次贝塞尔曲线生成一根宽度连续变化的填充笔画（睫毛、眉毛、唇线）
    const fillTaper = (p0, p1, p2, p3, widthFn, color, segs = 46) => {
      const L = [], R = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs, u = 1 - t;
        const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
        const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
        const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
        const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const w = Math.max(0, widthFn(t)) * 0.5;
        L.push([x + nx * w, y + ny * w]);
        R.push([x - nx * w, y - ny * w]);
      }
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(L[0][0], L[0][1]);
      for (let i = 1; i < L.length; i++) ctx.lineTo(L[i][0], L[i][1]);
      for (let i = R.length - 1; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    };

    // 虹膜宝石：0=霜蓝海蓝宝 1=琥珀金珀 2=紫水晶 3=碧玺青
    const palettes = [
      { top: '#10295a', mid: '#1c63c6', bot: '#49c8ee', glow: '#d5fbff', rim: '#a7e4ff', pupil: '#061734', accent: '#6adeff', deep: '#091b3d', lash: '#1b1a2c', crease: 'rgba(122,96,96,0.36)' },
      { top: '#6c260c', mid: '#c76317', bot: '#ffc13b', glow: '#fff5bd', rim: '#ffe7a3', pupil: '#2c1105', accent: '#ffe278', deep: '#4a1708', lash: '#2b1a1e', crease: 'rgba(157,96,86,0.40)' },
      { top: '#281258', mid: '#7b45dd', bot: '#d7a8ff', glow: '#f7eaff', rim: '#dec1ff', pupil: '#15062c', accent: '#d2a6ff', deep: '#1c0c40', lash: '#1d1725', crease: 'rgba(120,93,120,0.36)' },
      { top: '#0a3b39', mid: '#118f83', bot: '#77f0c8', glow: '#e2fff2', rim: '#a8f2d4', pupil: '#05211d', accent: '#71eacc', deep: '#052a27', lash: '#192226', crease: 'rgba(92,118,108,0.36)' }
    ];
    const pal = palettes[((eyeTheme | 0) % 4 + 4) % 4];

    // ---------- 1. 清透底肌 ----------
    const bg = ctx.createLinearGradient(0, 20, 0, 980);
    bg.addColorStop(0, girl ? '#fff8f3' : '#fff8f3');
    bg.addColorStop(0.50, girl ? '#ffefe7' : '#fff0e8');
    bg.addColorStop(1.00, girl ? '#ffe8de' : '#ffe9df');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
    // 额心柔光
    softEllipse(512, 270, 260, 160, [[0, 'rgba(255,255,255,0.34)'], [0.62, 'rgba(255,255,255,0.10)'], [1, 'rgba(255,255,255,0)']]);
    // 两颊、下颌外围的极浅暖影（避免整张脸像纸片）
    softEllipse(115, 640, 170, 300, [[0, 'rgba(222,166,150,0.13)'], [1, 'rgba(222,166,150,0)']]);
    softEllipse(909, 640, 170, 300, [[0, 'rgba(222,166,150,0.13)'], [1, 'rgba(222,166,150,0)']]);
    softEllipse(512, 928, 360, 120, [[0, 'rgba(230,168,150,0.10)'], [1, 'rgba(230,168,150,0)']]);

    // 蜜桃雾面腮红：中心柔、边缘散，不再画旧式斜线和星星
    const blushA = girl ? 'rgba(255,128,143,0.26)' : 'rgba(238,150,134,0.09)';
    const blushB = girl ? 'rgba(255,146,155,0.08)' : 'rgba(238,158,142,0.03)';
    const blushC = girl ? 'rgba(255,160,165,0)' : 'rgba(238,158,142,0)';
    [240, 784].forEach((cx) => {
      softEllipse(cx, 614, 114, 72, [[0, blushA], [0.48, blushB], [1, blushC]]);
      softEllipse(cx - 28, 594, 46, 26, [[0, 'rgba(255,255,255,0.16)'], [1, 'rgba(255,255,255,0)']]);
    });
    // 眼下与鼻翼两侧的淡淡红润
    if (girl) {
      softEllipse(302, 594, 62, 24, [[0, 'rgba(246,146,140,0.11)'], [1, 'rgba(246,146,140,0)']]);
      softEllipse(722, 594, 62, 24, [[0, 'rgba(246,146,140,0.11)'], [1, 'rgba(246,146,140,0)']]);
    }

    // ---------- 2. 自然眉形（根根收锋，不再用等粗黑条） ----------
    const browColor = girl ? '#714334' : '#1d2442';
    const browMaxW = girl ? 13.0 : 17.0;
    const browY = girl ? { inner: 392, peak: 337, outer: 369 } : { inner: 396, peak: 346, outer: 361 };
    [-1, 1].forEach((side) => {
      const X = (lx) => 512 + side * lx;
      const p0 = [X(82), browY.inner];
      const p1 = [X(150), browY.inner - 52];
      const p2 = [X(242), browY.peak - 8];
      const p3 = [X(340), browY.outer];
      const browWidth = (t) => {
        const arch = Math.pow(Math.sin(Math.PI * clamp(0.045 + 0.90 * t, 0, 1)), 0.78);
        return browMaxW * arch * (0.86 + 0.20 * t) + 1.0;
      };
      fillTaper(p0, p1, p2, p3, browWidth, browColor, 56);
      // 眉尾/眉头极淡的毛发晕染
      ctx.save();
      ctx.strokeStyle = girl ? 'rgba(125,76,58,0.15)' : 'rgba(29,36,66,0.15)';
      ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(X(108), browY.inner - 5);
      ctx.bezierCurveTo(X(170), browY.inner - 42, X(250), browY.peak - 4, X(328), browY.outer - 2);
      ctx.stroke(); ctx.restore();
    });

    // ---------- 3. 双眼 ----------
    const eyeY = girl ? 490 : 486;
    const centers = girl ? [316, 708] : [320, 704];
    const rx = girl ? 120 : 110;
    const ry = girl ? 90 : 77;
    const upC1 = girl ? -1.10 : -1.02;
    const upC2 = girl ? -1.36 : -1.22;
    const outY = girl ? -0.36 : -0.20;
    const lowC1 = girl ? 1.00 : 0.92;
    const lowC2 = girl ? 1.36 : 1.22;
    const shadowA = girl ? 'rgba(212,108,124,0.22)' : 'rgba(134,100,98,0.12)';
    const shadowB = girl ? 'rgba(212,108,124,0)' : 'rgba(134,100,98,0)';
    const outerA = girl ? 'rgba(224,126,132,0.18)' : 'rgba(134,100,98,0.08)';
    const outerB = girl ? 'rgba(224,126,132,0)' : 'rgba(134,100,98,0)';
    const lowerLine = girl ? 'rgba(94,55,62,0.55)' : 'rgba(82,58,58,0.36)';
    const lowerA = girl ? 'rgba(255,246,241,0.42)' : 'rgba(255,247,241,0.22)';
    const lowerB = girl ? 'rgba(255,246,241,0)' : 'rgba(255,247,241,0)';
    const lashMax = girl ? 10.8 : 8.0;

    centers.forEach((ex, idx) => {
      const side = idx === 0 ? -1 : 1;
      const P = (lx, ly) => [ex + side * lx * rx, eyeY + ly * ry];

      // 眼窝/眼尾的轻薄眼影
      softEllipse(ex + side * rx * 0.44, eyeY - ry * 0.56, rx * 0.72, ry * 0.40, [[0, shadowA], [1, shadowB]]);
      softEllipse(ex + side * rx * 0.88, eyeY - ry * 0.10, rx * 0.34, ry * 0.42, [[0, outerA], [1, outerB]]);
      // 下睑卧蚕的柔光
      softEllipse(ex + side * rx * 0.05, eyeY + ry * 1.07, rx * 0.50, ry * 0.13, [[0, lowerA], [1, lowerB]]);

      if (eyesClosed) {
        // 自然闭眼：上睑轻轻下覆，长睫向外伸展
        const p0 = P(-0.93, 0.12), p1 = P(-0.46, 0.54), p2 = P(0.24, 0.60), p3 = P(1.12, -0.04);
        fillTaper(p0, p1, p2, p3, (t) => (girl ? 12.0 : 9.0) * Math.pow(Math.sin(Math.PI * clamp(0.04 + 0.92 * t, 0, 1)), 0.72) + 0.8, pal.lash, 44);
        if (girl) {
          fillTaper(P(0.82, 0.05), P(0.96, 0.02), P(1.10, -0.10), P(1.24, -0.28), (t) => 4.6 * Math.pow(Math.sin(Math.PI * clamp(0.04 + 0.92 * t, 0, 1)), 0.7), pal.lash, 22);
          fillTaper(P(0.60, 0.26), P(0.74, 0.26), P(0.88, 0.20), P(1.02, 0.08), (t) => 3.6 * Math.pow(Math.sin(Math.PI * clamp(0.04 + 0.92 * t, 0, 1)), 0.7), pal.lash, 20);
        }
        ctx.strokeStyle = girl ? 'rgba(160,95,96,0.38)' : 'rgba(128,95,90,0.28)';
        ctx.lineWidth = girl ? 3.4 : 2.8; ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(...P(-0.68, -0.34));
        ctx.bezierCurveTo(...P(-0.28, -0.78), ...P(0.38, -0.80), ...P(0.91, -0.42));
        ctx.stroke();
        ctx.strokeStyle = girl ? 'rgba(174,108,108,0.23)' : 'rgba(145,104,98,0.16)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(...P(-0.30, 0.94));
        ctx.quadraticCurveTo(...P(0.18, 1.08), ...P(0.66, 0.82));
        ctx.stroke();
        return;
      }

      const U0 = P(-0.94, 0.15), U1 = P(-0.55, upC1), U2 = P(0.32, upC2), U3 = P(1.05, outY);
      const D1 = P(0.62, lowC1), D2 = P(-0.28, lowC2);
      const traceEye = () => {
        ctx.beginPath();
        ctx.moveTo(U0[0], U0[1]);
        ctx.bezierCurveTo(U1[0], U1[1], U2[0], U2[1], U3[0], U3[1]);
        ctx.bezierCurveTo(D1[0], D1[1], D2[0], D2[1], U0[0], U0[1]);
        ctx.closePath();
      };

      ctx.save();
      traceEye(); ctx.clip();
      // 眼白：上睑带冷柔阴影，下方暖白通透
      const sg = ctx.createLinearGradient(0, eyeY - ry * 1.05, 0, eyeY + ry);
      sg.addColorStop(0.00, '#c9c6de');
      sg.addColorStop(0.26, '#f0ecee');
      sg.addColorStop(0.58, '#fffcfa');
      sg.addColorStop(1.00, '#fff7f2');
      ctx.fillStyle = sg;
      ctx.fillRect(ex - rx * 1.3, eyeY - ry * 1.5, rx * 2.6, ry * 3.0);
      // 内眼角一点点粉
      softEllipse(ex - side * rx * 0.80, eyeY + ry * 0.17, rx * 0.22, ry * 0.28, [[0, 'rgba(233,151,153,0.30)'], [1, 'rgba(233,151,153,0)']]);

      // 虹膜
      const irX = girl ? 65 : 56;
      const irY = girl ? 71 : 59;
      const iy = eyeY + (girl ? 3 : 2);
      ctx.fillStyle = pal.deep;
      ctx.beginPath(); ctx.ellipse(ex, iy, irX + 3.6, irY + 3.6, 0, 0, Math.PI * 2); ctx.fill();
      const ig = ctx.createLinearGradient(0, iy - irY, 0, iy + irY);
      ig.addColorStop(0.00, pal.top);
      ig.addColorStop(0.22, pal.mid);
      ig.addColorStop(0.58, pal.bot);
      ig.addColorStop(0.88, pal.glow);
      ig.addColorStop(1.00, pal.bot);
      ctx.fillStyle = ig;
      ctx.beginPath(); ctx.ellipse(ex, iy, irX, irY, 0, 0, Math.PI * 2); ctx.fill();

      // 虹膜内部：下半清光、细晶丝、深瞳
      ctx.save();
      ctx.beginPath(); ctx.ellipse(ex, iy, irX, irY, 0, 0, Math.PI * 2); ctx.clip();
      softEllipse(ex, iy + irY * 0.30, irX * 0.86, irY * 0.74, [[0, rgba(pal.accent, 0.62)], [0.52, rgba(pal.glow, 0.30)], [1, rgba(pal.glow, 0)]]);
      ctx.lineCap = 'round';
      for (let k = 0; k < 28; k++) {
        const a = (k / 28) * Math.PI * 2 + 0.09;
        const r1 = k % 3 === 0 ? 0.94 : 0.82;
        ctx.strokeStyle = rgba(pal.rim, k % 2 ? 0.12 : 0.20);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(ex + Math.cos(a) * irX * 0.45, iy + Math.sin(a) * irY * 0.45);
        ctx.lineTo(ex + Math.cos(a) * irX * r1, iy + Math.sin(a) * irY * r1);
        ctx.stroke();
      }
      // 瞳孔：柔边纵椭圆，清亮不凶
      const prX = irX * 0.30, prY = irY * 0.39;
      const pg = ctx.createRadialGradient(ex, iy, 0, ex, iy, prY);
      pg.addColorStop(0, pal.pupil); pg.addColorStop(0.66, pal.pupil); pg.addColorStop(1, rgba(pal.pupil, 0.86));
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.ellipse(ex, iy, prX, prY, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgba(pal.rim, 0.24); ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(ex, iy, prX, prY, 0, 0, Math.PI * 2); ctx.stroke();
      // 上睑投下的深色柔影
      const topShade = ctx.createLinearGradient(0, iy - irY, 0, iy + irY * 0.10);
      topShade.addColorStop(0, 'rgba(8,10,30,0.56)');
      topShade.addColorStop(0.55, 'rgba(8,10,30,0.20)');
      topShade.addColorStop(1, 'rgba(8,10,30,0)');
      ctx.fillStyle = topShade; ctx.fillRect(ex - irX, iy - irY, irX * 2, irY * 1.25);
      ctx.restore();

      // 虹膜外圈与下缘月牙反光
      ctx.strokeStyle = pal.deep; ctx.lineWidth = 4.8;
      ctx.beginPath(); ctx.ellipse(ex, iy, irX + 0.4, irY + 0.4, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = rgba(pal.rim, 0.72); ctx.lineWidth = 4.0; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(ex, iy, irX - 5.2, irY - 5.2, 0, Math.PI * 0.16, Math.PI * 0.84); ctx.stroke();

      // 眼神光：统一来自左上方的柔和高光，不再使用巨大的菱形白斑
      ctx.save();
      ctx.translate(ex - irX * 0.34, iy - irY * 0.34); ctx.rotate(-0.28);
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.ellipse(0, 0, irX * 0.29, irY * 0.23, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.beginPath(); ctx.arc(ex + irX * 0.29, iy + irY * 0.35, irX * 0.105, 0, Math.PI * 2); ctx.fill();
      if (girl) {
        drawStar4(ctx, ex + irX * 0.33, iy - irY * 0.04, 7.5, 0.2, '#ffffff', 0.80);
      } else {
        drawStar4(ctx, ex + irX * 0.33, iy - irY * 0.04, 5.5, 0.18, rgba(pal.accent, 0.88), 0.72);
      }
      ctx.restore(); // eye clip

      // 下睑细线 + 微卧蚕阴影线
      ctx.save();
      ctx.strokeStyle = lowerLine; ctx.lineWidth = girl ? 3.2 : 2.6; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(...P(0.08, 0.84));
      ctx.quadraticCurveTo(...P(0.58, 0.78), ...P(0.99, 0.29));
      ctx.stroke();
      ctx.strokeStyle = girl ? 'rgba(177,109,112,0.21)' : 'rgba(150,104,99,0.15)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(...P(-0.28, 0.99));
      ctx.quadraticCurveTo(...P(0.16, 1.11), ...P(0.65, 0.87));
      ctx.stroke();
      ctx.restore();

      // 上睫毛：内眼角起笔细、眼中至眼尾渐丰，外眼角收锋并上挑
      const lashP0 = P(-0.94, 0.13), lashP1 = P(-0.55, upC1 - 0.02), lashP2 = P(0.34, upC2 - 0.05), lashP3 = P(1.20, girl ? -0.52 : -0.29);
      fillTaper(lashP0, lashP1, lashP2, lashP3, (t) => {
        const arch = Math.pow(Math.sin(Math.PI * clamp(0.035 + 0.93 * t, 0, 1)), 0.72);
        return lashMax * arch * (0.74 + 0.42 * t) + 0.8;
      }, pal.lash, 52);

      // 眼尾的细羽睫（少女三根，少年一根干净收尾）
      const lashW = (max, base = 0.04) => (t) => max * Math.pow(Math.sin(Math.PI * clamp(base + 0.92 * t, 0, 1)), 0.7);
      if (girl) {
        fillTaper(P(0.78, -0.69), P(1.02, -0.82), P(1.19, -0.94), P(1.36, -1.07), lashW(5.0), pal.lash, 24);
        fillTaper(P(0.92, -0.55), P(1.09, -0.59), P(1.24, -0.66), P(1.38, -0.78), lashW(4.4), pal.lash, 24);
        fillTaper(P(0.83, 0.45), P(0.95, 0.51), P(1.05, 0.57), P(1.14, 0.66), lashW(3.2), pal.lash, 18);
      } else {
        fillTaper(P(0.92, -0.24), P(1.05, -0.25), P(1.15, -0.29), P(1.24, -0.37), lashW(3.8), pal.lash, 20);
      }

      // 双眼皮褶：细而浅，位于睫毛上方
      ctx.save();
      ctx.strokeStyle = pal.crease; ctx.lineWidth = girl ? 3.4 : 2.9; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(...P(-0.68, -0.53));
      ctx.bezierCurveTo(...P(-0.34, -1.06), ...P(0.35, -1.28), ...P(0.90, -0.87));
      ctx.stroke();
      ctx.restore();
    });

    // ---------- 4. 精致小鼻：只留柔光与一点鼻底阴影，不画浓重鼻梁 ----------
    softEllipse(513, 568, 6, 34, [[0, 'rgba(255,255,255,0.42)'], [1, 'rgba(255,255,255,0)']]);
    softEllipse(512, 601, 12, 7, [[0, girl ? 'rgba(194,124,119,0.24)' : 'rgba(174,110,102,0.18)'], [1, 'rgba(194,124,119,0)']]);
    ctx.save();
    ctx.strokeStyle = girl ? 'rgba(176,107,103,0.48)' : 'rgba(160,100,93,0.36)';
    ctx.lineWidth = 4.0; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(506, 598);
    ctx.quadraticCurveTo(511, 606, 519, 601);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.66)';
    ctx.beginPath(); ctx.ellipse(510, 590, 6.5, 4.2, -0.18, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    // ---------- 5. 唇妆 ----------
    if (girl) {
      const my = 722;
      // 唇下柔影
      softEllipse(512, my + 26, 36, 8, [[0, 'rgba(190,120,116,0.18)'], [1, 'rgba(190,120,116,0)']]);
      // 下层饱满的樱粉唇
      const lg = ctx.createLinearGradient(0, my, 0, my + 22);
      lg.addColorStop(0, '#ef9ba3'); lg.addColorStop(0.52, '#f6adae'); lg.addColorStop(1, '#ffd8c9');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(450, my);
      ctx.bezierCurveTo(474, my + 4, 492, my + 19, 512, my + 20);
      ctx.bezierCurveTo(532, my + 19, 550, my + 4, 574, my);
      ctx.bezierCurveTo(552, my - 2, 533, my - 5, 512, my + 2);
      ctx.bezierCurveTo(491, my - 5, 472, my - 2, 450, my);
      ctx.closePath(); ctx.fill();
      // 上层薄唇 / 唇峰
      ctx.fillStyle = '#eb939b';
      ctx.beginPath();
      ctx.moveTo(450, my);
      ctx.bezierCurveTo(470, my - 7, 489, my - 15, 501, my - 8);
      ctx.quadraticCurveTo(512, my - 3, 523, my - 8);
      ctx.bezierCurveTo(535, my - 15, 554, my - 7, 574, my);
      ctx.bezierCurveTo(552, my + 1, 532, my - 1, 512, my + 3);
      ctx.bezierCurveTo(492, my - 1, 472, my + 1, 450, my);
      ctx.closePath(); ctx.fill();
      // 微启的一线唇缝
      fillTaper([450, my], [478, my + 7], [546, my + 7], [574, my], (t) => 4.4 * Math.pow(Math.sin(Math.PI * clamp(0.04 + 0.92 * t, 0, 1)), 0.55) + 0.5, 'rgba(143,58,77,0.88)', 46);
      // 唇角上提的浅弧与小阴影
      ctx.strokeStyle = 'rgba(140,61,76,0.58)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(450, my); ctx.quadraticCurveTo(445, my - 3, 443, my - 6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(574, my); ctx.quadraticCurveTo(579, my - 3, 581, my - 6); ctx.stroke();
      // 下唇水光：小而柔，不再用一整块亮白
      softEllipse(517, my + 12, 19, 4.2, [[0, 'rgba(255,255,255,0.62)'], [1, 'rgba(255,255,255,0)']]);
      softEllipse(473, my + 2, 10, 3.2, [[0, 'rgba(255,238,230,0.36)'], [1, 'rgba(255,238,230,0)']]);
    } else {
      const my = 721;
      // 少年：唇线收锋的浅笑 + 自然下唇高光
      softEllipse(512, my + 20, 34, 8, [[0, 'rgba(184,120,112,0.15)'], [1, 'rgba(184,120,112,0)']]);
      fillTaper([462, my], [490, my + 16], [540, my + 16], [566, my - 6], (t) => 6.4 * Math.pow(Math.sin(Math.PI * clamp(0.04 + 0.92 * t, 0, 1)), 0.62) + 0.7, '#9c5c54', 46);
      ctx.strokeStyle = 'rgba(151,82,76,0.52)'; ctx.lineWidth = 3.0; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(566, my - 6); ctx.quadraticCurveTo(573, my - 9, 576, my - 15); ctx.stroke();
      softEllipse(513, my + 13, 21, 4.0, [[0, 'rgba(255,247,241,0.32)'], [1, 'rgba(255,247,241,0)']]);
      // 唇珠一点暖色
      softEllipse(512, my + 2, 22, 5.5, [[0, 'rgba(236,148,139,0.23)'], [1, 'rgba(236,148,139,0)']]);
    }

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso; tex.needsUpdate = true;
    return tex;
  }

  // 礼服上衣：深靛织金少年军装礼服 / 月白丝缎少女星月礼服
  function createHeroCoatTexture(isGirl) {
    const w = 1024, h = 1024;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    if (!isGirl) {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#2d58a3'); bg.addColorStop(0.42, '#23498f'); bg.addColorStop(0.82, '#1b3a76'); bg.addColorStop(1, '#173064');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      // 侧片叠层与斜向织物纹理
      const sideL = ctx.createLinearGradient(0, 0, w * 0.25, 0);
      sideL.addColorStop(0, 'rgba(64,146,218,0.34)'); sideL.addColorStop(1, 'rgba(64,146,218,0)');
      ctx.fillStyle = sideL; ctx.fillRect(0, 170, w * 0.30, h - 170);
      const sideR = ctx.createLinearGradient(w, 0, w * 0.75, 0);
      sideR.addColorStop(0, 'rgba(64,146,218,0.30)'); sideR.addColorStop(1, 'rgba(64,146,218,0)');
      ctx.fillStyle = sideR; ctx.fillRect(w * 0.70, 170, w * 0.30, h - 170);
      ctx.strokeStyle = 'rgba(140,208,255,0.07)'; ctx.lineWidth = 3;
      for (let x = -h; x < w + h; x += 36) {
        ctx.beginPath(); ctx.moveTo(x, 180); ctx.lineTo(x + h * 0.62, h); ctx.stroke();
      }
      // 高立领下方的象牙白肩部披肩衬
      const yoke = ctx.createLinearGradient(0, 0, 0, 180);
      yoke.addColorStop(0, '#fbf7ed'); yoke.addColorStop(0.72, '#e9eef6'); yoke.addColorStop(1, '#d6e1f1');
      ctx.fillStyle = yoke; ctx.fillRect(0, 0, w, 174);
      ctx.fillStyle = '#10224c'; ctx.fillRect(0, 170, w, 18);
      ctx.fillStyle = '#f5d07b'; ctx.fillRect(0, 188, w, 9);
      ctx.fillStyle = 'rgba(255,255,255,0.72)'; ctx.fillRect(0, 197, w, 3);
      // 白色衬衫 V 区
      const shirt = ctx.createLinearGradient(w * 0.42, 0, w * 0.58, 0);
      shirt.addColorStop(0, '#f7f4ec'); shirt.addColorStop(0.5, '#fffdf7'); shirt.addColorStop(1, '#e9eef7');
      ctx.fillStyle = shirt;
      ctx.beginPath(); ctx.moveTo(w * 0.392, 0); ctx.lineTo(w * 0.50, 385); ctx.lineTo(w * 0.608, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(70,93,143,0.24)'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(w * 0.438, 0); ctx.lineTo(w * 0.50, 360); ctx.lineTo(w * 0.562, 0); ctx.stroke();
      // 金线翻领/胸针饰带底纹
      ctx.strokeStyle = '#f0c567'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(w * 0.400, 0); ctx.lineTo(w * 0.50, 380); ctx.lineTo(w * 0.600, 0); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,244,200,0.75)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(w * 0.410, 0); ctx.lineTo(w * 0.50, 360); ctx.lineTo(w * 0.590, 0); ctx.stroke();
      // 侧片双道金线
      ctx.strokeStyle = 'rgba(243,200,112,0.60)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(w * 0.265, 205); ctx.lineTo(w * 0.312, 900); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.735, 205); ctx.lineTo(w * 0.688, 900); ctx.stroke();
      // 扣眼与暗纹滚边
      ctx.fillStyle = '#07132c';
      [436, 552, 668].forEach((by) => {
        [0.470, 0.530].forEach((bx) => {
          ctx.beginPath(); ctx.arc(w * bx, by + 3, 15, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#f7d574'; ctx.beginPath(); ctx.arc(w * bx, by, 12, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff2ba'; ctx.beginPath(); ctx.arc(w * bx - 3, by - 3, 3.6, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#07132c';
        });
      });
      // 下摆星图
      ctx.strokeStyle = 'rgba(247,208,124,0.48)'; ctx.lineWidth = 2.2;
      [[.18,.69],[.23,.76],[.29,.73],[.35,.82],[.74,.72],[.79,.80],[.84,.74],[.67,.83]].forEach(([px, py]) => {
        ctx.beginPath(); ctx.arc(w * px, py * h, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#ffe9a8'; ctx.fill();
      });
      ctx.beginPath(); ctx.moveTo(w*.18,h*.69); ctx.lineTo(w*.23,h*.76); ctx.lineTo(w*.29,h*.73); ctx.lineTo(w*.35,h*.82); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w*.74,h*.72); ctx.lineTo(w*.79,h*.80); ctx.lineTo(w*.84,h*.74); ctx.lineTo(w*.67,h*.83); ctx.stroke();
      drawSparkleField(ctx, w, h, 26, 711, '#b8eaff', 0.46, 0.46, 0.86);
      // 背部风纹徽章（位于 u=0/1 接缝处）
      [0, w].forEach((cx) => {
        ctx.save(); ctx.translate(cx, 480);
        ctx.strokeStyle = 'rgba(247,208,124,0.80)'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(0, 0, 74, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(116,224,255,0.6)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 58, 0, Math.PI * 2); ctx.stroke();
        drawStar4(ctx, 0, 0, 34, 0, '#f9d985', 0.9);
        ctx.restore();
      });
      ctx.fillStyle = '#132957'; ctx.fillRect(0, h - 60, w, 60);
      ctx.fillStyle = '#d9b05a'; ctx.fillRect(0, h - 70, w, 7);
    } else {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#fffdf8'); bg.addColorStop(0.42, '#f9f7f3'); bg.addColorStop(0.78, '#eff4fb'); bg.addColorStop(1, '#dfeaf7');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
      // 冰蓝与浅蔷薇侧光
      const lg = ctx.createLinearGradient(0, 0, w * 0.32, 0);
      lg.addColorStop(0, 'rgba(143,191,238,0.36)'); lg.addColorStop(1, 'rgba(143,191,238,0)');
      ctx.fillStyle = lg; ctx.fillRect(0, 0, w * 0.32, h);
      const rg = ctx.createLinearGradient(w, 0, w * 0.68, 0);
      rg.addColorStop(0, 'rgba(244,178,188,0.22)'); rg.addColorStop(1, 'rgba(244,178,188,0)');
      ctx.fillStyle = rg; ctx.fillRect(w * 0.68, 0, w * 0.32, h);
      // 顶部金色蕾丝领缘
      ctx.strokeStyle = 'rgba(233,190,106,0.82)'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(0, 238); ctx.quadraticCurveTo(w * 0.25, 194, w * 0.34, 210); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w, 238); ctx.quadraticCurveTo(w * 0.75, 194, w * 0.66, 210); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.72)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 252); ctx.quadraticCurveTo(w * 0.25, 208, w * 0.34, 224); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w, 252); ctx.quadraticCurveTo(w * 0.75, 208, w * 0.66, 224); ctx.stroke();
      // 深靛水手 V 领
      ctx.fillStyle = '#152952';
      ctx.beginPath(); ctx.moveTo(w * 0.345, 0); ctx.lineTo(w * 0.50, 335); ctx.lineTo(w * 0.655, 0); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4d17d';
      ctx.beginPath(); ctx.moveTo(w * 0.355, 0); ctx.lineTo(w * 0.50, 310); ctx.lineTo(w * 0.645, 0); ctx.lineTo(w * 0.630, 0); ctx.lineTo(w * 0.50, 286); ctx.lineTo(w * 0.370, 0); ctx.closePath(); ctx.fill();
      // 腰封上方金色星纹与公主线
      ctx.strokeStyle = 'rgba(76,104,150,0.30)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(w * 0.405, 330); ctx.quadraticCurveTo(w * 0.395, 600, w * 0.410, 870); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.595, 330); ctx.quadraticCurveTo(w * 0.605, 600, w * 0.590, 870); ctx.stroke();
      ctx.strokeStyle = 'rgba(105,138,185,0.22)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(w * 0.445, 360); ctx.quadraticCurveTo(w * 0.438, 610, w * 0.452, 865); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(w * 0.555, 360); ctx.quadraticCurveTo(w * 0.562, 610, w * 0.548, 865); ctx.stroke();
      // 腹部小星与两侧星屑
      drawSparkleField(ctx, w, h, 40, 905, '#ffffff', 0.52, 0.37, 0.84);
      drawSparkleField(ctx, w, h, 18, 907, '#efc96e', 0.55, 0.38, 0.84);
      // 深靛腰封与双道金线
      ctx.fillStyle = '#14264f'; ctx.fillRect(0, 886, w, 138);
      ctx.fillStyle = '#f5d37d'; ctx.fillRect(0, 880, w, 10);
      ctx.fillStyle = 'rgba(255,247,215,0.72)'; ctx.fillRect(0, 892, w, 3);
      ctx.fillStyle = '#e8c36d'; ctx.fillRect(0, 990, w, 6);
      // 腰封上连续交错金线
      ctx.strokeStyle = 'rgba(245,207,124,0.72)'; ctx.lineWidth = 4;
      for (let x = -40; x < w + 40; x += 84) {
        ctx.beginPath(); ctx.moveTo(x, 946); ctx.lineTo(x + 42, 914); ctx.lineTo(x + 84, 946); ctx.lineTo(x + 42, 978); ctx.closePath(); ctx.stroke();
      }
      // 背部月纹徽章
      [0, w].forEach((cx) => {
        ctx.save(); ctx.translate(cx, 500);
        ctx.strokeStyle = 'rgba(232,188,103,0.80)'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.arc(0, 0, 72, -Math.PI * 0.12, Math.PI * 0.72); ctx.stroke();
        ctx.strokeStyle = 'rgba(143,190,224,0.55)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(0, 0, 58, 0, Math.PI * 2); ctx.stroke();
        drawStar4(ctx, 8, -30, 24, 0.2, '#f3cf7a', 0.94);
        drawStar4(ctx, -25, 28, 13, 0.2, '#f5d994', 0.8);
        ctx.restore();
      });
    }
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 少女主角专用星月百褶裙贴图
  function createHeroSkirtTexture() {
    const w = 512, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1a3165'); bg.addColorStop(0.45, '#294e92'); bg.addColorStop(0.86, '#3a6dab'); bg.addColorStop(1, '#548fc2');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const pleatW = w / 16;
    for (let i = 0; i < 16; i++) {
      const g = ctx.createLinearGradient(i * pleatW, 0, (i + 1) * pleatW, 0);
      g.addColorStop(0.0, 'rgba(5,10,28,0.50)');
      g.addColorStop(0.28, 'rgba(92,142,214,0.16)');
      g.addColorStop(0.58, 'rgba(255,255,255,0.08)');
      g.addColorStop(0.86, 'rgba(20,35,76,0.06)');
      g.addColorStop(1.0, 'rgba(5,10,28,0.50)');
      ctx.fillStyle = g; ctx.fillRect(i * pleatW, 0, pleatW, h);
    }
    ctx.strokeStyle = 'rgba(180,222,255,0.16)'; ctx.lineWidth = 2.5;
    for (let i = 0; i < 16; i++) {
      ctx.beginPath(); ctx.moveTo(i * pleatW + pleatW * 0.22, 0);
      ctx.lineTo(i * pleatW + pleatW * 0.26 + 2, h); ctx.stroke();
    }
    drawSparkleField(ctx, w, h, 46, 409, '#ffe8a6', 0.56, 0.12, 0.82);
    drawSparkleField(ctx, w, h, 40, 411, '#d9f3ff', 0.45, 0.10, 0.80);
    // 金线星轨
    ctx.strokeStyle = 'rgba(240,203,122,0.45)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(30, 138); ctx.quadraticCurveTo(130, 200, 190, 300); ctx.quadraticCurveTo(230, 365, 300, 390); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(487, 176); ctx.quadraticCurveTo(398, 225, 344, 299); ctx.stroke();
    [[30,138],[92,172],[150,230],[190,300],[235,370],[300,390]].forEach(([x,y]) => drawStar4(ctx, x, y, 5.5, 0.2, '#ffe7a4', 0.78));
    [[487,176],[438,203],[394,235],[344,299]].forEach(([x,y]) => drawStar4(ctx, x, y, 5, 0.2, '#ffe7a4', 0.72));
    // 象牙白 + 金色滚边下摆
    ctx.fillStyle = '#f4d07c'; ctx.fillRect(0, h - 112, w, 17);
    ctx.fillStyle = '#fff4d8'; ctx.fillRect(0, h - 92, w, 20);
    ctx.fillStyle = '#263b67'; ctx.fillRect(0, h - 66, w, 10);
    ctx.fillStyle = '#f0c776'; ctx.fillRect(0, h - 54, w, 9);
    // 下摆小菱形
    ctx.fillStyle = 'rgba(242,204,125,0.82)';
    for (let x = 16; x < w; x += 32) {
      ctx.save(); ctx.translate(x, h - 28); ctx.rotate(Math.PI / 4); ctx.fillRect(-4.5, -4.5, 9, 9); ctx.restore();
    }
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 飘带 / 燕尾衣摆 / 月华花瓣裙摆的织金渐变织物
  function createHeroCapeTexture(isGirl) {
    const w = 512, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    if (!isGirl) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#2c589b'); g.addColorStop(0.34, '#2e69ad'); g.addColorStop(0.68, '#3297c5'); g.addColorStop(1, '#72dce8');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 水波/风纹
      for (let i = 0; i < 7; i++) {
        const y = 78 + i * 58;
        ctx.strokeStyle = i % 2 ? 'rgba(185,241,255,0.18)' : 'rgba(255,255,255,0.10)'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(36, y);
        ctx.bezierCurveTo(120, y - 26, 184, y + 26, 256, y);
        ctx.bezierCurveTo(328, y - 26, 392, y + 26, 476, y); ctx.stroke();
      }
      drawSparkleField(ctx, w, h, 30, 322, '#d8fbff', 0.60, 0.3, 0.94);
      ctx.strokeStyle = 'rgba(247,211,131,0.74)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(68, 70); ctx.quadraticCurveTo(142, 140, 112, 226); ctx.quadraticCurveTo(88, 306, 192, 400); ctx.stroke();
      [[68,70],[142,112],[112,226],[140,326],[192,400]].forEach(([x,y]) => drawStar4(ctx, x, y, 7, 0.2, '#ffe5a2', 0.82));
      // 金色滚边
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#f8dd9a'); grad.addColorStop(0.55, '#eabf65'); grad.addColorStop(1, '#fff1c5');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 27, h); ctx.fillRect(w - 27, 0, 27, h);
      ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.fillRect(31, 0, 5, h); ctx.fillRect(w - 36, 0, 5, h);
      ctx.fillStyle = 'rgba(43,26,10,0.50)'; ctx.fillRect(40, 0, 3, h); ctx.fillRect(w - 43, 0, 3, h);
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(0, 0, w, 22);
    } else {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#fffdf7'); g.addColorStop(0.36, '#f8f6ef'); g.addColorStop(0.68, '#cbe5f7'); g.addColorStop(1, '#b8a7dc');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 月光纱的斜向柔光
      const sheen = ctx.createLinearGradient(0, 0, w, h);
      sheen.addColorStop(0, 'rgba(255,255,255,0.42)'); sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.75, 'rgba(255,220,232,0.18)'); sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen; ctx.fillRect(0, 0, w, h);
      // 花瓣脉纹
      ctx.strokeStyle = 'rgba(255,255,255,0.34)'; ctx.lineWidth = 3;
      for (let x = 96; x <= 416; x += 80) {
        ctx.beginPath(); ctx.moveTo(x, 34); ctx.quadraticCurveTo(x + (x - 256) * 0.28, 260, 256, 494); ctx.stroke();
      }
      drawSparkleField(ctx, w, h, 32, 655, '#fff3ca', 0.82, 0.14, 0.92);
      drawSparkleField(ctx, w, h, 22, 657, '#e8c583', 0.74, 0.18, 0.92);
      // 星辰月牙刺绣
      const moon = (cx, cy, r) => {
        ctx.save(); ctx.translate(cx, cy);
        ctx.strokeStyle = 'rgba(225,176,91,0.9)'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(0, 0, r, Math.PI * 0.30, Math.PI * 1.42); ctx.stroke();
        ctx.restore();
      };
      moon(116, 350, 36); moon(388, 406, 27);
      drawStar4(ctx, 154, 393, 8, 0.2, '#f3d18a', 0.9);
      drawStar4(ctx, 361, 436, 6, 0.2, '#f3d18a', 0.9);
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#f8dfa4'); grad.addColorStop(0.5, '#e4b96c'); grad.addColorStop(1, '#fff0c1');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 25, h); ctx.fillRect(w - 25, 0, 25, h);
      ctx.fillStyle = 'rgba(255,255,255,0.88)'; ctx.fillRect(29, 0, 5, h); ctx.fillRect(w - 34, 0, 5, h);
      ctx.fillStyle = 'rgba(84,56,36,0.42)'; ctx.fillRect(38, 0, 3, h); ctx.fillRect(w - 41, 0, 3, h);
    }
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 图书馆长廊屋顶镂空红字校训标语（2048x192 透明底红字白边）
  function createLibraryMottoTexture() {
    const w = 2048, h = 192;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    const text = '博学  审问  慎思  明辨  笃行';
    ctx.font = 'bold 118px "Microsoft YaHei", "SimHei", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 14;
    ctx.strokeText(text, w / 2, h / 2 + 4);
    const g = ctx.createLinearGradient(0, 20, 0, h - 20);
    g.addColorStop(0, '#ef4444'); g.addColorStop(1, '#b91c1c');
    ctx.fillStyle = g;
    ctx.fillText(text, w / 2, h / 2 + 4);
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 蓝白学院风校园导视路牌贴图（512x640）
  function createWayfindingSignTexture(lines = []) {
    const w = 512, h = 640;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#16356b'); bg.addColorStop(1, '#0f254f');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 10; ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.fillStyle = '#e0f2fe'; ctx.fillRect(26, 26, w - 52, 92);
    // 顶部红金校徽圆章
    ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.arc(82, 72, 30, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.font = 'bold 20px "SimHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('一高', 82, 73);
    ctx.fillStyle = '#0f254f'; ctx.textAlign = 'left';
    ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
    ctx.fillText('校园导览指南', 132, 62);
    ctx.font = '600 17px sans-serif'; ctx.fillStyle = '#3b82f6';
    ctx.fillText('CAMPUS WAYFINDING', 134, 94);

    const rows = lines.length ? lines : [
      { arrow: '↑', zh: '新月湖 · 图书馆', en: 'Crescent Lake & Library' },
      { arrow: '←', zh: '光谦部教学楼', en: 'Teaching Building West' },
      { arrow: '→', zh: '400m 标准田径场', en: 'Athletic Track & Courts' },
      { arrow: '↓', zh: '镇平一高北门', en: 'North Main Gate' }
    ];
    rows.forEach((r, idx) => {
      const y = 160 + idx * 112;
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(36, y, w - 72, 94);
      ctx.fillStyle = '#38bdf8'; ctx.fillRect(36, y, 8, 94);
      ctx.fillStyle = '#fde047'; ctx.font = 'bold 46px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(r.arrow || '↑', 86, y + 48);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 32px "Microsoft YaHei", sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(r.zh, 128, y + 36);
      ctx.fillStyle = '#bae6fd'; ctx.font = '500 19px sans-serif';
      ctx.fillText(r.en || '', 130, y + 70);
    });
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createBuildingPlaqueTexture(title, sub = '') {
    const w = 1024, h = 256;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#9e2624'); bg.addColorStop(1, '#6f1716');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 12; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.strokeStyle = 'rgba(254,240,138,0.45)'; ctx.lineWidth = 3; ctx.strokeRect(24, 24, w - 48, h - 48);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.font = `bold ${sub ? 88 : 108}px "Microsoft YaHei", "SimHei", serif`;
    ctx.fillText(title, w / 2 + 4, (sub ? h * 0.44 : h * 0.52) + 4);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(title, w / 2, sub ? h * 0.44 : h * 0.52);
    if (sub) {
      ctx.fillStyle = '#fde68a';
      ctx.font = '600 34px "Microsoft YaHei", sans-serif';
      ctx.fillText(sub, w / 2, h * 0.78);
    }
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createLedBannerTexture(text) {
    const w = 2048, h = 192;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#120808'; ctx.fillRect(0, 0, w, h);
    // Subtle dark LED diode matrix grid
    ctx.fillStyle = 'rgba(40,12,12,0.55)';
    for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 2);
    ctx.font = 'bold 96px "SimHei", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ff3b30'; ctx.shadowBlur = 18;
    ctx.fillStyle = '#ff4d42';
    ctx.fillText(text, 48, h / 2 + 4);
    ctx.shadowBlur = 0;
    const tex = setupTex(cvs, 0.45, 1, true);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  }

  function createNoticeBoardTexture(title = '高考光荣榜') {
    const w = 1024, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#fdf8ef'; ctx.fillRect(0, 0, w, h);
    const hdr = ctx.createLinearGradient(0, 0, w, 0);
    hdr.addColorStop(0, '#991b1b'); hdr.addColorStop(0.5, '#dc2626'); hdr.addColorStop(1, '#991b1b');
    ctx.fillStyle = hdr; ctx.fillRect(0, 0, w, 108);
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#fef08a'; ctx.font = 'bold 56px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(title, w / 2, 56);
    // Decorative campus achievement cards & portraits grid
    const cardCols = ['#fee2e2', '#e0f2fe', '#fef3c7', '#dcfce7'];
    for (let i = 0; i < 4; i++) {
      const cx = 42 + i * 242;
      ctx.fillStyle = cardCols[i]; ctx.fillRect(cx, 138, 218, 330);
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 3; ctx.strokeRect(cx, 138, 218, 330);
      ctx.fillStyle = '#64748b'; ctx.fillRect(cx + 24, 162, 170, 140);
      ctx.fillStyle = '#991b1b'; ctx.fillRect(cx + 24, 326, 170, 22);
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx + 24, 366, 150, 14);
      ctx.fillRect(cx + 24, 394, 170, 14);
      ctx.fillRect(cx + 24, 422, 128, 14);
    }
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createUniformJacketTexture(primaryHex = '#1d4ed8') {
    const w = 1024, h = 1024;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = primaryHex; ctx.fillRect(0, 0, w, h);

    // Fine woven fabric weave micro-texture
    addNoise(ctx, w, h, 12000, 0.03, 2, makeRng(501));

    // Classic Zhenping High School sporty white upper yoke & crisp navy trim stripe
    ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 90, w, 265);
    ctx.fillStyle = '#0f295c'; ctx.fillRect(0, 355, w, 34);
    ctx.fillStyle = '#e2e8f0'; ctx.fillRect(0, 389, w, 10);

    // Side seam lines & front zippered pockets
    ctx.strokeStyle = 'rgba(15,23,42,0.32)'; ctx.lineWidth = 5;
    ctx.strokeRect(w * 0.34, h * 0.64, w * 0.11, h * 0.16);
    ctx.strokeRect(w * 0.55, h * 0.64, w * 0.11, h * 0.16);

    // Center front silver zipper with visible teeth! (at u = 0.5)
    ctx.fillStyle = '#cbd5e1'; ctx.fillRect(w / 2 - 5, 0, 10, h);
    ctx.strokeStyle = '#64748b'; ctx.lineWidth = 2;
    for (let y = 10; y < h; y += 14) {
      ctx.beginPath(); ctx.moveTo(w / 2 - 5, y); ctx.lineTo(w / 2 + 5, y); ctx.stroke();
    }

    // Crisp circular Zhenping No.1 High School red-and-gold crest on left chest
    const cx = w * 0.585, cy = 240;
    ctx.fillStyle = '#991b1b'; ctx.beginPath(); ctx.arc(cx, cy, 38, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 6; ctx.stroke();
    ctx.fillStyle = '#fef08a'; ctx.font = 'bold 26px "SimHei", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('一高', cx, cy + 2);

    // Ribbed dark-navy bottom waistband
    ctx.fillStyle = '#1e293b'; ctx.fillRect(0, h - 84, w, 84);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 3;
    for (let x = 0; x < w; x += 14) { ctx.beginPath(); ctx.moveTo(x, h - 84); ctx.lineTo(x, h); ctx.stroke(); }

    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createUniformNormalMap() {
    const s = 512;
    const rng = makeRng(6123);
    const hcvs = document.createElement('canvas'); hcvs.width = s; hcvs.height = s;
    const hctx = hcvs.getContext('2d');
    hctx.fillStyle = '#808080'; hctx.fillRect(0, 0, s, s);
    hctx.strokeStyle = 'rgba(215,215,215,0.28)'; hctx.lineWidth = 1.5;
    for (let i = -s; i < s * 2; i += 6) {
      hctx.beginPath(); hctx.moveTo(i, 0); hctx.lineTo(i + s, s); hctx.stroke();
    }
    for (let i = 0; i < 18; i++) {
      const gx = rng() * s;
      const g = hctx.createLinearGradient(gx - 18, 0, gx + 18, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      hctx.fillStyle = g; hctx.fillRect(gx - 18, 0, 36, s);
    }
    return setupTex(heightToNormalCanvas(hcvs, 1.8), 1, 1, false);
  }

  // Tracksuit Pants with crisp Sporty Double White Side Stripes!
  function createUniformPantsTexture(baseHex = '#1e293b') {
    const w = 512, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 4000, 0.03, 2, makeRng(601));
    // Outer side sporty white twin stripes + subtle inner seam shadows
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, 0, 12, h); ctx.fillRect(w * 0.48, 0, 20, h);
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(w * 0.228, 0, 13, h); ctx.fillRect(w * 0.268, 0, 13, h);
    ctx.fillRect(w * 0.728, 0, 13, h); ctx.fillRect(w * 0.768, 0, 13, h);
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // =========================================================================
  // 4. ULTRA-HD 1024x1024 SEAMLESS GRASS, GRANITE PAVERS & NORTH GATE SIGNS
  // =========================================================================
  function createGrassBundle() {
    const w = 1024, h = 1024;
    const rng = makeRng(20269);
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const hcvs = document.createElement('canvas'); hcvs.width = w; hcvs.height = h;
    const hctx = hcvs.getContext('2d');
    const rcvs = document.createElement('canvas'); rcvs.width = w; rcvs.height = h;
    const rctx = rcvs.getContext('2d');

    ctx.fillStyle = '#487439'; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#707070'; hctx.fillRect(0, 0, w, h);
    rctx.fillStyle = 'rgb(236,236,236)'; rctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 95; i++) {
      const cx = rng() * w, cy = rng() * h, r = 55 + rng() * 125;
      const bright = rng() > 0.48;
      for (let ox = -w; ox <= w; ox += w) {
        for (let oy = -h; oy <= h; oy += h) {
          if (cx + ox + r < 0 || cx + ox - r > w || cy + oy + r < 0 || cy + oy - r > h) continue;
          const g = ctx.createRadialGradient(cx + ox, cy + oy, 6, cx + ox, cy + oy, r);
          g.addColorStop(0, bright ? 'rgba(110,156,74,0.16)' : 'rgba(38,68,30,0.16)');
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g; ctx.fillRect(cx + ox - r, cy + oy - r, r * 2, r * 2);
        }
      }
    }

    for (let i = 0; i < 6000; i++) {
      ctx.fillStyle = rng() > 0.5 ? 'rgba(72,62,44,0.18)' : 'rgba(34,54,28,0.22)';
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 2.5, 1 + rng() * 2.5);
    }

    const bladeCols = ['#2f5a25', '#3d6e2e', '#4c8037', '#5d9340', '#6fa44a', '#7eb256'];
    for (let i = 0; i < 56000; i++) {
      const x = rng() * w, y = rng() * h;
      const dx = (rng() - 0.5) * 4.5;
      const dy = -(4.0 + rng() * 7.5);
      const colIdx = Math.floor(rng() * bladeCols.length);
      ctx.strokeStyle = bladeCols[colIdx];
      ctx.lineWidth = 1.0 + rng() * 1.1;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); ctx.stroke();

      if (i < 28000) {
        const hv = 140 + colIdx * 20;
        hctx.strokeStyle = `rgb(${hv},${hv},${hv})`;
        hctx.lineWidth = 1.6;
        hctx.beginPath(); hctx.moveTo(x, y); hctx.lineTo(x + dx, y + dy); hctx.stroke();
      }
    }

    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = rng() > 0.35 ? 'rgba(248,250,242,0.72)' : 'rgba(250,232,150,0.68)';
      ctx.beginPath(); ctx.arc(rng() * w, rng() * h, 1.4 + rng() * 1.4, 0, Math.PI * 2); ctx.fill();
    }

    return {
      map: setupTex(cvs, 420, 260, true),
      normalMap: setupTex(heightToNormalCanvas(hcvs, 2.3), 420, 260, false),
      roughnessMap: setupTex(rcvs, 420, 260, false)
    };
  }

  function createSnowflakeTexture() {
    const s = 128;
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    const c = s / 2;
    const g = ctx.createRadialGradient(c, c, 2, c, c, c - 4);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.32, 'rgba(242,248,255,0.88)');
    g.addColorStop(0.68, 'rgba(220,238,255,0.28)');
    g.addColorStop(1.0, 'rgba(210,232,255,0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(255,255,255,0.78)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.save(); ctx.translate(c, c); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -40); ctx.stroke();
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(-9, -32); ctx.moveTo(0, -24); ctx.lineTo(9, -32); ctx.stroke();
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createSnowGroundTexture() {
    const w = 1024, h = 1024;
    const rng = makeRng(20277);
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#eff5fb'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 85; i++) {
      const cx = rng() * w, cy = rng() * h, r = 65 + rng() * 140;
      const cool = rng() > 0.45;
      for (let ox = -w; ox <= w; ox += w) {
        for (let oy = -h; oy <= h; oy += h) {
          if (cx + ox + r < 0 || cx + ox - r > w || cy + oy + r < 0 || cy + oy - r > h) continue;
          const g = ctx.createRadialGradient(cx + ox, cy + oy, 8, cx + ox, cy + oy, r);
          g.addColorStop(0, cool ? 'rgba(202,222,244,0.22)' : 'rgba(255,255,255,0.28)');
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g; ctx.fillRect(cx + ox - r, cy + oy - r, r * 2, r * 2);
        }
      }
    }
    for (let i = 0; i < 16000; i++) {
      ctx.fillStyle = rng() > 0.35 ? 'rgba(255,255,255,0.62)' : 'rgba(186,210,236,0.26)';
      ctx.fillRect(rng() * w, rng() * h, 1 + rng() * 2, 1 + rng() * 2);
    }
    return setupTex(cvs, 90, 56, true);
  }

  function createGrassTexture() {
    return createGrassBundle().map;
  }

  function createPlazaPaverBundle(baseHex, altHex, lineHex) {
    const w = 1024, h = 1024;
    const rng = makeRng(3031);
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const hcvs = document.createElement('canvas'); hcvs.width = w; hcvs.height = h;
    const hctx = hcvs.getContext('2d');
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#e0e0e0'; hctx.fillRect(0, 0, w, h);
    const tile = 64;
    for (let y = 0; y < h; y += tile) {
      for (let x = 0; x < w; x += tile) {
        if ((x / tile) % 4 === 0 || (y / tile) % 4 === 0) { ctx.fillStyle = altHex; ctx.fillRect(x, y, tile, tile); }
        else if (((x / tile) + (y / tile)) % 2 === 0) { ctx.fillStyle = 'rgba(255,255,255,0.045)'; ctx.fillRect(x, y, tile, tile); }
        ctx.strokeStyle = lineHex; ctx.lineWidth = 2.4; ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
        hctx.strokeStyle = '#484848'; hctx.lineWidth = 4; hctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
      }
    }
    // Crisp speckled granite mineral grain
    addNoise(ctx, w, h, 26000, 0.055, 2, rng);
    addNoise(hctx, w, h, 10000, 0.06, 2, rng);
    return { map: setupTex(cvs, 1, 1, true), normalMap: setupTex(heightToNormalCanvas(hcvs, 2.6), 1, 1, false) };
  }

  function createBrownSlatsBundle() {
    const w = 512, h = 1024;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const hcvs = document.createElement('canvas'); hcvs.width = w; hcvs.height = h;
    const hctx = hcvs.getContext('2d');
    ctx.fillStyle = '#201310'; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#101010'; hctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 18) {
      ctx.fillStyle = '#53372f'; ctx.fillRect(0, y, w, 9);
      ctx.fillStyle = '#735045'; ctx.fillRect(0, y, w, 3);
      hctx.fillStyle = '#ffffff'; hctx.fillRect(0, y, w, 10);
    }
    return { map: setupTex(cvs, 1, 2, true), normalMap: setupTex(heightToNormalCanvas(hcvs, 3.6), 1, 2, false) };
  }

  function createNorthGateLintelTexture() {
    const w = 2048, h = 160;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#cbc1b7'; ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 6500, 0.048, 2, makeRng(111));
    ctx.strokeStyle = 'rgba(72, 62, 56, 0.34)'; ctx.lineWidth = 2;
    for (let x = 0; x <= w; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, 24); ctx.lineTo(w, 24); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, h - 20); ctx.lineTo(w, h - 20); ctx.stroke();
    ctx.fillStyle = '#aba096'; ctx.fillRect(0, 0, w, 16);
    ctx.fillStyle = '#8b7e75'; ctx.fillRect(0, h - 15, w, 15);
    const chars = ['镇', '平', '一', '高'];
    ctx.font = 'bold 90px "Microsoft YaHei", "SimHei", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const xs = [w * 0.325, w * 0.442, w * 0.558, w * 0.675];
    chars.forEach((ch, i) => {
      ctx.fillStyle = 'rgba(28, 18, 10, 0.68)'; ctx.fillText(ch, xs[i] + 3, h * 0.54 + 3);
      const gg = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.85);
      gg.addColorStop(0, '#fae8a0'); gg.addColorStop(0.5, '#caa54a'); gg.addColorStop(1, '#8a6b22');
      ctx.fillStyle = gg; ctx.fillText(ch, xs[i], h * 0.54);
    });
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createGateCoupletTexture(text) {
    const w = 256, h = 1024;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#b91c1c'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 10; ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#fde047'; ctx.font = 'bold 88px "KaiTi", "STKaiti", "SimHei", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const chars = text.split(''), step = (h - 90) / Math.max(1, chars.length);
    chars.forEach((ch, i) => ctx.fillText(ch, w / 2, 54 + i * step + step * 0.45));
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createCalligraphyWallTexture(colsArr, bgHex = '#d5a899') {
    const w = 1024, h = 1024;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = bgHex; ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 4500, 0.035, 3, makeRng(222));
    ctx.fillStyle = '#9b2c2c'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    colsArr.forEach((col) => {
      ctx.font = `bold ${(col.size || 46) * 2}px "KaiTi", "STKaiti", "Microsoft YaHei", serif`;
      col.text.split('').forEach((ch, idx) => ctx.fillText(ch, w * col.x, h * col.y + idx * (col.step || 54) * 2));
    });
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createBoulderSignTexture() {
    const w = 1024, h = 384;
    const rng = makeRng(333);
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const hcvs = document.createElement('canvas'); hcvs.width = w; hcvs.height = h;
    const hctx = hcvs.getContext('2d');
    ctx.fillStyle = '#a89c91'; ctx.fillRect(0, 0, w, h);
    hctx.fillStyle = '#808080'; hctx.fillRect(0, 0, w, h);
    // Brighten left rock slope softly so the leftmost character 「镇」 stays crisp and luminous!
    const leftLift = ctx.createLinearGradient(0, 0, w * 0.42, 0);
    leftLift.addColorStop(0, 'rgba(255,250,242,0.28)');
    leftLift.addColorStop(1, 'rgba(255,250,242,0.0)');
    ctx.fillStyle = leftLift; ctx.fillRect(0, 0, w * 0.42, h);
    for (let i = 0; i < 55; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(116,104,92,0.22)' : 'rgba(196,184,170,0.18)';
      hctx.fillStyle = i % 2 === 0 ? 'rgba(95,95,95,0.25)' : 'rgba(165,165,165,0.25)';
      const bx = rng() * w, by = rng() * h, rx = 45 + rng() * 140, ry = 22 + rng() * 68;
      ctx.beginPath(); ctx.ellipse(bx, by, rx, ry, -0.25 + (rng() - 0.5) * 0.45, 0, Math.PI * 2); ctx.fill();
      hctx.beginPath(); hctx.ellipse(bx, by, rx, ry, -0.25 + (rng() - 0.5) * 0.45, 0, Math.PI * 2); hctx.fill();
    }
    for (let i = 0; i < 42; i++) {
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(48,40,34,0.34)' : 'rgba(225,216,204,0.24)';
      hctx.strokeStyle = i % 3 === 0 ? '#2a2a2a' : '#dcdcdc';
      const lw = 2 + rng() * 6; ctx.lineWidth = lw; hctx.lineWidth = lw;
      const sx = rng() * w * 0.4, sy = rng() * h;
      const ex = sx + 180 + rng() * 480, ey = sy - 70 + (rng() - 0.5) * 140;
      ctx.beginPath(); ctx.moveTo(sx, sy); ctx.bezierCurveTo(sx + 120, sy + (rng() - 0.5) * 55, ex - 120, ey + (rng() - 0.5) * 55, ex, ey); ctx.stroke();
      hctx.beginPath(); hctx.moveTo(sx, sy); hctx.bezierCurveTo(sx + 120, sy + (rng() - 0.5) * 55, ex - 120, ey + (rng() - 0.5) * 55, ex, ey); hctx.stroke();
    }
    addNoise(ctx, w, h, 12000, 0.068, 2, rng);
    ctx.font = 'bold 92px "KaiTi", "STKaiti", "SimHei", serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(30,8,8,0.46)'; ctx.fillText('镇平第一高级中学', w * 0.525 + 3, h * 0.56 + 3);
    ctx.fillStyle = '#c81e1e'; ctx.fillText('镇平第一高级中学', w * 0.525, h * 0.56);
    return { map: setupTex(cvs, 1, 1, true), normalMap: setupTex(heightToNormalCanvas(hcvs, 3.4), 1, 1, false) };
  }

  // Dial-only high-res clock face (hands are now real 3D animated meshes driven by scene time!)
  function createClockDialTexture() {
    const s = 512;
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    const c = s / 2;
    ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(c, c, c - 10, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#334155'; ctx.lineWidth = 18; ctx.stroke();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const major = (i % 5 === 0);
      ctx.strokeStyle = major ? '#0f172a' : '#64748b';
      ctx.lineWidth = major ? (i % 15 === 0 ? 12 : 7) : 3;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * (c - (major ? 62 : 42)), c + Math.sin(a) * (c - (major ? 62 : 42)));
      ctx.lineTo(c + Math.cos(a) * (c - 24), c + Math.sin(a) * (c - 24));
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  function createAsphaltTexture() {
    const w = 1024, h = 1024;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#3f454d'; ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 42000, 0.085, 2, makeRng(444));
    return setupTex(cvs, 1, 1, true);
  }

  function createWoodTexture() {
    const w = 512, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#9a6d43'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      ctx.fillStyle = (y / 32) % 2 === 0 ? 'rgba(255,235,205,0.09)' : 'rgba(50,25,10,0.12)'; ctx.fillRect(0, y, w, 30);
      ctx.fillStyle = 'rgba(40,20,8,0.45)'; ctx.fillRect(0, y + 30, w, 2);
    }
    addNoise(ctx, w, h, 4000, 0.05, 4, makeRng(555));
    return setupTex(cvs, 2, 2, true);
  }

  function createRoofTileTexture() {
    const w = 512, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#9e9b97'; ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 14000, 0.075, 3, makeRng(666));
    ctx.strokeStyle = 'rgba(60,55,52,0.14)'; ctx.lineWidth = 2;
    for (let i = 0; i < w; i += 64) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke();
    }
    return setupTex(cvs, 2, 2, true);
  }

  function createTrackTexture() {
    const w = 1024, h = 1536;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#4e8340'; ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 9000, 0.05, 3, makeRng(777));
    const cx = w / 2, cy = h / 2, outerR = 456, straightHalf = 290, innerR = 294;
    ctx.fillStyle = '#e5e2dc';
    ctx.beginPath(); ctx.arc(cx, cy - straightHalf, outerR + 10, Math.PI, 0); ctx.lineTo(cx + outerR + 10, cy + straightHalf); ctx.arc(cx, cy + straightHalf, outerR + 10, 0, Math.PI); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c64d3a';
    ctx.beginPath(); ctx.arc(cx, cy - straightHalf, outerR, Math.PI, 0); ctx.lineTo(cx + outerR, cy + straightHalf); ctx.arc(cx, cy + straightHalf, outerR, 0, Math.PI); ctx.closePath(); ctx.fill();
    addNoise(ctx, w, h, 7500, 0.035, 2, makeRng(778));
    ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 3.2;
    for (let i = 0; i <= 8; i++) {
      const r = innerR + (outerR - innerR) * (i / 8);
      ctx.beginPath(); ctx.arc(cx, cy - straightHalf, r, Math.PI, 0); ctx.lineTo(cx + r, cy + straightHalf); ctx.arc(cx, cy + straightHalf, r, 0, Math.PI); ctx.closePath(); ctx.stroke();
    }
    ctx.fillStyle = '#bd4736';
    ctx.beginPath(); ctx.arc(cx, cy - straightHalf, innerR, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy + straightHalf, innerR, 0, Math.PI); ctx.closePath(); ctx.fill();
    const pw = innerR * 1.92, ph = straightHalf * 2.02, px = cx - pw / 2, py = cy - ph / 2;
    for (let i = 0; i < 14; i++) { ctx.fillStyle = i % 2 === 0 ? '#3a8c3c' : '#4aa348'; ctx.fillRect(px, py + i * (ph / 14), pw, ph / 14 + 1); }
    ctx.strokeStyle = 'rgba(255,255,255,0.94)'; ctx.lineWidth = 5;
    ctx.strokeRect(px + 22, py + 22, pw - 44, ph - 44);
    ctx.beginPath(); ctx.moveTo(px + 22, cy); ctx.lineTo(px + pw - 22, cy); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 70, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeRect(cx - 148, py + 22, 296, 120); ctx.strokeRect(cx - 66, py + 22, 132, 46);
    ctx.strokeRect(cx - 148, py + ph - 142, 296, 120); ctx.strokeRect(cx - 66, py + ph - 68, 132, 46);
    ctx.fillStyle = '#ffffff'; ctx.fillRect(cx + innerR, cy - straightHalf + 80, outerR - innerR, 6);
    return setupTex(cvs, 1, 1, true);
  }

  function createCourtsTexture() {
    const w = 1024, h = 1024;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#5a626d'; ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 8500, 0.045, 2, makeRng(888));
    ctx.fillStyle = '#48b8d0'; ctx.fillRect(w * 0.77, 0, w * 0.16, h * 0.65);
    ctx.fillStyle = '#b45a4d'; ctx.fillRect(w * 0.42, h * 0.66, w * 0.56, h * 0.34);
    const drawCourt = (x, y, cw, ch, surface, keyColor) => {
      ctx.fillStyle = surface; ctx.fillRect(x, y, cw, ch);
      ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 3; ctx.strokeRect(x, y, cw, ch);
      ctx.beginPath(); ctx.moveTo(x, y + ch / 2); ctx.lineTo(x + cw, y + ch / 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + cw / 2, y + ch / 2, cw * 0.14, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = keyColor;
      ctx.fillRect(x + cw * 0.33, y, cw * 0.34, ch * 0.19); ctx.strokeRect(x + cw * 0.33, y, cw * 0.34, ch * 0.19);
      ctx.fillRect(x + cw * 0.33, y + ch * 0.81, cw * 0.34, ch * 0.19); ctx.strokeRect(x + cw * 0.33, y + ch * 0.81, cw * 0.34, ch * 0.19);
      ctx.beginPath(); ctx.arc(x + cw / 2, y + ch * 0.06, cw * 0.38, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + cw / 2, y + ch * 0.94, cw * 0.38, 1.12 * Math.PI, 1.88 * Math.PI); ctx.stroke();
    };
    for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) {
      const isCyan = (row === 2 && col === 1);
      drawCourt(44 + col * 182, 38 + row * 316, 152, 268, isCyan ? '#58c7da' : '#636c77', isCyan ? '#2fa0b8' : '#525b66');
    }
    for (let row = 0; row < 3; row++) drawCourt(806, 36 + row * 204, 134, 182, '#4bc2d8', '#c85848');
    return setupTex(cvs, 1, 1, true);
  }

  function createGlowSpriteTexture() {
    const s = 128;
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,244,200,1)'); g.addColorStop(0.22, 'rgba(255,214,120,0.75)'); g.addColorStop(0.55, 'rgba(255,180,80,0.22)'); g.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createAOContactTexture() {
    const s = 256;
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 8; i++) {
      const m = 28 - i * 3.2;
      ctx.fillStyle = `rgba(12, 18, 28, ${(0.075 - i * 0.008).toFixed(3)})`;
      ctx.fillRect(m, m, s - m * 2, s - m * 2);
    }
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createPetalTexture() {
    const s = 64;
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    const g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,248,230,0.85)'); g.addColorStop(1, 'rgba(255,240,210,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // Crisp 4-point Genshin-style Sparkle Star Sprite (replaces blurry white balls!)
  function createSparkleStarTexture() {
    const s = 128;
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    const c = s / 2;
    const g = ctx.createRadialGradient(c, c, 1, c, c, c * 0.42);
    g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    g.addColorStop(0.35, 'rgba(255,252,230,0.55)');
    g.addColorStop(1.0, 'rgba(255,250,220,0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(c, 4);
    ctx.quadraticCurveTo(c + 7, c - 7, s - 4, c);
    ctx.quadraticCurveTo(c + 7, c + 7, c, s - 4);
    ctx.quadraticCurveTo(c - 7, c + 7, 4, c);
    ctx.quadraticCurveTo(c - 7, c - 7, c, 4);
    ctx.closePath();
    ctx.fill();
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  function createSignTexture(text, opts = {}) {
    const { bg = '#b91c1c', fg = '#ffffff', border = '', w = 1024, h = 140, fontSize = 0.44, transparent = false, stroke = '' } = opts;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    if (transparent) ctx.clearRect(0, 0, w, h);
    else { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
    if (border) { ctx.strokeStyle = border; ctx.lineWidth = 6; ctx.strokeRect(5, 5, w - 10, h - 10); }
    ctx.font = `bold ${Math.round(h * fontSize)}px "Microsoft YaHei", "SimHei", sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.strokeText(text, w / 2, h / 2 + 2); }
    ctx.fillStyle = fg; ctx.fillText(text, w / 2, h / 2 + 2);
    const tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 高清五瓣粉白樱花/落花贴图（用于飞花微风天气）
  function createSakuraPetalTexture() {
    const cvs = document.createElement('canvas'); cvs.width = 128; cvs.height = 128;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(-0.35);
    const g = ctx.createRadialGradient(0, -10, 4, 0, 8, 52);
    g.addColorStop(0, '#fff5f8');
    g.addColorStop(0.55, '#fbcfe8');
    g.addColorStop(0.88, '#f472b6');
    g.addColorStop(1, 'rgba(244,114,182,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, 42);
    ctx.bezierCurveTo(-36, 18, -42, -26, -12, -44);
    ctx.quadraticCurveTo(0, -32, 0, -24);
    ctx.quadraticCurveTo(0, -32, 12, -44);
    ctx.bezierCurveTo(42, -26, 36, 18, 0, 42);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 高清地面雨滴水花/涟漪贴图（用于暴风雨/细雨地面溅射）
  function createRainSplashTexture() {
    const cvs = document.createElement('canvas'); cvs.width = 128; cvs.height = 128;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, 128, 128);
    const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
    g.addColorStop(0, 'rgba(224,242,254,0.0)');
    g.addColorStop(0.52, 'rgba(224,242,254,0.12)');
    g.addColorStop(0.76, 'rgba(224,242,254,0.88)');
    g.addColorStop(0.86, 'rgba(255,255,255,0.95)');
    g.addColorStop(1.0, 'rgba(224,242,254,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(64, 64, 58, 0, Math.PI * 2); ctx.fill();
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 三号教学楼中段楼顶白色立体大字（透明底）
  function createRoofWhiteSignTexture(text = '三 号 教 学 楼') {
    const w = 1536, h = 256;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.font = 'bold 148px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(42,48,58,0.65)'; ctx.lineWidth = 14;
    ctx.strokeText(text, w / 2 + 4, h / 2 + 8);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(text, w / 2, h / 2);
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 三号教学楼左侧楼顶超大红色立体标语（透明底：“这一年 我们高三了”）
  function createRoofRedSloganTexture(text = '这 一 年  我 们 高 三 了') {
    const w = 2048, h = 256;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.clearRect(0, 0, w, h);
    ctx.font = 'bold 156px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 14;
    ctx.strokeText(text, w / 2, h / 2 + 4);
    const g = ctx.createLinearGradient(0, 24, 0, h - 24);
    g.addColorStop(0, '#dc2626'); g.addColorStop(1, '#991b1b');
    ctx.fillStyle = g;
    ctx.fillText(text, w / 2, h / 2 + 4);
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 三号教学楼各层走廊红底黄字励志横幅（2048x160）
  function createCorridorBannerTexture(text) {
    const w = 2048, h = 160;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#c62222'); bg.addColorStop(0.5, '#b31919'); bg.addColorStop(1, '#961414');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    // 上下细金边线，还原布质横幅质感
    ctx.fillStyle = 'rgba(254,240,138,0.42)';
    ctx.fillRect(0, 6, w, 4); ctx.fillRect(0, h - 10, w, 4);
    addNoise(ctx, w, h, 3600, 0.03, 2, makeRng(719));
    ctx.font = 'bold 88px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.fillText(text, w / 2 + 3, h / 2 + 5);
    ctx.fillStyle = '#fef08a';
    ctx.fillText(text, w / 2, h / 2 + 2);
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 1:1 复刻视频中的【高三年级 光荣榜 & 学习园地】大型红色+金黄橱窗宣传展廊贴图（2048x1024）
  function createGaosanHonorGalleryTexture() {
    const w = 2048, h = 1024;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');

    // 整体深红边框底座
    ctx.fillStyle = '#6f1414'; ctx.fillRect(0, 0, w, h);

    // 顶部暗红大标语区（深褐红底 + 鲜红立体大字：青春无悔  逐梦高考）
    const topG = ctx.createLinearGradient(0, 0, 0, 210);
    topG.addColorStop(0, '#2a1214'); topG.addColorStop(1, '#3d1518');
    ctx.fillStyle = topG; ctx.fillRect(14, 14, w - 28, 198);
    ctx.strokeStyle = '#9f1239'; ctx.lineWidth = 6; ctx.strokeRect(18, 18, w - 36, 190);
    ctx.font = 'bold 116px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillText('青春无悔', w * 0.28 + 4, 118);
    ctx.fillText('逐梦高考', w * 0.72 + 4, 118);
    ctx.fillStyle = '#dc2626';
    ctx.fillText('青春无悔', w * 0.28, 114);
    ctx.fillText('逐梦高考', w * 0.72, 114);

    // 中部鲜红栏头区：左侧「高三年级  光荣榜」（占 62%），右侧「高三年级  学习园地」（占 38%）
    const splitX = Math.floor(w * 0.61);
    const barG = ctx.createLinearGradient(0, 224, 0, 352);
    barG.addColorStop(0, '#b91c1c'); barG.addColorStop(1, '#881313');
    ctx.fillStyle = barG;
    ctx.fillRect(14, 224, splitX - 24, 128);
    ctx.fillRect(splitX + 10, 224, w - splitX - 24, 128);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(14, 224, w - 28, 5);
    ctx.fillRect(14, 348, w - 28, 5);

    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 76px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText('高三年级   光荣榜', (14 + splitX - 10) / 2, 290);
    ctx.font = 'bold 66px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText('高三年级  学习园地', (splitX + 10 + w - 14) / 2, 290);

    // 下方三大块暖金黄橱窗展板（光荣榜两格 + 学习园地一格，模拟真实红榜与贴满资料的米黄底板）
    const panels = [
      { x: 24, y: 368, pw: splitX * 0.48 - 22, ph: 626 },
      { x: splitX * 0.48 + 14, y: 368, pw: splitX * 0.52 - 30, ph: 626 },
      { x: splitX + 16, y: 368, pw: w - splitX - 40, ph: 626 }
    ];
    panels.forEach((p, idx) => {
      const pg = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.ph);
      pg.addColorStop(0, '#d7b863'); pg.addColorStop(0.5, '#cbb05e'); pg.addColorStop(1, '#ba9c4f');
      ctx.fillStyle = pg; ctx.fillRect(p.x, p.y, p.pw, p.ph);
      // 玻璃反光斜纹 + 细密名录条纹
      ctx.strokeStyle = 'rgba(130,96,36,0.26)'; ctx.lineWidth = 2;
      for (let ry = p.y + 38; ry < p.y + p.ph - 20; ry += 32) {
        ctx.beginPath(); ctx.moveTo(p.x + 18, ry); ctx.lineTo(p.x + p.pw - 18, ry); ctx.stroke();
      }
      // 竖向照片/榜单分栏
      const cols = idx === 2 ? 4 : 3;
      const cw = (p.pw - 40) / cols;
      for (let c = 0; c < cols; c++) {
        const bx = p.x + 20 + c * cw;
        ctx.fillStyle = 'rgba(165,42,42,0.12)';
        ctx.fillRect(bx + 6, p.y + 20, cw - 12, 68);
        ctx.strokeStyle = 'rgba(120,86,32,0.32)'; ctx.lineWidth = 2;
        ctx.strokeRect(bx + 6, p.y + 20, cw - 12, p.ph - 42);
      }
      // 橱窗玻璃柔和高光
      const gl = ctx.createLinearGradient(p.x, p.y, p.x + p.pw * 0.7, p.y + p.ph);
      gl.addColorStop(0, 'rgba(255,255,255,0.16)'); gl.addColorStop(0.45, 'rgba(255,255,255,0.03)');
      gl.addColorStop(0.52, 'rgba(255,255,255,0.12)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gl; ctx.fillRect(p.x, p.y, p.pw, p.ph);
      ctx.strokeStyle = '#5c1010'; ctx.lineWidth = 8; ctx.strokeRect(p.x, p.y, p.pw, p.ph);
    });

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // =========================================================================
  // v28 超清 2K 独立【高三年级 光荣榜】（72 位真实感学生姓名+班级+分数，走近 0.5m 字字锐利可读！）
  // =========================================================================
  function createHonorRollNamesTexture() {
    const w = 2048, h = 1280;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');

    // 深红金属外框
    ctx.fillStyle = '#5c1111'; ctx.fillRect(0, 0, w, h);

    // 顶部鲜红横楣 + 亮金黄大字「高三年级   光荣榜」
    const hdr = ctx.createLinearGradient(0, 12, 0, 178);
    hdr.addColorStop(0, '#c81e1e'); hdr.addColorStop(1, '#8b1212');
    ctx.fillStyle = hdr; ctx.fillRect(14, 14, w - 28, 164);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(14, 14, w - 28, 6);
    ctx.fillRect(14, 174, w - 28, 6);

    ctx.font = 'bold 92px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillText('高 三 年 级    光 荣 榜', w / 2 + 4, 100);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('高 三 年 级    光 荣 榜', w / 2, 96);

    // 两侧小副标
    ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('★ 镇平一高高三联考清北·985特优之星 ★', w / 2, 152);

    // 3 大暖金黄玻璃橱窗分格（每格 2 列 × 12 行 = 24 人，共 72 位清晰可读学生姓名与分数！）
    const surnames = ['张','王','李','赵','陈','刘','杨','周','吴','徐','孙','马','朱','胡','郭','何','林','高','罗','郑','梁','谢','宋','唐'];
    const givenNames = ['子轩','语桐','浩然','思瑶','明远','婉清','宇航','晨曦','嘉豪','若琳','昊天','欣怡','致远','雨欣','博文','诗涵','泽宇','梦洁','俊杰','芷若','天佑','雅静','睿渊','佳琪',
                        '铭泽','书瑶','奕辰','沐晴','景行','清妍','鸿飞','星辰','云舒','知行','凌风','佩珊','彦祖','清欢','文博','思源','哲瀚','瑾瑜','修杰','乐萱','鹏飞','晓彤','嘉懿','雪梅'];
    const classes = ['15班','1班','2班','16班','8班','15班','3班','6班','12班','15班','5班','9班','14班','7班','11班','4班','10班','13班'];

    const panelCount = 3;
    const gap = 18;
    const padX = 20;
    const pw = (w - padX * 2 - gap * (panelCount - 1)) / panelCount;
    const py = 194, ph = h - py - 20;

    let studentIdx = 0;
    for (let p = 0; p < panelCount; p++) {
      const px = padX + p * (pw + gap);
      const pg = ctx.createLinearGradient(px, py, px, py + ph);
      pg.addColorStop(0, '#ebd07a'); pg.addColorStop(0.5, '#e2c469'); pg.addColorStop(1, '#d4b356');
      ctx.fillStyle = pg; ctx.fillRect(px, py, pw, ph);

      // 每格顶部小红榜题头
      const subTitles = ['【理科特优 · 状元榜】', '【高分卓越 · 领航榜】', '【单科标兵 · 飞跃榜】'];
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(px + 14, py + 14, pw - 28, 56);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 32px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(subTitles[p], px + pw / 2, py + 43);

      // 绘制表格横线与两列高清姓名+班级+总分
      const colW = (pw - 32) / 2;
      const startY = py + 92;
      const rowH = (ph - 108) / 12;

      for (let r = 0; r < 12; r++) {
        const ry = startY + r * rowH;
        if (r % 2 === 0) {
          ctx.fillStyle = 'rgba(255,250,220,0.28)';
          ctx.fillRect(px + 12, ry, pw - 24, rowH - 3);
        }
        ctx.strokeStyle = 'rgba(138,94,24,0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(px + 14, ry + rowH - 2); ctx.lineTo(px + pw - 14, ry + rowH - 2); ctx.stroke();

        for (let c = 0; c < 2; c++) {
          const cx = px + 18 + c * colW;
          const rank = studentIdx + 1;
          const name = surnames[(studentIdx * 7 + p * 3) % surnames.length] + givenNames[studentIdx % givenNames.length];
          const cls = classes[studentIdx % classes.length];
          const score = 696 - Math.floor(studentIdx * 1.15);

          // 名次红底小徽章
          ctx.fillStyle = rank <= 10 ? '#b91c1c' : '#7c2d12';
          ctx.fillRect(cx + 2, ry + 13, 42, rowH - 24);
          ctx.fillStyle = '#fef08a';
          ctx.font = 'bold 22px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(rank), cx + 23, ry + rowH / 2 + 1);

          // 姓名（深黑加粗，极高对比度！）
          ctx.fillStyle = '#1c1208';
          ctx.font = 'bold 27px "Microsoft YaHei", "SimHei", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(name, cx + 52, ry + rowH / 2 + 1);

          // 班级与分数
          ctx.fillStyle = '#7f1d1d';
          ctx.font = 'bold 23px "Microsoft YaHei", sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(`${cls} ${score}分`, cx + colW - 8, ry + rowH / 2 + 1);

          studentIdx++;
        }
      }

      // 中间分栏竖线与橱窗暗红粗框
      ctx.strokeStyle = 'rgba(120,78,20,0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(px + pw / 2, startY); ctx.lineTo(px + pw / 2, py + ph - 14); ctx.stroke();
      ctx.strokeStyle = '#4a0d0d'; ctx.lineWidth = 8; ctx.strokeRect(px, py, pw, ph);
    }

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // v28 超清 2K 独立【高三年级 学习园地】（四栏清晰高三复习干货与状元笔记，走近清晰可读！）
  function createStudyCornerTexture() {
    const w = 1536, h = 1280;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');

    ctx.fillStyle = '#5c1111'; ctx.fillRect(0, 0, w, h);
    const hdr = ctx.createLinearGradient(0, 12, 0, 178);
    hdr.addColorStop(0, '#c81e1e'); hdr.addColorStop(1, '#8b1212');
    ctx.fillStyle = hdr; ctx.fillRect(14, 14, w - 28, 164);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(14, 14, w - 28, 6); ctx.fillRect(14, 174, w - 28, 6);

    ctx.font = 'bold 86px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillText('高 三 年 级   学 习 园 地', w / 2 + 4, 98);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('高 三 年 级   学 习 园 地', w / 2, 94);
    ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('博学 · 审问 · 慎思 · 明辨 · 笃行 —— 高三二部教研组主办', w / 2, 152);

    const py = 194, ph = h - py - 20;
    const pg = ctx.createLinearGradient(20, py, 20, py + ph);
    pg.addColorStop(0, '#ebd07a'); pg.addColorStop(1, '#d6b659');
    ctx.fillStyle = pg; ctx.fillRect(20, py, w - 40, ph);
    ctx.strokeStyle = '#4a0d0d'; ctx.lineWidth = 8; ctx.strokeRect(20, py, w - 40, ph);

    const cards = [
      {
        title: '一、数学导数与圆锥曲线破题三步法',
        lines: [
          '1. 定义域先行：求导前必标 x 取值范围，防分类讨论遗漏。',
          '2. 极值点偏移：优先构造对称差函数 F(x)=f(x)-f(2x₀-x)。',
          '3. 圆锥曲线联立：设而不求，善用韦达定理与非对称消元。',
          '4. 每日限时 45 分钟选填专练，错题当日归档重做一遍。'
        ]
      },
      {
        title: '二、理综物理电磁学 & 化学工艺流程要点',
        lines: [
          '1. 带电粒子磁场偏转：定圆心、求半径、画轨迹、算圆心角。',
          '2. 电磁感应双杆模型：动量守恒判条件，能量守恒算焦耳热。',
          '3. 化工流程除杂：调 pH 促水解沉铁铝，控温防双氧水分解。',
          '4. 实验大题必看装置气密性、防倒吸与尾气吸收规范表述。'
        ]
      },
      {
        title: '三、语文古诗文默写 & 作文思辨升格指南',
        lines: [
          '1. 64 篇必背篇目高频易错字：唯见江心秋月白、沧海月明珠有泪。',
          '2. 议论文结构：引论亮中心论点，本论设三层递进分论点。',
          '3. 素材活用：结合时代青年担当、大国工匠与科技创新实例。',
          '4. 卷面整洁规范，字迹工整清晰，标题居中亮眼切忌空泛。'
        ]
      },
      {
        title: '四、英语读后续写与高三作息心态锦囊',
        lines: [
          '1. 读后续写两段首句精研：紧扣原文伏笔，情绪动作描写具体。',
          '2. 高级句式点缀：非谓语动词、无灵主语与倒装句自然融合。',
          '3. 黄金作息：早读大声朗读唤醒记忆，午休 30 分钟蓄满精力。',
          '4. 稳住心态：把每次周考当高考，把高考当成最熟悉的周考！'
        ]
      }
    ];

    const cw = (w - 96) / 2, ch = (ph - 72) / 2;
    cards.forEach((c, idx) => {
      const col = idx % 2, row = Math.floor(idx / 2);
      const cx = 36 + col * (cw + 24), cy = py + 24 + row * (ch + 24);
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = '#991b1b'; ctx.lineWidth = 4; ctx.strokeRect(cx, cy, cw, ch);
      ctx.fillStyle = '#991b1b'; ctx.fillRect(cx, cy, cw, 62);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(c.title, cx + 18, cy + 33);

      ctx.fillStyle = '#1e293b';
      ctx.font = '600 24px "Microsoft YaHei", sans-serif';
      c.lines.forEach((ln, li) => {
        ctx.fillText(ln, cx + 18, cy + 108 + li * 86);
      });
    });

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 图 3 / 图 5 阶梯教室光荣榜上方深黑底大红立体字灯箱「青春无悔   逐梦高考」
  function createHonorTopHeaderTexture() {
    const w = 2048, h = 256;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#141114'); bg.addColorStop(1, '#231619');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3b2326'; ctx.lineWidth = 10; ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.font = 'bold 132px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillText('青 春 无 悔', w * 0.30 + 5, h / 2 + 6);
    ctx.fillText('逐 梦 高 考', w * 0.72 + 5, h / 2 + 6);
    ctx.fillStyle = '#dc2626';
    ctx.fillText('青 春 无 悔', w * 0.30, h / 2);
    ctx.fillText('逐 梦 高 考', w * 0.72, h / 2);
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 图 1 走廊同款超清 1K 暖粉色长条瓷砖墙面+法线凹凸套装（彻底告别模糊纯色墙！）
  function createPinkTileWallTexture(repX = 6, repY = 2) {
    const w = 1024, h = 1024;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#d9a79c'; ctx.fillRect(0, 0, w, h);
    const cols = 4, rows = 8;
    const tw = w / cols, th = h / rows;
    const rng = makeRng(315);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = (rng() - 0.5) * 12;
        const g = ctx.createLinearGradient(c * tw, r * th, c * tw, (r + 1) * th);
        g.addColorStop(0, `rgb(${224 + v}, ${173 + v}, ${162 + v})`);
        g.addColorStop(1, `rgb(${210 + v}, ${158 + v}, ${147 + v})`);
        ctx.fillStyle = g;
        ctx.fillRect(c * tw + 4, r * th + 4, tw - 8, th - 8);
      }
    }
    addNoise(ctx, w, h, 8000, 0.025, 2, makeRng(317));
    ctx.strokeStyle = 'rgba(118,78,70,0.68)';
    ctx.lineWidth = 5;
    for (let r = 0; r <= rows; r++) { ctx.beginPath(); ctx.moveTo(0, r * th); ctx.lineTo(w, r * th); ctx.stroke(); }
    for (let c = 0; c <= cols; c++) { ctx.beginPath(); ctx.moveTo(c * tw, 0); ctx.lineTo(c * tw, h); ctx.stroke(); }
    return setupTex(cvs, repX, repY, true);
  }

  function createPinkTileNormalMap(repX = 6, repY = 2) {
    const w = 512, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = 'rgb(128,128,255)'; ctx.fillRect(0, 0, w, h);
    const cols = 4, rows = 8;
    const tw = w / cols, th = h / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // 砖缝凹陷边缘法线（上亮下暗、左亮右暗）
        ctx.fillStyle = 'rgb(128,195,245)'; ctx.fillRect(c * tw + 2, r * th + 2, tw - 4, 3);
        ctx.fillStyle = 'rgb(128,65,245)';  ctx.fillRect(c * tw + 2, (r + 1) * th - 5, tw - 4, 3);
        ctx.fillStyle = 'rgb(65,128,245)';  ctx.fillRect(c * tw + 2, r * th + 2, 3, th - 4);
        ctx.fillStyle = 'rgb(195,128,245)'; ctx.fillRect((c + 1) * tw - 5, r * th + 2, 3, th - 4);
      }
    }
    const tex = new THREE.CanvasTexture(cvs);
    tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    tex.anisotropy = maxAniso;
    return tex;
  }

  // 图 1 / 图 2 / 图 4 走廊与楼梯间同款超清 1K 暗绿色水磨石地面贴图
  function createGreenTerrazzoTexture(repX = 8, repY = 2) {
    const w = 1024, h = 1024;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#5c7469'; ctx.fillRect(0, 0, w, h);
    const rng = makeRng(419);
    for (let i = 0; i < 6500; i++) {
      const x = rng() * w, y = rng() * h, s = 2.0 + rng() * 5.0;
      ctx.fillStyle = rng() > 0.45 ? 'rgba(228,238,232,0.36)' : 'rgba(38,52,46,0.36)';
      ctx.fillRect(x, y, s, s);
    }
    // 水磨石亮铜嵌条分格线
    ctx.strokeStyle = 'rgba(218,204,162,0.48)';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
    return setupTex(cvs, repX, repY, true);
  }

  // 高三教室多媒体触控一体机高清课件屏幕贴图
  function createSmartboardScreenTexture() {
    const w = 1024, h = 576;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0f2744'); bg.addColorStop(1, '#1e3a5f');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#facc15'; ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
    ctx.fillText('2026届高三二部15班 · 数学一轮专题精讲', 46, 64);
    ctx.strokeStyle = 'rgba(125,211,252,0.4)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(46, 88); ctx.lineTo(w - 46, 88); ctx.stroke();
    ctx.fillStyle = '#f8fafc'; ctx.font = '28px "Microsoft YaHei", sans-serif';
    ctx.fillText('【真题典例】设 f(x) = eˣ(x² - 2x + a)，讨论单调区间', 46, 152);
    ctx.fillStyle = '#bae6fd'; ctx.font = '26px "Microsoft YaHei", sans-serif';
    ctx.fillText('解：f\'(x) = eˣ(x² + a - 2)，令 Δ = 4(2 - a)...', 46, 212);
    // 右下角函数坐标曲线
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4;
    ctx.strokeRect(560, 260, 400, 250);
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(590, 470); ctx.bezierCurveTo(670, 290, 820, 490, 930, 290); ctx.stroke();
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 高三教室后墙「决胜高考 · 百日誓师」励志文化墙贴图
  function createClassBackPosterTexture() {
    const w = 1024, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, w, 0);
    bg.addColorStop(0, '#991b1b'); bg.addColorStop(0.5, '#b91c1c'); bg.addColorStop(1, '#991b1b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 10; ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#fef08a'; ctx.textAlign = 'center';
    ctx.font = 'bold 84px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText('拼 搏 百 日 · 决 胜 高 考', w / 2, 178);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 42px "Microsoft YaHei", sans-serif';
    ctx.fillText('乾坤未定，你我皆是黑马！—— 镇平一高高三年级', w / 2, 305);
    ctx.fillStyle = '#fde68a';
    ctx.font = '32px "Microsoft YaHei", sans-serif';
    ctx.fillText('今日事 今日毕 · 步步为营 终成大器', w / 2, 396);
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 图 1 教室门边白底红字【本周自习安排】公告板
  function createStudyScheduleBoardTexture() {
    const w = 768, h = 640;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#e8e6e1'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f8f7f4'; ctx.fillRect(18, 18, w - 36, h - 36);
    ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 6; ctx.strokeRect(18, 18, w - 36, h - 36);

    ctx.fillStyle = '#991b1b';
    ctx.font = 'bold 54px "SimSun", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.fillText('本 周 自 习 安 排', w / 2, 86);
    ctx.strokeStyle = '#991b1b'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(56, 114); ctx.lineTo(w - 56, 114); ctx.stroke();

    const rows = [
      ['早读', '古诗文背诵与默写'],
      ['周一', '数学错题整理与归纳'],
      ['周二', '英语阅读与完形专练'],
      ['周三', '语文作文升格讲评'],
      ['周四', '理综综合练习答疑'],
      ['周五', '自主复习与周考总结']
    ];
    ctx.textAlign = 'left';
    rows.forEach(([day, task], i) => {
      const y = 172 + i * 70;
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 34px "SimSun", "Microsoft YaHei", serif';
      ctx.fillText(day, 66, y);
      ctx.font = '34px "SimSun", "Microsoft YaHei", serif';
      ctx.fillText(task, 186, y);
      ctx.strokeStyle = 'rgba(148,163,184,0.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(56, y + 18); ctx.lineTo(w - 56, y + 18); ctx.stroke();
    });
    ctx.fillStyle = '#475569';
    ctx.font = '28px "Microsoft YaHei", sans-serif';
    ctx.fillText('课间开窗通风，保持安静，专注高效。', 66, h - 42);

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 图 1 教室门旁红顶墨绿底【高三二部15班】任课教师牌（支持任意班名）
  function createClassPlaqueTexture(className = '高三二部15班') {
    const w = 512, h = 768;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#5c1414'; ctx.fillRect(0, 0, w, h);

    // 红底班名区
    ctx.fillStyle = '#8f1919'; ctx.fillRect(14, 14, w - 28, 156);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 58px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(className, w / 2, 92);

    // 墨绿底任课教师列表区
    ctx.fillStyle = '#123824'; ctx.fillRect(14, 176, w - 28, h - 190);
    const subjects = [
      ['语  文', '王建国 老师'],
      ['数  学', '李明远 老师'],
      ['英  语', '张雅琴 老师'],
      ['物  理', '赵宏伟 老师'],
      ['化  学', '陈思敏 老师'],
      ['生  物', '刘志强 老师']
    ];
    subjects.forEach(([sub, teacher], i) => {
      const y = 228 + i * 92;
      ctx.fillStyle = '#e2f2e9';
      ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(sub, 48, y);
      ctx.fillStyle = '#fef08a';
      ctx.font = '32px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(teacher, w - 48, y);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(36, y + 38); ctx.lineTo(w - 36, y + 38); ctx.stroke();
    });

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 图 1 教室门右侧墙面【光荣榜 · 学习标兵 / 进步之星】12 人照片姓名海报
  function createClassStarPosterTexture() {
    const w = 640, h = 960;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = '#fdf4e7'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c2410c'; ctx.lineWidth = 16; ctx.strokeRect(8, 8, w - 16, h - 16);

    const hdr = ctx.createLinearGradient(0, 16, 0, 136);
    hdr.addColorStop(0, '#dc2626'); hdr.addColorStop(1, '#991b1b');
    ctx.fillStyle = hdr; ctx.fillRect(16, 16, w - 32, 120);
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 68px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('光 荣 榜', w / 2, 76);

    const sections = [
      { title: '★ 学 习 标 兵 ★', y0: 154, names: ['张子轩', '李语桐', '王浩然', '陈思瑶', '周明远', '赵婉清'] },
      { title: '★ 进 步 之 星 ★', y0: 554, names: ['刘宇航', '杨晨曦', '孙嘉豪', '徐若琳', '吴昊天', '郑欣怡'] }
    ];
    sections.forEach((sec) => {
      ctx.fillStyle = '#b91c1c'; ctx.fillRect(140, sec.y0, w - 280, 44);
      ctx.fillStyle = '#fef08a'; ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
      ctx.fillText(sec.title, w / 2, sec.y0 + 23);

      sec.names.forEach((nm, idx) => {
        const col = idx % 3, row = Math.floor(idx / 3);
        const px = 48 + col * 188, py = sec.y0 + 58 + row * 162;
        // 红色证件照底+可爱剪影头像
        ctx.fillStyle = '#dc2626'; ctx.fillRect(px, py, 152, 118);
        ctx.strokeStyle = '#d97706'; ctx.lineWidth = 3; ctx.strokeRect(px, py, 152, 118);
        ctx.fillStyle = '#fde68a'; ctx.beginPath(); ctx.arc(px + 76, py + 44, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#1e293b'; ctx.beginPath(); ctx.arc(px + 76, py + 38, 25, Math.PI, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#f8fafc'; ctx.beginPath(); ctx.arc(px + 76, py + 114, 42, Math.PI, Math.PI * 2); ctx.fill();
        // 名字标签
        ctx.fillStyle = '#1e293b'; ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
        ctx.fillText(nm, px + 76, py + 140);
      });
    });

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 图 1 教室内部墨绿大黑板贴图（手写粉笔字「函数与导数 f(x)=x³-3x+1」+ 高考倒计时）
  function createClassroomBlackboardTexture() {
    const w = 1536, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#163024'); bg.addColorStop(1, '#10241b');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    addNoise(ctx, w, h, 5000, 0.04, 2, makeRng(823));
    ctx.strokeStyle = '#855836'; ctx.lineWidth = 18; ctx.strokeRect(9, 9, w - 18, h - 18);

    ctx.fillStyle = 'rgba(248,250,252,0.92)';
    ctx.font = 'bold 52px "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.fillText('专题复习：函数与导数的综合应用', w * 0.48, 78);

    ctx.textAlign = 'left';
    ctx.font = '40px "Cambria Math", "Times New Roman", "Microsoft YaHei", serif';
    ctx.fillText('例1：已知函数  f(x) = x³ - 3x + 1', 82, 168);
    ctx.fillText('解：求导得  f\'(x) = 3x² - 3 = 3(x + 1)(x - 1)', 82, 240);
    ctx.fillText('令 f\'(x) = 0，解得极值点 x₁ = -1，x₂ = 1', 82, 312);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('★ 核心思想：数形结合、分类讨论、构造函数求最值', 82, 398);

    // 右侧单调性草图与高考倒计时框
    ctx.strokeStyle = 'rgba(248,250,252,0.75)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(980, 340); ctx.lineTo(1240, 340); ctx.moveTo(1110, 150); ctx.lineTo(1110, 420); ctx.stroke();
    ctx.strokeStyle = '#7dd3fc'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(1000, 390);
    ctx.bezierCurveTo(1055, 160, 1155, 430, 1225, 170);
    ctx.stroke();

    ctx.fillStyle = 'rgba(185,28,28,0.88)';
    ctx.fillRect(1280, 56, 216, 152);
    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 4; ctx.strokeRect(1280, 56, 216, 152);
    ctx.fillStyle = '#fef08a'; ctx.textAlign = 'center';
    ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
    ctx.fillText('距高考仅剩', 1388, 96);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px sans-serif';
    ctx.fillText('156天', 1388, 166);

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 图 2 楼梯间绿底「上楼 →」与图 4 走廊端头红底「2 F / 3 F / 4 F」指示牌贴图
  function createFloorSignTexture(label = '4 F', bgHex = '#b93822', fgHex = '#ffffff') {
    const w = 512, h = 256;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    ctx.fillStyle = bgHex; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 10; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = fgHex;
    ctx.font = 'bold 124px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, w / 2, h / 2 + 4);
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 柔光脚步尘雾/雪粉/水雾粒子贴图（径向羽化云团，无生硬方框或大十字星边角）
  function createSoftDustTexture() {
    const s = 128;
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    g.addColorStop(0.0, 'rgba(255,255,255,0.88)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.46)');
    g.addColorStop(0.72, 'rgba(240,248,255,0.14)');
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 原神风系冲刺/翻滚柔边气流冲击环贴图（多层旋风弧光 + 软羽化边缘，告别生硬多边形白圈！）
  function createWindRingTexture() {
    const s = 256;
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    const cx = 128, cy = 128;

    // 柔和外晕风环
    const ringGrad = ctx.createRadialGradient(cx, cy, 46, cx, cy, 122);
    ringGrad.addColorStop(0.0, 'rgba(186,230,253,0.0)');
    ringGrad.addColorStop(0.36, 'rgba(125,211,252,0.18)');
    ringGrad.addColorStop(0.58, 'rgba(224,242,254,0.82)');
    ringGrad.addColorStop(0.74, 'rgba(103,232,249,0.45)');
    ringGrad.addColorStop(1.0, 'rgba(103,232,249,0.0)');
    ctx.fillStyle = ringGrad;
    ctx.beginPath(); ctx.arc(cx, cy, 122, 0, Math.PI * 2); ctx.fill();

    // 3 道灵动风系旋风切线弧光
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const a0 = i * ((Math.PI * 2) / 3) + 0.15;
      const a1 = a0 + 1.45;
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(cx, cy, 92, a0, a1); ctx.stroke();

      ctx.strokeStyle = 'rgba(103,232,249,0.65)';
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(cx, cy, 74, a0 + 0.35, a1 + 0.25); ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // 1. 图书馆实木书架 + 满架彩色精装书脊高清贴图
  function createBookshelfTexture() {
    const w = 512, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const rng = makeRng(8321);
    ctx.fillStyle = '#3b2416'; ctx.fillRect(0, 0, w, h);

    const rows = 5;
    const rowH = h / rows;
    const bookColors = ['#b91c1c', '#1d4ed8', '#047857', '#d97706', '#7c3aed', '#0f766e', '#be185d', '#334155', '#e2e8f0', '#92400e', '#0369a1'];
    for (let r = 0; r < rows; r++) {
      const y0 = r * rowH;
      // 书架隔板暗影背景
      const bg = ctx.createLinearGradient(0, y0, 0, y0 + rowH);
      bg.addColorStop(0, '#1e120b'); bg.addColorStop(0.35, '#2f1c11'); bg.addColorStop(1, '#26160d');
      ctx.fillStyle = bg; ctx.fillRect(10, y0 + 8, w - 20, rowH - 16);

      // 逐本绘制高低错落、色彩丰富的精装书脊与书名横条
      let bx = 16;
      while (bx < w - 28) {
        if (rng() < 0.08) { bx += 12 + rng() * 16; continue; }
        const bw = 11 + Math.floor(rng() * 15);
        const bh = rowH * (0.58 + rng() * 0.28);
        const by = y0 + rowH - 10 - bh;
        ctx.fillStyle = bookColors[Math.floor(rng() * bookColors.length)];
        ctx.fillRect(bx, by, bw, bh);
        // 书脊高光边与暗缝
        ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(bx + 1, by, 2, bh);
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(bx + bw - 2, by, 2, bh);
        // 烫金/白色书脊标签条
        ctx.fillStyle = rng() > 0.45 ? 'rgba(255,248,220,0.72)' : 'rgba(250,204,21,0.72)';
        ctx.fillRect(bx + 2, by + bh * 0.18, bw - 4, 4);
        ctx.fillRect(bx + 3, by + bh * 0.74, bw - 6, 3);
        bx += bw + 1;
      }
      // 实木横隔板
      ctx.fillStyle = '#8b5a2b'; ctx.fillRect(0, y0 + rowH - 10, w, 10);
      ctx.fillStyle = '#a97442'; ctx.fillRect(0, y0 + rowH - 10, w, 3);
    }
    // 左右木框立板
    ctx.fillStyle = '#7c4d25';
    ctx.fillRect(0, 0, 12, h); ctx.fillRect(w - 12, 0, 12, h);

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 2. 第一学生餐厅明档发光菜牌灯箱贴图
  function createCanteenMenuBoardTexture(title, accentHex, items) {
    const w = 1024, h = 280;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#1e293b'); bg.addColorStop(1, '#0f172a');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = accentHex || '#dc2626';
    ctx.fillRect(0, 0, w, 86);
    ctx.strokeStyle = '#fde047'; ctx.lineWidth = 6; ctx.strokeRect(6, 6, w - 12, h - 12);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(title, w / 2, 46);

    const list = items || ['招牌牛肉面 ¥10', '河南特色烩面 ¥9', '番茄鸡蛋面 ¥8', '营养两荤一素 ¥10'];
    const cols = 2;
    ctx.textAlign = 'left';
    list.forEach((txt, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const tx = 48 + col * 480;
      const ty = 140 + row * 72;
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(tx - 16, ty, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
      ctx.fillText(txt, tx, ty + 2);
    });

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 3. 学术报告厅大礼堂 LED 主舞台巨幕贴图
  function createAuditoriumScreenTexture() {
    const w = 1024, h = 512;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#7f1d1d');
    bg.addColorStop(0.5, '#b91c1c');
    bg.addColorStop(1, '#450a0a');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    // 放射庆典金光
    const glow = ctx.createRadialGradient(512, 230, 30, 512, 230, 460);
    glow.addColorStop(0, 'rgba(254,240,138,0.34)');
    glow.addColorStop(1, 'rgba(254,240,138,0.0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#facc15'; ctx.lineWidth = 10; ctx.strokeRect(22, 22, w - 44, h - 44);
    ctx.strokeStyle = 'rgba(254,240,138,0.45)'; ctx.lineWidth = 3; ctx.strokeRect(36, 36, w - 72, h - 72);

    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 64px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.fillText('镇平县第一高级中学', 512, 162);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 52px "Microsoft YaHei", sans-serif';
    ctx.fillText('学 术 报 告 厅', 512, 258);

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 34px "Microsoft YaHei", sans-serif';
    ctx.fillText('求 有 知 健 体   ·   达 喻 事 明 理', 512, 358);

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    return tex;
  }

  // 4. 室内抛光暖白大理石瓷砖地面贴图（图书馆/大礼堂大厅）
  function createMarbleFloorTexture(repX = 8, repY = 8) {
    const s = 512;
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    const rng = makeRng(4419);
    ctx.fillStyle = '#ebe6dc'; ctx.fillRect(0, 0, s, s);

    // 淡雅大理石纹理
    ctx.strokeStyle = 'rgba(168,158,142,0.22)'; ctx.lineWidth = 3;
    for (let i = 0; i < 28; i++) {
      const x0 = rng() * s, y0 = rng() * s;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.bezierCurveTo(x0 + 80, y0 + (rng() - 0.5) * 90, x0 + 160, y0 + (rng() - 0.5) * 90, x0 + 240, y0 + (rng() - 0.5) * 70);
      ctx.stroke();
    }
    // 2x2 大理石砖缝
    ctx.strokeStyle = 'rgba(130,122,110,0.34)'; ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, s - 4, s - 4);
    ctx.beginPath();
    ctx.moveTo(s / 2, 0); ctx.lineTo(s / 2, s);
    ctx.moveTo(0, s / 2); ctx.lineTo(s, s / 2);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(cvs);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repX, repY);
    tex.anisotropy = maxAniso;
    return tex;
  }

  // 3A 级室内实木 PBR 套装（清晰木纹漫反射 + 凹凸法线 + 粗糙度变化）
  function createWoodPBRBundle(baseHex = '#9b673c', grainHex = '#6e4321', repX = 2, repY = 2) {
    const s = 512;
    const rng = makeRng(49211);
    const cvs = document.createElement('canvas'); cvs.width = s; cvs.height = s;
    const ctx = cvs.getContext('2d');
    const hcvs = document.createElement('canvas'); hcvs.width = s; hcvs.height = s;
    const hctx = hcvs.getContext('2d');

    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, s, s);
    hctx.fillStyle = '#808080'; hctx.fillRect(0, 0, s, s);

    // 细腻木纤维年轮与木板拼接缝
    for (let i = 0; i < 180; i++) {
      const y = rng() * s;
      ctx.strokeStyle = i % 3 === 0 ? grainHex : 'rgba(255,235,205,0.16)';
      ctx.globalAlpha = 0.22 + rng() * 0.32;
      ctx.lineWidth = 1.5 + rng() * 4.5;
      hctx.strokeStyle = i % 3 === 0 ? '#5a5a5a' : '#a8a8a8';
      hctx.lineWidth = ctx.lineWidth;
      ctx.beginPath(); hctx.beginPath();
      ctx.moveTo(0, y); hctx.moveTo(0, y);
      const bend = (rng() - 0.5) * 26;
      ctx.bezierCurveTo(s * 0.33, y + bend, s * 0.66, y - bend, s, y);
      hctx.bezierCurveTo(s * 0.33, y + bend, s * 0.66, y - bend, s, y);
      ctx.stroke(); hctx.stroke();
    }
    ctx.globalAlpha = 1.0;
    for (let p = 1; p < 4; p++) {
      const py = p * (s / 4);
      ctx.fillStyle = 'rgba(35,18,8,0.42)'; ctx.fillRect(0, py - 1, s, 2.5);
      hctx.fillStyle = '#202020'; hctx.fillRect(0, py - 1, s, 3);
    }
    addNoise(ctx, s, s, 6000, 0.035, 1, rng);
    return {
      map: setupTex(cvs, repX, repY, true),
      normalMap: setupTex(heightToNormalCanvas(hcvs, 2.2), repX, repY, false)
    };
  }

  // 3A 级室内灰泥/声学墙面微肌理法线贴图（消除平滑塑料大白墙感！）
  function createPlasterNormalMap(repX = 4, repY = 4) {
    const s = 256;
    const rng = makeRng(61723);
    const hcvs = document.createElement('canvas'); hcvs.width = s; hcvs.height = s;
    const hctx = hcvs.getContext('2d');
    hctx.fillStyle = '#808080'; hctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 4200; i++) {
      const v = 108 + Math.floor(rng() * 44);
      hctx.fillStyle = `rgb(${v},${v},${v})`;
      hctx.fillRect(rng() * s, rng() * s, 2 + rng() * 3, 2 + rng() * 3);
    }
    return setupTex(heightToNormalCanvas(hcvs, 1.4), repX, repY, false);
  }

  window.ZPYG_TEX = {
    setMaxAnisotropy,
    createMasonryWallBundle,
    createFacadeBundle,
    createGateCurtainWallBundle,
    createBrownSlatsBundle,
    createBroadleafSprayTexture,
    createWillowFrondTexture,
    createPineBoughTexture,
    createBambooSprayTexture,
    createGrassTuftTexture,
    createBarkBundle,
    createStudentFaceTexture,
    createAnimeJacketTexture,
    createAnimeSkirtTexture,
    createAnimeHairTexture,
    createHeroFaceTexture,
    createHeroCoatTexture,
    createHeroSkirtTexture,
    createHeroCapeTexture,
    createLibraryMottoTexture,
    createWayfindingSignTexture,
    createBuildingPlaqueTexture,
    createLedBannerTexture,
    createNoticeBoardTexture,
    createUniformJacketTexture,
    createUniformNormalMap,
    createUniformPantsTexture,
    createNorthGateLintelTexture,
    createGateCoupletTexture,
    createCalligraphyWallTexture,
    createBoulderSignTexture,
    createClockDialTexture,
    createGrassTexture,
    createGrassBundle,
    createSnowflakeTexture,
    createSnowGroundTexture,
    createPlazaPaverBundle,
    createAsphaltTexture,
    createWoodTexture,
    createRoofTileTexture,
    createTrackTexture,
    createCourtsTexture,
    createGlowSpriteTexture,
    createAOContactTexture,
    createPetalTexture,
    createSakuraPetalTexture,
    createRainSplashTexture,
    createRoofWhiteSignTexture,
    createRoofRedSloganTexture,
    createCorridorBannerTexture,
    createGaosanHonorGalleryTexture,
    createHonorRollNamesTexture,
    createStudyCornerTexture,
    createHonorTopHeaderTexture,
    createPinkTileWallTexture,
    createPinkTileNormalMap,
    createGreenTerrazzoTexture,
    createSmartboardScreenTexture,
    createClassBackPosterTexture,
    createStudyScheduleBoardTexture,
    createClassPlaqueTexture,
    createClassStarPosterTexture,
    createClassroomBlackboardTexture,
    createFloorSignTexture,
    createSparkleStarTexture,
    createSoftDustTexture,
    createWindRingTexture,
    createBookshelfTexture,
    createCanteenMenuBoardTexture,
    createAuditoriumScreenTexture,
    createMarbleFloorTexture,
    createWoodPBRBundle,
    createPlasterNormalMap,
    createSignTexture
  };
})();
