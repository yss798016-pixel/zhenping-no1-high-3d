// =========================================================================
// 镇平县第一高级中学 · 3D 校园漫游（原神风超清重制版 v13）
// js/main.js — 动态电影主页 / 双主角热切换与挥手 / 原神NPR光照联动 / 丝滑生物力学脚步
// =========================================================================
(function () {
  'use strict';

  const container = document.getElementById('canvas-container');
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x8ec5ed);
  scene.fog = new THREE.FogExp2(0xc7e3f7, 0.00024);

  const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.35, 2500);
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  if (window.ZPYG_TEX && window.ZPYG_TEX.setMaxAnisotropy) {
    window.ZPYG_TEX.setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy());
  }

  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x767c74, 0.82);
  scene.add(hemiLight);

  // 3A 级后处理管线（WebGL2 硬件深度 SSAO 接触阴影 + HDR 电影泛光 + ACES 调色）
  const postFX = (window.ZPYG_POSTFX && window.ZPYG_POSTFX.createPostFX)
    ? window.ZPYG_POSTFX.createPostFX(renderer, scene, camera)
    : null;

  // 主角跟随 4K 锐利实时阴影（124m × 124m 精细范围，阴影锐度提升 7.4 倍！精确到每根窗棂/椅腿/树叶！）
  const sunLight = new THREE.DirectionalLight(0xfff5e0, 1.5);
  sunLight.position.set(240, 310, 190);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.width = 4096;
  sunLight.shadow.mapSize.height = 4096;
  sunLight.shadow.camera.near = 25;
  sunLight.shadow.camera.far = 900;
  const sc = 64;
  sunLight.shadow.camera.left = -sc;
  sunLight.shadow.camera.right = sc;
  sunLight.shadow.camera.top = sc;
  sunLight.shadow.camera.bottom = -sc;
  sunLight.shadow.bias = -0.00028;
  sunLight.shadow.normalBias = 0.028;
  scene.add(sunLight);
  scene.add(sunLight.target);
  const sunBaseOffset = new THREE.Vector3(240, 310, 190);
  let curShadowHalf = sc;

  function updateFollowShadow(targetX, targetZ, isDrone) {
    const wantHalf = isDrone ? 320 : 64;
    if (curShadowHalf !== wantHalf) {
      curShadowHalf = wantHalf;
      sunLight.shadow.camera.left = -wantHalf;
      sunLight.shadow.camera.right = wantHalf;
      sunLight.shadow.camera.top = wantHalf;
      sunLight.shadow.camera.bottom = -wantHalf;
      sunLight.shadow.camera.updateProjectionMatrix();
    }
    // 像素网格对齐（防阴影边缘抖动闪烁！）
    const snap = isDrone ? 4.0 : 0.5;
    const sx = Math.round(targetX / snap) * snap;
    const sz = Math.round(targetZ / snap) * snap;
    sunLight.target.position.set(sx, 0, sz);
    sunLight.position.set(sx + sunBaseOffset.x, sunBaseOffset.y, sz + sunBaseOffset.z);
  }

  // Soft cool-sky bounce fill light opposite the sun (gives shady brick piers, louvers & balconies rich 3D depth!)
  const fillLight = new THREE.DirectionalLight(0xb8d8ff, 0.36);
  fillLight.position.set(-240, 180, -190);
  fillLight.castShadow = false;
  scene.add(fillLight);

  const W = window.ZPYG_BUILD.buildCampusWorld(scene);
  const { WORLD_W, WORLD_H, uvToX, uvToZ, colliders, landmarks, labelElements, groundPatches, checkInBeacons } = W;

  let currentEnvRT = null;
  let lastEnvBucket = '';
  function updateEnvMapForBucket(bucket) {
    if (bucket === lastEnvBucket) return;
    lastEnvBucket = bucket;
    const cfg = {
      morning: { topHex: '#598ec7', midHex: '#b2d4ec', horHex: '#fce4c4', gndHex: '#7d807a', sunHex: '#ffe3ad', sunIntensity: 0.9 },
      day:     { topHex: '#3a82c9', midHex: '#8ec5ed', horHex: '#dceefa', gndHex: '#848782', sunHex: '#fff5d4', sunIntensity: 1.0 },
      sunset:  { topHex: '#3c4478', midHex: '#c9735b', horHex: '#f9b879', gndHex: '#453429', sunHex: '#ffcc70', sunIntensity: 0.95 },
      night:   { topHex: '#050914', midHex: '#0d1b33', horHex: '#1c2d4a', gndHex: '#0f172a', sunHex: '#b8d4ff', sunIntensity: 0.25 }
    }[bucket] || { topHex: '#3a82c9', midHex: '#8ec5ed', horHex: '#dceefa', gndHex: '#848782', sunHex: '#fff5d4', sunIntensity: 1.0 };

    const newRT = window.ZPYG_BUILD.createSkyEnvMap(renderer, cfg);
    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = newRT;
    scene.environment = currentEnvRT.texture;
  }

  // 四位高精度二次元主角（全新东方风成女体「青霄仙子」默认登场，一键热切换！）
  const heroOriental = window.ZPYG_CHAR.createStudentCharacter({ heroKey: 'orientalLady', isHero: true, castShadow: true });
  const heroBoy  = window.ZPYG_CHAR.createStudentCharacter({ heroKey: 'boy',   isHero: true, castShadow: true });
  const heroGirl = window.ZPYG_CHAR.createStudentCharacter({ heroKey: 'girlA', isHero: true, castShadow: true });
  const heroVita = window.ZPYG_CHAR.createStudentCharacter({ heroKey: 'girlB', isHero: true, castShadow: true });
  const heroes = [heroOriental, heroBoy, heroGirl, heroVita];
  const heroNames = ['🪷 青霄仙子（东方成女）', '🧑‍🎓 清风少年', '👩‍🎓 明月学姐', '✨ 星瞳少女'];
  heroOriental.visible = true;
  heroBoy.visible = false;
  heroGirl.visible = false;
  heroVita.visible = false;
  scene.add(heroOriental, heroBoy, heroGirl, heroVita);

  let playerMesh = heroOriental;

  // 1. 原神风系柔边气流冲击环（冲刺与 360° 翻滚瞬间绽放，羽化旋风弧光告别生硬白圈！）
  const dashRingGeo = new THREE.PlaneGeometry(1.85, 1.85);
  const dashRingMat = new THREE.MeshBasicMaterial({
    map: window.ZPYG_TEX.createWindRingTexture(),
    color: 0xa5f3fc,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const dashRingMesh = new THREE.Mesh(dashRingGeo, dashRingMat);
  dashRingMesh.visible = false;
  scene.add(dashRingMesh);
  let dashRingLife = 0;

  function triggerDashRing(px, py, pz, dirX, dirZ, isRoll) {
    dashRingMesh.position.set(px, py + (isRoll ? 0.62 : 0.92), pz);
    dashRingMesh.lookAt(px + dirX, py + (isRoll ? 0.62 : 0.92), pz + dirZ);
    dashRingMesh.scale.setScalar(0.48);
    dashRingMat.color.setHex(isRoll ? 0x67e8f9 : 0xbae6fd);
    dashRingMat.opacity = 0.85;
    dashRingMesh.visible = true;
    dashRingLife = 1.0;
  }

  // 2. 全新脚步柔光尘雾 / 雪粉 / 雨雾粒子池（每一步左右脚精准落地点绽放细腻气尘！）
  const dustCount = 56;
  const dustPos = new Float32Array(dustCount * 3);
  const dustVel = new Float32Array(dustCount * 3);
  const dustLife = new Float32Array(dustCount);
  for (let i = 0; i < dustCount; i++) { dustPos[i * 3 + 1] = -999; dustLife[i] = 0; }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    map: window.ZPYG_TEX.createSoftDustTexture(),
    color: 0xe2e8f0,
    size: 0.34,
    transparent: true,
    opacity: 0.44,
    depthWrite: false
  });
  const dustPts = new THREE.Points(dustGeo, dustMat);
  dustPts.frustumCulled = false;
  scene.add(dustPts);
  let dustCursor = 0;

  function spawnDustPuff(x, y, z, vx, vy, vz) {
    const i = dustCursor;
    dustCursor = (dustCursor + 1) % dustCount;
    dustPos[i * 3] = x; dustPos[i * 3 + 1] = y; dustPos[i * 3 + 2] = z;
    dustVel[i * 3] = vx; dustVel[i * 3 + 1] = vy; dustVel[i * 3 + 2] = vz;
    dustLife[i] = 1.0;
  }

  function spawnFootstepVfx(px, py, pz, rotY, isRightFoot, speedTier) {
    const side = isRightFoot ? 1 : -1;
    const fx = px + Math.cos(rotY) * (0.14 * side);
    const fz = pz - Math.sin(rotY) * (0.14 * side);
    const backX = -Math.sin(rotY), backZ = -Math.cos(rotY);
    const wMode = state.weatherMode;
    if (wMode === 'snow') { dustMat.color.setHex(0xf0f9ff); dustMat.opacity = 0.56; }
    else if (wMode === 'rain' || wMode === 'storm') { dustMat.color.setHex(0xbae6fd); dustMat.opacity = 0.48; }
    else if (wMode === 'sakura') { dustMat.color.setHex(0xfbcfe8); dustMat.opacity = 0.46; }
    else { dustMat.color.setHex(0xe2e8f0); dustMat.opacity = 0.36; }

    const n = speedTier >= 2 ? 4 : (speedTier >= 1 ? 3 : 2);
    for (let k = 0; k < n; k++) {
      const spread = (Math.random() - 0.5) * 0.55;
      const spd = (0.35 + speedTier * 0.35) * (0.7 + Math.random() * 0.6);
      spawnDustPuff(
        fx + (Math.random() - 0.5) * 0.12,
        py + 0.07 + Math.random() * 0.05,
        fz + (Math.random() - 0.5) * 0.12,
        backX * spd + Math.cos(rotY) * spread,
        0.28 + Math.random() * (0.28 + speedTier * 0.16),
        backZ * spd - Math.sin(rotY) * spread
      );
    }
  }

  // 3. 原神风疾跑 / 冲刺 / 翻滚双流光风带（柔滑渐变 3D 丝带，彻底取代大块浮空十字星！）
  function createWindRibbon(colorHex) {
    const segs = 14;
    const pts = [];
    for (let i = 0; i < segs; i++) pts.push(new THREE.Vector3(0, -999, 0));
    const positions = new Float32Array(segs * 2 * 3);
    const colors = new Float32Array(segs * 2 * 3);
    const indices = [];
    for (let i = 0; i < segs - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    scene.add(mesh);
    const baseCol = new THREE.Color(colorHex);
    return { mesh, geo, mat, pts, segs, baseCol, activeAlpha: 0, sampleTimer: 0 };
  }

  const windRibbons = [createWindRibbon(0x7dd3fc), createWindRibbon(0xcffafe)];

  function updateWindRibbons(dt, emitOn, px, py, pz, rotY, isRolling) {
    const targetA = emitOn ? 0.54 : 0.0;
    const rX = Math.cos(rotY), rZ = -Math.sin(rotY);
    const offsets = [
      { sx: -0.26, sy: isRolling ? 0.52 : 0.96 },
      { sx:  0.26, sy: isRolling ? 0.42 : 0.62 }
    ];
    for (let rIdx = 0; rIdx < windRibbons.length; rIdx++) {
      const rb = windRibbons[rIdx];
      rb.activeAlpha += (targetA - rb.activeAlpha) * (1 - Math.exp(-(emitOn ? 14.0 : 8.5) * dt));
      rb.mat.opacity = rb.activeAlpha;
      rb.mesh.visible = rb.activeAlpha > 0.015;
      if (!rb.mesh.visible) continue;

      const off = offsets[rIdx];
      const hx = px + rX * off.sx;
      const hy = py + off.sy;
      const hz = pz + rZ * off.sx;

      if (rb.pts[0].y < -500 || rb.pts[0].distanceToSquared(new THREE.Vector3(hx, hy, hz)) > 9.0) {
        for (let i = 0; i < rb.segs; i++) rb.pts[i].set(hx, hy, hz);
      } else {
        rb.sampleTimer += dt;
        if (rb.sampleTimer >= 0.018) {
          rb.sampleTimer = 0;
          for (let i = rb.segs - 1; i > 0; i--) rb.pts[i].copy(rb.pts[i - 1]);
        }
        rb.pts[0].set(hx, hy, hz);
      }

      const posAttr = rb.geo.attributes.position.array;
      const colAttr = rb.geo.attributes.color.array;
      for (let i = 0; i < rb.segs; i++) {
        const frac = 1 - i / (rb.segs - 1);
        const halfW = 0.055 * Math.sin(frac * Math.PI); // 两端尖细、中段柔美流线！
        const p = rb.pts[i];
        const v0 = i * 6, v1 = v0 + 3;
        posAttr[v0]     = p.x; posAttr[v0 + 1] = p.y + halfW; posAttr[v0 + 2] = p.z;
        posAttr[v1]     = p.x; posAttr[v1 + 1] = p.y - halfW; posAttr[v1 + 2] = p.z;
        const lum = frac * frac;
        colAttr[v0]     = rb.baseCol.r * lum; colAttr[v0 + 1] = rb.baseCol.g * lum; colAttr[v0 + 2] = rb.baseCol.b * lum;
        colAttr[v1]     = rb.baseCol.r * lum; colAttr[v1 + 1] = rb.baseCol.g * lum; colAttr[v1 + 2] = rb.baseCol.b * lum;
      }
      rb.geo.attributes.position.needsUpdate = true;
      rb.geo.attributes.color.needsUpdate = true;
    }
  }

  // 4. 细腻星尘微粒池（仅在欢呼/冲刺/翻滚/落地时点缀极细微流光，绝不遮挡走路视线！）
  const trailCount = 56;
  const trailPos = new Float32Array(trailCount * 3);
  const trailVel = new Float32Array(trailCount * 3);
  const trailLife = new Float32Array(trailCount);
  for (let i = 0; i < trailCount; i++) {
    trailPos[i * 3 + 1] = -999;
    trailLife[i] = 0;
  }
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trailMat = new THREE.PointsMaterial({
    map: window.ZPYG_TEX.createSparkleStarTexture(),
    color: 0xa5f3fc,
    size: 0.13,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const trailPts = new THREE.Points(trailGeo, trailMat);
  trailPts.frustumCulled = false;
  scene.add(trailPts);
  let trailCursor = 0;
  let trailEmitAccum = 0;

  function spawnTrailParticle(x, y, z, vx, vy, vz) {
    const i = trailCursor;
    trailCursor = (trailCursor + 1) % trailCount;
    trailPos[i * 3] = x; trailPos[i * 3 + 1] = y; trailPos[i * 3 + 2] = z;
    trailVel[i * 3] = vx; trailVel[i * 3 + 1] = vy; trailVel[i * 3 + 2] = vz;
    trailLife[i] = 1.0;
  }

  function spawnLandingBurst(px, py, pz) {
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 1.2 + Math.random() * 0.9;
      spawnDustPuff(px + Math.cos(ang) * 0.18, py + 0.08, pz + Math.sin(ang) * 0.18, Math.cos(ang) * spd, 0.35 + Math.random() * 0.45, Math.sin(ang) * spd);
    }
  }

  function spawnDashBurst(px, py, pz, dirX, dirZ, isRoll) {
    trailMat.color.setHex(isRoll ? 0x67e8f9 : 0xa5f3fc);
    const count = isRoll ? 14 : 10;
    for (let k = 0; k < count; k++) {
      const ang = (k / count) * Math.PI * 2 + Math.random() * 0.2;
      const rad = 0.24 + Math.random() * 0.32;
      const h = (isRoll ? 0.32 : 0.60) + Math.random() * 0.55;
      spawnTrailParticle(
        px + Math.cos(ang) * rad, py + h, pz + Math.sin(ang) * rad,
        -dirX * (2.0 + Math.random() * 1.8) + Math.cos(ang) * 1.0,
        0.3 + Math.random() * 0.8,
        -dirZ * (2.0 + Math.random() * 1.8) + Math.sin(ang) * 1.0
      );
      if (k < 6) {
        spawnDustPuff(
          px + Math.cos(ang) * 0.22, py + 0.10, pz + Math.sin(ang) * 0.22,
          -dirX * 1.8 + Math.cos(ang) * 0.8, 0.45 + Math.random() * 0.45, -dirZ * 1.8 + Math.sin(ang) * 0.8
        );
      }
    }
    triggerDashRing(px, py, pz, dirX, dirZ, isRoll);
  }

  function updateTrail(dt, active, isCheer, px, py, pz, pvx, pvz) {
    if (dashRingLife > 0) {
      dashRingLife = Math.max(0, dashRingLife - dt * 3.0);
      const s = 0.48 + (1 - dashRingLife) * 2.05;
      dashRingMesh.scale.setScalar(s);
      dashRingMesh.rotation.z += dt * 4.5;
      dashRingMat.opacity = dashRingLife * 0.82;
      if (dashRingLife <= 0) dashRingMesh.visible = false;
    }
    for (let i = 0; i < dustCount; i++) {
      if (dustLife[i] <= 0) continue;
      dustLife[i] -= dt * 2.15;
      if (dustLife[i] <= 0) {
        dustPos[i * 3 + 1] = -999;
      } else {
        dustPos[i * 3]     += dustVel[i * 3] * dt;
        dustPos[i * 3 + 1] += dustVel[i * 3 + 1] * dt;
        dustPos[i * 3 + 2] += dustVel[i * 3 + 2] * dt;
        dustVel[i * 3]     *= (1 - dt * 2.8);
        dustVel[i * 3 + 1] *= (1 - dt * 2.2);
        dustVel[i * 3 + 2] *= (1 - dt * 2.8);
      }
    }
    dustGeo.attributes.position.needsUpdate = true;

    if (active) {
      trailMat.color.setHex(isCheer ? 0xfef08a : 0xbae6fd);
      trailEmitAccum += dt * (isCheer ? 26 : 14);
      while (trailEmitAccum >= 1.0) {
        trailEmitAccum -= 1.0;
        const ang = Math.random() * Math.PI * 2;
        const rad = isCheer ? (0.42 + Math.random() * 0.36) : (0.16 + Math.random() * 0.26);
        const h = isCheer ? (0.55 + Math.random() * 1.05) : (0.25 + Math.random() * 0.72);
        spawnTrailParticle(
          px + Math.cos(ang) * rad, py + h, pz + Math.sin(ang) * rad,
          -pvx * 0.10 + Math.cos(ang) * (isCheer ? 1.15 : 0.3),
          isCheer ? (0.75 + Math.random() * 0.85) : (0.25 + Math.random() * 0.55),
          -pvz * 0.10 + Math.sin(ang) * (isCheer ? 1.15 : 0.3)
        );
      }
    }
    for (let i = 0; i < trailCount; i++) {
      if (trailLife[i] <= 0) continue;
      trailLife[i] -= dt * 2.1;
      if (trailLife[i] <= 0) {
        trailPos[i * 3 + 1] = -999;
      } else {
        trailPos[i * 3] += trailVel[i * 3] * dt;
        trailPos[i * 3 + 1] += trailVel[i * 3 + 1] * dt;
        trailPos[i * 3 + 2] += trailVel[i * 3 + 2] * dt;
        trailVel[i * 3 + 1] -= 0.35 * dt;
      }
    }
    trailGeo.attributes.position.needsUpdate = true;
  }

  // 5. 游泳与涉水水面涟漪扩散环池（进湖/进河荡开真实环形水波！）
  const swimRipples = [];
  const swimRipGeo = new THREE.RingGeometry(0.32, 0.44, 28);
  swimRipGeo.rotateX(-Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const rm = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false });
    const mesh = new THREE.Mesh(swimRipGeo, rm);
    mesh.visible = false;
    scene.add(mesh);
    swimRipples.push({ mesh, mat: rm, life: 0 });
  }
  let swimRipCursor = 0;
  let swimRipTimer = 0;
  function spawnSwimRipple(x, waterY, z) {
    const r = swimRipples[swimRipCursor];
    swimRipCursor = (swimRipCursor + 1) % swimRipples.length;
    r.mesh.position.set(x, waterY + 0.035, z);
    r.mesh.scale.setScalar(0.55);
    r.mat.opacity = 0.68;
    r.mesh.visible = true;
    r.life = 1.0;
  }
  function updateSwimRipples(dt) {
    for (let i = 0; i < swimRipples.length; i++) {
      const r = swimRipples[i];
      if (r.life <= 0) continue;
      r.life = Math.max(0, r.life - dt * 0.95);
      const s = 0.55 + (1 - r.life) * 3.8;
      r.mesh.scale.setScalar(s);
      r.mat.opacity = r.life * 0.62;
      if (r.life <= 0) r.mesh.visible = false;
    }
  }

  // 6. 原神元素挥斩 3D 羽化新月光刃特效（随三位主角自动变色：苍穹青 / 霜月紫 / 星辉金！）
  const slashArcGeo = new THREE.PlaneGeometry(3.2, 3.2);
  slashArcGeo.rotateX(-Math.PI / 2);
  const slashArcMat = new THREE.MeshBasicMaterial({
    map: window.ZPYG_TEX.createWindRingTexture(),
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const slashArcMesh = new THREE.Mesh(slashArcGeo, slashArcMat);
  slashArcMesh.visible = false;
  scene.add(slashArcMesh);
  let slashArcLife = 0;
  let slashArcCombo = 0;

  function triggerSlashArc(px, py, pz, rotY, colorHex, comboIdx) {
    slashArcMesh.position.set(px, py + 1.05, pz);
    slashArcMesh.rotation.set(comboIdx % 2 === 0 ? 0.34 : -0.14, rotY - Math.PI * 0.5, comboIdx % 2 === 0 ? -0.32 : 0.16);
    slashArcMesh.scale.setScalar(0.82);
    slashArcMat.color.setHex(colorHex || 0x38bdf8);
    slashArcMat.opacity = 0.88;
    slashArcMesh.visible = true;
    slashArcLife = 1.0;
    slashArcCombo = comboIdx;
  }

  function updateSlashArc(dt) {
    if (slashArcLife <= 0) return;
    slashArcLife = Math.max(0, slashArcLife - dt * 3.4);
    const dir = (slashArcCombo % 2 === 0) ? -1 : 1;
    slashArcMesh.rotation.y += dir * dt * 7.2;
    slashArcMesh.scale.setScalar(0.82 + (1 - slashArcLife) * 0.45);
    slashArcMat.opacity = slashArcLife * 0.84;
    if (slashArcLife <= 0) slashArcMesh.visible = false;
  }

  const state = {
    pos: new THREE.Vector3(uvToX(0.357), W.getSurfaceHeight ? W.getSurfaceHeight(uvToX(0.357), uvToZ(0.132), 0) : 0.115, uvToZ(0.132)),
    velX: 0, velZ: 0, velY: 0,
    onGround: true,
    isSwimming: false,
    weaponDrawn: true,
    attackTimer: 0,
    attackCooldown: 0,
    attackDuration: 0.46,
    attackCombo: 0,
    curExposure: 1.05,
    curNightFactor: 0.0,
    yaw: Math.PI,
    pitch: 0.08,
    thirdDist: 4.0,
    targetThirdDist: 4.0,
    homeYawOffset: 0,
    homeTargetYaw: 0,
    homeCamDist: 3.05,
    homeTargetDist: 3.05,
    viewMode: 'third',
    preferredView: 'third',
    preferredSpawn: 'north_gate',
    heroIndex: 0,
    isGirlHero: true,
    hour: 10.5,
    snowing: false,
    weatherMode: 'clear',
    quality: 'high',
    showLabels: true,
    showSat: false,
    showBeacons: false,
    photoMode: false,
    dronePos: new THREE.Vector3(0, 225, 255),
    droneTargetPos: null,
    droneYaw: 0,
    dronePitch: -0.74,
    walkPhase: 0,
    lastStepHalf: 0,
    waveTimer: 0,
    cheerTimer: 0,
    dashTimer: 0,
    dashCooldown: 0,
    dashDirX: 0,
    dashDirZ: 1,
    rollTimer: 0,
    rollCooldown: 0,
    rollDuration: 0.62,
    rollDirX: 0,
    rollDirZ: 1,
    slowWalk: false,
    isSitting: false,
    wasOnGround: true,
    checkedCount: 0,
    started: false
  };

  const camSmoothPos = new THREE.Vector3();
  const camSmoothLook = new THREE.Vector3();
  let camInitDone = false;

  const C1 = new THREE.Color(), C2 = new THREE.Color();
  function lerpCol(hexA, hexB, t) { return C1.setHex(hexA).lerp(C2.setHex(hexB), t).clone(); }

  function applyTimeOfDay(hour) {
    state.hour = Math.max(6, Math.min(22, hour));
    const hh = Math.floor(state.hour);
    const mm = Math.round((state.hour - hh) * 60);
    const labelEl = document.getElementById('time-readout');
    if (labelEl) labelEl.textContent = `${String(hh).padStart(2, '0')}:${String(mm === 60 ? 0 : mm).padStart(2, '0')}`;
    const slider = document.getElementById('time-slider');
    if (slider) slider.value = String(state.hour);

    const activePreset = state.hour < 16.2 ? 'day' : state.hour < 19.0 ? 'sunset' : 'night';
    ['day', 'sunset', 'night'].forEach((m) => {
      document.getElementById('btn-' + m)?.classList.toggle('active', m === activePreset);
    });

    const isNight = state.hour >= 19.2;
    let sunX, sunY, sunZ;
    if (state.hour <= 19.2) {
      const dayT = (state.hour - 6.0) / 13.2;
      const ang = dayT * Math.PI;
      sunX = Math.cos(ang) * 390;
      sunY = Math.max(24, Math.sin(ang) * 340);
      sunZ = 175;
    } else {
      sunX = 180; sunY = 260; sunZ = -160;
    }
    sunBaseOffset.set(sunX, sunY, sunZ);
    updateFollowShadow(state.pos.x, state.pos.z, state.viewMode === 'drone');
    const sunDir = W.skyUniforms.uSunDir.value.set(sunX, sunY, sunZ).normalize();
    if (W.waterUniformsList) W.waterUniformsList.forEach((u) => u.uSunDir.value.copy(sunDir));

    let topC, midC, horC, fogC, sunC, sunInt, hemiSky, hemiGnd, hemiInt, nightF, lampF, exp;
    if (state.hour < 9.5) {
      const t = (state.hour - 6.0) / 3.5;
      topC = lerpCol(0x4b74b8, 0x3a82c9, t); midC = lerpCol(0xb5d0eb, 0x8ec5ed, t); horC = lerpCol(0xfce0bc, 0xdceefa, t);
      fogC = lerpCol(0xe8d9c8, 0xc7e3f7, t); sunC = lerpCol(0xffd79e, 0xfff5e0, t); sunInt = 1.05 + 0.45 * t;
      hemiSky = lerpCol(0xffe9d2, 0xdbeafe, t); hemiGnd = lerpCol(0x6b706a, 0x767c74, t); hemiInt = 0.66 + 0.16 * t;
      nightF = 0.0; lampF = Math.max(0, 0.35 - t * 0.5); exp = 1.03;
      updateEnvMapForBucket(t < 0.5 ? 'morning' : 'day');
    } else if (state.hour < 16.0) {
      topC = new THREE.Color(0x3a82c9); midC = new THREE.Color(0x8ec5ed); horC = new THREE.Color(0xdceefa);
      fogC = new THREE.Color(0xc7e3f7); sunC = new THREE.Color(0xfff5e0); sunInt = 1.5;
      hemiSky = new THREE.Color(0xdbeafe); hemiGnd = new THREE.Color(0x767c74); hemiInt = 0.82;
      nightF = 0.0; lampF = 0.0; exp = 1.05; updateEnvMapForBucket('day');
    } else if (state.hour < 18.4) {
      const t = (state.hour - 16.0) / 2.4;
      topC = lerpCol(0x3a82c9, 0x3c4478, t); midC = lerpCol(0x8ec5ed, 0xc9735b, t); horC = lerpCol(0xdceefa, 0xf9b879, t);
      fogC = lerpCol(0xc7e3f7, 0xd68960, t); sunC = lerpCol(0xfff5e0, 0xffa65c, t); sunInt = 1.5 - 0.05 * t;
      hemiSky = lerpCol(0xdbeafe, 0xffcf9e, t); hemiGnd = lerpCol(0x767c74, 0x453830, t); hemiInt = 0.78 - 0.24 * t;
      nightF = 0.2 * t; lampF = t * 0.55; exp = 1.04 - 0.03 * t; updateEnvMapForBucket(t > 0.45 ? 'sunset' : 'day');
    } else if (state.hour < 20.0) {
      const t = (state.hour - 18.4) / 1.6;
      topC = lerpCol(0x3c4478, 0x050914, t); midC = lerpCol(0xc9735b, 0x0c1930, t); horC = lerpCol(0xf9b879, 0x1c2d4a, t);
      fogC = lerpCol(0xd68960, 0x0b1324, t); sunC = lerpCol(0xffa65c, 0xcbe0ff, t); sunInt = 1.45 - 0.98 * t;
      hemiSky = lerpCol(0xffcf9e, 0x334155, t); hemiGnd = lerpCol(0x453830, 0x182236, t); hemiInt = 0.54 - 0.08 * t;
      nightF = 0.2 + 0.8 * t; lampF = 0.55 + 0.45 * t; exp = 1.01 + 0.17 * t; updateEnvMapForBucket(t > 0.5 ? 'night' : 'sunset');
    } else {
      topC = new THREE.Color(0x050914); midC = new THREE.Color(0x0c1930); horC = new THREE.Color(0x1c2d4a);
      fogC = new THREE.Color(0x0b1324); sunC = new THREE.Color(0xcbe0ff); sunInt = 0.46;
      hemiSky = new THREE.Color(0x334155); hemiGnd = new THREE.Color(0x182236); hemiInt = 0.46;
      nightF = 1.0; lampF = 1.0; exp = 1.18; updateEnvMapForBucket('night');
    }

    const ws = W.getWeatherState ? W.getWeatherState() : { mode: 'clear', snowFactor: 0, rainFactor: 0, stormFactor: 0, sakuraFactor: 0, lightningFlash: 0, windIntensity: 0.15 };
    const sf = ws.snowFactor || 0;
    const rf = ws.rainFactor || 0;
    const stf = ws.stormFactor || 0;
    const lf = ws.lightningFlash || 0;

    if (sf > 0.005) {
      const snowTop = lerpCol(0x9fb4c8, 0x16243d, nightF);
      const snowMid = lerpCol(0xcbd9e6, 0x24344e, nightF);
      const snowHor = lerpCol(0xe6eff7, 0x374c6b, nightF);
      const snowGnd = lerpCol(0xdce8f4, 0x3f4e66, nightF);
      topC.lerp(snowTop, sf * 0.82); midC.lerp(snowMid, sf * 0.82); horC.lerp(snowHor, sf * 0.86);
      fogC.lerp(snowHor, sf * 0.88); hemiGnd.lerp(snowGnd, sf * 0.85);
      sunInt *= (1.0 - sf * 0.32); hemiInt = hemiInt + sf * 0.24 * (1 - nightF * 0.65);
    }

    // 细雨与暴风雨氛围压暗 + 铅灰雷暴冷调 + 路灯走廊灯自动开启 + 闪电瞬时雷光照亮！
    const overcast = Math.max(rf * 0.68, stf);
    if (overcast > 0.005) {
      const rainTop = lerpCol(0x3a4a5e, 0x060b14, nightF);
      const rainMid = lerpCol(0x52657a, 0x0c1524, nightF);
      const rainHor = lerpCol(0x6e8094, 0x152236, nightF);
      const stormTop = lerpCol(0x1b2534, 0x04070e, nightF);
      const stormMid = lerpCol(0x283548, 0x080f1c, nightF);
      const stormHor = lerpCol(0x3c4b60, 0x101a2c, nightF);
      const targetTop = rainTop.lerp(stormTop, stf);
      const targetMid = rainMid.lerp(stormMid, stf);
      const targetHor = rainHor.lerp(stormHor, stf);
      topC.lerp(targetTop, overcast * 0.90);
      midC.lerp(targetMid, overcast * 0.90);
      horC.lerp(targetHor, overcast * 0.92);
      fogC.lerp(targetHor, overcast * 0.92);
      sunInt *= (1.0 - overcast * 0.72);
      hemiSky.lerp(new THREE.Color(0x6b7f99), overcast * 0.75);
      hemiInt *= (1.0 - stf * 0.32);
      lampF = Math.min(1.0, Math.max(lampF, rf * 0.45 + stf * 0.95));
      exp = exp - stf * 0.06;
    }

    if (lf > 0.01) {
      const flashCol = new THREE.Color(0xdceaff);
      fogC.lerp(flashCol, lf * 0.42);
      sunC.lerp(flashCol, lf * 0.85);
      sunInt += lf * 2.4;
      hemiInt += lf * 1.1;
      exp += lf * 0.22;
    }

    scene.background.copy(midC);
    scene.fog.color.copy(fogC);
    scene.fog.density = 0.00024 + nightF * 0.00038 + sf * 0.00145 + rf * 0.0011 + stf * 0.00165;
    sunLight.color.copy(sunC); sunLight.intensity = sunInt;
    fillLight.position.set(-sunX, Math.max(90, sunY * 0.72), -sunZ);
    fillLight.intensity = 0.36 * (1 - nightF * 0.55) + sf * 0.14 + lf * 0.85;
    hemiLight.color.copy(hemiSky); hemiLight.groundColor.copy(hemiGnd); hemiLight.intensity = hemiInt;

    // 同步 VRM 角色天气风力、暴风雨神态与雷光闪烁！
    if (window.ZPYG_CHAR) {
      if (window.ZPYG_CHAR.setWeatherState) {
        window.ZPYG_CHAR.setWeatherState(ws.mode, ws.windIntensity, stf, lf);
      }
      if (window.ZPYG_CHAR.updateAnimeLighting) {
        window.ZPYG_CHAR.updateAnimeLighting(sunDir, sunC, hemiSky, nightF);
      }
    }

    W.skyUniforms.uTopColor.value.copy(topC);
    W.skyUniforms.uMidColor.value.copy(midC);
    W.skyUniforms.uHorizonColor.value.copy(horC);
    W.skyUniforms.uSunColor.value.copy(sunC);
    W.skyUniforms.uNightFactor.value = nightF;
    if (W.skyUniforms.uCloudColor) {
      W.skyUniforms.uCloudColor.value.copy(lerpCol(0xffffff, 0x1e293b, nightF * 0.88));
      W.skyUniforms.uCloudOpacity.value = 0.72 + sf * 0.24 - nightF * 0.34;
    }

    if (W.waterUniformsList) {
      W.waterUniformsList.forEach((u) => { u.uSkyColor.value.copy(midC); u.uSunColor.value.copy(sunC); u.uSnowFactor.value = sf; });
    }

    W.bulbMat.emissiveIntensity = 0.12 + lampF * 3.1;
    W.lampGlowSprites.forEach((s) => { s.material.opacity = lampF * (0.92 + sf * 0.22); });
    W.nightLampLights.forEach((l) => { l.intensity = lampF * 4.4; });
    W.stadiumSpotLights.forEach((l) => { l.intensity = lampF * 3.9; });

    const winHex = lerpCol(0x000000, 0xffd878, lampF);
    W.windowEmissiveMats.forEach((m) => m.emissive.copy(winHex));
    renderer.toneMappingExposure = exp;
    state.curExposure = exp;
    state.curNightFactor = nightF;
    if (W.syncBuildingShaders) W.syncBuildingShaders(nightF, midC, sunDir);
    if (W.foliageCtrl && W.foliageCtrl.updateWind) W.foliageCtrl.updateWind(0, stf, sunDir);

    W.setAmbientVisualMode(isNight);
    if (W.setCorridorLightIntensity) W.setCorridorLightIntensity(lampF);
    if (W.updateClockHands) W.updateClockHands(state.hour);
    if (window.ZPYG_AUDIO) window.ZPYG_AUDIO.setNight(isNight);
  }

  function setTimeMode(mode) {
    if (mode === 'day') applyTimeOfDay(11.5);
    else if (mode === 'sunset') applyTimeOfDay(17.85);
    else applyTimeOfDay(21.0);
  }

  function setWeatherMode(mode, instant = false, announce = true) {
    const valid = ['clear', 'rain', 'storm', 'snow', 'sakura'];
    const next = valid.includes(mode) ? mode : 'clear';
    state.weatherMode = next;
    state.snowing = (next === 'snow');
    if (W.setWeatherMode) W.setWeatherMode(next, instant);
    else if (W.setSnowEnabled) W.setSnowEnabled(state.snowing, instant);

    ['rain', 'storm', 'snow', 'sakura'].forEach((k) => {
      const btn = document.getElementById('btn-' + k);
      if (btn) btn.classList.toggle('active', next === k);
    });
    const snowBtn = document.getElementById('btn-snow');
    if (snowBtn) snowBtn.textContent = (next === 'snow') ? '❄️ 下雪 ✓' : '❄️ 下雪';
    const stormBtn = document.getElementById('btn-storm');
    if (stormBtn) stormBtn.textContent = (next === 'storm') ? '⛈️ 暴风雨 ✓' : '⛈️ 暴风雨';
    const rainBtn = document.getElementById('btn-rain');
    if (rainBtn) rainBtn.textContent = (next === 'rain') ? '🌧️ 细雨 ✓' : '🌧️ 细雨';
    const sakuraBtn = document.getElementById('btn-sakura');
    if (sakuraBtn) sakuraBtn.textContent = (next === 'sakura') ? '🌸 飞花 ✓' : '🌸 飞花';

    applyTimeOfDay(state.hour);
    if (announce && state.started) {
      const tips = {
        clear:  ['☀️ 天气放晴', '云开日出，恢复晴朗清澈的镇平一高校园'],
        rain:   ['🌧️ 绵绵细雨', '细雨斜织、青砖湿润泛光，开启音效可听雨声'],
        storm:  ['⛈️ 雷电暴风雨', '乌云滚滚、狂风骤雨伴真实闪电与雷鸣，树木与发丝随风狂舞'],
        snow:   ['❄️ 校园瑞雪纷飞', '已开启下雪模式，大地、屋顶与树冠将逐渐积雪覆盖'],
        sakura: ['🌸 浪漫飞花微风', '粉白花瓣随微风在校园漫天飘舞']
      };
      const t = tips[next];
      if (t) showBanner(t[0], t[1]);
    }
  }

  function toggleWeatherMode(mode) {
    setWeatherMode(state.weatherMode === mode ? 'clear' : mode, false, true);
  }

  function cycleWeatherMode() {
    const order = ['clear', 'rain', 'storm', 'snow', 'sakura'];
    const next = order[(order.indexOf(state.weatherMode) + 1) % order.length];
    setWeatherMode(next, false, true);
  }

  function setSnowEnabled(enabled, instant = false) {
    setWeatherMode(enabled ? 'snow' : 'clear', instant, false);
  }

  function toggleSnow() {
    toggleWeatherMode('snow');
  }

  // ===== Triple Hero Selection, Dash Burst, 360° Dodge Roll & Emotes =====
  function selectHero(idxOrBool, doWave = true) {
    let idx = 0;
    if (typeof idxOrBool === 'boolean') idx = idxOrBool ? 1 : 0;
    else idx = Math.max(0, Math.min(heroes.length - 1, Number(idxOrBool) || 0));

    const prevRotY = playerMesh ? playerMesh.rotation.y : (Math.PI - 0.18);
    state.heroIndex = idx;
    state.isGirlHero = (idx !== 1);
    heroes.forEach((h, i) => { h.visible = (i === idx); });
    playerMesh = heroes[idx];
    playerMesh.position.copy(state.pos);
    playerMesh.rotation.y = state.started ? prevRotY : (Math.PI - 0.16);
    if (state.viewMode === 'first' && state.started) playerMesh.visible = false;
    else playerMesh.visible = true;

    heroes.forEach((_, i) => {
      document.getElementById('hero-' + i)?.classList.toggle('active', i === idx);
    });
    document.getElementById('hero-boy')?.classList.toggle('active', idx === 0);
    document.getElementById('hero-girl')?.classList.toggle('active', idx === 1);
    if (!state.started) {
      state.homeTargetYaw = 0;
      state.homeTargetDist = 3.05;
    }
    if (doWave) triggerWave();
  }

  function swapHero() {
    const nextIdx = (state.heroIndex + 1) % heroes.length;
    selectHero(nextIdx, true);
    if (state.started) showBanner(`已切换：${heroNames[nextIdx]}`, '按 Shift/右键 原神冲刺 · 按 Q 360° 翻滚 · 按 E/R 挥手欢呼');
  }

  function getMoveOrFacingDir() {
    const fX = -Math.sin(state.yaw), fZ = -Math.cos(state.yaw);
    const rX =  Math.cos(state.yaw), rZ = -Math.sin(state.yaw);
    let mf = 0, mr = 0;
    if (keys['KeyW'] || keys['ArrowUp']) mf += 1;
    if (keys['KeyS'] || keys['ArrowDown']) mf -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) mr += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) mr -= 1;
    if (mf !== 0 || mr !== 0) {
      const len = Math.hypot(mf, mr);
      return { x: (fX * mf + rX * mr) / len, z: (fZ * mf + rZ * mr) / len };
    }
    // 没按方向键时：第三人称沿角色当前朝向，第一人称沿镜头朝向
    if (state.viewMode === 'first') return { x: fX, z: fZ };
    return { x: Math.sin(playerMesh.rotation.y), z: Math.cos(playerMesh.rotation.y) };
  }

  function triggerDash() {
    if (!state.started || state.viewMode === 'drone' || state.dashCooldown > 0 || state.rollTimer > 0) return;
    state.isSitting = false;
    document.getElementById('btn-sit')?.classList.remove('active');
    state.waveTimer = 0;
    state.cheerTimer = 0;
    const dir = getMoveOrFacingDir();
    state.dashDirX = dir.x;
    state.dashDirZ = dir.z;
    state.dashTimer = 0.36;
    state.dashCooldown = 0.62;
    state.velX = dir.x * 17.5;
    state.velZ = dir.z * 17.5;
    playerMesh.rotation.y = Math.atan2(dir.x, dir.z);
    spawnDashBurst(state.pos.x, state.pos.y, state.pos.z, dir.x, dir.z, false);
    if (window.ZPYG_AUDIO && window.ZPYG_AUDIO.playDashWhoosh) window.ZPYG_AUDIO.playDashWhoosh(false);
  }

  function triggerRoll() {
    if (!state.started || state.viewMode === 'drone' || state.rollCooldown > 0) return;
    state.isSitting = false;
    document.getElementById('btn-sit')?.classList.remove('active');
    state.waveTimer = 0;
    state.cheerTimer = 0;
    state.dashTimer = 0;
    const dir = getMoveOrFacingDir();
    state.rollDirX = dir.x;
    state.rollDirZ = dir.z;
    state.rollTimer = state.rollDuration;
    state.rollCooldown = 0.72;
    state.velX = dir.x * 13.0;
    state.velZ = dir.z * 13.0;
    playerMesh.rotation.y = Math.atan2(dir.x, dir.z);
    spawnDashBurst(state.pos.x, state.pos.y, state.pos.z, dir.x, dir.z, true);
    if (window.ZPYG_AUDIO && window.ZPYG_AUDIO.playDashWhoosh) window.ZPYG_AUDIO.playDashWhoosh(true);
  }

  function triggerWave() {
    if (state.rollTimer > 0) return;
    state.isSitting = false;
    document.getElementById('btn-sit')?.classList.remove('active');
    state.cheerTimer = 0;
    state.waveTimer = 2.2;
  }

  function triggerCheer() {
    if (state.rollTimer > 0) return;
    state.isSitting = false;
    document.getElementById('btn-sit')?.classList.remove('active');
    state.waveTimer = 0;
    state.cheerTimer = 1.95;
  }

  function toggleSit() {
    if (state.rollTimer > 0) return;
    state.isSitting = !state.isSitting;
    if (state.isSitting) {
      state.waveTimer = 0;
      state.cheerTimer = 0;
      state.velX = 0;
      state.velZ = 0;
    }
    document.getElementById('btn-sit')?.classList.toggle('active', state.isSitting);
  }

  function toggleWeapon() {
    state.weaponDrawn = !state.weaponDrawn;
    heroes.forEach((h) => {
      if (window.ZPYG_CHAR && window.ZPYG_CHAR.setWeaponDrawn) {
        window.ZPYG_CHAR.setWeaponDrawn(h, state.weaponDrawn);
      }
    });
    const btn = document.getElementById('btn-weapon');
    if (btn) {
      btn.classList.toggle('active', state.weaponDrawn);
      btn.textContent = state.weaponDrawn ? '⚔️ 收剑' : '⚔️ 拔剑';
    }
    if (state.started) {
      const wNames = ['青霄玉剑·仙剑', '苍穹风华·长剑', '霜月流光·太刀', '星辉权杖·法杖'];
      showBanner(
        state.weaponDrawn ? `⚔️ 已持握：${wNames[state.heroIndex]}` : `✨ 已浮空背负：${wNames[state.heroIndex]}`,
        state.weaponDrawn ? '按 X 键或点「⚡ 挥斩」施展元素斩击！' : '角色已切换自然空手待机 · 按 B 键随时拔出武器'
      );
    }
  }

  function triggerAttack() {
    if (!state.started || state.viewMode === 'drone' || state.isSwimming || state.rollTimer > 0 || state.attackCooldown > 0) return;
    if (!state.weaponDrawn) toggleWeapon();
    state.isSitting = false;
    document.getElementById('btn-sit')?.classList.remove('active');
    state.waveTimer = 0;
    state.cheerTimer = 0;
    state.attackTimer = state.attackDuration;
    state.attackCooldown = 0.36;
    const comboIdx = state.attackCombo++;
    const wInfo = window.ZPYG_CHAR && window.ZPYG_CHAR.getWeaponInfo ? window.ZPYG_CHAR.getWeaponInfo(playerMesh) : null;
    const colHex = wInfo ? wInfo.accentHex : 0x38bdf8;
    triggerSlashArc(state.pos.x, state.pos.y, state.pos.z, playerMesh.rotation.y, colHex, comboIdx);
    trailMat.color.setHex(colHex);
    for (let k = 0; k < 14; k++) {
      const a = playerMesh.rotation.y + (Math.random() - 0.5) * 1.8;
      const spd = 2.4 + Math.random() * 2.2;
      spawnTrailParticle(
        state.pos.x + Math.sin(a) * 0.9, state.pos.y + 0.95 + (Math.random() - 0.5) * 0.4, state.pos.z + Math.cos(a) * 0.9,
        Math.sin(a) * spd, 0.4 + Math.random() * 0.9, Math.cos(a) * spd
      );
    }
    if (window.ZPYG_AUDIO && window.ZPYG_AUDIO.playDashWhoosh) window.ZPYG_AUDIO.playDashWhoosh(false);
  }

  function toggleSlowWalk() {
    state.slowWalk = !state.slowWalk;
    document.getElementById('btn-walk')?.classList.toggle('active', state.slowWalk);
    if (state.started) {
      showBanner(state.slowWalk ? '🚶 已切换：悠闲漫步模式' : '🏃 已恢复：原神轻跑模式', '也可按住 Alt 键随时切换漫步，按 Shift 疾跑');
    }
  }

  // ===== Live Homepage Interactive Controls =====
  function homeWeather(preset) {
    ['day', 'sunset', 'night', 'storm', 'snow', 'sakura'].forEach((k) => {
      document.getElementById('hw-' + k)?.classList.toggle('active', k === preset);
    });
    if (preset === 'snow' || preset === 'storm' || preset === 'sakura' || preset === 'rain') {
      applyTimeOfDay(preset === 'storm' ? 16.5 : 11.0);
      setWeatherMode(preset, false, false);
    } else {
      setWeatherMode('clear', false, false);
      setTimeMode(preset);
    }
  }

  function homeSetView(mode) {
    state.preferredView = mode;
    ['third', 'first', 'drone'].forEach((k) => {
      document.getElementById('hv-' + k)?.classList.toggle('active', k === mode);
    });
  }

  function homeSetSpawn(id) {
    state.preferredSpawn = id;
    ['north_gate', 'building_no3', 'lake', 'library'].forEach((k) => {
      document.getElementById('hs-' + k)?.classList.toggle('active', k === id);
    });
  }

  function openHome() {
    state.started = false;
    document.body.classList.add('on-home');
    document.getElementById('start-overlay').classList.remove('hidden');
    document.exitPointerLock?.();
    state.pos.set(uvToX(0.357), W.getSurfaceHeight ? W.getSurfaceHeight(uvToX(0.357), uvToZ(0.132), 0) : 0.115, uvToZ(0.132));
    state.velX = 0; state.velZ = 0; state.velY = 0; state.isSwimming = false;
    state.dashTimer = 0; state.rollTimer = 0;
    heroes.forEach((h, i) => {
      h.position.copy(state.pos);
      h.visible = (i === state.heroIndex);
    });
    playerMesh = heroes[state.heroIndex];
    playerMesh.rotation.y = Math.PI - 0.18;
    triggerWave();
  }

  function startExplore() {
    state.started = true;
    document.body.classList.remove('on-home');
    document.getElementById('start-overlay').classList.add('hidden');

    const lm = landmarks.find((l) => l.id === state.preferredSpawn) || landmarks[0];
    if (lm) {
      const safe = resolveCollisions(lm.x, lm.z, 0.75, lm.y || 0);
      const sy = (lm.y && lm.y > 0.05) ? lm.y : (W.getSurfaceHeight ? W.getSurfaceHeight(safe.x, safe.z, 0) : 0.115);
      state.pos.set(safe.x, sy, safe.z);
      state.onGround = true;
      state.isSwimming = false;
      state.velY = 0;
      state.yaw = lm.yaw;
      state.pitch = (lm.id === 'north_gate' || lm.id === 'building_no3') ? 0.05 : -0.02;
    }
    state.thirdDist = 4.0;
    state.targetThirdDist = 4.0;
    setViewMode(state.preferredView);
    if (state.preferredView === 'third') {
      playerMesh.rotation.y = state.yaw + 0.12;
      camInitDone = false;
    }
    if (lm) showBanner(lm.name, lm.desc);
  }

  // Input handlers
  const keys = {};
  let isDragging = false, lastMX = 0, lastMY = 0;

  window.addEventListener('keydown', (e) => {
    const wasDown = !!keys[e.code];
    keys[e.code] = true;
    if (e.code === 'Escape' && state.started) { openHome(); return; }
    if (!state.started) return;
    if (e.code === 'KeyV') {
      const order = ['first', 'third', 'drone'];
      setViewMode(order[(order.indexOf(state.viewMode) + 1) % order.length]);
    } else if (e.code === 'Digit1') setTimeMode('day');
    else if (e.code === 'Digit2') setTimeMode('sunset');
    else if (e.code === 'Digit3') setTimeMode('night');
    else if (e.code === 'KeyN') cycleWeatherMode();
    else if (e.code === 'KeyC') swapHero();
    else if (e.code === 'KeyE') triggerWave();
    else if (e.code === 'KeyR') triggerCheer();
    else if (e.code === 'KeyF') toggleSit();
    else if (e.code === 'KeyZ') toggleSlowWalk();
    else if (e.code === 'KeyB' && !wasDown) toggleWeapon();
    else if (e.code === 'KeyX' && !wasDown) triggerAttack();
    else if (e.code === 'KeyQ' && state.viewMode !== 'drone' && !wasDown) triggerRoll();
    else if ((e.code === 'ShiftLeft' || e.code === 'ShiftRight') && state.viewMode !== 'drone' && !wasDown) triggerDash();
    else if (e.code === 'KeyH') togglePhotoMode();
  });
  window.addEventListener('keyup', (e) => { keys[e.code] = false; });

  renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());
  renderer.domElement.addEventListener('mousedown', (e) => {
    if (e.button === 2 && state.started && state.viewMode !== 'drone') {
      triggerDash();
      return;
    }
    isDragging = true; lastMX = e.clientX; lastMY = e.clientY;
    if (state.started) state.droneTargetPos = null;
  });
  window.addEventListener('mouseup', () => { isDragging = false; });
  window.addEventListener('mousemove', (e) => {
    if (!state.started) {
      if (isDragging) {
        const dx = e.clientX - lastMX;
        state.homeTargetYaw += dx * 0.011;
        lastMX = e.clientX; lastMY = e.clientY;
      }
      return;
    }
    if (document.pointerLockElement === renderer.domElement) {
      applyLookDelta(e.movementX, e.movementY);
    } else if (isDragging) {
      applyLookDelta(e.clientX - lastMX, e.clientY - lastMY);
      lastMX = e.clientX; lastMY = e.clientY;
    }
  });

  // Super-close zoom down to 1.8m (in-game) or 2.1m~5.6m (homepage turntable!)
  renderer.domElement.addEventListener('wheel', (e) => {
    if (!state.started) {
      state.homeTargetDist = Math.max(2.1, Math.min(5.6, state.homeTargetDist + e.deltaY * 0.004));
      return;
    }
    state.droneTargetPos = null;
    if (state.viewMode === 'third') {
      state.targetThirdDist = Math.max(1.8, Math.min(24.0, state.targetThirdDist + e.deltaY * 0.007));
    } else if (state.viewMode === 'drone') {
      state.dronePos.y = Math.max(25, Math.min(440, state.dronePos.y + e.deltaY * 0.14));
    }
  }, { passive: true });

  function applyLookDelta(dx, dy) {
    const sens = 0.0024;
    if (state.viewMode === 'drone') {
      state.droneYaw -= dx * sens;
      state.dronePitch = Math.max(-1.46, Math.min(-0.1, state.dronePitch - dy * sens));
    } else {
      state.yaw -= dx * sens;
      state.pitch = Math.max(-1.15, Math.min(1.05, state.pitch - dy * sens));
    }
  }

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === renderer.domElement;
    document.getElementById('crosshair').style.display = locked && state.viewMode === 'first' && !state.photoMode && state.started ? 'block' : 'none';
  });

  function resetLockHelp() { renderer.domElement.requestPointerLock?.(); }

  function setViewMode(mode) {
    state.viewMode = mode;
    ['first', 'third', 'drone'].forEach((m) => {
      document.getElementById('btn-' + m)?.classList.toggle('active', m === mode);
    });
    heroes.forEach((h, i) => { h.visible = (mode === 'third') && (i === state.heroIndex); });
    if (mode === 'third') camInitDone = false;
    else if (mode === 'drone') {
      state.dronePos.set(state.pos.x, 200, state.pos.z + 185);
      state.droneTargetPos = null; state.droneYaw = 0; state.dronePitch = -0.74;
      document.exitPointerLock?.();
    }
  }

  function toggleLabels() {
    state.showLabels = !state.showLabels;
    document.getElementById('btn-labels').textContent = state.showLabels ? '标签 ✓' : '标签';
    document.getElementById('labels-layer').style.display = (state.showLabels && !state.photoMode && state.started) ? 'block' : 'none';
  }

  function toggleBeacons() {
    state.showBeacons = !state.showBeacons;
    document.getElementById('btn-beacons').classList.toggle('active', state.showBeacons);
    W.beaconGroup.visible = state.showBeacons && !state.photoMode;
  }

  function toggleSatellite() {
    state.showSat = !state.showSat;
    document.getElementById('btn-sat').classList.toggle('active', state.showSat);
    const sat = W.getSatOverlay();
    if (sat) sat.visible = state.showSat;
    groundPatches.forEach((m) => { m.visible = !state.showSat; });
  }

  function toggleQuality() {
    const high = (state.quality !== 'high');
    state.quality = high ? 'high' : 'fast';
    document.getElementById('btn-quality').textContent = high ? '高画质' : '流畅';
    document.getElementById('btn-quality').classList.toggle('active', high);
    renderer.setPixelRatio(high ? Math.min(window.devicePixelRatio, 2) : 1);
    if (postFX) { postFX.resize(); postFX.setQuality(high); }
    sunLight.shadow.mapSize.width = high ? 4096 : 2048;
    sunLight.shadow.mapSize.height = high ? 4096 : 2048;
    if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
  }

  function toggleAudio() {
    if (!window.ZPYG_AUDIO) return;
    const on = window.ZPYG_AUDIO.toggle();
    const btn = document.getElementById('btn-audio');
    btn.classList.toggle('active', on);
    btn.textContent = on ? '音效 🔊' : '音效 🔇';
  }

  function togglePhotoMode() {
    state.photoMode = !state.photoMode;
    document.body.classList.toggle('photo-mode', state.photoMode);
    document.getElementById('labels-layer').style.display = (state.showLabels && !state.photoMode && state.started) ? 'block' : 'none';
    W.beaconGroup.visible = state.showBeacons && !state.photoMode;
    if (state.photoMode) document.exitPointerLock?.();
  }

  function captureSnapshot() {
    if (postFX) postFX.render(state.curExposure, state.curNightFactor);
    else renderer.render(scene, camera);
    try {
      const url = renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a'); a.href = url; a.download = `zhenping-yigao-3d-${Date.now()}.png`; a.click();
      showBanner('📸 已保存校园明信片', '当前 3D 画面已导出为 PNG 图片');
    } catch (_) {}
  }

  function renderCheckInList() {
    document.getElementById('checkin-badge').textContent = `🏅 打卡 ${state.checkedCount}/${checkInBeacons.length}`;
    const list = document.getElementById('checkin-list');
    list.innerHTML = '';
    checkInBeacons.forEach((b) => {
      const item = document.createElement('button');
      item.className = 'ci-item' + (b.checked ? ' done' : '');
      item.innerHTML = `<span>${b.checked ? '✅' : '✨'} ${b.name}</span><span class="ci-go">前往</span>`;
      item.onclick = () => {
        const safe = resolveCollisions(b.x, b.z, 1.4);
        state.pos.set(safe.x, 0, safe.z); state.velX = 0; state.velZ = 0; camInitDone = false;
        if (state.viewMode === 'drone') { state.droneTargetPos = new THREE.Vector3(b.x, 120, b.z + 95); state.droneYaw = 0; state.dronePitch = -0.72; }
        document.getElementById('checkin-panel').classList.remove('open');
      };
      list.appendChild(item);
    });
  }

  function toggleCheckInPanel() { document.getElementById('checkin-panel').classList.toggle('open'); }

  function triggerCheckIn(b) {
    if (b.checked) return;
    b.checked = true; state.checkedCount++;
    b.ringMat.color.setHex(0x22c55e); b.beamMat.color.setHex(0x34d399); b.beamMat.opacity = 0.14;
    b.crystalMat.color.setHex(0x4ade80); b.crystalMat.emissive.setHex(0x16a34a);
    renderCheckInList();
    if (window.ZPYG_AUDIO) window.ZPYG_AUDIO.playCheckInChime();
    const extra = state.checkedCount === checkInBeacons.length ? '恭喜！你已完成镇平一高全部 10 大地标探索！' : `已完成 ${state.checkedCount}/${checkInBeacons.length} 个校园地标打卡`;
    showBanner(`🎉 打卡成功 · ${b.name}`, extra);
  }

  function teleportTo(lm) {
    const safe = resolveCollisions(lm.x, lm.z, 0.75, lm.y || 0);
    const sy = (lm.y && lm.y > 0.05) ? lm.y : (W.getSurfaceHeight ? W.getSurfaceHeight(safe.x, safe.z, 0) : 0.115);
    state.pos.set(safe.x, sy, safe.z); state.velX = 0; state.velZ = 0; state.velY = 0; state.onGround = true; state.isSwimming = false;
    state.yaw = lm.yaw; state.pitch = (lm.id === 'north_gate' || lm.id === 'building_no3') ? 0.05 : -0.02; camInitDone = false;
    if (state.viewMode === 'drone') { state.droneTargetPos = new THREE.Vector3(lm.x, 150, lm.z + 125); state.droneYaw = 0; state.dronePitch = -0.72; }
    showBanner(lm.name, lm.desc);
  }

  const tpBar = document.getElementById('teleport-bar');
  landmarks.forEach((lm) => {
    const b = document.createElement('button'); b.className = 'btn';
    b.textContent = lm.name.replace('（含光谦部）', '').replace('（一级食堂）', '').replace('标准 400m ', '');
    b.onclick = () => teleportTo(lm);
    tpBar.appendChild(b);
  });

  let bannerTimer = null;
  function showBanner(name, desc) {
    if (state.photoMode || !state.started) return;
    document.getElementById('loc-name').textContent = name;
    document.getElementById('loc-desc').textContent = desc;
    const el = document.getElementById('loc-banner'); el.classList.add('show');
    clearTimeout(bannerTimer); bannerTimer = setTimeout(() => el.classList.remove('show'), 4200);
  }

  function resolveCollisions(nx, nz, radius = 0.85, curY = undefined) {
    let x = Math.max(-WORLD_W * 0.48, Math.min(WORLD_W * 0.48, nx));
    let z = Math.max(-WORLD_H * 0.48, Math.min(WORLD_H * 0.48, nz));
    const py = (curY !== undefined) ? curY : state.pos.y;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.height !== undefined && py >= c.height) continue;
      if (x + radius > c.minX && x - radius < c.maxX && z + radius > c.minZ && z - radius < c.maxZ) {
        const dl = Math.abs((x + radius) - c.minX), dr = Math.abs(c.maxX - (x - radius));
        const dt = Math.abs((z + radius) - c.minZ), db = Math.abs(c.maxZ - (z - radius));
        const m = Math.min(dl, dr, dt, db);
        if (m === dl) x = c.minX - radius; else if (m === dr) x = c.maxX + radius; else if (m === dt) z = c.minZ - radius; else z = c.maxZ + radius;
      }
    }
    if (W.resolveCustomCollisions) {
      const custom = W.resolveCustomCollisions(x, z, py, radius);
      x = custom.x;
      z = custom.z;
    }
    return { x, z };
  }

  const mmCanvas = document.getElementById('minimap');
  const mmCtx = mmCanvas.getContext('2d');
  const mmW = mmCanvas.width, mmH = mmCanvas.height;

  mmCanvas.addEventListener('click', (e) => {
    const rect = mmCanvas.getBoundingClientRect();
    const u = (e.clientX - rect.left) / rect.width, v = (e.clientY - rect.top) / rect.height;
    const wx = uvToX(u), wz = uvToZ(v);
    if (state.viewMode === 'drone') state.droneTargetPos = new THREE.Vector3(wx, state.dronePos.y, wz + 60);
    else { const p = resolveCollisions(wx, wz, 1.5); state.pos.set(p.x, 0, p.z); camInitDone = false; }
  });

  function drawMinimap() {
    mmCtx.fillStyle = state.snowing ? '#c9d9e8' : '#335230'; mmCtx.fillRect(0, 0, mmW, mmH);
    mmCtx.fillStyle = '#475569'; mmCtx.fillRect(0, 0.04 * mmH, mmW, 0.058 * mmH); mmCtx.fillRect(0, 0.908 * mmH, mmW, 0.05 * mmH); mmCtx.fillRect(0, 0, 0.032 * mmW, mmH);
    mmCtx.fillStyle = '#64748b'; mmCtx.fillRect(0.49 * mmW, 0.17 * mmH, 0.172 * mmW, 0.248 * mmH);
    mmCtx.fillStyle = '#c24d3b'; mmCtx.fillRect(0.675 * mmW, 0.175 * mmH, 0.125 * mmW, 0.30 * mmH);
    mmCtx.fillStyle = state.snowing ? '#d8e7f2' : '#4a9846'; mmCtx.fillRect(0.698 * mmW, 0.22 * mmH, 0.08 * mmW, 0.21 * mmH);
    mmCtx.strokeStyle = '#38bdf8'; mmCtx.lineWidth = 4; mmCtx.beginPath(); mmCtx.arc(0.352 * mmW, 0.455 * mmH, 20, Math.PI * 0.62, Math.PI * 1.44); mmCtx.stroke();
    mmCtx.fillStyle = state.snowing ? '#e2e8f0' : '#d6c7ae';
    colliders.forEach((c) => {
      const x1 = ((c.minX / WORLD_W) + 0.5) * mmW, z1 = ((c.minZ / WORLD_H) + 0.5) * mmH;
      mmCtx.fillRect(x1, z1, Math.max(2, ((c.maxX - c.minX) / WORLD_W) * mmW), Math.max(2, ((c.maxZ - c.minZ) / WORLD_H) * mmH));
    });
    checkInBeacons.forEach((b) => { mmCtx.fillStyle = b.checked ? '#4ade80' : '#facc15'; mmCtx.beginPath(); mmCtx.arc(b.u * mmW, b.v * mmH, 2.7, 0, Math.PI * 2); mmCtx.fill(); });
    mmCtx.fillStyle = 'rgba(15,23,42,0.72)'; mmCtx.fillRect(mmW - 22, 4, 18, 16);
    mmCtx.fillStyle = '#f8fafc'; mmCtx.font = 'bold 10px sans-serif'; mmCtx.textAlign = 'center'; mmCtx.fillText('N', mmW - 13, 16);
    const px = ((state.pos.x / WORLD_W) + 0.5) * mmW, pz = ((state.pos.z / WORLD_H) + 0.5) * mmH;
    mmCtx.fillStyle = '#38bdf8'; mmCtx.beginPath(); mmCtx.arc(px, pz, 4, 0, Math.PI * 2); mmCtx.fill();
    mmCtx.strokeStyle = '#ffffff'; mmCtx.lineWidth = 1.6; mmCtx.beginPath(); mmCtx.moveTo(px, pz); mmCtx.lineTo(px - Math.sin(state.yaw) * 11, pz - Math.cos(state.yaw) * 11); mmCtx.stroke();
  }

  function updateLabels() {
    if (!state.showLabels || state.photoMode || !state.started) return;
    const temp = new THREE.Vector3(), isDrone = (state.viewMode === 'drone'), maxDist = isDrone ? 620 : 165;
    labelElements.forEach(({ el, pos }) => {
      temp.copy(pos).project(camera);
      const dist = camera.position.distanceTo(pos);
      if (temp.z > 1 || dist > maxDist || (!isDrone && dist < 14)) { el.style.opacity = '0'; return; }
      el.style.left = (temp.x * 0.5 + 0.5) * window.innerWidth + 'px';
      el.style.top = (-temp.y * 0.5 + 0.5) * window.innerHeight + 'px';
      const farFade = dist > maxDist * 0.72 ? (maxDist - dist) / (maxDist * 0.28) : 1.0;
      const nearFade = (!isDrone && dist < 24) ? (dist - 14) / 10 : 1.0;
      el.style.opacity = String((0.88 * Math.min(farFade, nearFade)).toFixed(2));
    });
  }

  // Initialize Live Homepage Stage
  W.beaconGroup.visible = state.showBeacons;
  applyTimeOfDay(10.5);
  renderCheckInList();
  playerMesh.position.copy(state.pos);
  playerMesh.rotation.y = Math.PI - 0.18;
  document.getElementById('labels-layer').style.display = 'none';

  const clock = new THREE.Clock();
  let lastNearestId = '', lastWeatherSig = '';
  function syncWeatherFrame(dt, elapsed) {
    if (W.updateWeather) {
      W.updateWeather(dt, elapsed, camera.position);
      const ws = W.getWeatherState();
      const sig = `${ws.snowFactor.toFixed(2)}_${ws.rainFactor.toFixed(2)}_${ws.stormFactor.toFixed(2)}_${ws.lightningFlash.toFixed(2)}`;
      if (sig !== lastWeatherSig) {
        lastWeatherSig = sig;
        applyTimeOfDay(state.hour);
      }
    } else if (W.updateSnow) {
      W.updateSnow(dt, elapsed, camera.position);
    }
  }

  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    for (const fn of W.updatables) fn(dt, elapsed);
    if (state.waveTimer > 0) state.waveTimer = Math.max(0, state.waveTimer - dt);
    if (state.cheerTimer > 0) state.cheerTimer = Math.max(0, state.cheerTimer - dt);
    if (state.dashTimer > 0) state.dashTimer = Math.max(0, state.dashTimer - dt);
    if (state.dashCooldown > 0) state.dashCooldown = Math.max(0, state.dashCooldown - dt);
    if (state.rollTimer > 0) state.rollTimer = Math.max(0, state.rollTimer - dt);
    if (state.rollCooldown > 0) state.rollCooldown = Math.max(0, state.rollCooldown - dt);
    if (state.attackTimer > 0) state.attackTimer = Math.max(0, state.attackTimer - dt);
    if (state.attackCooldown > 0) state.attackCooldown = Math.max(0, state.attackCooldown - dt);
    updateSlashArc(dt);

    // ===== CINEMATIC LIVE 3D HOMEPAGE STAGE (Right side frames Anime Hero + 360° Interactive Turntable!) =====
    if (!state.started) {
      state.homeYawOffset += (state.homeTargetYaw - state.homeYawOffset) * (1 - Math.exp(-10.0 * dt));
      state.homeCamDist += (state.homeTargetDist - state.homeCamDist) * (1 - Math.exp(-10.0 * dt));
      playerMesh.position.copy(state.pos);
      const idleBreathingSpin = isDragging ? 0 : Math.sin(elapsed * 0.42) * 0.05;
      playerMesh.rotation.y = Math.PI - 0.18 + state.homeYawOffset + idleBreathingSpin;
      window.ZPYG_CHAR.animateStudent(playerMesh, dt, {
        phase: 0, horizSpeed: 0, isRunning: false, onGround: true, velY: 0, turnRate: 0,
        elapsed, waveTime: state.waveTimer, cheerTime: state.cheerTimer
      });
      updateTrail(dt, state.cheerTimer > 0, true, state.pos.x, state.pos.y, state.pos.z, 0, 0);
      // Screen RIGHT is -X when looking South (+Z): shifting camera/target +X places Hero & North Gate elegantly in the RIGHT open window!
      const distFrac = state.homeCamDist / 3.8;
      const swayX = isDragging ? 0 : Math.sin(elapsed * 0.28) * 0.42;
      const swayY = Math.sin(elapsed * 0.36) * 0.06;
      camera.position.set(state.pos.x + 1.05 * distFrac + swayX * 0.35, 1.44 + swayY, state.pos.z - state.homeCamDist);
      camera.lookAt(state.pos.x + 1.15 * distFrac, 1.24, state.pos.z + 1.8);
      updateFollowShadow(state.pos.x, state.pos.z, false);
      syncWeatherFrame(dt, elapsed);
      if (postFX) postFX.render(state.curExposure, state.curNightFactor);
      else renderer.render(scene, camera);
      return;
    }

    const activeYaw = state.viewMode === 'drone' ? state.droneYaw : state.yaw;
    const forwardX = -Math.sin(activeYaw), forwardZ = -Math.cos(activeYaw);
    const rightX = Math.cos(activeYaw), rightZ = -Math.sin(activeYaw);

    let moveF = 0, moveR = 0;
    if (keys['KeyW'] || keys['ArrowUp']) moveF += 1;
    if (keys['KeyS'] || keys['ArrowDown']) moveF -= 1;
    if (keys['KeyD'] || keys['ArrowRight']) moveR += 1;
    if (keys['KeyA'] || keys['ArrowLeft']) moveR -= 1;

    if (state.viewMode === 'drone') {
      if (moveF !== 0 || moveR !== 0 || keys['Space'] || keys['KeyQ']) state.droneTargetPos = null;
      if (state.droneTargetPos) {
        state.dronePos.lerp(state.droneTargetPos, Math.min(1, dt * 5.2));
        if (state.dronePos.distanceTo(state.droneTargetPos) < 0.8) state.droneTargetPos = null;
      }
      const speed = (keys['ShiftLeft'] || keys['ShiftRight']) ? 175 : 90;
      state.dronePos.x += (forwardX * moveF + rightX * moveR) * speed * dt;
      state.dronePos.z += (forwardZ * moveF + rightZ * moveR) * speed * dt;
      if (keys['Space']) state.dronePos.y = Math.min(440, state.dronePos.y + 75 * dt);
      if (keys['KeyQ'] || keys['ControlLeft']) state.dronePos.y = Math.max(20, state.dronePos.y - 75 * dt);
      camera.position.copy(state.dronePos);
      camera.rotation.order = 'YXZ'; camera.rotation.y = state.droneYaw; camera.rotation.x = state.dronePitch; camera.rotation.z = 0;
    } else {
      if (moveF !== 0 || moveR !== 0 || keys['Space']) {
        if (state.isSitting) {
          state.isSitting = false;
          document.getElementById('btn-sit')?.classList.remove('active');
        }
        // 移动或跳跃时立即优雅打断挥手/欢呼，秒切自然步态！
        if (state.waveTimer > 0) state.waveTimer = 0;
        if (state.cheerTimer > 0) state.cheerTimer = 0;
      }
      // 检测水域深度：涉水减速溅水花，深水区自动下沉进入原神蛙泳/踩水，绝不再“水上漂”！
      const waterInfo = W.getWaterInfo ? W.getWaterInfo(state.pos.x, state.pos.z) : { inWater: false, waterY: 0.24, depth: 0 };
      const inDeepWater = waterInfo.inWater && waterInfo.depth >= 0.72 && state.pos.y < waterInfo.waterY + 0.35;
      state.isSwimming = inDeepWater;
      if (inDeepWater) {
        state.rollTimer = 0;
        state.dashTimer = 0;
        state.isSitting = false;
      }

      const running = !!(keys['ShiftLeft'] || keys['ShiftRight']) || state.dashTimer > 0;
      const walkingSlow = !running && (state.slowWalk || !!(keys['AltLeft'] || keys['AltRight']));
      const isRolling = state.rollTimer > 0 && !inDeepWater;
      let tx = 0, tz = 0;

      if (isRolling) {
        const u = 1 - state.rollTimer / state.rollDuration;
        const rollSpd = u < 0.72 ? 12.6 : (12.6 - (u - 0.72) / 0.28 * 6.8);
        tx = state.rollDirX * rollSpd;
        tz = state.rollDirZ * rollSpd;
        state.velX += (tx - state.velX) * (1 - Math.exp(-18.0 * dt));
        state.velZ += (tz - state.velZ) * (1 - Math.exp(-18.0 * dt));
      } else if (state.dashTimer > 0) {
        const dashSpd = 16.5;
        let dx = state.dashDirX, dz = state.dashDirZ;
        if (moveF !== 0 || moveR !== 0) {
          const len = Math.hypot(moveF, moveR);
          dx = (forwardX * moveF + rightX * moveR) / len;
          dz = (forwardZ * moveF + rightZ * moveR) / len;
          state.dashDirX = dx; state.dashDirZ = dz;
        }
        tx = dx * dashSpd;
        tz = dz * dashSpd;
        state.velX += (tx - state.velX) * (1 - Math.exp(-16.0 * dt));
        state.velZ += (tz - state.velZ) * (1 - Math.exp(-16.0 * dt));
      } else {
        // 校准速度：深水游泳 3.2/5.0 m/s | 浅水涉水减速 | 陆地漫步 2.4 / 轻跑 5.0 / 疾跑 11.8 m/s
        const waterDrag = inDeepWater ? 0.52 : (waterInfo.inWater ? 0.72 : 1.0);
        const maxSpeed = (inDeepWater ? (running ? 5.0 : 3.2) : (running ? 11.8 : (walkingSlow ? 2.4 : 5.0))) * (inDeepWater ? 1.0 : waterDrag);
        if (moveF !== 0 || moveR !== 0) {
          const len = Math.hypot(moveF, moveR);
          tx = ((forwardX * moveF + rightX * moveR) / len) * maxSpeed;
          tz = ((forwardZ * moveF + rightZ * moveR) / len) * maxSpeed;
        }
        const isStopping = (tx === 0 && tz === 0);
        const accel = 1 - Math.exp(-(inDeepWater ? 5.5 : (isStopping ? 12.0 : 9.5)) * dt);
        state.velX += (tx - state.velX) * accel;
        state.velZ += (tz - state.velZ) * accel;
      }

      const horizSpeed = Math.hypot(state.velX, state.velZ);
      if (horizSpeed > 0.06) {
        const rx = resolveCollisions(state.pos.x + state.velX * dt, state.pos.z, 0.82, state.pos.y);
        const rz = resolveCollisions(rx.x, state.pos.z + state.velZ * dt, 0.82, state.pos.y);
        state.pos.x = rz.x; state.pos.z = rz.z;
        if (!isRolling && !inDeepWater) {
          const jogT = Math.max(0, Math.min(1, (horizSpeed - 2.4) / 2.6));
          const sprT = Math.max(0, Math.min(1, (horizSpeed - 5.2) / 6.6));
          const strideLen = 2.25 + jogT * 1.00 + sprT * 2.20;
          state.walkPhase += (horizSpeed / strideLen) * Math.PI * 2 * dt;
          const half = Math.floor(state.walkPhase / Math.PI);
          if (half !== state.lastStepHalf && state.onGround && horizSpeed > 0.85) {
            state.lastStepHalf = half;
            if (waterInfo.inWater) {
              spawnSwimRipple(state.pos.x, waterInfo.waterY, state.pos.z);
            } else {
              const speedTier = running ? 2 : (walkingSlow ? 0 : 1);
              spawnFootstepVfx(state.pos.x, state.pos.y, state.pos.z, playerMesh.rotation.y, (half % 2) === 1, speedTier);
            }
            if (window.ZPYG_AUDIO) window.ZPYG_AUDIO.playFootstep(running);
          }
        }
      }

      // 精准地面 / 桥梁 / 楼梯 / 浅水涉水 / 深水游泳高度解算（彻底解决脚踩进地里 & 水上漂！）
      let groundY = W.getSurfaceHeight ? W.getSurfaceHeight(state.pos.x, state.pos.z, state.pos.y) : 0.115;
      if (waterInfo.inWater) {
        if (inDeepWater) {
          // 游泳胸口浸水悬浮，并荡开水面环形涟漪！
          const swimTargetY = waterInfo.waterY - 1.06 + Math.sin(elapsed * 2.6) * 0.03;
          state.pos.y += (swimTargetY - state.pos.y) * (1 - Math.exp(-7.5 * dt));
          state.velY = 0;
          state.onGround = true;
          swimRipTimer += dt * (horizSpeed > 0.5 ? 2.4 : 0.9);
          if (swimRipTimer >= 1.0) {
            swimRipTimer = 0;
            spawnSwimRipple(state.pos.x, waterInfo.waterY, state.pos.z);
          }
        } else {
          // 浅岸涉水：脚踝/小腿没入水中
          groundY = waterInfo.waterY - waterInfo.depth * 0.62;
        }
      }

      if (!inDeepWater) {
        let jumped = false;
        if (keys['Space'] && state.onGround) {
          state.velY = 8.2;
          state.onGround = false;
          jumped = true;
        }
        if (!jumped && state.onGround && Math.abs(groundY - state.pos.y) <= 0.85) {
          state.pos.y += (groundY - state.pos.y) * (1 - Math.exp(-24.0 * dt));
          if (Math.abs(groundY - state.pos.y) < 0.004) state.pos.y = groundY;
          state.velY = 0;
        } else {
          state.onGround = false;
          state.velY -= 21 * dt;
          state.pos.y += state.velY * dt;
          if (state.pos.y <= groundY) {
            state.pos.y = groundY;
            state.velY = 0;
            if (!state.wasOnGround) spawnLandingBurst(state.pos.x, state.pos.y, state.pos.z);
            state.onGround = true;
          }
        }
      }
      state.wasOnGround = state.onGround;
      updateSwimRipples(dt);

      playerMesh.position.copy(state.pos);
      if (W.setPlayerPos) W.setPlayerPos(state.pos.x, state.pos.z);
      let turnRate = 0;
      if (horizSpeed > 0.25) {
        const targetRot = Math.atan2(state.velX, state.velZ);
        let diff = targetRot - playerMesh.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const stepRot = diff * (1 - Math.exp(-11.0 * dt));
        playerMesh.rotation.y += stepRot;
        turnRate = stepRot / Math.max(0.001, dt);
      }

      window.ZPYG_CHAR.animateStudent(playerMesh, dt, {
        phase: state.walkPhase, horizSpeed, isRunning: running,
        onGround: state.onGround, velY: state.velY, turnRate, elapsed,
        waveTime: state.waveTimer, cheerTime: state.cheerTimer,
        dashTime: state.dashTimer, rollTime: state.rollTimer, rollDuration: state.rollDuration,
        attackTime: state.attackTimer, attackDuration: state.attackDuration, attackCombo: state.attackCombo,
        isSitting: state.isSitting, isSwimming: state.isSwimming
      });
      const emitRibbon = !state.isSwimming && ((running && horizSpeed > 7.2) || state.dashTimer > 0 || state.rollTimer > 0);
      updateWindRibbons(dt, emitRibbon, state.pos.x, state.pos.y, state.pos.z, playerMesh.rotation.y, isRolling);
      const emitSparkle = state.dashTimer > 0 || state.rollTimer > 0 || state.cheerTimer > 0;
      updateTrail(dt, emitSparkle, state.cheerTimer > 0, state.pos.x, state.pos.y, state.pos.z, state.velX, state.velZ);

      // Dynamic Genshin-style sprint / dash / roll FOV widening (58° -> 66.5°) & follow-cam pull-back!
      const sprintFovT = running ? Math.max(0, Math.min(1, (horizSpeed - 4.0) / 10.0)) : 0;
      const actionKick = (state.dashTimer > 0 ? 4.2 : 0) + (state.rollTimer > 0 ? 3.2 : 0);
      const targetFov = 58 + sprintFovT * 5.2 + actionKick;
      if (Math.abs(camera.fov - targetFov) > 0.04) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6.5 * dt));
        camera.updateProjectionMatrix();
      }

      if (state.viewMode === 'first') {
        const bob = (horizSpeed > 0.6 && state.onGround) ? (0.5 - 0.5 * Math.cos(state.walkPhase * 2)) * 0.055 : 0;
        const eyeY = state.isSitting ? 0.96 : (1.58 + bob);
        camera.position.set(state.pos.x, state.pos.y + eyeY, state.pos.z);
        camera.rotation.order = 'YXZ'; camera.rotation.y = state.yaw; camera.rotation.x = state.pitch; camera.rotation.z = 0;
      } else {
        state.thirdDist += (state.targetThirdDist - state.thirdDist) * (1 - Math.exp(-12.0 * dt));
        // 检测是否进入三号教学楼走廊/楼梯/教室室内，自动收近为舒适过肩视角并防穿天花板与墙壁！
        const preIndoor = W.clampIndoorCamera ? W.clampIndoorCamera(state.pos.x, state.pos.z, state.pos.y, state.pos.x, state.pos.z, state.pos.y + 1.6) : null;
        const effDist = preIndoor ? Math.min(state.thirdDist, preIndoor.maxDist) : (state.thirdDist + sprintFovT * 0.48);
        const desiredPos = new THREE.Vector3(
          state.pos.x - forwardX * effDist * Math.cos(state.pitch),
          Math.max(state.pos.y + 0.55, state.pos.y + (state.isSitting ? 1.25 : (preIndoor ? 1.66 : 1.92)) - Math.sin(state.pitch) * effDist),
          state.pos.z - forwardZ * effDist * Math.cos(state.pitch)
        );
        if (W.clampIndoorCamera) {
          const clamped = W.clampIndoorCamera(state.pos.x, state.pos.z, state.pos.y, desiredPos.x, desiredPos.z, desiredPos.y);
          if (clamped) desiredPos.set(clamped.x, clamped.y, clamped.z);
        }
        const desiredLook = new THREE.Vector3(state.pos.x, state.pos.y + (state.isSitting ? 0.78 : 1.26), state.pos.z);
        if (!camInitDone) { camSmoothPos.copy(desiredPos); camSmoothLook.copy(desiredLook); camInitDone = true; }
        else {
          const camLerp = 1 - Math.exp(-15.0 * dt);
          camSmoothPos.lerp(desiredPos, camLerp);
          camSmoothLook.lerp(desiredLook, camLerp);
        }
        camera.position.copy(camSmoothPos);
        camera.lookAt(camSmoothLook);
      }
    }

    updateFollowShadow(state.viewMode === 'drone' ? state.dronePos.x : state.pos.x, state.viewMode === 'drone' ? state.dronePos.z : state.pos.z, state.viewMode === 'drone');
    syncWeatherFrame(dt, elapsed);

    for (const b of checkInBeacons) {
      if (!b.checked && Math.hypot(state.pos.x - b.x, state.pos.z - b.z) < 11.5) triggerCheckIn(b);
    }

    let best = null, bestD = 9999;
    landmarks.forEach((lm) => { const d = Math.hypot(state.pos.x - lm.x, state.pos.z - lm.z); if (d < bestD) { bestD = d; best = lm; } });
    if (best) {
      document.getElementById('coord-readout').textContent = best.name.replace(/（.*）/g, '').slice(0, 6);
      if (bestD < 28 && best.id !== lastNearestId) { lastNearestId = best.id; showBanner(best.name, best.desc); }
    }

    if (!state.photoMode) drawMinimap();
    updateLabels();
    if (postFX) postFX.render(state.curExposure, state.curNightFactor);
    else renderer.render(scene, camera);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (postFX) postFX.resize();
  });

  window.startExplore = startExplore;
  window.openHome = openHome;
  window.selectHero = selectHero;
  window.swapHero = swapHero;
  window.triggerDash = triggerDash;
  window.triggerRoll = triggerRoll;
  window.triggerWave = triggerWave;
  window.triggerCheer = triggerCheer;
  window.toggleSit = toggleSit;
  window.toggleSlowWalk = toggleSlowWalk;
  window.toggleWeapon = toggleWeapon;
  window.triggerAttack = triggerAttack;
  window.homeWeather = homeWeather;
  window.homeSetView = homeSetView;
  window.homeSetSpawn = homeSetSpawn;
  window.setViewMode = setViewMode;
  window.setTimeMode = setTimeMode;
  window.applyTimeOfDay = applyTimeOfDay;
  window.setWeatherMode = setWeatherMode;
  window.toggleWeatherMode = toggleWeatherMode;
  window.cycleWeatherMode = cycleWeatherMode;
  window.toggleSnow = toggleSnow;
  window.setSnowEnabled = setSnowEnabled;
  window.toggleLabels = toggleLabels;
  window.toggleBeacons = toggleBeacons;
  window.toggleSatellite = toggleSatellite;
  window.toggleQuality = toggleQuality;
  window.toggleAudio = toggleAudio;
  window.togglePhotoMode = togglePhotoMode;
  window.captureSnapshot = captureSnapshot;
  window.toggleCheckInPanel = toggleCheckInPanel;
  window.resetLockHelp = resetLockHelp;
  window.ZPYG = { scene, camera, renderer, state, landmarks, checkInBeacons, setViewMode, setTimeMode, applyTimeOfDay, setWeatherMode, toggleWeatherMode, cycleWeatherMode, toggleSnow, setSnowEnabled, selectHero, swapHero, triggerDash, triggerRoll, triggerWave, triggerCheer, toggleSit, toggleSlowWalk, toggleWeapon, triggerAttack, openHome, toggleSatellite, togglePhotoMode, teleportTo, startExplore };

  animate();
})();
