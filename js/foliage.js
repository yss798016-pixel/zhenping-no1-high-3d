// =========================================================================
// 镇平县第一高级中学 · 3D 校园漫游（超清重制版 v10）
// js/foliage.js — 纵向老树皮UV修复 + 真·垂丝垂柳 + GPU微风轻拂 + 动态积雪雾凇联动
// =========================================================================
(function () {
  'use strict';

  // Build organic sculpted tree trunk with flared buttress roots & CORRECT VERTICAL bark UV!
  function createSculptedTrunkGeo() {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.06, 1.35, 0.04),
      new THREE.Vector3(-0.05, 2.85, -0.04),
      new THREE.Vector3(0.03, 4.35, 0.02)
    ]);
    const segs = 14, radSegs = 10;
    const geo = new THREE.TubeGeometry(curve, segs, 0.26, radSegs, false);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const ring = Math.floor(i / (radSegs + 1));
      const t = ring / segs;
      const c = curve.getPoint(Math.min(1, t));
      const ang = Math.atan2(pos.getZ(i) - c.z, pos.getX(i) - c.x);
      const rootButtress = t < 0.24 ? (1.0 + (1.0 - t / 0.24) * (0.76 + 0.28 * Math.sin(ang * 5))) : 1.0;
      const taper = (1.36 - t * 0.70) * rootButtress;
      pos.setXYZ(i, c.x + (pos.getX(i) - c.x) * taper, pos.getY(i), c.z + (pos.getZ(i) - c.z) * taper);
    }
    // Swap UV axes so TubeGeometry wraps vertical bark fissures UP the trunk, NOT sideways!
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      const oldU = uv.getX(i), oldV = uv.getY(i);
      uv.setXY(i, oldV * 1.45, oldU * 2.2);
    }
    uv.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  // Gently domed leaf card geometry (eliminates flat-plane razor edges when viewed at any angle!)
  function createDomedLeafCardGeo(w, h, domeDepth = 0.42) {
    const geo = new THREE.PlaneGeometry(w, h, 3, 3);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) / (w * 0.5);
      const y = pos.getY(i) / (h * 0.5);
      const r2 = Math.min(1, x * x + y * y);
      pos.setZ(i, (1.0 - r2) * domeDepth);
    }
    geo.computeVertexNormals();
    return geo;
  }

  function buildRealisticCampusFoliage(scene, specs) {
    const T = window.ZPYG_TEX;
    const { broadleaf = [], willows = [], pines = [], bamboos = [], shrubs = [], grassTufts = [] } = specs;

    const barkBundle = T.createBarkBundle();
    const barkMat = new THREE.MeshStandardMaterial({
      map: barkBundle.map,
      normalMap: barkBundle.normalMap,
      normalScale: new THREE.Vector2(1.55, 1.55),
      roughness: 0.94,
      metalness: 0.0
    });

    const broadleafTex = T.createBroadleafSprayTexture();
    const willowTex = T.createWillowFrondTexture();
    const pineTex = T.createPineBoughTexture();
    const bambooTex = T.createBambooSprayTexture();
    const grassTuftTex = T.createGrassTuftTexture();

    // Shared GPU Wind Uniform (gentle zero-CPU breeze sway across canopies, willow drapes & grass!)
    const windUniforms = { uWindTime: { value: 0.0 }, uWindAmp: { value: 1.0 } };
    function attachWindSway(mat, strength, heightBias = false) {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = windUniforms.uWindTime;
        shader.uniforms.uWindAmp = windUniforms.uWindAmp;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          `#include <common>\nuniform float uWindTime;\nuniform float uWindAmp;`
        );
        const factorExpr = heightBias
          ? `clamp((position.y + 0.25) * 0.85, 0.0, 1.0)`
          : `clamp(1.0 - abs(position.y) * 0.14, 0.25, 1.0)`;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float _wp = 0.0;
           #ifdef USE_INSTANCING
             _wp = instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.13;
           #endif
           float _wf = ${factorExpr} * uWindAmp * ${strength.toFixed(3)};
           transformed.x += sin(uWindTime * 1.45 + _wp + position.y * 0.35) * _wf;
           transformed.z += cos(uWindTime * 1.15 + _wp * 1.2 + position.x * 0.28) * _wf * 0.68;`
        );
      };
      return mat;
    }

    const makeFoliageMat = (tex, alphaTest, swayStrength, heightBias = false) => attachWindSway(new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest,
      side: THREE.DoubleSide,
      roughness: 0.84,
      metalness: 0.0,
      color: 0xffffff,
      emissive: new THREE.Color(0x000000),
      emissiveIntensity: 0.0
    }), swayStrength, heightBias);

    const broadLeafMat = makeFoliageMat(broadleafTex, 0.42, 0.14, false);
    const willowMat = makeFoliageMat(willowTex, 0.32, 0.24, false);
    const pineMat = makeFoliageMat(pineTex, 0.38, 0.09, false);
    const bambooMat = makeFoliageMat(bambooTex, 0.38, 0.18, true);
    const grassTuftMat = makeFoliageMat(grassTuftTex, 0.38, 0.075, true);
    const bambooCulmMat = new THREE.MeshStandardMaterial({ color: 0x5c903c, roughness: 0.45, metalness: 0.08 });

    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    // ---------------------------------------------------------------------
    // 1. ULTRA-HD BROADLEAF TREES: Flared Curved Bark Trunk + Branching + 20 Domed 1K Leaf Cards
    // ---------------------------------------------------------------------
    if (broadleaf.length > 0) {
      const trunkGeo = createSculptedTrunkGeo();
      const limbGeo = new THREE.CylinderGeometry(0.085, 0.185, 3.05, 8);
      const subLimbGeo = new THREE.CylinderGeometry(0.038, 0.090, 1.95, 6);
      const cardGeo = createDomedLeafCardGeo(3.95, 3.95, 0.48);

      const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, broadleaf.length);
      const limbs = new THREE.InstancedMesh(limbGeo, barkMat, broadleaf.length * 4);
      const subLimbs = new THREE.InstancedMesh(subLimbGeo, barkMat, broadleaf.length * 4);
      const cardsPerTree = 20;
      const leaves = new THREE.InstancedMesh(cardGeo, broadLeafMat, broadleaf.length * cardsPerTree);
      trunks.castShadow = true; trunks.receiveShadow = true;
      limbs.castShadow = true;
      leaves.castShadow = true; leaves.receiveShadow = true;

      const cardLayout = [
        [ 0.0,  7.4,  0.0,  0.2,  0.2,  0.1, 1.12, 0xf2ffde],
        [ 0.0,  7.1,  0.0,  1.25, 0.5,  0.2, 1.12, 0xeaf8d2],
        [ 1.3,  6.5,  0.8,  0.4,  0.8, -0.3, 1.00, 0xe0f5c0],
        [-1.3,  6.6,  0.7, -0.3,  2.1,  0.2, 1.00, 0xe0f5c0],
        [ 0.7,  6.4, -1.4,  0.3,  1.4,  0.3, 0.98, 0xd8f0b6],
        [-0.9,  6.3, -1.2, -0.4, -0.6, -0.2, 0.98, 0xd8f0b6],
        [ 2.0,  5.4, -0.4,  0.2,  0.2,  0.3, 0.96, 0xc8e4a8],
        [-2.0,  5.5, -0.3, -0.2,  1.5, -0.3, 0.96, 0xc8e4a8],
        [ 0.2,  5.3,  2.0,  0.3,  2.6,  0.2, 0.95, 0xc4e0a4],
        [-0.3,  5.4, -2.0, -0.3,  0.7, -0.2, 0.95, 0xc0dc9e],
        [ 1.6,  5.6,  1.5,  0.5,  0.9,  0.2, 0.92, 0xcce8ac],
        [-1.6,  5.6,  1.5,  0.5,  2.3, -0.2, 0.92, 0xcce8ac],
        [ 1.6,  5.5, -1.5, -0.5,  1.1,  0.2, 0.90, 0xc2de9e],
        [-1.6,  5.5, -1.5, -0.5, -0.9, -0.2, 0.90, 0xc2de9e],
        [ 1.3,  4.4,  1.3,  0.95, 0.5,  0.2, 0.88, 0x9ec080],
        [-1.3,  4.5,  1.2,  0.95, 2.2, -0.2, 0.88, 0x9ec080],
        [ 1.2,  4.4, -1.2, -0.95, 1.2,  0.1, 0.86, 0x94b878],
        [-1.1,  4.3, -1.1, -0.95, 2.8, -0.1, 0.86, 0x90b474],
        [ 0.0,  4.6,  0.0,  1.57, 0.8,  0.0, 0.95, 0x86ab6a],
        [ 0.0,  5.8,  0.0, -1.57, 0.3,  0.0, 1.05, 0xd4eca8]
      ];

      let li = 0, si = 0, ci = 0;
      broadleaf.forEach((t, i) => {
        const s = t.s;
        const rotY = (i * 1.618) % (Math.PI * 2);
        const cosR = Math.cos(rotY), sinR = Math.sin(rotY);

        dummy.position.set(t.x, 0, t.z);
        dummy.rotation.set(0.02 * Math.sin(i), rotY, 0.02 * Math.cos(i));
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        for (let b = 0; b < 4; b++) {
          const ba = rotY + b * (Math.PI * 0.5) + 0.35;
          const bx = t.x + Math.cos(ba) * 0.72 * s, bz = t.z + Math.sin(ba) * 0.72 * s;
          dummy.position.set(bx, (3.72 + (b % 2) * 0.42) * s, bz);
          dummy.rotation.set(0.58 * Math.sin(ba), 0, -0.58 * Math.cos(ba));
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          limbs.setMatrixAt(li++, dummy.matrix);

          const sa = ba + 0.42;
          dummy.position.set(bx + Math.cos(sa) * 0.82 * s, (4.98 + (b % 2) * 0.34) * s, bz + Math.sin(sa) * 0.82 * s);
          dummy.rotation.set(0.72 * Math.sin(sa), 0, -0.72 * Math.cos(sa));
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          subLimbs.setMatrixAt(si++, dummy.matrix);
        }

        const treeTone = 0.91 + ((i * 37) % 19) * 0.01;
        for (let k = 0; k < cardsPerTree; k++) {
          const [ox, oy, oz, rx, ry, rz, cs, hex] = cardLayout[k];
          const wx = ox * cosR - oz * sinR, wz = ox * sinR + oz * cosR;
          dummy.position.set(t.x + wx * s, oy * s, t.z + wz * s);
          dummy.rotation.set(rx, rotY + ry, rz);
          dummy.scale.set(s * cs, s * cs, s * cs);
          dummy.updateMatrix();
          leaves.setMatrixAt(ci, dummy.matrix);
          tmpCol.setHex(hex).multiplyScalar(treeTone);
          leaves.setColorAt(ci, tmpCol);
          ci++;
        }
      });
      if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
      scene.add(trunks, limbs, subLimbs, leaves);
    }

    // ---------------------------------------------------------------------
    // 2. TRUE CASCADING WEEPING WILLOWS (Arching Limbs + 14 Draping Frond Curtains + 4 Umbrella Crown Cards!)
    // ---------------------------------------------------------------------
    if (willows.length > 0) {
      const wTrunkGeo = createSculptedTrunkGeo();
      const wLimbGeo = new THREE.CylinderGeometry(0.065, 0.145, 3.2, 7);
      const wFrondGeo = createDomedLeafCardGeo(2.95, 6.2, 0.42);
      const wCrownGeo = createDomedLeafCardGeo(4.4, 4.4, 0.55);

      const wTrunks = new THREE.InstancedMesh(wTrunkGeo, barkMat, willows.length);
      const wLimbs = new THREE.InstancedMesh(wLimbGeo, barkMat, willows.length * 4);
      const wFronds = new THREE.InstancedMesh(wFrondGeo, willowMat, willows.length * 14);
      const wCrowns = new THREE.InstancedMesh(wCrownGeo, broadLeafMat, willows.length * 4);
      wTrunks.castShadow = true; wTrunks.receiveShadow = true;
      wLimbs.castShadow = true;
      wFronds.castShadow = true; wFronds.receiveShadow = true;
      wCrowns.castShadow = true;

      let li = 0, fi = 0, ci = 0;
      willows.forEach((t, i) => {
        const s = t.s, rotY = (i * 2.1) % (Math.PI * 2);
        dummy.position.set(t.x, 0, t.z);
        dummy.rotation.set(0.11 * Math.sin(i), rotY, 0.08 * Math.cos(i));
        dummy.scale.set(s * 0.96, s * 1.12, s * 0.96);
        dummy.updateMatrix();
        wTrunks.setMatrixAt(i, dummy.matrix);

        // 4 arching primary willow boughs
        for (let b = 0; b < 4; b++) {
          const ba = rotY + b * Math.PI * 0.5;
          dummy.position.set(t.x + Math.cos(ba) * 1.15 * s, 5.1 * s, t.z + Math.sin(ba) * 1.15 * s);
          dummy.rotation.set(0.88 * Math.sin(ba), 0, -0.88 * Math.cos(ba));
          dummy.scale.set(s, s, s);
          dummy.updateMatrix();
          wLimbs.setMatrixAt(li++, dummy.matrix);
        }

        // 14 hanging 1K willow frond curtains cascading down close to ground/water!
        for (let k = 0; k < 14; k++) {
          const a = rotY + (k / 14) * Math.PI * 2;
          const rad = (1.65 + (k % 3) * 0.58) * s;
          dummy.position.set(t.x + Math.cos(a) * rad, (3.65 + (k % 2) * 0.35) * s, t.z + Math.sin(a) * rad);
          dummy.rotation.set(0.06, -a + Math.PI / 2, (k % 2 === 0 ? 0.05 : -0.05));
          dummy.scale.set(s * 0.98, s * (1.02 + (k % 2) * 0.14), s);
          dummy.updateMatrix();
          wFronds.setMatrixAt(fi, dummy.matrix);
          tmpCol.setHex(k % 3 === 0 ? 0xe8fca8 : k % 3 === 1 ? 0xcbe892 : 0xb2d880);
          wFronds.setColorAt(fi, tmpCol);
          fi++;
        }

        // 4 soft lush dome crown caps using broadleaf cluster texture (ZERO diagonal comb stripes!)
        for (let k = 0; k < 4; k++) {
          const a = rotY + k * (Math.PI * 0.5);
          dummy.position.set(t.x + Math.cos(a) * 0.65 * s, 6.20 * s, t.z + Math.sin(a) * 0.65 * s);
          dummy.rotation.set(1.25 + (k % 2) * 0.14, a, 0.08);
          dummy.scale.set(s * 1.02, s * 0.98, s);
          dummy.updateMatrix();
          wCrowns.setMatrixAt(ci, dummy.matrix);
          tmpCol.setHex(0xdef8b8);
          wCrowns.setColorAt(ci, tmpCol);
          ci++;
        }
      });
      if (wFronds.instanceColor) wFronds.instanceColor.needsUpdate = true;
      if (wCrowns.instanceColor) wCrowns.instanceColor.needsUpdate = true;
      scene.add(wTrunks, wLimbs, wFronds, wCrowns);
    }

    // ---------------------------------------------------------------------
    // 3. CONIFER PINES / CYPRESS
    // ---------------------------------------------------------------------
    if (pines.length > 0) {
      const pTrunkGeo = new THREE.CylinderGeometry(0.09, 0.30, 6.8, 8);
      const pBoughGeo = createDomedLeafCardGeo(4.5, 4.5, 0.3);
      const pTrunks = new THREE.InstancedMesh(pTrunkGeo, barkMat, pines.length);
      const pBoughs = new THREE.InstancedMesh(pBoughGeo, pineMat, pines.length * 10);
      pTrunks.castShadow = true; pBoughs.castShadow = true; pBoughs.receiveShadow = true;

      let pi = 0;
      pines.forEach((t, i) => {
        const s = t.s;
        dummy.position.set(t.x, 3.4 * s, t.z); dummy.rotation.set(0, i, 0); dummy.scale.set(s, s, s); dummy.updateMatrix();
        pTrunks.setMatrixAt(i, dummy.matrix);
        for (let k = 0; k < 8; k++) {
          const frac = k / 7, bScale = (1.2 - frac * 0.82) * s;
          dummy.position.set(t.x, (2.1 + frac * 5.4) * s, t.z);
          dummy.rotation.set(-Math.PI / 2 + 0.14 * Math.sin(k * 2), i + k * 0.9, 0.12 * Math.cos(k * 2));
          dummy.scale.set(bScale, bScale, bScale); dummy.updateMatrix();
          pBoughs.setMatrixAt(pi, dummy.matrix); tmpCol.setHex(frac > 0.6 ? 0xd8f0da : 0x9ec4a6); pBoughs.setColorAt(pi, tmpCol); pi++;
        }
        for (let k = 0; k < 2; k++) {
          dummy.position.set(t.x, 4.8 * s, t.z); dummy.rotation.set(0, i + k * 1.57, 0); dummy.scale.set(s * 0.86, s * 1.4, s); dummy.updateMatrix();
          pBoughs.setMatrixAt(pi, dummy.matrix); tmpCol.setHex(0xb8dcbe); pBoughs.setColorAt(pi, tmpCol); pi++;
        }
      });
      if (pBoughs.instanceColor) pBoughs.instanceColor.needsUpdate = true;
      scene.add(pTrunks, pBoughs);
    }

    // ---------------------------------------------------------------------
    // 4. REAL 3D CYLINDRICAL BAMBOO STALKS + 1K POINTED LEAF SPRAYS
    // ---------------------------------------------------------------------
    if (bamboos.length > 0) {
      const culmGeo = new THREE.CylinderGeometry(0.055, 0.085, 7.6, 6);
      const bCardGeo = new THREE.PlaneGeometry(5.2, 8.2);
      const culms = new THREE.InstancedMesh(culmGeo, bambooCulmMat, bamboos.length * 5);
      const bMesh = new THREE.InstancedMesh(bCardGeo, bambooMat, bamboos.length * 3);
      culms.castShadow = true; bMesh.castShadow = true; bMesh.receiveShadow = true;
      let ci = 0, bi = 0;
      bamboos.forEach((t, i) => {
        const s = t.s;
        for (let c = 0; c < 5; c++) {
          const ang = c * 1.25 + i;
          dummy.position.set(t.x + Math.cos(ang) * 0.9 * s, 3.8 * s, t.z + Math.sin(ang) * 0.8 * s);
          dummy.rotation.set(0.06 * Math.sin(ang), ang, 0.06 * Math.cos(ang));
          dummy.scale.set(s, s * (0.85 + (c % 3) * 0.14), s); dummy.updateMatrix();
          culms.setMatrixAt(ci++, dummy.matrix);
        }
        for (let k = 0; k < 3; k++) {
          dummy.position.set(t.x + (k - 1) * 0.7 * s, 4.1 * s, t.z + (k % 2) * 0.5 * s);
          dummy.rotation.set(0, i * 0.8 + k * 1.05, 0); dummy.scale.set(s, s, s); dummy.updateMatrix();
          bMesh.setMatrixAt(bi, dummy.matrix);
          tmpCol.setHex(k === 0 ? 0xe4f8c4 : 0xc6ea9e); bMesh.setColorAt(bi, tmpCol); bi++;
        }
      });
      if (bMesh.instanceColor) bMesh.instanceColor.needsUpdate = true;
      scene.add(culms, bMesh);
    }

    // ---------------------------------------------------------------------
    // 5. SHRUBS & 3D INSTANCED GROUND GRASS TUFTS
    // ---------------------------------------------------------------------
    if (shrubs.length > 0) {
      const sGeo = createDomedLeafCardGeo(2.1, 1.45, 0.25);
      const sMesh = new THREE.InstancedMesh(sGeo, broadLeafMat, shrubs.length * 4);
      sMesh.castShadow = true; sMesh.receiveShadow = true;
      let si = 0;
      shrubs.forEach((t, i) => {
        const s = t.s;
        for (let k = 0; k < 4; k++) {
          dummy.position.set(t.x, 0.72 * s, t.z);
          dummy.rotation.set(k === 3 ? -Math.PI / 2.6 : 0.12, i + k * 1.05, 0);
          dummy.scale.set(s, s, s); dummy.updateMatrix();
          sMesh.setMatrixAt(si, dummy.matrix);
          tmpCol.setHex(k === 3 ? 0xd8f2b8 : 0xa8cc88); sMesh.setColorAt(si, tmpCol); si++;
        }
      });
      if (sMesh.instanceColor) sMesh.instanceColor.needsUpdate = true;
      scene.add(sMesh);
    }

    if (grassTufts.length > 0) {
      const gGeo = new THREE.PlaneGeometry(1.05, 0.44);
      const gMesh = new THREE.InstancedMesh(gGeo, grassTuftMat, grassTufts.length * 2);
      gMesh.receiveShadow = true;
      let gi = 0;
      grassTufts.forEach((t, i) => {
        const s = t.s;
        for (let k = 0; k < 2; k++) {
          dummy.position.set(t.x, 0.20 * s, t.z);
          dummy.rotation.set(0, i * 1.7 + k * 1.57, 0);
          dummy.scale.set(s, s, s); dummy.updateMatrix();
          gMesh.setMatrixAt(gi, dummy.matrix);
          tmpCol.setHex(k === 0 ? 0xd8f2b6 : 0xbce098); gMesh.setColorAt(gi, tmpCol); gi++;
        }
      });
      if (gMesh.instanceColor) gMesh.instanceColor.needsUpdate = true;
      scene.add(gMesh);
    }

    const whiteCol = new THREE.Color(0xffffff);
    const frostTint = new THREE.Color(0xeef6ff);
    const frostEmissive = new THREE.Color(0x9fb8cf);
    const blackCol = new THREE.Color(0x000000);
    const culmBase = new THREE.Color(0x5c903c);
    const culmFrost = new THREE.Color(0xa6bfb2);

    let curSnowFactor = 0.0;
    let curWeatherWind = 1.0;

    return {
      updateWind: (elapsed) => {
        windUniforms.uWindTime.value = elapsed;
        // 暴风雨强阵风脉动，让全校树木、垂柳与竹林随阵风剧烈摇摆！
        const gust = curWeatherWind > 1.5 ? (1.0 + 0.38 * Math.sin(elapsed * 2.8) + 0.22 * Math.sin(elapsed * 5.7)) : 1.0;
        windUniforms.uWindAmp.value = (curWeatherWind + curSnowFactor * 0.45) * gust;
      },
      setWeatherWind: (w) => {
        curWeatherWind = Math.max(0.6, Math.min(5.0, w || 1.0));
      },
      setSnowFactor: (f) => {
        const t = Math.max(0, Math.min(1, f));
        curSnowFactor = t;
        [broadLeafMat, willowMat, pineMat, bambooMat, grassTuftMat].forEach((m) => {
          m.color.copy(whiteCol).lerp(frostTint, t);
          m.emissive.copy(blackCol).lerp(frostEmissive, t);
          m.emissiveIntensity = t * 0.52;
        });
        bambooCulmMat.color.copy(culmBase).lerp(culmFrost, t * 0.65);
      }
    };
  }

  window.ZPYG_FOLIAGE = { buildRealisticCampusFoliage };
})();
