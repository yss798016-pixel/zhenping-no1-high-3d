// =========================================================================
// 镇平县第一高级中学 · 3D 开放校园 (v33 3A 级次时代 SpeedTree 风格植被引擎)
// js/foliage.js — 连续多级分叉有机树干骨架（零悬浮断枝）
//                 + 44 簇球面法线重塑体积树冠（零纸片硬折痕！）
//                 + 阳光背光次表面散射 (SSS) + 内冠自然环境光遮蔽 (AO) + 多层风吹叶颤
// =========================================================================
(function () {
  'use strict';

  function mergeGeometriesSimple(geos) {
    let totalVerts = 0, totalIdx = 0;
    const hasColor = geos.some((g) => !!g.attributes.color);
    for (const g of geos) {
      totalVerts += g.attributes.position.count;
      totalIdx += g.index ? g.index.count : g.attributes.position.count;
    }
    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    const uv = new Float32Array(totalVerts * 2);
    const col = hasColor ? new Float32Array(totalVerts * 3) : null;
    const idx = new Uint32Array(totalIdx);

    let vOff = 0, iOff = 0;
    for (const g of geos) {
      const p = g.attributes.position;
      const n = g.attributes.normal;
      const u = g.attributes.uv;
      const c = g.attributes.color;
      const cnt = p.count;

      pos.set(p.array, vOff * 3);
      if (n) norm.set(n.array, vOff * 3);
      if (u) uv.set(u.array, vOff * 2);
      if (col) {
        if (c) col.set(c.array, vOff * 3);
        else {
          for (let k = 0; k < cnt * 3; k++) col[vOff * 3 + k] = 1.0;
        }
      }

      if (g.index) {
        const gi = g.index.array;
        for (let k = 0; k < gi.length; k++) idx[iOff + k] = gi[k] + vOff;
        iOff += gi.length;
      } else {
        for (let k = 0; k < cnt; k++) idx[iOff + k] = vOff + k;
        iOff += cnt;
      }
      vOff += cnt;
      g.dispose();
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
  }

  // 构建单根有机弯曲渐变树枝（带正确纵向树皮 UV）
  function buildTaperedBranch(points, rStart, rEnd, segs, radSegs, flareRoots = false) {
    const curve = new THREE.CatmullRomCurve3(points);
    const geo = new THREE.TubeGeometry(curve, segs, 1.0, radSegs, false);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const ring = Math.floor(i / (radSegs + 1));
      const t = ring / segs;
      const c = curve.getPoint(Math.min(1, t));
      const dx = pos.getX(i) - c.x, dy = pos.getY(i) - c.y, dz = pos.getZ(i) - c.z;
      const ang = Math.atan2(dz, dx);
      let r = rStart + (rEnd - rStart) * Math.pow(t, 0.85);
      if (flareRoots && t < 0.25) {
        const f = 1.0 - t / 0.25;
        r *= (1.0 + f * f * (0.85 + 0.34 * Math.sin(ang * 5.0)));
      }
      pos.setXYZ(i, c.x + dx * r, c.y + dy * r, c.z + dz * r);
      const oldU = uv.getX(i), oldV = uv.getY(i);
      uv.setXY(i, oldV * (1.2 + rStart * 2.0), oldU * 2.6);
    }
    uv.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  // =========================================================================
  // 1. 3A 级连续多级分叉阔叶树骨架（主干 -> 5 根不对称主枝 -> 12 根外展次枝一体成型！）
  // =========================================================================
  function createAAABroadleafSkeletonGeo() {
    const parts = [];
    // 根部抓地主干（带自然 S 型微弯）
    parts.push(buildTaperedBranch([
      new THREE.Vector3(0, -0.08, 0),
      new THREE.Vector3(0.08, 1.35, 0.05),
      new THREE.Vector3(-0.07, 2.75, -0.05),
      new THREE.Vector3(0.04, 4.10, 0.03),
      new THREE.Vector3(0.0, 5.15, -0.02)
    ], 0.33, 0.14, 12, 9, true));

    // 5 根主干直接分叉出去的粗壮主枝 + 12 根深入树冠外层的分叉次枝
    const boughs = [
      { ang: 0.25,  y0: 2.95, len: 2.45, rise: 2.35 },
      { ang: 1.52,  y0: 3.30, len: 2.65, rise: 2.55 },
      { ang: 2.78,  y0: 3.15, len: 2.35, rise: 2.25 },
      { ang: 4.02,  y0: 3.55, len: 2.50, rise: 2.45 },
      { ang: 5.26,  y0: 3.85, len: 2.15, rise: 2.65 }
    ];

    boughs.forEach((b, idx) => {
      const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
      const p0 = new THREE.Vector3(ca * 0.08, b.y0, sa * 0.08);
      const p1 = new THREE.Vector3(ca * b.len * 0.48, b.y0 + b.rise * 0.56, sa * b.len * 0.48);
      const p2 = new THREE.Vector3(ca * b.len, b.y0 + b.rise, sa * b.len);
      parts.push(buildTaperedBranch([p0, p1, p2], 0.155, 0.055, 7, 6, false));

      // 每根主枝再裂出 2~3 根曲折次枝深入树冠
      const subCount = (idx % 2 === 0) ? 3 : 2;
      for (let s = 0; s < subCount; s++) {
        const tSplit = 0.42 + s * 0.24;
        const start = new THREE.Vector3().lerpVectors(p0, p2, tSplit);
        const sAng = b.ang + (s % 2 === 0 ? 0.62 : -0.58) + s * 0.12;
        const sLen = 1.25 + (s % 2) * 0.38;
        const mid = new THREE.Vector3(
          start.x + Math.cos(sAng) * sLen * 0.52,
          start.y + 0.62 + s * 0.15,
          start.z + Math.sin(sAng) * sLen * 0.52
        );
        const end = new THREE.Vector3(
          start.x + Math.cos(sAng) * sLen,
          start.y + 1.05 + s * 0.28,
          start.z + Math.sin(sAng) * sLen
        );
        parts.push(buildTaperedBranch([start, mid, end], 0.072, 0.022, 5, 5, false));
      }
    });

    return mergeGeometriesSimple(parts);
  }

  // =========================================================================
  // 2. 3A 级球面法线重塑体积树冠（44 簇精致交叉弧面叶丛 = 88 曲面/树，仅 1 次合批！）
  //    核心秘密：强制把所有叶片法线柔和映射到球面树冠方向 + 烘焙内冠 AO 层次，彻底消灭纸片硬折痕！
  // =========================================================================
  function createAAABroadleafCrownGeo() {
    const parts = [];
    const crownCenter = new THREE.Vector3(0, 5.55, 0);
    // 确定性黄金螺旋球壳分布（外密内疏、上下错落，呈现自然有机宽阔树冠！）
    const clusterSpecs = [];
    const totalClusters = 44;
    for (let i = 0; i < totalClusters; i++) {
      const f = (i + 0.5) / totalClusters;
      const phi = Math.acos(1 - 1.72 * f); // 上半球到中下裙边
      const theta = i * 2.3999632;         // 黄金角无规律分布
      const layerR = (i % 3 === 0) ? 0.62 : ((i % 3 === 1) ? 0.90 : 1.08);
      const radXZ = (2.65 + 0.45 * Math.sin(theta * 3.0)) * Math.sin(phi) * layerR;
      const radY  = 2.25 * Math.cos(phi) * layerR;
      const cx = Math.cos(theta) * radXZ;
      const cy = 5.65 + radY + (Math.sin(i * 4.7) * 0.28);
      const cz = Math.sin(theta) * radXZ;
      const scale = (1.58 + (1 - f) * 0.46) * (0.86 + ((i * 19) % 10) * 0.03);
      clusterSpecs.push({ x: cx, y: Math.max(3.65, cy), z: cz, s: scale, rot: theta });
    }

    const tmpMat = new THREE.Matrix4();
    const tmpQuat = new THREE.Quaternion();
    const tmpEuler = new THREE.Euler();
    const tmpScale = new THREE.Vector3();
    const tmpPos = new THREE.Vector3();
    const vPos = new THREE.Vector3();
    const sphereN = new THREE.Vector3();
    const origN = new THREE.Vector3();

    for (let c = 0; c < clusterSpecs.length; c++) {
      const sp = clusterSpecs[c];
      // 每簇由 2 张微拱形交叉叶丛组成，任意角度看都饱满蓬松
      for (let p = 0; p < 2; p++) {
        const g = new THREE.PlaneGeometry(sp.s, sp.s, 2, 2);
        const pos = g.attributes.position;
        for (let vi = 0; vi < pos.count; vi++) {
          const lx = pos.getX(vi) / (sp.s * 0.5);
          const ly = pos.getY(vi) / (sp.s * 0.5);
          pos.setZ(vi, (1.0 - Math.min(1, lx * lx + ly * ly)) * sp.s * 0.16);
        }
        g.computeVertexNormals();

        tmpPos.set(sp.x, sp.y, sp.z);
        tmpEuler.set(
          (p === 0 ? 0.35 : -0.45) + Math.sin(c * 2.1) * 0.32,
          sp.rot + p * 1.48,
          Math.cos(c * 1.7) * 0.28
        );
        tmpQuat.setFromEuler(tmpEuler);
        tmpScale.set(1, 1, 1);
        tmpMat.compose(tmpPos, tmpQuat, tmpScale);
        g.applyMatrix4(tmpMat);

        // 3A 球面法线转移 + 内冠环境光遮蔽 (AO) + 顶部受光提亮烘焙！
        const pAttr = g.attributes.position;
        const nAttr = g.attributes.normal;
        const colors = new Float32Array(pAttr.count * 3);
        for (let vi = 0; vi < pAttr.count; vi++) {
          vPos.fromBufferAttribute(pAttr, vi);
          sphereN.subVectors(vPos, crownCenter);
          const dist = sphereN.length();
          sphereN.y *= 1.15;
          sphereN.normalize();
          origN.fromBufferAttribute(nAttr, vi);
          // 84% 球面树冠法线 + 16% 局部叶片凹凸法线 -> 既有体积云团光感又有细腻叶簇层次！
          origN.lerp(sphereN, 0.84).normalize();
          nAttr.setXYZ(vi, origN.x, origN.y, origN.z);

          // 内冠越深越暗、外缘与树顶越亮暖绿（形成立体深邃光影层次！）
          const radialAO = Math.max(0.46, Math.min(1.08, (dist / 2.75) * 0.72 + 0.36));
          const heightLit = Math.max(0.62, Math.min(1.16, (vPos.y - 3.3) / 4.2 * 0.56 + 0.62));
          const shade = radialAO * heightLit;
          // 暗部偏深翠蓝绿，亮部偏暖阳嫩绿
          colors[vi * 3]     = Math.min(1.18, shade * (0.86 + heightLit * 0.16));
          colors[vi * 3 + 1] = Math.min(1.20, shade * 1.04);
          colors[vi * 3 + 2] = Math.min(1.05, shade * (0.82 + (1.0 - heightLit) * 0.12));
        }
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        parts.push(g);
      }
    }
    return mergeGeometriesSimple(parts);
  }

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
      normalScale: new THREE.Vector2(1.75, 1.75),
      roughness: 0.94,
      metalness: 0.0
    });

    const broadleafTex = T.createBroadleafSprayTexture();
    const willowTex = T.createWillowFrondTexture();
    const pineTex = T.createPineBoughTexture();
    const bambooTex = T.createBambooSprayTexture();
    const grassTuftTex = T.createGrassTuftTexture();

    // 共享 3A GPU 风场 + 太阳方向（供次表面散射 SSS 阳光透叶高亮使用！）
    const windUniforms = {
      uWindTime: { value: 0.0 },
      uWindAmp: { value: 1.0 },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() }
    };

    function attachAAAFoliageShader(mat, strength, heightBias = false, sssStrength = 0.42) {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uWindTime = windUniforms.uWindTime;
        shader.uniforms.uWindAmp = windUniforms.uWindAmp;
        shader.uniforms.uSunDir = windUniforms.uSunDir;

        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          `#include <common>
           uniform float uWindTime;
           uniform float uWindAmp;
           varying vec3 vFoliageWorldPos;`
        );
        const factorExpr = heightBias
          ? `clamp((position.y + 0.25) * 0.85, 0.0, 1.0)`
          : `clamp((position.y - 2.6) * 0.24, 0.15, 1.25)`;
        shader.vertexShader = shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float _wp = 0.0;
           #ifdef USE_INSTANCING
             _wp = instanceMatrix[3][0] * 0.17 + instanceMatrix[3][2] * 0.13;
           #endif
           float _wf = ${factorExpr} * uWindAmp * ${strength.toFixed(3)};
           // 慢速整冠摇曳 + 高频叶片微颤（模拟真实微风吹拂树叶沙沙作响！）
           float _flutter = sin(uWindTime * 4.2 + _wp * 2.1 + position.x * 1.9 + position.z * 1.7) * 0.28;
           transformed.x += (sin(uWindTime * 1.35 + _wp + position.y * 0.28) + _flutter) * _wf;
           transformed.z += (cos(uWindTime * 1.12 + _wp * 1.2 + position.x * 0.24) + _flutter * 0.7) * _wf * 0.72;`
        );
        shader.vertexShader = shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vFoliageWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
           #ifdef USE_INSTANCING
             vFoliageWorldPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
           #endif`
        );

        // 3A 树叶次表面透光散射 (Subsurface Scattering)：逆光与侧逆光时叶片透出通透暖金翠绿！
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          `#include <common>
           uniform vec3 uSunDir;
           varying vec3 vFoliageWorldPos;`
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <dithering_fragment>',
          `vec3 _vDir = normalize(cameraPosition - vFoliageWorldPos);
           float _backLit = pow(clamp(dot(_vDir, -uSunDir), 0.0, 1.0), 2.8);
           float _sunUp = clamp(uSunDir.y * 2.2, 0.0, 1.0);
           vec3 _sssCol = vec3(0.56, 0.86, 0.24) * (${sssStrength.toFixed(2)} * _backLit * _sunUp + 0.07 * _sunUp);
           gl_FragColor.rgb += diffuseColor.rgb * _sssCol;
           #include <dithering_fragment>`
        );
      };
      return mat;
    }

    const makeFoliageMat = (tex, alphaTest, swayStrength, heightBias = false, useVCol = false, sss = 0.42) =>
      attachAAAFoliageShader(new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest,
        vertexColors: useVCol,
        side: THREE.DoubleSide,
        roughness: 0.78,
        metalness: 0.0,
        color: 0xffffff,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0.0
      }), swayStrength, heightBias, sss);

    const broadLeafMat = makeFoliageMat(broadleafTex, 0.42, 0.12, false, true, 0.48);
    const shrubLeafMat = makeFoliageMat(broadleafTex, 0.42, 0.09, true, false, 0.35);
    const willowMat    = makeFoliageMat(willowTex,    0.32, 0.24, false, false, 0.52);
    const pineMat      = makeFoliageMat(pineTex,      0.38, 0.08, false, false, 0.30);
    const bambooMat    = makeFoliageMat(bambooTex,    0.38, 0.18, true,  false, 0.46);
    const grassTuftMat = makeFoliageMat(grassTuftTex, 0.38, 0.07, true,  false, 0.32);
    const bambooCulmMat = new THREE.MeshStandardMaterial({ color: 0x5c903c, roughness: 0.42, metalness: 0.06 });

    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();

    // ---------------------------------------------------------------------
    // 1. 3A 级阔叶乔木（一体分叉树干骨架 + 44 簇球面法线体积树冠，仅 2 次 GPU 合批！）
    // ---------------------------------------------------------------------
    if (broadleaf.length > 0) {
      const skelGeo = createAAABroadleafSkeletonGeo();
      const crownGeo = createAAABroadleafCrownGeo();

      const trunks = new THREE.InstancedMesh(skelGeo, barkMat, broadleaf.length);
      const leaves = new THREE.InstancedMesh(crownGeo, broadLeafMat, broadleaf.length);
      trunks.castShadow = true; trunks.receiveShadow = true;
      leaves.castShadow = true; leaves.receiveShadow = true;

      const crownPalette = [0xf2ffe2, 0xe4f7cf, 0xd8f0bf, 0xeaf8d8, 0xcce8b2];
      broadleaf.forEach((t, i) => {
        const s = t.s;
        const rotY = (i * 1.6180339) % (Math.PI * 2);
        dummy.position.set(t.x, 0, t.z);
        dummy.rotation.set(0.025 * Math.sin(i * 1.7), rotY, 0.025 * Math.cos(i * 1.3));
        dummy.scale.set(s * (0.94 + (i % 4) * 0.04), s * (0.95 + ((i * 3) % 4) * 0.04), s * (0.94 + ((i * 5) % 4) * 0.04));
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);
        leaves.setMatrixAt(i, dummy.matrix);
        tmpCol.setHex(crownPalette[i % crownPalette.length]).multiplyScalar(0.92 + ((i * 31) % 15) * 0.01);
        leaves.setColorAt(i, tmpCol);
      });
      if (leaves.instanceColor) leaves.instanceColor.needsUpdate = true;
      scene.add(trunks, leaves);
    }

    // ---------------------------------------------------------------------
    // 2. 3A 级垂丝垂柳（一体弧形枝干 + 18 层垂帘柔丝 + 球面顶冠！）
    // ---------------------------------------------------------------------
    if (willows.length > 0) {
      const wSkelParts = [];
      wSkelParts.push(buildTaperedBranch([
        new THREE.Vector3(0, -0.08, 0),
        new THREE.Vector3(0.24, 1.8, 0.12),
        new THREE.Vector3(0.08, 3.8, -0.08),
        new THREE.Vector3(-0.06, 5.4, 0.05)
      ], 0.31, 0.13, 10, 8, true));
      for (let b = 0; b < 5; b++) {
        const a = b * (Math.PI * 2 / 5) + 0.2;
        wSkelParts.push(buildTaperedBranch([
          new THREE.Vector3(Math.cos(a) * 0.1, 4.1 + (b % 2) * 0.4, Math.sin(a) * 0.1),
          new THREE.Vector3(Math.cos(a) * 1.4, 5.7, Math.sin(a) * 1.4),
          new THREE.Vector3(Math.cos(a) * 2.4, 5.1, Math.sin(a) * 2.4)
        ], 0.13, 0.035, 6, 5, false));
      }
      const wTrunkGeo = mergeGeometriesSimple(wSkelParts);
      const wFrondGeo = createDomedLeafCardGeo(2.85, 6.2, 0.44);
      const wCrownGeo = createDomedLeafCardGeo(4.2, 4.2, 0.65);

      const wTrunks = new THREE.InstancedMesh(wTrunkGeo, barkMat, willows.length);
      const wFronds = new THREE.InstancedMesh(wFrondGeo, willowMat, willows.length * 16);
      const wCrowns = new THREE.InstancedMesh(wCrownGeo, shrubLeafMat, willows.length * 5);
      wTrunks.castShadow = true; wTrunks.receiveShadow = true;
      wFronds.castShadow = true; wFronds.receiveShadow = true;
      wCrowns.castShadow = true;

      let fi = 0, ci = 0;
      willows.forEach((t, i) => {
        const s = t.s, rotY = (i * 2.1) % (Math.PI * 2);
        dummy.position.set(t.x, 0, t.z);
        dummy.rotation.set(0.06 * Math.sin(i), rotY, 0.05 * Math.cos(i));
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        wTrunks.setMatrixAt(i, dummy.matrix);

        for (let k = 0; k < 16; k++) {
          const a = rotY + (k / 16) * Math.PI * 2;
          const rad = (1.55 + (k % 3) * 0.56) * s;
          dummy.position.set(t.x + Math.cos(a) * rad, (3.65 + (k % 2) * 0.35) * s, t.z + Math.sin(a) * rad);
          dummy.rotation.set(0.06, -a + Math.PI / 2, (k % 2 === 0 ? 0.05 : -0.05));
          dummy.scale.set(s * 0.96, s * (1.02 + (k % 2) * 0.14), s);
          dummy.updateMatrix();
          wFronds.setMatrixAt(fi, dummy.matrix);
          tmpCol.setHex(k % 3 === 0 ? 0xe8fca8 : k % 3 === 1 ? 0xcbe892 : 0xb2d880);
          wFronds.setColorAt(fi, tmpCol);
          fi++;
        }
        for (let k = 0; k < 5; k++) {
          const a = rotY + k * (Math.PI * 0.4);
          dummy.position.set(t.x + Math.cos(a) * 0.72 * s, 6.25 * s, t.z + Math.sin(a) * 0.72 * s);
          dummy.rotation.set(1.22 + (k % 2) * 0.14, a, 0.08);
          dummy.scale.set(s * 1.0, s * 0.95, s);
          dummy.updateMatrix();
          wCrowns.setMatrixAt(ci, dummy.matrix);
          tmpCol.setHex(0xdcf6b4);
          wCrowns.setColorAt(ci, tmpCol);
          ci++;
        }
      });
      if (wFronds.instanceColor) wFronds.instanceColor.needsUpdate = true;
      if (wCrowns.instanceColor) wCrowns.instanceColor.needsUpdate = true;
      scene.add(wTrunks, wFronds, wCrowns);
    }

    // ---------------------------------------------------------------------
    // 3. 松柏雪松（层次分明塔冠 + SSS）
    // ---------------------------------------------------------------------
    if (pines.length > 0) {
      const pTrunkGeo = buildTaperedBranch([
        new THREE.Vector3(0, -0.06, 0),
        new THREE.Vector3(0.03, 3.4, -0.02),
        new THREE.Vector3(0, 7.0, 0)
      ], 0.30, 0.06, 8, 7, true);
      const pBoughGeo = createDomedLeafCardGeo(4.6, 4.6, 0.38);
      const pTrunks = new THREE.InstancedMesh(pTrunkGeo, barkMat, pines.length);
      const pBoughs = new THREE.InstancedMesh(pBoughGeo, pineMat, pines.length * 11);
      pTrunks.castShadow = true; pBoughs.castShadow = true; pBoughs.receiveShadow = true;

      let pi = 0;
      pines.forEach((t, i) => {
        const s = t.s;
        dummy.position.set(t.x, 0, t.z); dummy.rotation.set(0, i, 0); dummy.scale.set(s, s, s); dummy.updateMatrix();
        pTrunks.setMatrixAt(i, dummy.matrix);
        for (let k = 0; k < 9; k++) {
          const frac = k / 8, bScale = (1.22 - frac * 0.86) * s;
          dummy.position.set(t.x, (1.9 + frac * 5.6) * s, t.z);
          dummy.rotation.set(-Math.PI / 2 + 0.14 * Math.sin(k * 2), i + k * 0.88, 0.12 * Math.cos(k * 2));
          dummy.scale.set(bScale, bScale, bScale); dummy.updateMatrix();
          pBoughs.setMatrixAt(pi, dummy.matrix); tmpCol.setHex(frac > 0.6 ? 0xd8f0da : 0x98be9f); pBoughs.setColorAt(pi, tmpCol); pi++;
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
    // 4. 翠竹林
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
    // 5. 立体灌木丛与 3D 草簇
    // ---------------------------------------------------------------------
    if (shrubs.length > 0) {
      const sGeo = createDomedLeafCardGeo(2.0, 1.4, 0.28);
      const sMesh = new THREE.InstancedMesh(sGeo, shrubLeafMat, shrubs.length * 4);
      sMesh.castShadow = true; sMesh.receiveShadow = true;
      let si = 0;
      shrubs.forEach((t, i) => {
        const s = t.s;
        for (let k = 0; k < 4; k++) {
          dummy.position.set(t.x, 0.68 * s, t.z);
          dummy.rotation.set(k === 3 ? -Math.PI / 2.2 : 0.25, i + k * 1.05, 0);
          dummy.scale.set(s, s, s); dummy.updateMatrix();
          sMesh.setMatrixAt(si, dummy.matrix);
          tmpCol.setHex(k === 3 ? 0xdff6be : 0xb2d896); sMesh.setColorAt(si, tmpCol); si++;
        }
      });
      if (sMesh.instanceColor) sMesh.instanceColor.needsUpdate = true;
      scene.add(sMesh);
    }

    if (grassTufts.length > 0) {
      const gGeo = new THREE.PlaneGeometry(0.95, 0.68);
      const gMesh = new THREE.InstancedMesh(gGeo, grassTuftMat, grassTufts.length * 2);
      gMesh.receiveShadow = true;
      let gi = 0;
      grassTufts.forEach((t, i) => {
        const s = t.s;
        for (let k = 0; k < 2; k++) {
          dummy.position.set(t.x, 0.30 * s, t.z);
          dummy.rotation.set(0, i * 1.3 + k * Math.PI * 0.5, 0);
          dummy.scale.set(s, s, s); dummy.updateMatrix();
          gMesh.setMatrixAt(gi, dummy.matrix);
          tmpCol.setHex(k === 0 ? 0xd2edaa : 0xb8dc92); gMesh.setColorAt(gi, tmpCol); gi++;
        }
      });
      if (gMesh.instanceColor) gMesh.instanceColor.needsUpdate = true;
      scene.add(gMesh);
    }

    // 动态积雪雾凇、暴风摇曳与太阳方向同步控制接口
    const snowColor = new THREE.Color(0xdce8f4);
    const whiteColor = new THREE.Color(0xffffff);
    const snowEmissive = new THREE.Color(0x1f2d3e);
    const zeroEmissive = new THREE.Color(0x000000);
    const leafMats = [broadLeafMat, shrubLeafMat, willowMat, pineMat, bambooMat, grassTuftMat];

    return {
      updateWind(elapsed, stormIntensity = 0.0, sunDir = null) {
        windUniforms.uWindTime.value = elapsed * (1.0 + stormIntensity * 2.15);
        windUniforms.uWindAmp.value = 1.0 + stormIntensity * 2.65;
        if (sunDir) windUniforms.uSunDir.value.copy(sunDir);
      },
      setSnowFactor(f) {
        const sf = Math.max(0, Math.min(1, f));
        for (const m of leafMats) {
          m.color.copy(whiteColor).lerp(snowColor, sf * 0.84);
          m.emissive.copy(zeroEmissive).lerp(snowEmissive, sf * 0.52);
          m.emissiveIntensity = sf * 0.48;
          m.roughness = 0.78 + sf * 0.16;
        }
        barkMat.color.copy(whiteColor).lerp(snowColor, sf * 0.34);
      }
    };
  }

  window.ZPYG_FOLIAGE = { buildRealisticCampusFoliage };
})();
