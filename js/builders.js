// =========================================================================
// 镇平县第一高级中学 · 3D 校园漫游（超清重制版 v6）
// js/builders.js — 真 3D 凹窗砖石立面 + 玻璃内景楼层 + 动态指针钟楼 + 3D 格栅图书馆 + 3D 草簇
// =========================================================================
(function () {
  'use strict';

  const WORLD_W = 746.7;
  const WORLD_H = 456.4;
  const uvToX = (u) => (u - 0.5) * WORLD_W;
  const uvToZ = (v) => (v - 0.5) * WORLD_H;
  const uLen = (du) => du * WORLD_W;
  const vLen = (dv) => dv * WORLD_H;

  function seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }

  function createSkyEnvMap(renderer, opts) {
    const { topHex, midHex, horHex, gndHex, sunHex, sunIntensity } = opts;
    const w = 256, h = 128;
    const cvs = document.createElement('canvas'); cvs.width = w; cvs.height = h;
    const ctx = cvs.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, topHex); grad.addColorStop(0.36, midHex);
    grad.addColorStop(0.50, horHex); grad.addColorStop(0.54, gndHex); grad.addColorStop(1.0, gndHex);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
    if (sunIntensity > 0.05) {
      const sg = ctx.createRadialGradient(w * 0.68, h * 0.28, 2, w * 0.68, h * 0.28, 36);
      sg.addColorStop(0, sunHex); sg.addColorStop(0.4, sunHex); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = Math.min(1, sunIntensity); ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1;
    }
    const eqTex = new THREE.CanvasTexture(cvs);
    eqTex.mapping = THREE.EquirectangularReflectionMapping; eqTex.colorSpace = THREE.SRGBColorSpace;
    const pmrem = new THREE.PMREMGenerator(renderer); pmrem.compileEquirectangularShader();
    const rt = pmrem.fromEquirectangular(eqTex);
    eqTex.dispose(); pmrem.dispose();
    return rt;
  }

  function buildCampusWorld(scene) {
    const T = window.ZPYG_TEX;
    const rng = seededRandom(20261231);

    const colliders = [];
    const pavedRects = [];
    const landmarks = [];
    const labelElements = [];
    const groundPatches = [];
    const windowEmissiveMats = [];
    const lampGlowSprites = [];
    const stadiumSpotLights = [];
    const nightLampLights = [];
    const jadeLanternMats = [];
    const corridorLightMats = [];
    const clockDialMats = [];
    const clockHandSets = [];
    const checkInBeacons = [];
    const updatables = [];
    const waterUniformsList = [];
    const playerPosRef = { x: 9999, z: 9999 };
    const shrubBoxMat = new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.90 });
    const corridorLightMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xffe4a0, emissiveIntensity: 0.08, roughness: 0.3 });
    corridorLightMats.push(corridorLightMat);

    // Pooled 3D instanced micro-architecture across the entire campus
    const acPositions = [];
    const sunshadePositions = [];
    const sillPositions = [];
    const winBayPositions = []; // 真 3D 凹槽窗框合批队列（彻底取代贴纸盒！）
    const indoorPhysicsList = []; // 多栋可进入建筑统一物理与防穿墙镜头注册表

    function addBoxCollider(cx, cz, sx, sz, h = 20, rotY = 0) {
      if (Math.abs(rotY) < 0.01) {
        colliders.push({ minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2, height: h });
      } else {
        const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
        const bx = (sx * c + sz * s) * 0.45, bz = (sx * s + sz * c) * 0.45;
        colliders.push({ minX: cx - bx, maxX: cx + bx, minZ: cz - bz, maxZ: cz + bz, height: h });
      }
    }

    function registerLandmark(id, name, desc, u, v, yaw = 0, labelY = 22, addTag = true, tagU = u, tagV = v, spawnY = 0, wxOverride = null, wzOverride = null) {
      const x = wxOverride !== null ? wxOverride : uvToX(u);
      const z = wzOverride !== null ? wzOverride : uvToZ(v);
      landmarks.push({ id, name, desc, x, z, y: spawnY, u, v, yaw, labelY });
      if (addTag) {
        const el = document.createElement('div'); el.className = 'label-tag'; el.textContent = name;
        document.getElementById('labels-layer').appendChild(el);
        labelElements.push({ el, pos: new THREE.Vector3(uvToX(tagU), labelY, uvToZ(tagV)) });
      }
    }

    // ---------------------------------------------------------------------
    // 1. ULTRA-HD 1K PBR MATERIALS (Masonry Normal/Roughness + Mirror Windows!)
    // ---------------------------------------------------------------------
    const masonryPinkBundle = T.createMasonryWallBundle('#d3a697', '#9e786c', 48, 20);
    const masonryDormBundle = T.createMasonryWallBundle('#dab4a4', '#a8877a', 48, 20);

    // 3A 级世界空间三平面防拉伸砖石着色器 + 墙根微湿风化层次（彻底消灭柱子/墙面贴图拉伸条纹！）
    function attachTriplanarMasonry(mat, tileScale = 0.145) {
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          `#include <common>
           varying vec3 vTriWorldPos;
           varying vec3 vTriWorldNorm;`
        );
        shader.vertexShader = shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vec4 _twp = modelMatrix * vec4(transformed, 1.0);
           #ifdef USE_INSTANCING
             _twp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
           #endif
           vTriWorldPos = _twp.xyz;
           vTriWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          `#include <common>
           varying vec3 vTriWorldPos;
           varying vec3 vTriWorldNorm;`
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
             vec3 _an = abs(normalize(vTriWorldNorm));
             vec2 _triUv = (_an.x > _an.z) ? vTriWorldPos.zy : vTriWorldPos.xy;
             if (_an.y > 0.72) _triUv = vTriWorldPos.xz;
             vec4 sampledDiffuseColor = texture2D(map, _triUv * ${tileScale.toFixed(4)});
             // 无限放大不发糊的程序化超细微石材颗粒肌理（近贴墙面依然刀锋锐利！）
             float _micro1 = sin(vTriWorldPos.x * 58.0 + vTriWorldPos.z * 62.0) * sin(vTriWorldPos.y * 64.0);
             float _micro2 = sin(vTriWorldPos.x * 145.0 - vTriWorldPos.y * 138.0 + vTriWorldPos.z * 142.0);
             float _microGrain = 1.0 + (_micro1 * 0.032 + _micro2 * 0.022);
             float _baseDamp = mix(0.84, 1.0, smoothstep(0.0, 2.4, vTriWorldPos.y));
             float _macroVar = 0.96 + 0.06 * sin(vTriWorldPos.x * 0.18 + vTriWorldPos.z * 0.14) * cos(vTriWorldPos.y * 0.25);
             sampledDiffuseColor.rgb *= _baseDamp * _macroVar * _microGrain;
             diffuseColor *= sampledDiffuseColor;
           #endif`
        );
      };
      return mat;
    }

    const masonryPinkMat = attachTriplanarMasonry(new THREE.MeshStandardMaterial({
      map: masonryPinkBundle.map, normalMap: masonryPinkBundle.normalMap, normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: masonryPinkBundle.roughnessMap, roughness: 0.96, metalness: 0.02
    }), 0.145);
    const masonryDormMat = attachTriplanarMasonry(new THREE.MeshStandardMaterial({
      map: masonryDormBundle.map, normalMap: masonryDormBundle.normalMap, normalScale: new THREE.Vector2(1.40, 1.40),
      roughnessMap: masonryDormBundle.roughnessMap, roughness: 0.96, metalness: 0.02
    }), 0.145);
    const plasterNormalMap = T.createPlasterNormalMap(6, 6);
    const indoorWoodOakBundle = T.createWoodPBRBundle('#b67b44', '#7e4e24', 2, 2);
    const indoorWoodWalnutBundle = T.createWoodPBRBundle('#633a1e', '#3d210f', 2, 2);
    const indoorPointLights = [];
    const interiorParallaxUniforms = {
      uNightFactor: { value: 0.0 },
      uSkyColor: { value: new THREE.Color(0x8ec5ed) },
      uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() }
    };

    const teachBundle = T.createFacadeBundle({ wallColor: '#d3a697', plinthColor: '#887870', bandColor: '#efe4dc', accentColor: '#9b6b5c', floors: 5, cols: 12, style: 'teach' });
    const northWingBundle = T.createFacadeBundle({ wallColor: '#d5a899', plinthColor: '#887870', bandColor: '#efe4dc', accentColor: '#a47566', floors: 5, cols: 10, style: 'northWing' });
    const towerBundle = T.createFacadeBundle({ wallColor: '#cf9d8d', plinthColor: '#7d6b64', bandColor: '#e8d7ce', accentColor: '#986757', floors: 10, cols: 8, style: 'dorm' });
    const dormBundle = T.createFacadeBundle({ wallColor: '#d9b3a3', plinthColor: '#8d7e76', bandColor: '#efe4dc', accentColor: '#a67b6c', floors: 6, cols: 10, style: 'dorm' });
    const whiteDormBundle = T.createFacadeBundle({ wallColor: '#f0e7e0', plinthColor: '#8f847c', bandColor: '#ffffff', accentColor: '#c4a89c', floors: 5, cols: 9, style: 'dorm' });
    const libBundle = T.createFacadeBundle({ floors: 3, cols: 14, style: 'library' });
    const curtainBundle = T.createGateCurtainWallBundle();
    const slatsBundle = T.createBrownSlatsBundle();

    function makePBRFacadeMat(bundle, normalStr = 1.35) {
      const m = new THREE.MeshStandardMaterial({
        map: bundle.map, normalMap: bundle.normalMap, normalScale: new THREE.Vector2(normalStr, normalStr),
        roughnessMap: bundle.roughnessMap, metalnessMap: bundle.metalnessMap,
        emissiveMap: bundle.emissiveMap, emissive: new THREE.Color(0x000000), emissiveIntensity: 0.92,
        roughness: 1.0, metalness: 1.0, envMapIntensity: 1.25
      });
      windowEmissiveMats.push(m);
      return m;
    }

    const baseTeachMat = makePBRFacadeMat(teachBundle, 1.4);
    const baseNorthWingMat = makePBRFacadeMat(northWingBundle, 1.4);
    const baseTowerMat = makePBRFacadeMat(towerBundle, 1.25);
    const baseDormMat = makePBRFacadeMat(dormBundle, 1.25);
    const baseWhiteDormMat = makePBRFacadeMat(whiteDormBundle, 1.2);
    const baseLibMat = makePBRFacadeMat(libBundle, 1.3);
    const gateGlassMat = makePBRFacadeMat(curtainBundle, 1.15);
    gateGlassMat.transparent = true;
    gateGlassMat.opacity = 0.78; // Lets real 3D interior floor slabs & columns peek through!
    gateGlassMat.envMapIntensity = 1.65;

    const brownSlatsMat = new THREE.MeshStandardMaterial({
      map: slatsBundle.map, normalMap: slatsBundle.normalMap, normalScale: new THREE.Vector2(1.5, 1.5),
      roughness: 0.64, metalness: 0.24
    });
    const darkBrownBladeMat = new THREE.MeshStandardMaterial({ color: 0x4b3129, roughness: 0.6, metalness: 0.26 });

    const aoMat = new THREE.MeshBasicMaterial({ map: T.createAOContactTexture(), transparent: true, depthWrite: false, opacity: 0.92 });
    const roofMat = new THREE.MeshStandardMaterial({ map: T.createRoofTileTexture(), roughness: 0.9 });
    const roofLightMat = new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.55, metalness: 0.16 });
    const pinkParapetMat = new THREE.MeshStandardMaterial({ color: 0xc89a8c, roughness: 0.86 });
    const darkBrownSoffitMat = new THREE.MeshStandardMaterial({ color: 0x3b2620, roughness: 0.72 });
    const stonePlinthMat = new THREE.MeshStandardMaterial({ color: 0x767471, roughness: 0.92 });
    const gateStoneMat = new THREE.MeshStandardMaterial({ color: 0xd3c9c0, roughness: 0.66 });
    const brightWhiteSoffitMat = new THREE.MeshStandardMaterial({ color: 0xf6f4f0, roughness: 0.86, envMapIntensity: 0.0, emissive: 0x363430, emissiveIntensity: 0.28 });
    const jadeFinMat = new THREE.MeshStandardMaterial({ color: 0x1c6b53, roughness: 0.32, metalness: 0.32, envMapIntensity: 1.3 });
    const jadeGlassMat = new THREE.MeshStandardMaterial({ color: 0xcbe8de, emissive: 0x4fb89b, emissiveIntensity: 0.24, roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.92 });
    jadeLanternMats.push(jadeGlassMat);

    const terracottaOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xc06f4c, normalMap: masonryPinkBundle.normalMap, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.72
    });
    const creamWhiteMat = new THREE.MeshStandardMaterial({ color: 0xeeeae2, roughness: 0.72 });
    const darkGlassMat = new THREE.MeshStandardMaterial({ color: 0x244658, roughness: 0.08, metalness: 0.88, transparent: true, opacity: 0.84, envMapIntensity: 1.6 });
    const clearGlassMat = new THREE.MeshStandardMaterial({ color: 0x99d6eb, roughness: 0.08, metalness: 0.72, transparent: true, opacity: 0.42, envMapIntensity: 1.5 });
    const skyBlueGlassMat = new THREE.MeshStandardMaterial({ color: 0x5cc4e8, roughness: 0.14, metalness: 0.52, envMapIntensity: 1.4 });
    const metalFrameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.34, metalness: 0.76 });
    const silverMetalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.8, envMapIntensity: 1.35 });
    const redArchMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.52 });
    const tileRoofDarkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.76 });
    const woodMat = new THREE.MeshStandardMaterial({ map: T.createWoodTexture(), roughness: 0.82 });
    const glowTex = T.createGlowSpriteTexture();

    const northGraniteBundle = T.createPlazaPaverBundle('#b8bcc1', '#a8adb3', 'rgba(72,78,86,0.28)');
    const campusBrickBundle = T.createPlazaPaverBundle('#c9b1a5', '#ba9f92', 'rgba(92,72,64,0.24)');
    const southConcreteBundle = T.createPlazaPaverBundle('#d5d7da', '#c6c9cd', 'rgba(90,94,100,0.22)');
    const asphaltTex = T.createAsphaltTexture();

    function addAOSkirt(cx, cz, w, d, rotY = 0) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w + 7, d + 7), aoMat);
      m.rotation.x = -Math.PI / 2; m.rotation.z = -rotY;
      m.position.set(cx, 0.125, cz); scene.add(m); groundPatches.push(m);
    }

    // ---------------------------------------------------------------------
    // 2. GLSL SKY DOME WITH 4K SOFT FBM VOLUMETRIC CLOUDS + GLIDING BIRDS
    // ---------------------------------------------------------------------
    const skyUniforms = {
      uTopColor: { value: new THREE.Color(0x3a82c9) },
      uMidColor: { value: new THREE.Color(0x8ec5ed) },
      uHorizonColor: { value: new THREE.Color(0xdceefa) },
      uSunDir: { value: new THREE.Vector3(0.45, 0.58, 0.36).normalize() },
      uSunColor: { value: new THREE.Color(0xfff4d4) },
      uCloudColor: { value: new THREE.Color(0xffffff) },
      uCloudOpacity: { value: 0.72 },
      uSnowFactor: { value: 0.0 },
      uStormFactor: { value: 0.0 },
      uLightningFlash: { value: 0.0 },
      uNightFactor: { value: 0.0 },
      uTime: { value: 0.0 }
    };
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: skyUniforms,
      vertexShader: `varying vec3 vWorldDir; void main() { vec4 wp = modelMatrix * vec4(position, 1.0); vWorldDir = normalize(position); gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `
        uniform vec3 uTopColor; uniform vec3 uMidColor; uniform vec3 uHorizonColor;
        uniform vec3 uSunDir; uniform vec3 uSunColor;
        uniform vec3 uCloudColor; uniform float uCloudOpacity; uniform float uSnowFactor;
        uniform float uStormFactor; uniform float uLightningFlash;
        uniform float uNightFactor; uniform float uTime;
        varying vec3 vWorldDir;

        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
        float noise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
          for (int i = 0; i < 5; i++) {
            v += a * noise(p);
            p = rot * p * 2.03 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }
        void main() {
          vec3 d = normalize(vWorldDir);
          float h = clamp(d.y, 0.0, 1.0);
          vec3 sunD = normalize(uSunDir);
          vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.30, h));
          col = mix(col, uTopColor, smoothstep(0.24, 0.88, h));
          float sunDot = max(dot(d, sunD), 0.0);
          float overcastMask = clamp(1.0 - max(uSnowFactor * 0.68, uStormFactor * 0.96), 0.0, 1.0);
          col += uSunColor * (pow(sunDot, 10.0) * 0.42 + smoothstep(0.9975, 0.9992, sunDot) * 1.45) * overcastMask;

          // Real-time 5-octave FBM volumetric cloud dome (rolls dramatically faster in thunderstorms!)
          if (h > 0.03) {
            float speedMul = 1.0 + uStormFactor * 4.5;
            vec2 cuv = d.xz / (h + 0.17) * 1.28 + vec2(uTime * 0.011 * speedMul, uTime * 0.005 * speedMul);
            float n = fbm(cuv);
            float nShade = fbm(cuv + sunD.xz * 0.18);
            float cov = mix(0.46, 0.16, max(uSnowFactor, uStormFactor));
            float soft = mix(0.28, 0.38, max(uSnowFactor, uStormFactor));
            float cloud = smoothstep(cov, cov + soft, n);
            float horizonFade = smoothstep(0.03, 0.22, h);
            float lit = clamp((n - nShade) * 2.2 + 0.65, 0.0, 1.0);
            vec3 stormDark = mix(vec3(0.14, 0.18, 0.24), vec3(0.05, 0.07, 0.11), uNightFactor);
            vec3 shadowCol = mix(uMidColor * 0.86, vec3(0.76, 0.82, 0.89), 0.45 + uSnowFactor * 0.35);
            shadowCol = mix(shadowCol, stormDark, uStormFactor * 0.92);
            vec3 silverEdge = mix(uCloudColor, uSunColor, pow(sunDot, 4.0) * 0.45 * overcastMask);
            silverEdge = mix(silverEdge, mix(vec3(0.32, 0.38, 0.47), vec3(0.12, 0.16, 0.24), uNightFactor), uStormFactor * 0.88);
            vec3 finalCloud = mix(shadowCol, silverEdge, lit);
            // 闪电瞬间点亮雷暴云底
            finalCloud += vec3(0.72, 0.84, 1.0) * uLightningFlash * (0.45 + 0.55 * n);
            col = mix(col, finalCloud, cloud * horizonFade * clamp(uCloudOpacity + uStormFactor * 0.26, 0.0, 0.99));
          }

          if (uNightFactor > 0.01 && h > 0.08) {
            vec2 sp = floor(d.xz / (h + 0.15) * 145.0);
            float n = hash(sp);
            if (n > 0.991) {
              float tw = 0.6 + 0.4 * sin(uTime * 2.4 + n * 100.0);
              col += vec3(0.85, 0.92, 1.0) * uNightFactor * tw * smoothstep(0.08, 0.35, h) * (1.0 - max(uSnowFactor, uStormFactor) * 0.92);
            }
          }
          // 闪电全局天空青白电光余辉
          col += vec3(0.45, 0.58, 0.82) * uLightningFlash * (0.35 + 0.45 * (1.0 - h));
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(1480, 40, 24), skyMat));

    // Virtual compat object so any legacy reference to W.cloudMat stays harmless
    const cloudMat = { color: new THREE.Color(0xffffff), opacity: 0.72 };

    const birdGroup = new THREE.Group();
    const birdMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
    const birds = [];
    for (let i = 0; i < 8; i++) {
      const bg = new THREE.Group();
      const wL = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.48), birdMat); wL.rotation.x = -Math.PI / 2; wL.position.x = -0.75;
      const wR = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.48), birdMat); wR.rotation.x = -Math.PI / 2; wR.position.x = 0.75;
      bg.add(wL, wR); birdGroup.add(bg);
      birds.push({ group: bg, wL, wR, cx: uvToX(0.32 + rng() * 0.42), cz: uvToZ(0.28 + rng() * 0.36), radius: 38 + rng() * 65, y: 48 + rng() * 32, speed: 0.16 + rng() * 0.14, angle: rng() * Math.PI * 2, flapOff: rng() * 6.28 });
    }
    scene.add(birdGroup);

    updatables.push((dt, elapsed) => {
      skyUniforms.uTime.value = elapsed;
      if (birdGroup.visible) {
        for (const b of birds) {
          b.angle += b.speed * dt;
          b.group.position.set(b.cx + Math.cos(b.angle) * b.radius, b.y + Math.sin(elapsed * 1.1 + b.flapOff) * 1.8, b.cz + Math.sin(b.angle) * b.radius);
          b.group.rotation.y = -b.angle;
          const flap = Math.sin(elapsed * 6.5 + b.flapOff) * 0.45;
          b.wL.rotation.y = flap; b.wR.rotation.y = -flap;
        }
      }
    });

    // ---------------------------------------------------------------------
    // 3. ULTRA-SMOOTH CONTINUOUS FLOW WATER (Zero Z-Fighting, Luminous Turquoise Lake & Flowing Rivers!)
    // ---------------------------------------------------------------------
    function createSmoothWaterMaterial({ isRiver = false, flowSpeed = 1.6 } = {}) {
      const uniforms = {
        uTime: { value: 0.0 },
        uShallowColor: { value: new THREE.Color(isRiver ? 0x4ca399 : 0x52ad9a) },
        uDeepColor: { value: new THREE.Color(isRiver ? 0x286f78 : 0x2a767a) },
        uSkyColor: { value: new THREE.Color(0x9bd2f5) },
        uSunDir: { value: new THREE.Vector3(0.45, 0.58, 0.36).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1c4) },
        uSnowFactor: { value: 0.0 },
        uIsRiver: { value: isRiver ? 1.0 : 0.0 },
        uFlowSpeed: { value: flowSpeed }
      };
      waterUniformsList.push(uniforms);
      return new THREE.ShaderMaterial({
        transparent: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms,
        vertexShader: `
          varying vec3 vWorldPos;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uShallowColor;
          uniform vec3 uDeepColor;
          uniform vec3 uSkyColor;
          uniform vec3 uSunDir;
          uniform vec3 uSunColor;
          uniform float uSnowFactor;
          uniform float uIsRiver;
          uniform float uFlowSpeed;
          varying vec3 vWorldPos;
          varying vec2 vUv;

          float wHash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float wNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x),
              mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x),
              f.y
            );
          }
          float wFbm(vec2 p) {
            float v = 0.0, a = 0.5;
            mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
            for (int i = 0; i < 3; i++) {
              v += a * wNoise(p);
              p = rot * p * 2.07 + vec2(4.3, 1.9);
              a *= 0.5;
            }
            return v;
          }

          void main() {
            vec2 p = vWorldPos.xz;
            float waveH = 0.5;
            float gx = 0.0, gz = 0.0;
            float bankFoam = 0.0;
            float crestShimmer = 0.0;

            if (uIsRiver > 0.5) {
              // Organic multi-octave FBM downstream liquid flow (ZERO repeating polka-dot or grid spots!)
              vec2 uvA = vec2(vUv.x * 5.2, vUv.y * 16.0 - uTime * uFlowSpeed * 0.65);
              vec2 uvB = vec2(vUv.x * 8.7 + 3.1, vUv.y * 27.0 - uTime * uFlowSpeed * 1.05);
              float fA = wFbm(uvA);
              float fB = wFbm(uvB + vec2(fA * 0.45, -fA * 0.35));
              float fAx = wFbm(uvA + vec2(0.08, 0.0));
              float fAz = wFbm(uvA + vec2(0.0, 0.08));
              float fBx = wFbm(uvB + vec2(0.10, 0.0));
              float fBz = wFbm(uvB + vec2(0.0, 0.10));
              waveH = fA * 0.58 + fB * 0.42;
              gx = ((fAx - fA) * 0.65 + (fBx - fB) * 0.45) * 1.8;
              gz = ((fAz - fA) * 0.65 + (fBz - fB) * 0.45) * 1.8;
              // Soft organic flowing shoreline edge
              float edgeDist = abs(vUv.x - 0.5);
              bankFoam = smoothstep(0.41, 0.50, edgeDist + (fB - 0.5) * 0.06) * 0.36;
              crestShimmer = smoothstep(0.68, 0.90, waveH) * 0.10;
            } else {
              // Smooth organic capillary ripples for Crescent Lake (zero stripes from overhead!)
              vec2 pA = p * 0.055 + vec2(uTime * 0.14, -uTime * 0.11);
              vec2 pB = p * 0.095 + vec2(-uTime * 0.12, uTime * 0.15);
              float lA = wFbm(pA);
              float lB = wFbm(pB);
              waveH = lA * 0.56 + lB * 0.44;
              gx = (wFbm(pA + vec2(0.12, 0.0)) - lA) * 0.95;
              gz = (wFbm(pB + vec2(0.0, 0.12)) - lB) * 0.95;
            }

            vec3 n = normalize(vec3(gx, 1.0, gz));
            vec3 v = normalize(cameraPosition - vWorldPos);
            float fresnel = pow(1.0 - max(dot(n, v), 0.0), 2.8);

            // Winter crisp ice-blue shift when snowing
            vec3 shallowC = mix(uShallowColor, vec3(0.56, 0.74, 0.84), uSnowFactor * 0.65);
            vec3 deepC = mix(uDeepColor, vec3(0.30, 0.49, 0.64), uSnowFactor * 0.65);
            vec3 base = mix(deepC, shallowC, 0.32 + waveH * 0.58);

            // Baseline 0.30 sky reflection keeps lake & rivers luminous turquoise even straight from above
            vec3 col = mix(base, uSkyColor, clamp(fresnel * 0.56 + 0.30, 0.0, 0.80));

            vec3 h = normalize(normalize(uSunDir) + v);
            float spec = pow(max(dot(n, h), 0.0), 86.0) * (1.0 - uSnowFactor * 0.5);
            col += uSunColor * spec * 0.68;
            col += vec3(0.76, 0.91, 0.96) * crestShimmer;
            col = mix(col, vec3(0.88, 0.95, 0.98), bankFoam);
            gl_FragColor = vec4(col, 0.92);
          }
        `
      });
    }
    const waterMat = createSmoothWaterMaterial({ isRiver: false, flowSpeed: 0.9 });
    const riverWaterMat = createSmoothWaterMaterial({ isRiver: true, flowSpeed: 1.85 });
    const waterUniforms = waterUniformsList[0];
    updatables.push((_, elapsed) => {
      waterUniformsList.forEach((u) => { u.uTime.value = elapsed; });
    });

    // ---------------------------------------------------------------------
    // 4. 1K ULTRA-HD GRASS PBR + SNOW BLANKET + GRANITE PAVERS & Z-FIGHT-FREE ROADS
    // ---------------------------------------------------------------------
    const grassBundle = T.createGrassBundle();
    ['map', 'normalMap', 'roughnessMap'].forEach((k) => {
      if (grassBundle[k]) grassBundle[k].repeat.set(220, 180);
    });
    const baseGrassMat = new THREE.MeshStandardMaterial({
      map: grassBundle.map,
      normalMap: grassBundle.normalMap,
      normalScale: new THREE.Vector2(1.45, 1.45),
      roughnessMap: grassBundle.roughnessMap,
      roughness: 1.0,
      metalness: 0.0
    });
    const baseGround = new THREE.Mesh(
      new THREE.PlaneGeometry(WORLD_W * 3.4, WORLD_H * 3.4),
      baseGrassMat
    );
    baseGround.rotation.x = -Math.PI / 2; baseGround.receiveShadow = true; scene.add(baseGround);

    // Smooth Snow Ground Blanket (fades in smoothly over grass when snowfall is enabled!)
    const snowGroundMat = new THREE.MeshStandardMaterial({
      map: T.createSnowGroundTexture(),
      roughness: 0.78,
      metalness: 0.04,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1
    });
    const snowGroundOverlay = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_W * 3.4, WORLD_H * 3.4), snowGroundMat);
    snowGroundOverlay.rotation.x = -Math.PI / 2;
    snowGroundOverlay.position.y = 0.06;
    snowGroundOverlay.receiveShadow = true;
    snowGroundOverlay.visible = false;
    scene.add(snowGroundOverlay);

    let satOverlayMesh = null;
    new THREE.TextureLoader().load('./satellite_20250925.png', (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
      satOverlayMesh = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_W, WORLD_H), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.98 }));
      satOverlayMesh.rotation.x = -Math.PI / 2; satOverlayMesh.position.y = 0.05; satOverlayMesh.visible = false; scene.add(satOverlayMesh);
    }, undefined, () => {});

    const wetSurfaceMats = [];
    function registerWetMat(mat, baseRough) {
      mat.userData._baseRough = baseRough;
      mat.userData._baseColor = mat.color.clone();
      wetSurfaceMats.push(mat);
      return mat;
    }

    // 为地砖与草地注入无限细节高频微颗粒着色器（脚下近看砖面与草叶绝不模糊！）
    function attachMicroGroundDetail(mat, grainAmp = 0.048, freq = 42.0) {
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vGndWPos;`
        );
        shader.vertexShader = shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>\nvGndWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vGndWPos;`
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
           float _g1 = sin(vGndWPos.x * ${freq.toFixed(1)} + vGndWPos.z * ${(freq * 1.07).toFixed(1)}) * cos(vGndWPos.z * ${(freq * 0.93).toFixed(1)});
           float _g2 = sin(vGndWPos.x * ${(freq * 2.6).toFixed(1)} - vGndWPos.z * ${(freq * 2.4).toFixed(1)});
           diffuseColor.rgb *= (1.0 + (_g1 * 0.6 + _g2 * 0.4) * ${grainAmp.toFixed(3)});`
        );
      };
      return mat;
    }

    function makeTiledMat(bundle, w, d, tileSize = 14, rough = 0.82) {
      const m = new THREE.MeshStandardMaterial({
        map: bundle.map.clone(), normalMap: bundle.normalMap.clone(), normalScale: new THREE.Vector2(1.45, 1.45),
        roughness: rough, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1
      });
      m.map.needsUpdate = true; m.map.repeat.set(Math.max(1, w / tileSize), Math.max(1, d / tileSize));
      m.normalMap.needsUpdate = true; m.normalMap.repeat.set(Math.max(1, w / tileSize), Math.max(1, d / tileSize));
      return attachMicroGroundDetail(registerWetMat(m, rough), 0.042, 46.0);
    }

    function addPatch(u1, v1, u2, v2, matFactoryOrMat, y = 0.10, isGroundOverlay = true, recordPaved = true) {
      const w = uLen(u2 - u1), d = vLen(v2 - v1), cx = uvToX((u1 + u2) / 2), cz = uvToZ((v1 + v2) / 2);
      const mat = (typeof matFactoryOrMat === 'function') ? matFactoryOrMat(w, d) : matFactoryOrMat;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2; m.position.set(cx, y, cz); m.receiveShadow = true;
      scene.add(m); if (isGroundOverlay) groundPatches.push(m);
      if (recordPaved) pavedRects.push({ minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2, y });
      return m;
    }

    const makeRoadMat = (w, d) => {
      const t = asphaltTex.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, w / 16), Math.max(1, d / 16));
      return registerWetMat(new THREE.MeshStandardMaterial({ map: t, roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 0.94);
    };
    const medianGrassMat = new THREE.MeshStandardMaterial({ color: 0x457239, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const laneLineMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const yellowLineMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.68, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const redTrailMat = new THREE.MeshStandardMaterial({ color: 0xc25444, roughness: 0.88, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

    addPatch(-0.34, 0.040, 1.34, 0.098, makeRoadMat, 0.09);
    addPatch(-0.34, 0.066, 1.34, 0.073, medianGrassMat, 0.13);
    addPatch(-0.025, -0.34, 0.032, 1.34, makeRoadMat, 0.10);
    addPatch(0.002, -0.34, 0.006, 1.34, yellowLineMat, 0.165, true, false);
    addPatch(-0.34, 0.908, 1.34, 0.958, makeRoadMat, 0.09);
    addPatch(0.045, 0.885, 0.425, 0.896, redTrailMat, 0.11);
    addPatch(0.505, 0.885, 0.855, 0.896, redTrailMat, 0.11);

    for (let u = -0.24; u < 1.24; u += 0.032) {
      addPatch(u, 0.052, u + 0.015, 0.0545, laneLineMat, 0.165, true, false);
      addPatch(u, 0.0835, u + 0.015, 0.086, laneLineMat, 0.165, true, false);
      addPatch(u, 0.9315, u + 0.015, 0.934, laneLineMat, 0.165, true, false);
    }
    for (let i = 0; i < 6; i++) {
      addPatch(0.330 + i * 0.007, 0.042, 0.334 + i * 0.007, 0.064, laneLineMat, 0.165, true, false);
      addPatch(0.330 + i * 0.007, 0.075, 0.334 + i * 0.007, 0.096, laneLineMat, 0.165, true, false);
      addPatch(0.445 + i * 0.007, 0.912, 0.449 + i * 0.007, 0.952, laneLineMat, 0.165, true, false);
    }

    const paverNorthGranite = (w, d) => makeTiledMat(northGraniteBundle, w, d, 5.8, 0.74);
    const paverCampusBrick = (w, d) => makeTiledMat(campusBrickBundle, w, d, 6.8, 0.84);
    const paverSouthConcrete = (w, d) => makeTiledMat(southConcreteBundle, w, d, 7.6, 0.80);

    addPatch(0.285, 0.097, 0.422, 0.210, paverNorthGranite, 0.115);
    addPatch(0.220, 0.210, 0.468, 0.295, paverNorthGranite, 0.11);
    addPatch(0.295, 0.155, 0.410, 0.158, yellowLineMat, 0.155, true, false);
    addPatch(0.305, 0.178, 0.400, 0.180, yellowLineMat, 0.155, true, false);
    addPatch(0.382, 0.415, 0.495, 0.562, paverCampusBrick, 0.11);
    addPatch(0.432, 0.722, 0.498, 0.908, paverSouthConcrete, 0.112);
    // Split east-west campus walkway around basketball courts & 400m track (ZERO path cutting across sports fields!)
    addPatch(0.055, 0.280, 0.486, 0.312, paverCampusBrick, 0.105);
    addPatch(0.818, 0.280, 0.855, 0.312, paverCampusBrick, 0.105);
    addPatch(0.168, 0.320, 0.210, 0.770, paverCampusBrick, 0.105);
    addPatch(0.206, 0.340, 0.232, 0.680, paverCampusBrick, 0.105); // West-of-lake walkway matching Photo 4 & 5!
    addPatch(0.475, 0.652, 0.845, 0.678, paverCampusBrick, 0.105);
    addPatch(0.495, 0.742, 0.845, 0.764, paverCampusBrick, 0.105);
    addPatch(0.448, 0.558, 0.484, 0.735, paverCampusBrick, 0.105);
    addPatch(0.088, 0.375, 0.185, 0.435, paverCampusBrick, 0.105);
    addPatch(0.088, 0.560, 0.185, 0.625, paverCampusBrick, 0.105);
    addPatch(0.165, 0.715, 0.255, 0.772, paverCampusBrick, 0.105);

    // Taiji Ecological Garden
    const gardenX = uvToX(0.475), gardenZ = uvToZ(0.625);
    const gardenPlaza = new THREE.Mesh(new THREE.CylinderGeometry(36, 36.5, 0.14, 40), paverCampusBrick(72, 72));
    gardenPlaza.position.set(gardenX, 0.08, gardenZ); gardenPlaza.receiveShadow = true; scene.add(gardenPlaza); groundPatches.push(gardenPlaza);
    const taijiLawnMat = new THREE.MeshStandardMaterial({ color: 0x417a36, roughness: 0.94 });
    const island1 = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 15.2, 0.32, 24), taijiLawnMat);
    island1.position.set(gardenX - 10, 0.18, gardenZ - 11); island1.scale.set(1.25, 1, 0.85); island1.rotation.y = 0.45; island1.receiveShadow = true;
    const island2 = new THREE.Mesh(new THREE.CylinderGeometry(15.0, 15.8, 0.32, 24), taijiLawnMat);
    island2.position.set(gardenX + 11, 0.18, gardenZ + 11); island2.scale.set(1.28, 1, 0.88); island2.rotation.y = 0.45; island2.receiveShadow = true;
    const centerDot = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 0.34, 20), taijiLawnMat);
    centerDot.position.set(gardenX - 4, 0.19, gardenZ + 6); centerDot.receiveShadow = true;
    scene.add(island1, island2, centerDot);

    function addPerimeterWall(u1, v1, u2, v2) {
      const x1 = uvToX(u1), z1 = uvToZ(v1), x2 = uvToX(u2), z2 = uvToZ(v2);
      const len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(x2 - x1, z2 - z1);
      const g = new THREE.Group(); g.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); g.rotation.y = ang;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.0, len), stonePlinthMat); plinth.position.y = 0.5;
      const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, len), metalFrameMat); railTop.position.y = 2.45;
      const railMid = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.10, len), metalFrameMat); railMid.position.y = 1.15;
      g.add(plinth, railTop, railMid);
      const piers = Math.max(2, Math.floor(len / 18));
      for (let i = 0; i <= piers; i++) {
        const zOff = -len / 2 + (len * i) / piers;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.75, 0.95), masonryPinkMat); pier.position.set(0, 1.375, zOff); pier.castShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.25, 1.18), creamWhiteMat); cap.position.set(0, 2.82, zOff);
        g.add(pier, cap);
      }
      scene.add(g);
    }
    addPerimeterWall(0.052, 0.132, 0.285, 0.132);
    addPerimeterWall(0.422, 0.132, 0.855, 0.132);
    addPerimeterWall(0.052, 0.132, 0.052, 0.865);
    addPerimeterWall(0.052, 0.865, 0.432, 0.865);
    addPerimeterWall(0.498, 0.865, 0.855, 0.865);
    addPerimeterWall(0.855, 0.132, 0.855, 0.865);

    // ---------------------------------------------------------------------
    // 5. TRUE 3D RECESSED-WINDOW ARCHITECTURAL BUILDER (Masonry Piers + Spandrel Aprons + Real Shadow Cavities!)
    // ---------------------------------------------------------------------
    function buildArchitecturalBlock(cfg) {
      const {
        u, v, du, dv, height,
        mat = baseTeachMat,
        trimMat = creamWhiteMat,
        pMat = masonryPinkMat,
        rotY = 0,
        floors = 5,
        isDorm = false,
        hasCorridor = false,
        hasEntrance = true,
        addRoofUnits = true,
        roofColorMat = roofMat
      } = cfg;

      const w = uLen(du), d = vLen(dv);
      const cx = uvToX(u), cz = uvToZ(v);
      const g = new THREE.Group(); g.position.set(cx, 0, cz); g.rotation.y = rotY;
      addAOSkirt(cx, cz, w, d, rotY);

      // 实体砖石主体外墙（不再把扁平窗户贴图糊满方块，所有窗户全部改为真实 3D 立体凹窗组件！）
      const wallMat = pMat.clone ? pMat : masonryPinkMat;

      // Stepped Stone Foundation Plinth
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 1.1, 0.95, d + 1.1), stonePlinthMat);
      plinth.position.y = 0.475; plinth.receiveShadow = true; g.add(plinth);

      // Solid Masonry Core Body (windows protrude & recess physically with real frames, mullions & glass!)
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, height, d), [wallMat, wallMat, roofColorMat, roofColorMat, wallMat, wallMat]);
      body.position.y = height / 2 + 0.35; body.castShadow = true; body.receiveShadow = true; g.add(body);

      const topY = height + 0.35;
      const floorH = height / floors;

      // TRUE 3D PROTRUDING MASONRY HORIZONTAL SPANDREL BANDS + FLOOR SLAB LEDGES (recesses EVERY window deep!)
      const spandrelGeo = new THREE.BoxGeometry(w + 0.56, 0.58, d + 0.56);
      const slabTrimGeo = new THREE.BoxGeometry(w + 0.84, 0.22, d + 0.84);
      for (let f = 1; f < floors; f++) {
        const fy = 0.35 + f * floorH;
        const sp = new THREE.Mesh(spandrelGeo, pMat); sp.position.y = fy - 0.14; sp.castShadow = true; sp.receiveShadow = true;
        const tr = new THREE.Mesh(slabTrimGeo, trimMat); tr.position.y = fy + 0.18; tr.castShadow = true;
        g.add(sp, tr);
      }

      // TRUE 3D PROTRUDING MASONRY VERTICAL PIERS BETWEEN EVERY BAY (~5.4m spacing!)
      const pCount = Math.max(3, Math.round(w / 5.4));
      for (let i = 0; i <= pCount; i++) {
        const ox = -w / 2 + (w * i) / pCount;
        const isEnd = (i === 0 || i === pCount);
        const pierW = isEnd ? 1.05 : 0.66;
        const pierD = isEnd ? 0.56 : 0.44;
        const pf = new THREE.Mesh(new THREE.BoxGeometry(pierW, height + 0.35, pierD), pMat);
        pf.position.set(ox, height / 2 + 0.45, d / 2 + pierD * 0.38); pf.castShadow = true; pf.receiveShadow = true;
        const pb = pf.clone(); pb.position.z = -d / 2 - pierD * 0.38;
        g.add(pf, pb);
      }

      // Queue Pooled Instanced TRUE 3D Recessed Window Assemblies (Frames + Mullions + Glass + Interior Depth!)
      const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
      const winH = Math.min(2.05, floorH * 0.58);
      if (w > 12 && floors >= 2) {
        const baySpan = w / pCount;
        const winW = Math.max(1.8, Math.min(3.4, baySpan - 1.35));
        for (let b = 0; b < pCount; b++) {
          const lx = -w / 2 + (b + 0.5) * baySpan;
          for (let f = 0; f < floors; f++) {
            const winCY = 0.35 + f * floorH + floorH * 0.52;
            const topEdgeY = winCY + winH * 0.5 + 0.14;
            const botSillY = winCY - winH * 0.5 - 0.10;
            [-1, 1].forEach((side) => {
              // 跳过一楼正门入口区域，留给立体门厅！
              if (hasEntrance && f === 0 && side === 1 && Math.abs(lx) < Math.min(5.6, w * 0.18)) return;
              const lz = side * (d / 2 + 0.04);
              winBayPositions.push({
                x: cx + lx * cosR + lz * sinR,
                y: winCY,
                z: cz - lx * sinR + lz * cosR,
                rotY: rotY + (side === 1 ? 0 : Math.PI),
                w: winW,
                h: winH
              });
              if (f >= 1) {
                const lzTrim = side * (d / 2 + 0.30);
                sunshadePositions.push({ x: cx + lx * cosR + lzTrim * sinR, y: topEdgeY, z: cz - lx * sinR + lzTrim * cosR, rotY });
                sillPositions.push({ x: cx + lx * cosR + lzTrim * sinR, y: botSillY, z: cz - lx * sinR + lzTrim * cosR, rotY });
              }
              if (f >= 1 && (b + f) % 2 === 0 && !isDorm && b < pCount - 1) {
                const pierX = -w / 2 + (b + 1) * baySpan;
                const acLz = side * (d / 2 + 0.46);
                acPositions.push({ x: cx + pierX * cosR + acLz * sinR, y: botSillY + 0.34, z: cz - pierX * sinR + acLz * cosR, rotY, side });
              }
            });
          }
        }
      }
      // 山墙端面同样布置真 3D 凹窗，四周无死角！
      if (d > 13 && floors >= 2) {
        const endBays = Math.max(2, Math.round(d / 6.2));
        const endSpan = d / endBays;
        const endWinW = Math.max(1.6, Math.min(2.9, endSpan - 1.5));
        for (let b = 0; b < endBays; b++) {
          const lz = -d / 2 + (b + 0.5) * endSpan;
          for (let f = 0; f < floors; f++) {
            const winCY = 0.35 + f * floorH + floorH * 0.52;
            [-1, 1].forEach((side) => {
              const lx = side * (w / 2 + 0.04);
              winBayPositions.push({
                x: cx + lx * cosR + lz * sinR,
                y: winCY,
                z: cz - lx * sinR + lz * cosR,
                rotY: rotY + (side === 1 ? Math.PI / 2 : -Math.PI / 2),
                w: endWinW,
                h: winH
              });
            });
          }
        }
      }

      // Rooftop Cornice & Deep Recessed Parapet Wall
      const topCornice = new THREE.Mesh(new THREE.BoxGeometry(w + 1.35, 0.58, d + 1.35), trimMat);
      topCornice.position.y = topY + 0.05; topCornice.castShadow = true; g.add(topCornice);
      const pH = 1.2, pT = 0.7;
      const pFront = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, pH, pT), pMat); pFront.position.set(0, topY + pH / 2 + 0.18, d / 2 - pT / 2);
      const pBack = pFront.clone(); pBack.position.z = -d / 2 + pT / 2;
      const pLeft = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, d + 0.5), pMat); pLeft.position.set(-w / 2 + pT / 2, topY + pH / 2 + 0.18, 0);
      const pRight = pLeft.clone(); pRight.position.x = w / 2 - pT / 2;
      g.add(pFront, pBack, pLeft, pRight);

      // True 3D Open-Air Teaching Corridors (with vertical columns, concrete half-wall, steel rail & warm ceiling lights!)
      if (hasCorridor && w > 22) {
        const corrGeo = new THREE.BoxGeometry(w - 0.8, 0.24, 1.65);
        const lowWallGeo = new THREE.BoxGeometry(w - 1.0, 0.75, 0.16);
        const topRailGeo = new THREE.BoxGeometry(w - 1.0, 0.08, 0.08);
        const lightStripGeo = new THREE.BoxGeometry(w * 0.72, 0.06, 0.22);
        for (let f = 1; f < floors; f++) {
          const fy = 0.35 + f * floorH;
          const slab = new THREE.Mesh(corrGeo, creamWhiteMat); slab.position.set(0, fy, d / 2 + 0.8); slab.castShadow = true;
          const lw = new THREE.Mesh(lowWallGeo, creamWhiteMat); lw.position.set(0, fy + 0.48, d / 2 + 1.54);
          const rTop = new THREE.Mesh(topRailGeo, silverMetalMat); rTop.position.set(0, fy + 1.15, d / 2 + 1.54);
          const lStrip = new THREE.Mesh(lightStripGeo, corridorLightMat); lStrip.position.set(0, fy - 0.14, d / 2 + 0.90);
          g.add(slab, lw, rTop, lStrip);
        }
        // Corridor outer vertical support columns
        const cCols = Math.max(3, Math.round(w / 9));
        for (let i = 0; i <= cCols; i++) {
          const col = new THREE.Mesh(new THREE.BoxGeometry(0.38, height - floorH, 0.38), creamWhiteMat);
          col.position.set(-w / 2 + 0.5 + ((w - 1.0) * i) / cCols, (height + floorH) / 2, d / 2 + 1.48);
          col.castShadow = true; g.add(col);
        }
      }

      // Corner galvanized steel rain downspouts & clamps (authentic architectural realism!)
      if (w > 18 && floors >= 3) {
        [[-w / 2 + 0.25, d / 2 + 0.30], [w / 2 - 0.25, d / 2 + 0.30], [-w / 2 + 0.25, -d / 2 - 0.30], [w / 2 - 0.25, -d / 2 - 0.30]].forEach(([dx, dz]) => {
          const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, height, 6), metalFrameMat);
          pipe.position.set(dx, height / 2 + 0.35, dz);
          g.add(pipe);
          for (let cy = 2.5; cy < height; cy += 3.6) {
            const clamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 6), silverMetalMat);
            clamp.position.set(dx, cy, dz);
            g.add(clamp);
          }
        });
      }

      // True 3D Dormitory Balconies with Divider Walls, Clothes-Drying Rails & Solar Water Heaters
      if (isDorm && w > 18) {
        const balSlab = new THREE.BoxGeometry(w + 0.4, 0.24, 1.25);
        const balWall = new THREE.BoxGeometry(w - 0.8, 0.92, 0.18);
        const dryRailGeo = new THREE.CylinderGeometry(0.025, 0.025, w - 1.4, 6);
        dryRailGeo.rotateZ(Math.PI / 2);
        const divCount = Math.max(3, Math.round(w / 7.5));
        for (let f = 1; f < floors; f++) {
          const fy = 0.35 + f * floorH;
          const sf = new THREE.Mesh(balSlab, creamWhiteMat); sf.position.set(0, fy, d / 2 + 0.52);
          const wf = new THREE.Mesh(balWall, creamWhiteMat); wf.position.set(0, fy + 0.48, d / 2 + 1.08);
          const sb = new THREE.Mesh(balSlab, creamWhiteMat); sb.position.set(0, fy, -d / 2 - 0.52);
          const dr = new THREE.Mesh(dryRailGeo, silverMetalMat); dr.position.set(0, fy + 1.52, d / 2 + 0.92);
          g.add(sf, wf, sb, dr);
        }
        for (let i = 1; i < divCount; i++) {
          const div = new THREE.Mesh(new THREE.BoxGeometry(0.18, height - floorH, 1.15), pMat);
          div.position.set(-w / 2 + (w * i) / divCount, (height + floorH) / 2, d / 2 + 0.55);
          g.add(div);
        }
      }

      // Entrance Portico with Steps, Steel Handrails, Downlights, Flower Planters & Glass Double-Door Frame!
      if (hasEntrance && w > 16) {
        const ew = Math.min(10.5, w * 0.3);
        const eSteps = new THREE.Mesh(new THREE.BoxGeometry(ew + 2.2, 0.65, 3.6), stonePlinthMat); eSteps.position.set(0, 0.325, d / 2 + 1.5);
        const eGlass = new THREE.Mesh(new THREE.BoxGeometry(ew * 0.72, 3.8, 0.30), darkGlassMat); eGlass.position.set(0, 2.2, d / 2 + 0.25);
        const eCanopy = new THREE.Mesh(new THREE.BoxGeometry(ew + 0.8, 0.48, 4.1), creamWhiteMat); eCanopy.position.set(0, 4.35, d / 2 + 1.8); eCanopy.castShadow = true;
        const cL = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.0, 12), creamWhiteMat); cL.position.set(-ew * 0.42, 2.35, d / 2 + 3.4);
        const cR = cL.clone(); cR.position.x = ew * 0.42;
        const doorW = ew * 0.72;
        const dTop = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.16, 0.14, 0.36), silverMetalMat); dTop.position.set(0, 4.05, d / 2 + 0.26);
        const dMidH = new THREE.Mesh(new THREE.BoxGeometry(doorW + 0.12, 0.10, 0.36), silverMetalMat); dMidH.position.set(0, 2.75, d / 2 + 0.26);
        const dCtr = new THREE.Mesh(new THREE.BoxGeometry(0.10, 3.7, 0.38), silverMetalMat); dCtr.position.set(0, 2.2, d / 2 + 0.26);
        const dL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.8, 0.36), silverMetalMat); dL.position.set(-doorW / 2, 2.2, d / 2 + 0.26);
        const dR = dL.clone(); dR.position.x = doorW / 2;
        const hL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.78, 8), silverMetalMat); hL.position.set(-0.26, 1.55, d / 2 + 0.46);
        const hR = hL.clone(); hR.position.x = 0.26;
        // 台阶两侧不锈钢扶手 + 雨棚底暖光射灯 + 门口石材花槽绿篱
        [-ew * 0.44, ew * 0.44].forEach((rx) => {
          const hrTop = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 2.8), silverMetalMat); hrTop.position.set(rx, 1.25, d / 2 + 2.4); hrTop.rotation.x = 0.22;
          const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.90, 6), silverMetalMat); p1.position.set(rx, 0.85, d / 2 + 1.2);
          const p2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6), silverMetalMat); p2.position.set(rx, 0.52, d / 2 + 3.4);
          g.add(hrTop, p1, p2);
        });
        [-ew * 0.22, ew * 0.22].forEach((lx) => {
          const dl = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.06, 10), corridorLightMat);
          dl.position.set(lx, 4.09, d / 2 + 2.4); g.add(dl);
        });
        [-ew * 0.66, ew * 0.66].forEach((px) => {
          const pBox = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 1.05), gateStoneMat); pBox.position.set(px, 0.275, d / 2 + 2.2); pBox.receiveShadow = true;
          const bush = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.52, 0.80), shrubBoxMat); bush.position.set(px, 0.72, d / 2 + 2.2); bush.castShadow = true;
          g.add(pBox, bush);
        });
        g.add(eSteps, eGlass, eCanopy, cL, cR, dTop, dMidH, dCtr, dL, dR, hL, hR);
      }

      // Rooftop Stairwell Penthouses + Metallic Parapet Coping + HVAC Chillers + Lightning Rods + Solar Arrays
      if (addRoofUnits && w > 12 && d > 8) {
        const capH = 0.14, capT = 0.82;
        const cpF = new THREE.Mesh(new THREE.BoxGeometry(w + 0.72, capH, capT), silverMetalMat); cpF.position.set(0, topY + pH + 0.22, d / 2 - pT / 2);
        const cpB = cpF.clone(); cpB.position.z = -d / 2 + pT / 2;
        const cpL = new THREE.Mesh(new THREE.BoxGeometry(capT, capH, d + 0.72), silverMetalMat); cpL.position.set(-w / 2 + pT / 2, topY + pH + 0.22, 0);
        const cpR = cpL.clone(); cpR.position.x = w / 2 - pT / 2;
        g.add(cpF, cpB, cpL, cpR);

        const uw = Math.min(6.8, w * 0.16), ud = Math.min(5.4, d * 0.34);
        const unit = new THREE.Mesh(new THREE.BoxGeometry(uw, 2.8, ud), pMat); unit.position.set(-w * 0.26, topY + 1.4, 0); unit.castShadow = true;
        const uDoor = new THREE.Mesh(new THREE.BoxGeometry(1.4, 2.1, 0.16), darkGlassMat); uDoor.position.set(-w * 0.26, topY + 1.05, ud / 2 + 0.05);
        const uCap = new THREE.Mesh(new THREE.BoxGeometry(uw + 0.65, 0.34, ud + 0.65), creamWhiteMat); uCap.position.set(-w * 0.26, topY + 2.9, 0);
        // 避雷针
        const lRod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 3.2, 6), silverMetalMat);
        lRod.position.set(-w * 0.26, topY + 4.6, 0);
        g.add(unit, uDoor, uCap, lRod);
        if (w > 28) {
          const unit2 = unit.clone(); unit2.position.x = w * 0.26;
          const uCap2 = uCap.clone(); uCap2.position.x = w * 0.26;
          const lRod2 = lRod.clone(); lRod2.position.x = w * 0.26;
          // 屋顶中央空调机组
          const hvac = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.35, 1.9), silverMetalMat); hvac.position.set(0, topY + 0.72, -d * 0.12); hvac.castShadow = true;
          const hFan = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 14), metalFrameMat); hFan.position.set(-0.72, topY + 1.42, -d * 0.12);
          const hFan2 = hFan.clone(); hFan2.position.x = 0.72;
          g.add(unit2, uCap2, lRod2, hvac, hFan, hFan2);
        }
        if (isDorm && w > 24) {
          const spMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, metalness: 0.78, roughness: 0.22, envMapIntensity: 1.3 });
          for (let sx = -w * 0.18; sx <= w * 0.18; sx += 4.5) {
            const pan = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.12, 2.2), spMat); pan.position.set(sx, topY + 1.1, 1.4); pan.rotation.x = 0.52;
            const tnk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 2.6, 10), silverMetalMat);
            tnk.rotation.z = Math.PI / 2; tnk.position.set(sx, topY + 1.68, 0.68); g.add(pan, tnk);
          }
        }
      }

      scene.add(g);
      addBoxCollider(cx, cz, w, d, height, rotY);
      return g;
    }

    // ---------------------------------------------------------------------
    // 6. HERO #1: MUSEUM-GRADE REAL NORTH GATE COMPLEX (Photos 1, 2, 3!)
    //    Includes 3D Visible Interior Floor Slabs behind Curtain-Wall Glass,
    //    3D Stacked Louver Blades, Guardhouse Interior Desk, Scissor Gate & Sculpted Boulder!
    // ---------------------------------------------------------------------
    function buildRealNorthGateComplex() {
      const gateCX = uvToX(0.353), gateCZ = uvToZ(0.208);
      const g = new THREE.Group(); g.position.set(gateCX, 0, gateCZ);
      const wingH = 17.6, wingD = vLen(0.044);

      function buildFlankingWing(side) {
        const wingW = side === -1 ? uLen(0.098) : uLen(0.088);
        const innerEdgeX = side * 19.2;
        const wingCX = innerEdgeX + side * (wingW / 2);
        const wg = new THREE.Group(); wg.position.set(wingCX, 0, 0);

        const m = baseNorthWingMat.clone();
        const rep = Math.max(2, Math.round(wingW / 24));
        ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap'].forEach((k) => {
          if (m[k]) { m[k] = m[k].clone(); m[k].needsUpdate = true; m[k].repeat.set(rep, 1); }
        });
        windowEmissiveMats.push(m);

        const brickW = wingW - 9.5, brickCX = side * 4.75;
        const brickBody = new THREE.Mesh(new THREE.BoxGeometry(brickW, wingH, wingD), [m, m, roofMat, roofMat, m, m]);
        brickBody.position.set(brickCX, wingH / 2, 0); brickBody.castShadow = true; brickBody.receiveShadow = true;
        wg.add(brickBody);
        for (let f = 1; f < 5; f++) {
          const fl = new THREE.Mesh(new THREE.BoxGeometry(brickW + 0.65, 0.30, wingD + 0.65), creamWhiteMat);
          fl.position.set(brickCX, f * (wingH / 5), 0); wg.add(fl);
        }

        // 5-Story Reflective Blue-Green Glass Curtain Atrium WITH REAL 3D VISIBLE INTERIOR FLOOR SLABS & COLUMNS!
        const atriumW = 9.8, atriumD = wingD - 1.2;
        const atriumCX = -side * (wingW / 2 - atriumW / 2);
        const interiorCoreMat = new THREE.MeshStandardMaterial({ color: 0xded9d0, roughness: 0.85 });
        for (let f = 0; f < 5; f++) {
          const slab = new THREE.Mesh(new THREE.BoxGeometry(atriumW - 0.5, 0.35, atriumD - 0.5), interiorCoreMat);
          slab.position.set(atriumCX, f * 3.42 + 0.25, 0);
          wg.add(slab);
          // Interior architectural column visible behind glass
          const ic = new THREE.Mesh(new THREE.BoxGeometry(0.65, 3.2, 0.65), interiorCoreMat);
          ic.position.set(atriumCX - side * 2.2, f * 3.42 + 1.8, -4.0);
          const ic2 = ic.clone(); ic2.position.z = 4.0;
          wg.add(ic, ic2);
        }

        const atrium = new THREE.Mesh(new THREE.BoxGeometry(atriumW, wingH - 0.6, atriumD), [gateGlassMat, gateGlassMat, roofMat, roofMat, gateGlassMat, gateGlassMat]);
        atrium.position.set(atriumCX, (wingH - 0.6) / 2, 0); atrium.castShadow = true; atrium.receiveShadow = true;
        wg.add(atrium);

        // Deep 3D Aluminum Curtain-Wall Grid Mullions
        for (let f = 1; f <= 4; f++) {
          const mullH = new THREE.Mesh(new THREE.BoxGeometry(atriumW + 0.28, 0.24, atriumD + 0.28), metalFrameMat);
          mullH.position.set(atriumCX, f * 3.42, 0); wg.add(mullH);
        }
        for (let i = -3; i <= 3; i++) {
          const mz = i * (atriumD / 7);
          const mullV = new THREE.Mesh(new THREE.BoxGeometry(0.20, wingH - 0.5, 0.20), metalFrameMat);
          mullV.position.set(atriumCX - side * (atriumW / 2 + 0.1), (wingH - 0.5) / 2, mz); wg.add(mullV);
        }

        const lobbyCanopy = new THREE.Mesh(new THREE.BoxGeometry(atriumW + 1.2, 0.55, 3.8), masonryPinkMat);
        lobbyCanopy.position.set(atriumCX, 4.1, wingD / 2 + 1.1); wg.add(lobbyCanopy);

        if (side === 1) {
          const calTex = T.createCalligraphyWallTexture([
            { text: '把全部精力', x: 0.72, y: 0.24, step: 62, size: 48 },
            { text: '和满腔真情献给', x: 0.48, y: 0.16, step: 56, size: 46 },
            { text: '教育', x: 0.26, y: 0.24, step: 62, size: 48 },
            { text: '—罗廷千', x: 0.26, y: 0.64, step: 28, size: 22 }
          ], '#d5a899');
          const calPanel = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 13.5), new THREE.MeshStandardMaterial({ map: calTex, roughness: 0.8 }));
          calPanel.position.set(atriumCX + 5.2, 10.0, wingD / 2 + 0.14); wg.add(calPanel);

          const calTex2 = T.createCalligraphyWallTexture([{ text: '求有知健体', x: 0.5, y: 0.2, step: 66, size: 52 }], '#d5a899');
          const calPanel2 = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 11.0), new THREE.MeshStandardMaterial({ map: calTex2, roughness: 0.8 }));
          // Mounted cleanly on the SOLID brick south wall — zero pink strip visible behind north glass curtain wall!
          calPanel2.position.set(atriumCX + 12.2, 10.0, wingD / 2 + 0.14); wg.add(calPanel2);
        }

        const topSlab = new THREE.Mesh(new THREE.BoxGeometry(wingW + 1.2, 0.9, wingD + 1.2), masonryPinkMat);
        topSlab.position.set(0, wingH + 0.35, 0); topSlab.castShadow = true; wg.add(topSlab);

        g.add(wg);
        addAOSkirt(gateCX + wingCX, gateCZ, wingW, wingD, 0);
        addBoxCollider(gateCX + wingCX, gateCZ, wingW, wingD, wingH, 0);

        // Cantilevered Roof Arm + Crisp White Two-Way Coffered Grid Ceiling (matches Photo 2!)
        const cantileverLen = 9.4, armCX = side * (19.2 - cantileverLen / 2 + 0.6);
        const arm = new THREE.Mesh(new THREE.BoxGeometry(cantileverLen, 1.35, wingD - 0.8), masonryPinkMat);
        arm.position.set(armCX, wingH + 0.2, 0); arm.castShadow = true;
        const soffit = new THREE.Mesh(new THREE.BoxGeometry(cantileverLen - 0.8, 0.22, wingD - 1.6), brightWhiteSoffitMat);
        soffit.position.set(armCX, wingH - 0.52, 0); g.add(arm, soffit);
        for (let bz = -6; bz <= 6; bz += 4) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(cantileverLen - 1.0, 0.38, 0.34), brightWhiteSoffitMat);
          rib.position.set(armCX, wingH - 0.68, bz); g.add(rib);
        }
        for (let bx = -2.8; bx <= 2.8; bx += 2.8) {
          const longRib = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, wingD - 2.0), brightWhiteSoffitMat);
          longRib.position.set(armCX + bx, wingH - 0.68, 0); g.add(longRib);
        }

        // Front & Back Tilted Dark-Brown Mega-Piers with 28 Real 3D Horizontal Louver Blades!
        [-5.6, 5.6].forEach((pz) => {
          const pierX = side * 12.6;
          const pGroup = new THREE.Group(); pGroup.position.set(pierX, 0, pz); pGroup.rotation.z = side * 0.055;
          const core = new THREE.Mesh(new THREE.BoxGeometry(2.85, wingH + 0.2, 3.25), brownSlatsMat);
          core.position.y = wingH / 2; core.castShadow = true; core.receiveShadow = true; pGroup.add(core);
          const bladeGeo = new THREE.BoxGeometry(3.42, 0.24, 3.82);
          for (let by = 0.5; by < wingH - 0.2; by += 0.62) {
            const blade = new THREE.Mesh(bladeGeo, darkBrownBladeMat); blade.position.y = by; pGroup.add(blade);
          }
          g.add(pGroup);
          addBoxCollider(gateCX + pierX, gateCZ + pz, 3.3, 3.7, wingH, 0);
        });
      }

      buildFlankingWing(-1);
      buildFlankingWing(1);

      // 4 Tall Granite Pillars + Recessed Stone Seam Grooves + 4 Jade-Green Finned Lantern Crowns
      const colXDist = 8.4, colZDist = 4.6, colH = 16.5, lanternBaseY = 16.5;
      [
        { x: -colXDist, z: -colZDist, front: true, side: -1 },
        { x:  colXDist, z: -colZDist, front: true, side:  1 },
        { x: -colXDist, z:  colZDist, front: false, side: -1 },
        { x:  colXDist, z:  colZDist, front: false, side:  1 }
      ].forEach((c) => {
        const pg = new THREE.Group(); pg.position.set(c.x, 0, c.z); pg.rotation.z = -c.side * 0.042;
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.78, colH, 1.98), gateStoneMat);
        shaft.position.y = colH / 2; shaft.castShadow = true; shaft.receiveShadow = true;
        // Subtle 3D horizontal stone cladding reveal bands up the granite column
        for (let gy = 2.0; gy < colH - 0.5; gy += 1.65) {
          const groove = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.05, 2.02), stonePlinthMat);
          groove.position.y = gy; pg.add(groove);
        }
        const foot = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.95, 2.45), stonePlinthMat); foot.position.y = 0.475;
        const collar1 = new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.44, 2.42), jadeFinMat); collar1.position.y = lanternBaseY + 0.2;
        const collar2 = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.38, 2.52), jadeFinMat); collar2.position.y = lanternBaseY + 0.85;
        const lanternBox = new THREE.Mesh(new THREE.BoxGeometry(1.86, 3.85, 1.96), jadeGlassMat); lanternBox.position.y = lanternBaseY + 2.95; lanternBox.castShadow = true;
        const finN = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.15, 0.56), jadeFinMat); finN.position.set(0, lanternBaseY + 3.18, -1.14);
        const finS = finN.clone(); finS.position.z = 1.14;
        const finW = new THREE.Mesh(new THREE.BoxGeometry(0.56, 5.15, 0.32), jadeFinMat); finW.position.set(-1.1, lanternBaseY + 3.18, 0);
        const finE = finW.clone(); finE.position.x = 1.1;
        const topCap = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.36, 2.14), jadeFinMat); topCap.position.y = lanternBaseY + 4.98;
        pg.add(shaft, foot, collar1, collar2, lanternBox, finN, finS, finW, finE, topCap);

        if (c.front) {
          const coup = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 8.6), new THREE.MeshStandardMaterial({ map: T.createGateCoupletTexture(c.side === 1 ? '求有知健体百年树人' : '达喻事明理桃李芬芳'), roughness: 0.45 }));
          coup.position.set(0, 5.6, -1.03); coup.rotation.y = Math.PI; pg.add(coup);
          const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x99f6e4, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }));
          sp.position.set(c.x, lanternBaseY + 3.0, c.z); sp.scale.set(11, 11, 1); g.add(sp); lampGlowSprites.push(sp);
        }
        // Architectural warm uplight wall-washer at base of each North Gate granite column!
        const washFix = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.36), metalFrameMat);
        washFix.position.set(0, 0.16, c.front ? -1.42 : 1.42);
        const washLens = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.22), corridorLightMat);
        washLens.position.set(0, 0.24, c.front ? -1.42 : 1.42);
        pg.add(washFix, washLens);
        const washSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd28a, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }));
        washSp.position.set(c.x, 1.8, c.z + (c.front ? -1.55 : 1.55));
        washSp.scale.set(6.5, 9.0, 1);
        g.add(washSp); lampGlowSprites.push(washSp);

        g.add(pg);
        addBoxCollider(gateCX + c.x, gateCZ + c.z, 2.0, 2.2, 16, 0);
      });

      [-colXDist, colXDist].forEach((cx) => {
        const tie = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.35, colZDist * 2 + 0.8), gateStoneMat); tie.position.set(cx * 0.94, 15.6, 0);
        const tieTop = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.35, colZDist * 2 + 1.0), jadeFinMat); tieTop.position.set(cx * 0.94, 16.35, 0);
        g.add(tie, tieTop);
      });

      // Main Suspended Lintel Beam with Embossed Gold 「镇  平  一  高」
      const lintelW = 28.6, lintelD = colZDist * 2 + 1.2;
      const lintelFaceMat = new THREE.MeshStandardMaterial({
        map: T.createNorthGateLintelTexture(),
        roughness: 0.44, metalness: 0.25,
        emissive: new THREE.Color(0x000000), emissiveMap: T.createNorthGateLintelTexture(), emissiveIntensity: 0.32
      });
      windowEmissiveMats.push(lintelFaceMat);
      const lintelUpper = new THREE.Mesh(new THREE.BoxGeometry(lintelW, 1.95, lintelD), [gateStoneMat, gateStoneMat, gateStoneMat, darkBrownSoffitMat, lintelFaceMat, lintelFaceMat]);
      lintelUpper.position.set(0, 12.88, 0); lintelUpper.castShadow = true; lintelUpper.receiveShadow = true;
      const lintelTopCap = new THREE.Mesh(new THREE.BoxGeometry(lintelW + 0.55, 0.24, lintelD + 0.55), creamWhiteMat); lintelTopCap.position.set(0, 13.95, 0);
      const lintelLower = new THREE.Mesh(new THREE.BoxGeometry(lintelW - 1.2, 1.3, lintelD - 0.5), darkBrownSoffitMat); lintelLower.position.set(0, 11.25, 0); lintelLower.castShadow = true;
      g.add(lintelUpper, lintelTopCap, lintelLower);

      for (let ox = -9; ox <= 9; ox += 4.5) {
        const dl = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.08, 12), new THREE.MeshBasicMaterial({ color: 0xfff5d6 }));
        dl.position.set(ox, 10.58, 0); g.add(dl);
      }

      // Realistic Crossing Scissor-Lattice Retractable Gate + Turnstiles + Safety Bollards
      function addScissorFence(x1, x2, zPos) {
        const len = Math.abs(x2 - x1), mx = (x1 + x2) / 2;
        const railT = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.22), silverMetalMat); railT.position.set(mx, 1.52, zPos);
        const railB = new THREE.Mesh(new THREE.BoxGeometry(len, 0.16, 0.28), silverMetalMat); railB.position.set(mx, 0.22, zPos);
        g.add(railT, railB);
        const bars = Math.floor(len / 0.85);
        for (let i = 0; i <= bars; i++) {
          const bx = x1 + (x2 - x1) * (i / bars);
          const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.35, 0.08), silverMetalMat); bar.position.set(bx, 0.88, zPos);
          g.add(bar);
          if (i < bars) {
            const diag = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.2, 0.05), silverMetalMat);
            diag.position.set(bx + 0.42, 0.88, zPos); diag.rotation.z = 0.65;
            const diag2 = diag.clone(); diag2.rotation.z = -0.65;
            g.add(diag, diag2);
          }
        }
      }
      addScissorFence(-13.2, -2.8, -5.2);
      addScissorFence(2.8, 14.5, -5.2);
      [-2.8, 2.8, -8.5, 8.5].forEach((tx) => {
        const tp = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.65, 0.85), silverMetalMat); tp.position.set(tx, 0.825, -5.2); tp.castShadow = true; g.add(tp);
      });
      [-6.2, -10.2].forEach((bx) => {
        const bSign = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.45, 0.12), new THREE.MeshStandardMaterial({ map: T.createSignTexture('校园安全须知', { bg: '#1d4ed8', fg: '#ffffff', w: 256, h: 256, fontSize: 0.18 }) }));
        bSign.position.set(bx, 0.9, -5.75); g.add(bSign);
      });

      // Detailed Modern Glass Security Guardhouse WITH Visible Interior Desk, Monitor & CCTV Pole!
      const gh = new THREE.Group(); gh.position.set(-13.6, 0, -6.2);
      const ghBase = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.45, 5.0), stonePlinthMat); ghBase.position.y = 0.225;
      const ghLowerWall = new THREE.Mesh(new THREE.BoxGeometry(6.6, 1.05, 4.4), metalFrameMat); ghLowerWall.position.y = 0.95; ghLowerWall.castShadow = true;
      // Interior security desk + monitor visible through transparent glass
      const desk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.85, 1.2), woodMat); desk.position.set(0, 0.88, -0.8);
      const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.08), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x1d4ed8, emissiveIntensity: 0.45 }));
      monitor.position.set(0.2, 1.62, -0.85);
      const ghGlass = new THREE.Mesh(new THREE.BoxGeometry(6.55, 1.95, 4.35), clearGlassMat); ghGlass.position.y = 2.42;
      // Corner aluminum frame posts
      [[-3.25, -2.15], [3.25, -2.15], [-3.25, 2.15], [3.25, 2.15], [0, -2.15]].forEach(([px, pz]) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.1, 0.14), metalFrameMat); post.position.set(px, 2.42, pz); gh.add(post);
      });
      const ghCanopy = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.56, 5.8), silverMetalMat); ghCanopy.position.set(1.0, 3.65, 0); ghCanopy.castShadow = true;
      const ghTrim = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.16, 6.0), metalFrameMat); ghTrim.position.set(1.0, 3.98, 0);
      // Glowing LED Scrolling Message Board along Guardhouse Front Fascia!
      const ledTex = T.createLedBannerTexture('镇平县第一高级中学欢迎您 · 求有知健体 达喻事明理 · 祝同学们学业有成 · ');
      const ledMat = new THREE.MeshBasicMaterial({ map: ledTex });
      const ledFrame = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.56, 0.14), metalFrameMat);
      ledFrame.position.set(1.0, 3.68, -2.92);
      const ledScreen = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 0.42), ledMat);
      ledScreen.position.set(1.0, 3.68, -3.00); ledScreen.rotation.y = Math.PI;
      updatables.push((dt) => { ledTex.offset.x = (ledTex.offset.x + dt * 0.052) % 1.0; });
      gh.add(ledFrame, ledScreen);
      // CCTV camera mast on guardhouse roof corner (visible in Photos 1 & 3!)
      const camPole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 2.2, 8), silverMetalMat); camPole.position.set(4.5, 4.9, -2.2);
      const camHead = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.22, 0.45), creamWhiteMat); camHead.position.set(4.5, 5.95, -2.35);
      gh.add(ghBase, ghLowerWall, desk, monitor, ghGlass, ghCanopy, ghTrim, camPole, camHead);
      g.add(gh);
      addBoxCollider(gateCX - 13.6, gateCZ - 6.2, 6.8, 4.6, 3.8, 0);

      // Organically Sculpted Natural Rock Boulder 「镇平第一高级中学」 (1K Normal-Mapped + Left-to-Right UV!)
      const rockGroup = new THREE.Group(); rockGroup.position.set(16.2, 0, -7.8);
      const boulderBundle = T.createBoulderSignTexture();
      const rockFaceMat = new THREE.MeshStandardMaterial({ map: boulderBundle.map, normalMap: boulderBundle.normalMap, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 0.88 });
      const rockSideMat = new THREE.MeshStandardMaterial({ color: 0x9b8e82, normalMap: boulderBundle.normalMap, normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.92 });
      const rShape = new THREE.Shape();
      rShape.moveTo(-5.8, 0); rShape.lineTo(-5.4, 1.4); rShape.quadraticCurveTo(-4.1, 2.3, -2.5, 2.6);
      rShape.quadraticCurveTo(-1.0, 2.2, 0.6, 3.3); rShape.quadraticCurveTo(2.4, 3.8, 3.9, 2.7);
      rShape.quadraticCurveTo(5.1, 2.1, 5.8, 0.9); rShape.lineTo(5.8, 0); rShape.closePath();
      const rGeo = new THREE.ExtrudeGeometry(rShape, { depth: 2.3, bevelEnabled: true, bevelThickness: 0.45, bevelSize: 0.35, bevelSegments: 4 });
      rGeo.translate(0, 0, -1.15);
      const posAttr = rGeo.attributes.position, uvAttr = rGeo.attributes.uv;
      for (let i = 0; i < posAttr.count; i++) uvAttr.setXY(i, 1.0 - (posAttr.getX(i) + 5.8) / 11.6, posAttr.getY(i) / 3.8);
      uvAttr.needsUpdate = true;
      const rockMesh = new THREE.Mesh(rGeo, [rockFaceMat, rockSideMat]); rockMesh.castShadow = true; rockMesh.receiveShadow = true;
      const rockCurb = new THREE.Mesh(new THREE.BoxGeometry(12.6, 0.32, 3.6), stonePlinthMat); rockCurb.position.y = 0.16; rockCurb.receiveShadow = true;
      rockGroup.add(rockCurb, rockMesh); g.add(rockGroup);
      addBoxCollider(gateCX + 16.2, gateCZ - 7.8, 12.2, 3.2, 3.8, 0);

      // Red Lanterns + Inner Red Ceremonial Archway + Cut-out Red Core Values Lettering
      const lanternMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, emissive: 0x991b1b, emissiveIntensity: 0.4, roughness: 0.5 });
      [-4.8, -3.2, 3.2, 4.8].forEach((lx) => {
        const lt = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), lanternMat); lt.position.set(lx, 3.6, 5.2); lt.scale.set(1, 0.82, 1); g.add(lt);
      });
      const redArch = new THREE.Group(); redArch.position.set(0, 0, 27.5);
      [-5.2, 5.2].forEach((rx) => { const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 5.6, 0.95), redArchMat); col.position.set(rx, 2.8, 0); col.castShadow = true; redArch.add(col); });
      const archTex = T.createSignTexture('这里是塑造人生成就梦想的精神圣地', { bg: '#b91c1c', fg: '#ffffff', w: 1024, h: 128, fontSize: 0.36 });
      const archBeam = new THREE.Mesh(new THREE.BoxGeometry(12.6, 1.45, 1.15), [redArchMat, redArchMat, redArchMat, redArchMat, new THREE.MeshStandardMaterial({ map: archTex }), new THREE.MeshStandardMaterial({ map: archTex })]);
      archBeam.position.set(0, 5.9, 0); archBeam.castShadow = true; redArch.add(archBeam); g.add(redArch);

      const coreTex = T.createSignTexture('富强  民主  文明  和谐  自由  平等  公正  法治  爱国  敬业  诚信  友善', { transparent: true, fg: '#c81e1e', stroke: '#f8fafc', w: 2048, h: 128, fontSize: 0.44 });
      const coreSign = new THREE.Mesh(new THREE.PlaneGeometry(46, 2.8), new THREE.MeshBasicMaterial({ map: coreTex, transparent: true, alphaTest: 0.15, side: THREE.DoubleSide }));
      coreSign.position.set(2.5, 9.8, 48.0); coreSign.rotation.y = Math.PI; g.add(coreSign);

      // North Gate Smart Vehicle Boom Barriers (Red-and-White Striped) & Reflective Traffic Cones!
      const barBaseMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.38, metalness: 0.35 });
      const barRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
      const barWhtMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
      const coneMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
      [
        { bx: -8.6, bz: -7.8, dir: 1 },
        { bx:  3.6, bz: -5.8, dir: -1 }
      ].forEach(({ bx, bz, dir }) => {
        const bg = new THREE.Group(); bg.position.set(bx, 0, bz);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.18, 0.42), barBaseMat); cab.position.y = 0.59; cab.castShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.12, 0.46), metalFrameMat); cap.position.y = 1.22;
        const armPivot = new THREE.Group(); armPivot.position.set(0, 1.02, 0);
        armPivot.rotation.z = dir * 0.74; // 斜抬 ~42° 确保人车畅通
        for (let k = 0; k < 6; k++) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.11, 0.08), k % 2 === 0 ? barRedMat : barWhtMat);
          seg.position.x = dir * (0.42 + k * 0.75);
          armPivot.add(seg);
        }
        bg.add(cab, cap, armPivot);
        g.add(bg);
      });
      [[-7.8, -9.2], [-10.0, -9.2], [5.8, -6.8], [7.6, -6.8]].forEach(([cx, cz]) => {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.68, 12), coneMat); cone.position.set(cx, 0.34, cz); cone.castShadow = true;
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.14, 12), barWhtMat); band.position.set(cx, 0.38, cz);
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.42), metalFrameMat); base.position.set(cx, 0.025, cz);
        g.add(base, cone, band);
      });

      // Photo 2 Real Detail: 4 Square Granite Tree Pits on Open Inner East Plaza (south of East Wing)!
      [[-32, 23], [-24, 23], [-16, 23], [-28, 31]].forEach(([px, pz]) => {
        const curb = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.28, 2.8), gateStoneMat);
        curb.position.set(px, 0.14, pz); curb.receiveShadow = true;
        const soil = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.29, 2.2), new THREE.MeshStandardMaterial({ color: 0x4b3b2e, roughness: 0.96 }));
        soil.position.set(px, 0.145, pz);
        g.add(curb, soil);
      });

      // Campus Student Bike / E-Bike Shelter clearly visible on open inner east plaza!
      const shelter = new THREE.Group(); shelter.position.set(-40, 0, 29);
      const sRoofGeo = new THREE.CylinderGeometry(3.2, 3.2, 16, 16, 1, true, -Math.PI * 0.35, Math.PI * 0.70);
      sRoofGeo.rotateZ(Math.PI / 2);
      const sRoof = new THREE.Mesh(sRoofGeo, new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.56, side: THREE.DoubleSide, roughness: 0.2 }));
      sRoof.position.y = 0.3; shelter.add(sRoof);
      [-7.2, -2.4, 2.4, 7.2].forEach((bx) => {
        [-1.8, 1.8].forEach((bz) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.5, 8), metalFrameMat);
          post.position.set(bx, 1.25, bz); post.castShadow = true; shelter.add(post);
        });
      });
      const bikeMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.6 });
      const wheelBikeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
      for (let i = -6.2; i <= 6.2; i += 1.25) {
        const w1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.04, 6, 12), wheelBikeMat); w1.position.set(i, 0.36, -0.5);
        const w2 = w1.clone(); w2.position.z = 0.55;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.45, 1.05), bikeMat); bar.position.set(i, 0.72, 0.0);
        const handle = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.06), silverMetalMat); handle.position.set(i, 0.96, -0.45);
        shelter.add(w1, w2, bar, handle);
      }
      g.add(shelter);

      // Ceremonial Trio of Waving Flagpoles inside North Gate Plaza (East side of Red Arch!)
      const fgGroup = new THREE.Group(); fgGroup.position.set(18.5, 0, 25.5);
      const fpDaisN = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.32, 3.2), gateStoneMat); fpDaisN.position.y = 0.16; fgGroup.add(fpDaisN);
      [
        { fx: -2.8, h: 10.5, col: 0x1d4ed8 },
        { fx:  0.0, h: 12.6, col: 0xdc2626 },
        { fx:  2.8, h: 10.5, col: 0x1d4ed8 }
      ].forEach((f, idx) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, f.h, 8), silverMetalMat); pole.position.set(f.fx, f.h / 2 + 0.32, 0); pole.castShadow = true;
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.2 }));
        finial.position.set(f.fx, f.h + 0.38, 0);
        const fGeoN = new THREE.PlaneGeometry(2.4, 1.55, 8, 4);
        const fBase = Float32Array.from(fGeoN.attributes.position.array);
        const flagN = new THREE.Mesh(fGeoN, new THREE.MeshStandardMaterial({ color: f.col, side: THREE.DoubleSide, roughness: 0.58 }));
        flagN.position.set(f.fx + 1.22, f.h - 0.55, 0);
        updatables.push((_, elapsed) => {
          const pos = fGeoN.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const bx = fBase[i * 3], by = fBase[i * 3 + 1];
            pos.setZ(i, Math.sin(bx * 1.8 - elapsed * 4.2 + idx * 1.1 + by * 0.4) * 0.20 * ((bx + 1.2) / 2.4));
          }
          pos.needsUpdate = true; fGeoN.computeVertexNormals();
        });
        fgGroup.add(pole, finial, flagN);
      });
      g.add(fgGroup);

      scene.add(g);
      registerLandmark('north_gate', '镇平一高北门', '玉绿四柱灯冠校门、3D 实体深棕百叶斜柱、蓝绿玻璃幕墙内景楼层、自然巨石与红门翠竹', 0.357, 0.104, Math.PI, 24, true, 0.353, 0.205);
    }
    buildRealNorthGateComplex();

    // ---------------------------------------------------------------------
    // 7. ALL CAMPUS BUILDINGS + ANIMATED 3D CLOCK TOWER + 3D WHITE-LOUVERED LIBRARY
    // ---------------------------------------------------------------------
    buildArchitecturalBlock({ u: 0.116, v: 0.228, du: 0.056, dv: 0.072, height: 33, floors: 10, mat: baseTowerMat, pMat: masonryPinkMat, isDorm: true });
    buildArchitecturalBlock({ u: 0.178, v: 0.232, du: 0.044, dv: 0.062, height: 29, floors: 9, mat: baseTowerMat, pMat: masonryPinkMat, isDorm: true });
    registerLandmark('admin', '西北高层综合公寓', '10–11 层暖红砖高层建筑群，配立体分户阳台与屋顶太阳能', 0.145, 0.295, 0, 38, true, 0.135, 0.230);

    // Fan-Shaped Grand Auditorium (FULLY ENTERABLE!) + REAL-TIME ANIMATED 3D CLOCK TOWER
    (function buildAuditoriumAndClockTower() {
      const cx = uvToX(0.392), cz = uvToZ(0.376);
      const g = new THREE.Group(); g.position.set(cx, 0, cz);
      addAOSkirt(cx, cz, 94, 44, 0);

      const sh = new THREE.Shape();
      sh.moveTo(-47, -20); sh.quadraticCurveTo(-18, 22, 46, 20); sh.lineTo(48, -20); sh.closePath();

      // 屋顶檐口与金属肋屋顶保持标志性扇形外观（高悬在 y=14.1m 之上，下方留出完整挑高可进入礼堂大厅！）
      const steps = new THREE.Mesh(new THREE.BoxGeometry(62, 0.22, 5.2), stonePlinthMat); steps.position.set(2, 0.11, 19.6); steps.receiveShadow = true;
      const fasciaGeo = new THREE.ExtrudeGeometry(sh, { depth: 1.9, bevelEnabled: true, bevelThickness: 0.5, bevelSize: 1.8, bevelSegments: 2 }); fasciaGeo.rotateX(-Math.PI / 2);
      const fascia = new THREE.Mesh(fasciaGeo, terracottaOrangeMat); fascia.position.y = 14.1; fascia.castShadow = true;
      const roofGeo = new THREE.ExtrudeGeometry(sh, { depth: 1.2, bevelEnabled: false }); roofGeo.rotateX(-Math.PI / 2);
      const roofMesh = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.34, metalness: 0.34, envMapIntensity: 1.3 }));
      roofMesh.position.y = 16.0; roofMesh.castShadow = true;
      g.add(steps, fascia, roofMesh);

      // Clip every roof metal rib strictly to the EXACT curved fan boundary
      const ribMat = new THREE.MeshStandardMaterial({ color: 0xc59a74, roughness: 0.42, metalness: 0.38 });
      const shPts = sh.getPoints(72);
      for (let rx = -30; rx <= 40; rx += 11) {
        let minZ = 999, maxZ = -999;
        for (let i = 0; i < shPts.length; i++) {
          const p0 = shPts[i], p1 = shPts[(i + 1) % shPts.length];
          if ((p0.x <= rx && p1.x >= rx) || (p1.x <= rx && p0.x >= rx)) {
            if (Math.abs(p1.x - p0.x) > 0.001) {
              const t = (rx - p0.x) / (p1.x - p0.x);
              const wz = -(p0.y + (p1.y - p0.y) * t);
              if (wz < minZ) minZ = wz;
              if (wz > maxZ) maxZ = wz;
            }
          }
        }
        const span = maxZ - minZ - 2.6;
        if (span > 4.0) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, span), ribMat);
          rib.position.set(rx, 17.28, (minZ + maxZ) * 0.5);
          g.add(rib);
        }
      }
      // 外圈白色通高柱廊（南侧正门入口 lx ≈ +10 留空方便自由进出！）
      for (let t = 0.04; t <= 0.96; t += 0.055) {
        const p = sh.getPoint(t);
        const wz = -p.y;
        if (wz > 14.0 && Math.abs(p.x - 10.0) < 4.5) continue;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.45, 13.8, 12), creamWhiteMat);
        col.position.set(p.x, 7.0, wz); col.castShadow = true; g.add(col);
      }

      // ===== 学术报告厅真实可进入精装室内（严丝合缝内嵌于扇形屋顶下：lx ∈ [-8, +28], lz ∈ [-11.2, +16.4]！）=====
      const hallCX = 10.0, hallW = 36, hallD = 27.6, hallH = 13.8;
      const hallMinX = hallCX - hallW / 2, hallMaxX = hallCX + hallW / 2;
      const hallMinZ = -11.2, hallMaxZ = 16.4;
      const audFloorY = 0.20;
      const audBoxes = [];
      const addAudBox = (x1, x2, z1, z2, y1 = 0, y2 = hallH) => {
        audBoxes.push({ minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2), minY: y1, maxY: y2 });
      };

      const marbleAudMat = new THREE.MeshStandardMaterial({ map: T.createMarbleFloorTexture(8, 5), roughness: 0.24, metalness: 0.10 });
      const audWallMat = new THREE.MeshStandardMaterial({ color: 0xe6dcd0, normalMap: plasterNormalMap, normalScale: new THREE.Vector2(0.85, 0.85), roughness: 0.82 });
      const acousticWoodMat = new THREE.MeshStandardMaterial({ map: indoorWoodWalnutBundle.map, normalMap: indoorWoodWalnutBundle.normalMap, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.54 });
      const redCarpetMat = new THREE.MeshStandardMaterial({ color: 0x9f1239, normalMap: plasterNormalMap, normalScale: new THREE.Vector2(1.3, 1.3), roughness: 0.92 });
      const velvetRedMat = new THREE.MeshStandardMaterial({ color: 0x881337, normalMap: plasterNormalMap, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.84 });
      const stageWoodMat = new THREE.MeshStandardMaterial({ map: indoorWoodOakBundle.map, normalMap: indoorWoodOakBundle.normalMap, normalScale: new THREE.Vector2(1.15, 1.15), roughness: 0.36, metalness: 0.08 });
      const audCeilingMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, normalMap: plasterNormalMap, roughness: 0.84 });
      const warmSpotMat = new THREE.MeshStandardMaterial({ color: 0xfffbeb, emissive: 0xfde68a, emissiveIntensity: 1.95, roughness: 0.18 });
      // 学术报告厅动态室内暖光点光源（仅当主角进入或靠近时自动点亮，兼顾电影光影与 60FPS！）
      [[-4, 10.5, -5.5], [4, 10.5, -5.5], [0, 9.5, 5.5]].forEach(([lx, ly, lz]) => {
        const pl = new THREE.PointLight(0xffebc2, 0.0, 38, 1.35);
        pl.position.set(cx + hallCX + lx, ly, cz + lz);
        scene.add(pl);
        indoorPointLights.push({ light: pl, x: cx + hallCX, z: cz + 2.0, radius: 34, maxInt: 3.4 });
      });

      // 礼堂局部容器（相对 hallCX 居中，简化全部坐标并 100% 藏在扇形屋面下方！）
      const hGrp = new THREE.Group();
      hGrp.position.x = hallCX;
      g.add(hGrp);

      // 地面、红毯中轴走道与挑高声学吊顶
      const audFloor = new THREE.Mesh(new THREE.BoxGeometry(hallW, 0.20, hallD), marbleAudMat);
      audFloor.position.set(0, 0.10, (hallMinZ + hallMaxZ) * 0.5); audFloor.receiveShadow = true;
      const centerCarpet = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.03, 18.2), redCarpetMat);
      centerCarpet.position.set(0, audFloorY + 0.015, 6.8); centerCarpet.receiveShadow = true;
      const audCeil = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.6, 0.45, hallD + 0.6), audCeilingMat);
      audCeil.position.set(0, hallH, (hallMinZ + hallMaxZ) * 0.5);
      hGrp.add(audFloor, centerCarpet, audCeil);

      const wThick = 0.65;
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(hallW + 0.6, hallH, wThick), acousticWoodMat);
      backWall.position.set(0, hallH / 2, hallMinZ); backWall.castShadow = true; hGrp.add(backWall);
      addAudBox(hallMinX - 0.4, hallMaxX + 0.4, hallMinZ - 0.5, hallMinZ + 0.45);
      [-1, 1].forEach((s) => {
        const sx = s * (hallW / 2);
        const sw = new THREE.Mesh(new THREE.BoxGeometry(wThick, hallH, hallD), audWallMat);
        sw.position.set(sx, hallH / 2, (hallMinZ + hallMaxZ) * 0.5); sw.castShadow = true; hGrp.add(sw);
        for (let rz = hallMinZ + 2.5; rz <= hallMaxZ - 2.5; rz += 2.6) {
          const rib = new THREE.Mesh(new THREE.BoxGeometry(0.18, hallH - 2.0, 0.42), acousticWoodMat);
          rib.position.set(sx - s * 0.36, hallH / 2, rz); hGrp.add(rib);
        }
        addAudBox(hallCX + sx - 0.45, hallCX + sx + 0.45, hallMinZ, hallMaxZ);
      });
      // 南面入口墙（左右透明幕墙 + 中央 5.4m 宽敞门洞 + 敞开双扇玻璃门 + 门楣）
      const doorHalf = 2.7;
      [-1, 1].forEach((s) => {
        const segW = hallW / 2 - doorHalf;
        const segCX = s * (doorHalf + segW / 2);
        const lowerW = new THREE.Mesh(new THREE.BoxGeometry(segW, 1.1, wThick), creamWhiteMat);
        lowerW.position.set(segCX, 0.55, hallMaxZ);
        const glassW = new THREE.Mesh(new THREE.BoxGeometry(segW, 9.2, 0.16), clearGlassMat);
        glassW.position.set(segCX, 5.7, hallMaxZ);
        const upperW = new THREE.Mesh(new THREE.BoxGeometry(segW, 3.5, wThick), creamWhiteMat);
        upperW.position.set(segCX, 12.05, hallMaxZ);
        hGrp.add(lowerW, glassW, upperW);
        addAudBox(hallCX + segCX - segW / 2, hallCX + segCX + segW / 2, hallMaxZ - 0.4, hallMaxZ + 0.4);
        const openDoor = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.8, 1.35), clearGlassMat);
        openDoor.position.set(s * (doorHalf - 0.08), 2.1, hallMaxZ + 0.72);
        const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.9, 0.12), silverMetalMat);
        doorFrame.position.set(s * (doorHalf - 0.08), 2.1, hallMaxZ + 1.38);
        hGrp.add(openDoor, doorFrame);
      });
      const doorHeader = new THREE.Mesh(new THREE.BoxGeometry(doorHalf * 2 + 0.6, hallH - 4.2, wThick), creamWhiteMat);
      doorHeader.position.set(0, 4.2 + (hallH - 4.2) / 2, hallMaxZ); hGrp.add(doorHeader);
      const audSign = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.2, 0.18), new THREE.MeshStandardMaterial({
        map: T.createBuildingPlaqueTexture('学术报告厅 · 礼堂', 'GRAND AUDITORIUM'), roughness: 0.35
      }));
      audSign.position.set(0, 5.15, hallMaxZ + 0.42); hGrp.add(audSign);

      // 挑高演艺大舞台（lz ∈ [-10.8, -3.6], 高度 y = 1.12m，左右双台阶可走上舞台！）
      const stageY = 1.12;
      const stageDeck = new THREE.Mesh(new THREE.BoxGeometry(28, stageY, 7.2), stageWoodMat);
      stageDeck.position.set(0, stageY / 2, -7.2); stageDeck.receiveShadow = true; stageDeck.castShadow = true;
      hGrp.add(stageDeck);
      [-8.5, 8.5].forEach((stX) => {
        for (let k = 0; k < 5; k++) {
          const shY = audFloorY + ((k + 1) / 5) * (stageY - audFloorY);
          const stepM = new THREE.Mesh(new THREE.BoxGeometry(2.8, shY, 0.44), stageWoodMat);
          stepM.position.set(stX, shY / 2, -1.62 - k * 0.44);
          stepM.receiveShadow = true; hGrp.add(stepM);
        }
      });
      const podium = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.18, 0.68), acousticWoodMat);
      podium.position.set(0, stageY + 0.59, -4.6); podium.castShadow = true;
      const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 6), metalFrameMat);
      mic.position.set(0, stageY + 1.32, -4.55); mic.rotation.x = 0.25;
      hGrp.add(podium, mic);
      addAudBox(hallCX - 0.68, hallCX + 0.68, -5.05, -4.15, stageY, stageY + 1.4);

      const ledMat = new THREE.MeshStandardMaterial({
        map: T.createAuditoriumScreenTexture(),
        emissiveMap: T.createAuditoriumScreenTexture(),
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.72,
        roughness: 0.25
      });
      const ledScreen = new THREE.Mesh(new THREE.BoxGeometry(16.0, 7.6, 0.28), ledMat);
      ledScreen.position.set(0, stageY + 4.75, -10.65); hGrp.add(ledScreen);
      [-11.2, 11.2].forEach((cxCurt) => {
        for (let f = -2; f <= 2; f++) {
          const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.52, 10.6, 10), velvetRedMat);
          fold.position.set(cxCurt + f * 0.78, stageY + 5.3, -9.8 + Math.abs(f) * 0.20);
          hGrp.add(fold);
        }
      });
      const topValance = new THREE.Mesh(new THREE.BoxGeometry(28, 1.5, 0.85), velvetRedMat);
      topValance.position.set(0, hallH - 1.25, -3.8); hGrp.add(topValance);

      [-5.6, 0.5, 6.2, 12.0].forEach((tz) => {
        const truss = new THREE.Mesh(new THREE.BoxGeometry(28, 0.24, 0.28), metalFrameMat);
        truss.position.set(0, hallH - 0.85, tz); hGrp.add(truss);
        for (let lx = -10; lx <= 10; lx += 5.0) {
          const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 0.28, 10), warmSpotMat);
          lamp.position.set(lx, hallH - 1.05, tz); hGrp.add(lamp);
        }
      });

      // 6 排阶梯式红绒观众席（左右两大区，每排宽 11.2m）
      const seatRows = 6;
      const seatMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.72 });
      const seatWoodMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.6 });
      const riserMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82 });
      for (let r = 0; r < seatRows; r++) {
        const rz = 0.6 + r * 2.05;
        const ry = audFloorY + r * 0.20;
        [-8.2, 8.2].forEach((wx) => {
          const riser = new THREE.Mesh(new THREE.BoxGeometry(11.2, ry, 1.95), riserMat);
          riser.position.set(wx, ry / 2, rz); riser.receiveShadow = true;
          const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.16, 0.56), seatMat);
          benchSeat.position.set(wx, ry + 0.44, rz - 0.12); benchSeat.castShadow = true;
          const benchBack = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.68, 0.14), seatMat);
          benchBack.position.set(wx, ry + 0.78, rz + 0.24); benchBack.castShadow = true;
          const topTrim = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.08, 0.18), seatWoodMat);
          topTrim.position.set(wx, ry + 1.14, rz + 0.24);
          hGrp.add(riser, benchSeat, benchBack, topTrim);
          for (let sx = -4.8; sx <= 4.8; sx += 1.2) {
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.54), seatWoodMat);
            arm.position.set(wx + sx, ry + 0.58, rz - 0.05); hGrp.add(arm);
          }
        });
      }
      addAudBox(hallCX - 13.8, hallCX - 2.4, -0.4, 11.8, 0, 2.4);
      addAudBox(hallCX + 2.4, hallCX + 13.8, -0.4, 11.8, 0, 2.4);
      addAudBox(hallCX - 14.2, hallCX - 9.9, -3.8, -3.3, 0, stageY - 0.15);
      addAudBox(hallCX - 7.1, hallCX + 7.1, -3.8, -3.3, 0, stageY - 0.15);
      addAudBox(hallCX + 9.9, hallCX + 14.2, -3.8, -3.3, 0, stageY - 0.15);

      scene.add(g);

      // 学术报告厅完整室内物理与防穿墙镜头
      indoorPhysicsList.push({
        getSurfaceHeight(wx, wz) {
          const lx = wx - cx, lz = wz - cz;
          const rx = lx - hallCX;
          if (lx < hallMinX - 1 || lx > hallMaxX + 1 || lz < hallMinZ - 1 || lz > hallMaxZ + 4) return 0;
          if (lz >= -10.8 && lz <= -3.6 && Math.abs(rx) <= 14.2) return stageY;
          if (lz > -3.6 && lz <= -1.4 && ((rx >= -9.9 && rx <= -7.1) || (rx >= 7.1 && rx <= 9.9))) {
            const t = Math.max(0, Math.min(1, (-1.4 - lz) / 2.2));
            return audFloorY + t * (stageY - audFloorY);
          }
          if (lx >= hallMinX && lx <= hallMaxX && lz >= hallMinZ && lz <= hallMaxZ) return audFloorY;
          return 0;
        },
        resolveLocalCollisions(wx, wz, curY) {
          let lx = wx - cx, lz = wz - cz;
          if (lx < hallMinX - 2.5 || lx > hallMaxX + 2.5 || lz < hallMinZ - 2.5 || lz > hallMaxZ + 2.5) return { x: wx, z: wz, hit: false };
          const r = 0.36, pMinY = curY + 0.25, pMaxY = curY + 1.55;
          let hit = false;
          for (let i = 0; i < audBoxes.length; i++) {
            const b = audBoxes[i];
            if (pMaxY <= b.minY || pMinY >= b.maxY) continue;
            if (lx + r > b.minX && lx - r < b.maxX && lz + r > b.minZ && lz - r < b.maxZ) {
              const dl = Math.abs((lx + r) - b.minX), dr = Math.abs(b.maxX - (lx - r));
              const dt = Math.abs((lz + r) - b.minZ), db = Math.abs(b.maxZ - (lz - r));
              const m = Math.min(dl, dr, dt, db);
              if (m === dl) lx = b.minX - r; else if (m === dr) lx = b.maxX + r; else if (m === dt) lz = b.minZ - r; else lz = b.maxZ + r;
              hit = true;
            }
          }
          return { x: cx + lx, z: cz + lz, hit };
        },
        clampIndoorCamera(pwx, pwz, py, cwx, cwz, cy) {
          const plx = pwx - cx, plz = pwz - cz;
          if (plx < hallMinX + 0.2 || plx > hallMaxX - 0.2 || plz < hallMinZ + 0.2 || plz > hallMaxZ - 0.2 || py > hallH) return null;
          return {
            x: cx + Math.max(hallMinX + 0.85, Math.min(hallMaxX - 0.85, cwx - cx)),
            y: Math.max(py + 0.9, Math.min(hallH - 0.65, cy)),
            z: cz + Math.max(hallMinZ + 0.85, Math.min(hallMaxZ - 0.85, cwz - cz)),
            maxDist: 3.4
          };
        }
      });

      // REAL-TIME ANIMATED 3D CLOCK TOWER (Hour & minute hands sync dynamically to Time Slider!)
      const ctX = uvToX(0.344), ctZ = uvToZ(0.412);
      const ctGroup = new THREE.Group(); ctGroup.position.set(ctX, 0, ctZ);
      const ctBody = new THREE.Mesh(new THREE.BoxGeometry(9.6, 26.5, 9.6), terracottaOrangeMat); ctBody.position.y = 13.25; ctBody.castShadow = true; ctBody.receiveShadow = true;
      const ctCap = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.9, 10.6), creamWhiteMat); ctCap.position.y = 26.8;
      [[-4.76, -4.76], [4.76, -4.76], [-4.76, 4.76], [4.76, 4.76]].forEach(([qx, qz]) => {
        for (let qy = 1.6; qy < 25.4; qy += 1.8) {
          const alt = Math.round(qy / 1.8) % 2 === 0;
          const q = new THREE.Mesh(new THREE.BoxGeometry(alt ? 0.85 : 0.55, 0.72, alt ? 0.55 : 0.85), creamWhiteMat);
          q.position.set(qx, qy, qz);
          ctGroup.add(q);
        }
      });
      ctGroup.add(ctBody, ctCap);

      const dialMat = new THREE.MeshStandardMaterial({ map: T.createClockDialTexture(), roughness: 0.3, emissive: 0xfff8dc, emissiveIntensity: 0.18 });
      clockDialMats.push(dialMat);
      const handMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.5 });

      function mountClockFace(px, py, pz, rotY) {
        const fg = new THREE.Group(); fg.position.set(px, py, pz); fg.rotation.y = rotY;
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.18, 10, 32), creamWhiteMat);
        const dial = new THREE.Mesh(new THREE.CircleGeometry(2.6, 32), dialMat);
        const hourPivot = new THREE.Group(); hourPivot.position.z = 0.08;
        const hHand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.35, 0.06), handMat); hHand.position.y = 0.55; hourPivot.add(hHand);
        const minPivot = new THREE.Group(); minPivot.position.z = 0.12;
        const mHand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.95, 0.06), handMat); mHand.position.y = 0.85; minPivot.add(mHand);
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.16, 12), redArchMat); pin.rotation.x = Math.PI / 2; pin.position.z = 0.12;
        fg.add(bezel, dial, hourPivot, minPivot, pin);
        ctGroup.add(fg);
        clockHandSets.push({ hourPivot, minPivot });
      }
      mountClockFace(0, 22.0, -4.88, Math.PI);
      mountClockFace(-4.88, 22.0, 0, -Math.PI / 2);
      mountClockFace(4.88, 22.0, 0, Math.PI / 2);

      scene.add(ctGroup); addBoxCollider(ctX, ctZ, 10, 10, 27, 0);
      registerLandmark('auditorium', '钟楼与学术报告厅', '红棕钟楼与可进入扇形大礼堂（南门敞开直通红毯观众席与 LED 大舞台）', 0.405, 0.448, 0.2, 30, true, 0.344, 0.412);
      registerLandmark('auditorium_inside', '学术报告厅·室内', '大礼堂精装室内：6 排阶梯绒面观众席、可登台双侧木梯、丝绒幕布与 LED 巨幕', 0.405, 0.395, 0, 14, false, 0.392, 0.376, audFloorY, cx + hallCX, cz + 14.2);
    })();

    // Central Library Galleria WITH 60+ REAL 3D PROTRUDING WHITE VERTICAL SUN-LOUVER FINS! (Photos 4 & 5!)
    buildArchitecturalBlock({ u: 0.362, v: 0.556, du: 0.036, dv: 0.272, height: 12.8, floors: 3, mat: baseLibMat, trimMat: creamWhiteMat, pMat: creamWhiteMat, roofColorMat: roofLightMat, hasEntrance: false });
    const libFinCount = 54;
    const libFinInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.65, 11.4, 0.22), creamWhiteMat, libFinCount * 2);
    libFinInst.castShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < libFinCount; i++) {
      const fz = uvToZ(0.424 + (i / (libFinCount - 1)) * 0.264);
      dummy.position.set(uvToX(0.362) - uLen(0.018) - 0.34, 6.8, fz); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix();
      libFinInst.setMatrixAt(i * 2, dummy.matrix);
      dummy.position.set(uvToX(0.362) + uLen(0.018) + 0.34, 6.8, fz); dummy.updateMatrix();
      libFinInst.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    scene.add(libFinInst);
    [0.485, 0.595].forEach((sv) => {
      const sx = uvToX(0.362), sz = uvToZ(sv);
      const sk = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.1, 18.0), skyBlueGlassMat); sk.position.set(sx, 14.2, sz); scene.add(sk);
      // Aluminum skylight mullion grid over library skylights
      for (let gx = -3.6; gx <= 3.6; gx += 2.4) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 18.2), silverMetalMat); bar.position.set(sx + gx, 14.80, sz); scene.add(bar);
      }
      for (let gz = -7.2; gz <= 7.2; gz += 3.6) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(10.7, 0.16, 0.16), silverMetalMat); bar.position.set(sx, 14.80, sz + gz); scene.add(bar);
      }
    });
    // Library Galleria Rooftop Cut-Out Red Motto Sign (matches aerial Photo 4!)
    const libMottoTex = T.createLibraryMottoTexture();
    const libMottoMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(54, 4.8),
      new THREE.MeshBasicMaterial({ map: libMottoTex, transparent: true, alphaTest: 0.15, side: THREE.DoubleSide })
    );
    libMottoMesh.position.set(uvToX(0.362) - uLen(0.018) - 0.15, 14.95, uvToZ(0.556));
    libMottoMesh.rotation.y = -Math.PI / 2;
    scene.add(libMottoMesh);
    buildArchitecturalBlock({ u: 0.418, v: 0.648, du: 0.056, dv: 0.054, height: 12.5, floors: 3, mat: baseTeachMat, pMat: masonryPinkMat });
    buildArchitecturalBlock({ u: 0.418, v: 0.715, du: 0.062, dv: 0.048, height: 15.5, floors: 4, mat: baseNorthWingMat, pMat: masonryPinkMat, hasCorridor: true });

    // ===== 可进入精装地标 #3：双层全景圆形阅览厅 · 图书阅览中心（可爬楼 + 落地玻璃观新月湖！）=====
    (function buildEnterableLibraryRotunda() {
      const rX = uvToX(0.315), rZ = uvToZ(0.678);
      const R = 14.2, rotH = 13.0, f1Y = 0.20, f2Y = 4.60;
      const rotGroup = new THREE.Group(); rotGroup.position.set(rX, 0, rZ);

      const rotBoxes = [];
      const addRotBox = (x1, x2, z1, z2, y1 = 0, y2 = rotH) => {
        rotBoxes.push({ minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2), minY: y1, maxY: y2 });
      };

      const marbleLibMat = new THREE.MeshStandardMaterial({ map: T.createMarbleFloorTexture(6, 6), roughness: 0.22, metalness: 0.12 });
      const oakWoodMat = new THREE.MeshStandardMaterial({ map: indoorWoodOakBundle.map, normalMap: indoorWoodOakBundle.normalMap, normalScale: new THREE.Vector2(1.15, 1.15), roughness: 0.42 });
      const darkWalnutMat = new THREE.MeshStandardMaterial({ map: indoorWoodWalnutBundle.map, normalMap: indoorWoodWalnutBundle.normalMap, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.48 });
      const shelfTex = T.createBookshelfTexture();
      const shelfFaceMat = new THREE.MeshStandardMaterial({ map: shelfTex, roughness: 0.65 });
      const brassLampMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfde047, emissiveIntensity: 1.85, roughness: 0.20 });
      const chairPadMat = new THREE.MeshStandardMaterial({ color: 0x1e40af, normalMap: plasterNormalMap, roughness: 0.76 });
      // 图书阅览厅暖黄中庭主灯与阅读灯光源
      [[0, 9.2, 0], [-2.5, 3.2, -1.5], [2.5, 3.2, 2.0]].forEach(([lx, ly, lz], i) => {
        const pl = new THREE.PointLight(0xfff1d0, 0.0, 26, 1.35);
        pl.position.set(rX + lx, ly, rZ + lz);
        scene.add(pl);
        indoorPointLights.push({ light: pl, x: rX, z: rZ, radius: 24, maxInt: i === 0 ? 3.2 : 1.6 });
      });

      // 1F 大理石圆形地坪 + 中央书香蓝金罗盘徽章
      const floor1 = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.6, R + 0.9, f1Y, 40), marbleLibMat);
      floor1.position.y = f1Y / 2; floor1.receiveShadow = true;
      const medallion = new THREE.Mesh(new THREE.RingGeometry(2.2, 2.8, 36), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.4 }));
      medallion.rotation.x = -Math.PI / 2; medallion.position.y = f1Y + 0.012;
      rotGroup.add(floor1, medallion);

      // 24 根真 3D 环向红砖立柱 + 透明全景落地玻璃幕墙（正西面 angle ≈ π 留出 4.6m 宽敞入口大门！）
      const panelW = (2 * Math.PI * (R - 0.15)) / 24;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const px = Math.cos(a) * R, pz = Math.sin(a) * R;
        const pier = new THREE.Mesh(new THREE.BoxGeometry(0.58, rotH, 0.46), masonryPinkMat);
        pier.position.set(px, rotH / 2, pz); pier.rotation.y = -a + Math.PI / 2; pier.castShadow = true;
        rotGroup.add(pier);

        const midA = a + Math.PI / 24;
        const isWestDoor = (Math.abs(Math.atan2(Math.sin(midA - Math.PI), Math.cos(midA - Math.PI))) < 0.22);
        const gx = Math.cos(midA) * (R - 0.15), gz = Math.sin(midA) * (R - 0.15);
        if (!isWestDoor) {
          const lowWall = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.85, 0.28), masonryPinkMat);
          lowWall.position.set(gx, 0.425, gz); lowWall.rotation.y = -midA + Math.PI / 2;
          const glassPan = new THREE.Mesh(new THREE.BoxGeometry(panelW - 0.1, rotH - 2.0, 0.08), clearGlassMat);
          glassPan.position.set(gx, 0.85 + (rotH - 2.0) / 2, gz); glassPan.rotation.y = -midA + Math.PI / 2;
          const midBand = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.42, 0.34), creamWhiteMat);
          midBand.position.set(gx, f2Y, gz); midBand.rotation.y = -midA + Math.PI / 2;
          rotGroup.add(lowWall, glassPan, midBand);
        } else {
          // 西门上方玻璃门楣 + 图书阅览中心招牌
          const topGlass = new THREE.Mesh(new THREE.BoxGeometry(panelW, rotH - 4.0, 0.14), clearGlassMat);
          topGlass.position.set(gx, 4.0 + (rotH - 4.0) / 2, gz); topGlass.rotation.y = -midA + Math.PI / 2;
          const doorBeam = new THREE.Mesh(new THREE.BoxGeometry(panelW + 0.2, 0.45, 0.46), creamWhiteMat);
          doorBeam.position.set(gx, 4.0, gz); doorBeam.rotation.y = -midA + Math.PI / 2;
          rotGroup.add(topGlass, doorBeam);
        }
      }
      // 西大门入口雨棚与敞开双玻璃门
      const entCanopy = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.36, 5.4), creamWhiteMat);
      entCanopy.position.set(-R - 1.3, 4.05, 0); entCanopy.castShadow = true;
      const entSign = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.05, 4.8), new THREE.MeshStandardMaterial({
        map: T.createBuildingPlaqueTexture('图书阅览中心', 'LIBRARY ROTUNDA'), roughness: 0.35
      }));
      entSign.position.set(-R - 2.85, 4.55, 0);
      rotGroup.add(entCanopy, entSign);

      // 环形平顶屋面 + 中央 5.2m 圆形玻璃采光穹顶（阳光直洒中庭！）
      const roofShape = new THREE.Shape();
      roofShape.absarc(0, 0, R + 0.5, 0, Math.PI * 2, false);
      const skyHole = new THREE.Path();
      skyHole.absarc(0, 0, 5.0, 0, Math.PI * 2, true);
      roofShape.holes.push(skyHole);
      const roofRingGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 0.55, bevelEnabled: false, curveSegments: 36 });
      roofRingGeo.rotateX(-Math.PI / 2);
      const roofRing = new THREE.Mesh(roofRingGeo, roofLightMat); roofRing.position.y = rotH - 0.1;
      const skyDome = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.1, 0.14, 32), clearGlassMat); skyDome.position.y = rotH + 0.35;
      const rotRim = new THREE.Mesh(new THREE.TorusGeometry(R + 0.55, 0.5, 8, 40), creamWhiteMat); rotRim.rotation.x = Math.PI / 2; rotRim.position.y = rotH + 0.55;
      rotGroup.add(roofRing, skyDome, rotRim);

      // 2F 环形阅览回廊楼板（radius 8.2m..13.8m, 高度 y = 4.60m）+ 透明玻璃护栏
      const mezShape = new THREE.Shape();
      mezShape.absarc(0, 0, R - 0.25, 0, Math.PI * 2, false);
      const mezHole = new THREE.Path();
      mezHole.absarc(0, 0, 8.2, 0, Math.PI * 2, true);
      mezHole.holes; mezShape.holes.push(mezHole);
      const mezGeo = new THREE.ExtrudeGeometry(mezShape, { depth: 0.26, bevelEnabled: false, curveSegments: 36 });
      mezGeo.rotateX(-Math.PI / 2);
      const mezFloor = new THREE.Mesh(mezGeo, oakWoodMat); mezFloor.position.y = f2Y - 0.26; mezFloor.receiveShadow = true; mezFloor.castShadow = true;
      rotGroup.add(mezFloor);
      // 2F 环形内侧玻璃护栏（在东侧楼梯口 angle ∈ [-0.62, -0.05] 留出畅通口！）
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        if (a > 5.45 || a < 0.08) continue; // 楼梯上口留空！
        const rx = Math.cos(a) * 8.32, rz = Math.sin(a) * 8.32;
        const railG = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.05, 0.08), clearGlassMat);
        railG.position.set(rx, f2Y + 0.55, rz); railG.rotation.y = -a + Math.PI / 2;
        const railT = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.07, 0.12), silverMetalMat);
        railT.position.set(rx, f2Y + 1.08, rz); railT.rotation.y = -a + Math.PI / 2;
        rotGroup.add(railG, railT);
      }

      // 1F → 2F 实木玻璃直跑楼梯（双斜钢木大梁 + 实体踏步 + 立柱扶手，完全着地不悬浮！）
      const stSteps = 18;
      const stairAngle = Math.atan2(f2Y - f1Y, 8.8);
      const stairLen = Math.hypot(f2Y - f1Y, 8.8);
      // 踏步下方双斜支撑大梁 + 底部着地支座
      [5.35, 7.25].forEach((bx) => {
        const stringer = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, stairLen), darkWalnutMat);
        stringer.position.set(bx, (f1Y + f2Y) * 0.5 - 0.14, -0.05);
        stringer.rotation.x = stairAngle;
        stringer.castShadow = true;
        rotGroup.add(stringer);
      });
      for (let s = 0; s < stSteps; s++) {
        const sy = f1Y + ((s + 1) / stSteps) * (f2Y - f1Y);
        const sz = 4.4 - ((s + 0.5) / stSteps) * 8.8;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.54), oakWoodMat);
        tread.position.set(6.3, sy - 0.08, sz); tread.castShadow = true; tread.receiveShadow = true;
        rotGroup.add(tread);
        if (s % 2 === 0 || s === stSteps - 1) {
          [5.05, 7.55].forEach((hx) => {
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.96, 6), silverMetalMat);
            post.position.set(hx, sy + 0.44, sz);
            rotGroup.add(post);
          });
        }
      }
      // 楼梯两侧斜向原木扶手
      [5.05, 7.55].forEach((hx) => {
        const hr = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, stairLen + 0.2), darkWalnutMat);
        hr.position.set(hx, (f1Y + f2Y) * 0.5 + 0.94, -0.05); hr.rotation.x = stairAngle;
        rotGroup.add(hr);
      });

      // 1F 借阅服务台（双电脑显示器）
      const deskX = -5.2, deskZ = -6.8;
      const circDesk = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.02, 1.15), oakWoodMat);
      circDesk.position.set(deskX, f1Y + 0.51, deskZ); circDesk.castShadow = true;
      [-1.0, 1.0].forEach((mx) => {
        const mon = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.40, 0.06), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.55 }));
        mon.position.set(deskX + mx, f1Y + 1.28, deskZ - 0.12);
        rotGroup.add(mon);
      });
      rotGroup.add(circDesk);
      addRotBox(deskX - 2.25, deskX + 2.25, deskZ - 0.62, deskZ + 0.62, f1Y, f1Y + 1.5);

      // 1F 8 组双面实木高书架（满架彩色精装书脊！）
      const shelfPlacements = [
        [-6.4, 5.2], [-2.2, 6.2], [2.2, 6.2], [-6.4, 9.2], [-1.8, 9.8], [2.6, 9.6], [1.4, -7.8], [5.4, -9.2]
      ];
      shelfPlacements.forEach(([sx, sz]) => {
        const shelfBody = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.28, 0.62), [darkWalnutMat, darkWalnutMat, darkWalnutMat, darkWalnutMat, shelfFaceMat, shelfFaceMat]);
        shelfBody.position.set(sx, f1Y + 1.14, sz); shelfBody.castShadow = true; shelfBody.receiveShadow = true;
        rotGroup.add(shelfBody);
        addRotBox(sx - 1.45, sx + 1.45, sz - 0.36, sz + 0.36, f1Y, f1Y + 2.3);
      });

      // 1F 4 张橡木自习长桌 + 暖金复古台灯 + 座椅
      const tableSpots = [[-2.0, -2.0], [1.8, -2.0], [-2.0, 2.2], [1.8, 2.2]];
      tableSpots.forEach(([tx, tz]) => {
        const top = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.08, 1.15), oakWoodMat);
        top.position.set(tx, f1Y + 0.76, tz); top.castShadow = true;
        const legL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 1.05), darkWalnutMat); legL.position.set(tx - 1.12, f1Y + 0.38, tz);
        const legR = legL.clone(); legR.position.x = tx + 1.12;
        const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.06, 0.38, 8), darkWalnutMat); lampStem.position.set(tx, f1Y + 0.98, tz);
        const lampShade = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.16, 10), brassLampMat); lampShade.position.set(tx, f1Y + 1.18, tz);
        rotGroup.add(top, legL, legR, lampStem, lampShade);
        [-0.78, 0.78].forEach((czOff) => {
          [-0.65, 0.65].forEach((cxOff) => {
            const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.44), chairPadMat);
            seat.position.set(tx + cxOff, f1Y + 0.45, tz + czOff);
            const cBack = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.05), chairPadMat);
            cBack.position.set(tx + cxOff, f1Y + 0.66, tz + czOff + (czOff > 0 ? 0.20 : -0.20));
            const cBase = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.05), metalFrameMat);
            cBase.position.set(tx + cxOff, f1Y + 0.22, tz + czOff + (czOff > 0 ? 0.16 : -0.16));
            const cFront = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.44, 0.05), metalFrameMat);
            cFront.position.set(tx + cxOff, f1Y + 0.22, tz + czOff + (czOff > 0 ? -0.16 : 0.16));
            rotGroup.add(seat, cBack, cBase, cFront);
          });
        });
        addRotBox(tx - 1.30, tx + 1.30, tz - 0.62, tz + 0.62, f1Y, f1Y + 1.2);
      });

      // 2F 环廊周边书架与临湖景观书桌
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.38;
        const bx = Math.cos(a) * 11.4, bz = Math.sin(a) * 11.4;
        const sh2 = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.15, 0.56), [darkWalnutMat, darkWalnutMat, darkWalnutMat, darkWalnutMat, shelfFaceMat, shelfFaceMat]);
        sh2.position.set(bx, f2Y + 1.075, bz); sh2.rotation.y = -a + Math.PI / 2; sh2.castShadow = true;
        rotGroup.add(sh2);
      }

      scene.add(rotGroup);

      // 圆形阅览厅双层室内物理与防穿墙镜头
      indoorPhysicsList.push({
        getSurfaceHeight(wx, wz, curY) {
          const lx = wx - rX, lz = wz - rZ;
          const dist = Math.hypot(lx, lz);
          if (dist > R + 1.8) return 0;
          // 1F -> 2F 直跑楼梯坡面高度
          if (lx >= 4.8 && lx <= 7.8 && lz >= -4.8 && lz <= 4.6) {
            const t = Math.max(0, Math.min(1, (4.4 - lz) / 8.8));
            const shY = f1Y + t * (f2Y - f1Y);
            if (shY <= curY + 1.15) return shY;
          }
          // 2F 环形阅览回廊（仅在已经接近 2F 高度时承托）
          if (curY >= f2Y - 1.05 && dist >= 7.8 && dist <= R - 0.15) return f2Y;
          if (dist <= R + 0.4) return f1Y;
          return 0;
        },
        resolveLocalCollisions(wx, wz, curY) {
          let lx = wx - rX, lz = wz - rZ;
          const dist = Math.hypot(lx, lz);
          if (dist > R + 2.6) return { x: wx, z: wz, hit: false };
          let hit = false;
          const r = 0.34;
          const inWestDoor = (lx < -11.2 && Math.abs(lz) < 2.25 && curY < 3.4);
          // 圆形外墙碰撞（西面正门畅通无阻！）
          if (!inWestDoor) {
            if (dist < R && dist > R - 0.55 - r) {
              const s = (R - 0.55 - r) / Math.max(0.001, dist);
              lx *= s; lz *= s; hit = true;
            } else if (dist >= R && dist < R + 0.45 + r) {
              const s = (R + 0.45 + r) / Math.max(0.001, dist);
              lx *= s; lz *= s; hit = true;
            }
          }
          // 2F 中庭玻璃栏杆防跌落（楼梯口除外）
          if (curY >= f2Y - 0.65) {
            const inStairTop = (lx >= 4.7 && lx <= 8.0 && lz >= -5.2 && lz <= -2.8);
            const d2 = Math.hypot(lx, lz);
            if (!inStairTop && d2 < 8.45 + r && d2 > 6.5) {
              const s = (8.45 + r) / Math.max(0.001, d2);
              lx *= s; lz *= s; hit = true;
            }
          }
          const pMinY = curY + 0.25, pMaxY = curY + 1.55;
          for (let i = 0; i < rotBoxes.length; i++) {
            const b = rotBoxes[i];
            if (pMaxY <= b.minY || pMinY >= b.maxY) continue;
            if (lx + r > b.minX && lx - r < b.maxX && lz + r > b.minZ && lz - r < b.maxZ) {
              const dl = Math.abs((lx + r) - b.minX), dr = Math.abs(b.maxX - (lx - r));
              const dt = Math.abs((lz + r) - b.minZ), db = Math.abs(b.maxZ - (lz - r));
              const m = Math.min(dl, dr, dt, db);
              if (m === dl) lx = b.minX - r; else if (m === dr) lx = b.maxX + r; else if (m === dt) lz = b.minZ - r; else lz = b.maxZ + r;
              hit = true;
            }
          }
          return { x: rX + lx, z: rZ + lz, hit };
        },
        clampIndoorCamera(pwx, pwz, py, cwx, cwz, cy) {
          const plx = pwx - rX, plz = pwz - rZ;
          if (Math.hypot(plx, plz) > R - 0.4 || py > rotH) return null;
          let clx = cwx - rX, clz = cwz - rZ;
          const cd = Math.hypot(clx, clz);
          if (cd > R - 1.1) { const s = (R - 1.1) / cd; clx *= s; clz *= s; }
          return {
            x: rX + clx,
            y: Math.max(py + 0.88, Math.min(rotH - 0.8, cy)),
            z: rZ + clz,
            maxDist: 2.9
          };
        }
      });

      registerLandmark('library', '图书馆与圆形报告厅', '24 柱全景玻璃双层圆形阅览厅（西门敞开，可步入中庭与二楼环廊观新月湖）', 0.255, 0.525, -Math.PI * 0.45, 22, true, 0.345, 0.62);
      registerLandmark('library_inside', '图书阅览厅·室内', '双层挑高圆形阅览厅：满架实木书架、借阅服务台、暖灯自习桌与可攀登二楼环廊', 0.305, 0.678, -Math.PI / 2, 12, false, 0.315, 0.678, f1Y, rX - 10.6, rZ);
    })();

    // West Teaching Buildings (1号、2号 U形教学楼 + 按实拍视频 1:1 精建的「三号教学楼（高三年级）」!)
    buildArchitecturalBlock({ u: 0.145, v: 0.365, du: 0.095, dv: 0.036, height: 17.5, mat: baseTeachMat, pMat: masonryPinkMat, rotY: -0.10, hasCorridor: true });
    buildArchitecturalBlock({ u: 0.145, v: 0.440, du: 0.095, dv: 0.036, height: 17.5, mat: baseTeachMat, pMat: masonryPinkMat, rotY: -0.10, hasCorridor: true });
    buildArchitecturalBlock({ u: 0.188, v: 0.402, du: 0.024, dv: 0.088, height: 17.5, mat: baseTeachMat, pMat: masonryPinkMat, rotY: -0.10, hasEntrance: false });

    buildArchitecturalBlock({ u: 0.145, v: 0.550, du: 0.095, dv: 0.036, height: 17.5, mat: baseTeachMat, pMat: masonryPinkMat, rotY: 0.09, hasCorridor: true });
    buildArchitecturalBlock({ u: 0.145, v: 0.630, du: 0.095, dv: 0.036, height: 17.5, mat: baseTeachMat, pMat: masonryPinkMat, rotY: 0.09, hasCorridor: true });
    buildArchitecturalBlock({ u: 0.188, v: 0.590, du: 0.024, dv: 0.090, height: 17.5, mat: baseTeachMat, pMat: masonryPinkMat, rotY: 0.09, hasEntrance: false });

    // =========================================================================
    // 5B. 三号教学楼（高三年级）—— 按 5 张实拍照片 1:1 真实人体比例全室内化重构 (v28)！
    //     - 4 层标准层高 (3.40m/层) + 1~4F 绿水磨石走廊 + 粉瓷砖墙 + 银灰竖向防盗铁栏杆 + 桥架红管
    //     - 1F~4F 贯通双跑折返楼梯（原木扶手 + 黑色铁栏 + 「上楼 →」绿牌 + 「1F~4F」红牌，真实可爬楼！）
    //     - 全精装可自由进入的高三教室（高三二部15班/16班等：墨绿门框+卷帘门、自习安排、教师牌、电子班牌、
    //       学习标兵照片墙、讲台、手写导数黑板、20套高三书山课桌椅、窗帘、旋转吊扇！）
    //     - 东侧共线圆弧拱顶【阶梯教室】+ 屋顶前檐「这一年 我们高三了」红字 + 4K 级双幅超清可贴脸（0.35m）
    //       【高三年级 光荣榜（72人真实感姓名分数）& 学习园地】+ 2.45m 真实比例蓝灰双开玻璃门
    //     - 北翼还原暖粉砖墙 + 橄榄绿窗间饰板 + 整齐空调外机
    // =========================================================================
    const b3TreeWorldPositions = [];
    let b3Physics = null;

    (function buildBuildingNo3() {
      const b3CX = uvToX(0.205), b3CZ = uvToZ(0.744);
      const b3Rot = 0.06;
      const b3Grp = new THREE.Group();
      b3Grp.position.set(b3CX, 0, b3CZ);
      b3Grp.rotation.y = b3Rot;
      scene.add(b3Grp);

      const cosR = Math.cos(b3Rot), sinR = Math.sin(b3Rot);
      const toWorld = (lx, lz) => ({
        x: b3CX + lx * cosR + lz * sinR,
        z: b3CZ - lx * sinR + lz * cosR
      });
      const toLocal = (wx, wz) => {
        const dx = wx - b3CX, dz = wz - b3CZ;
        return {
          lx: dx * cosR - dz * sinR,
          lz: dx * sinR + dz * cosR
        };
      };

      // 局部精确三维碰撞盒列表 & 楼板/楼梯支撑面列表
      const localBoxes = []; // { minX, maxX, minZ, maxZ, minY, maxY }
      const addLBox = (minX, maxX, minZ, maxZ, minY, maxY) => {
        localBoxes.push({
          minX: Math.min(minX, maxX), maxX: Math.max(minX, maxX),
          minZ: Math.min(minZ, maxZ), maxZ: Math.max(minZ, maxZ),
          minY, maxY
        });
      };

      // 真实人体工程学建筑尺寸（主角高 1.62m~1.72m）
      const baseFloorY = 0.16;  // 1F 水磨石地坪（仅比广场地砖高 4cm，平步无感迈入！）
      const floorH = 3.40;      // 真实标准教学楼层高 3.40m
      const floors = 4;         // 图 1/3/4 实拍均为 4 层教学楼
      const totalH = baseFloorY + floorH * floors; // 13.76m

      // 材质库（全部升级为 1K 锐利贴图 + 凹凸法线贴图，彻底消除模糊纯色感！）
      const peachWallMat = new THREE.MeshStandardMaterial({
        map: masonryPinkBundle.map, normalMap: masonryPinkBundle.normalMap, normalScale: new THREE.Vector2(1.2, 1.2),
        roughnessMap: masonryPinkBundle.roughnessMap, roughness: 0.92
      });
      const pinkTileMat = new THREE.MeshStandardMaterial({
        map: T.createPinkTileWallTexture(5, 2),
        normalMap: T.createPinkTileNormalMap(5, 2),
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.46,
        metalness: 0.04
      });
      const dadoGreenMat = new THREE.MeshStandardMaterial({ color: 0x7d9288, roughness: 0.65 }); // 图1走廊下半墙裙
      const terrazzoMat = new THREE.MeshStandardMaterial({
        map: T.createGreenTerrazzoTexture(10, 2), roughness: 0.42, metalness: 0.05
      });
      const classFloorMat = new THREE.MeshStandardMaterial({ color: 0xc8ccc6, roughness: 0.58 });
      const interiorWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ec, roughness: 0.78 });
      const whiteCorridorMat = new THREE.MeshStandardMaterial({ color: 0xeeeae3, roughness: 0.68 });
      const oliveSpandrelMat = new THREE.MeshStandardMaterial({ color: 0x6f7c58, roughness: 0.74 }); // 图3/图4橄榄绿窗间墙
      const darkGreenFrameMat = new THREE.MeshStandardMaterial({ color: 0x112a20, roughness: 0.48 }); // 图1深墨绿门窗框
      const railBarMat = new THREE.MeshStandardMaterial({ color: 0xaeb6bf, roughness: 0.35, metalness: 0.72 }); // 图4银灰竖铁栅栏
      const blackIronMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.42, metalness: 0.68 }); // 图2楼梯黑铁栏
      const woodHandrailMat = new THREE.MeshStandardMaterial({ color: 0xc88d55, roughness: 0.46 }); // 图2原木扶手与课桌面
      const deskLegMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.45, metalness: 0.55 });
      const clearWinGlassMat = new THREE.MeshStandardMaterial({
        color: 0x9ccae0, roughness: 0.10, metalness: 0.25, transparent: true, opacity: 0.28
      });
      const extGlassMat = new THREE.MeshStandardMaterial({
        color: 0x4c738c, roughness: 0.14, metalness: 0.62, envMapIntensity: 1.45,
        emissive: new THREE.Color(0x000000), emissiveIntensity: 0.65
      });
      windowEmissiveMats.push(extGlassMat);

      // 中庭宽阔平整花岗岩广场（lx ∈ [-23, 38], lz ∈ [-16, 16]）
      const courtW = 72, courtD = 36;
      const courtMesh = new THREE.Mesh(new THREE.PlaneGeometry(courtW, courtD), paverNorthGranite(courtW, courtD));
      courtMesh.rotation.x = -Math.PI / 2;
      courtMesh.position.set(11, 0.118, 0);
      courtMesh.receiveShadow = true;
      b3Grp.add(courtMesh);

      // 辅助快速创建局部 Box Mesh
      function makeBox(w, h, d, mat, x, y, z, parent = b3Grp, cast = true, receive = true) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = cast;
        m.receiveShadow = receive;
        parent.add(m);
        return m;
      }

      // -------------------------------------------------------------------
      // 1) 西侧中段 4 层主楼（正对镜头，lx ∈ [-31.5, -22.0], lz ∈ [-25.6, +24.6]）
      // -------------------------------------------------------------------
      {
        const w = 7.5, d = 50.2, cx = -27.75, cz = -0.5;
        makeBox(w, totalH, d, peachWallMat, cx, totalH / 2, cz);
        makeBox(w + 2.4, 0.35, d + 0.4, roofLightMat, cx + 1.0, totalH + 0.18, cz);
        makeBox(0.35, 0.85, d + 0.4, peachWallMat, -22.0, totalH + 0.42, cz);

        const cBanners = [
          '博学之   审问之   慎思之   明辨之   笃行之',
          '脚踏实地   争分夺秒   全力以赴   无悔青春',
          '志存高远   自强不息   厚积薄发   天道酬勤',
          '心中有目标   脚下有力量   眼里有光芒'
        ];
        for (let fl = 0; fl < floors; fl++) {
          const fy = baseFloorY + fl * floorH;
          // 教室玻璃窗带
          const wb = new THREE.Mesh(new THREE.PlaneGeometry(34.0, 1.95), extGlassMat);
          wb.rotation.y = Math.PI / 2;
          wb.position.set(-23.95, fy + 1.85, 0);
          b3Grp.add(wb);
          // 走廊楼板与护栏
          makeBox(2.0, 0.22, 34.0, whiteCorridorMat, -23.0, fy + floorH, 0);
          if (fl > 0) {
            makeBox(0.18, 0.96, 33.6, peachWallMat, -22.08, fy + 0.48, 0);
          }
          // 四层原版红底黄字励志横幅（1F 挂在柱廊梁下，2~4F 挂在走廊护栏外侧，与图 3 一致！）
          const bMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(27.6, 0.78),
            new THREE.MeshStandardMaterial({ map: T.createCorridorBannerTexture(cBanners[fl]), roughness: 0.58 })
          );
          bMesh.rotation.y = Math.PI / 2;
          bMesh.position.set(-21.96, fl === 0 ? (fy + 2.75) : (fy + 0.52), 0);
          b3Grp.add(bMesh);
        }
        for (let z = -16; z <= 16; z += 4.0) {
          makeBox(0.34, totalH, 0.34, peachWallMat, -22.15, totalH / 2, z);
        }
        // 中段屋顶正中央红色立体大字「三 号 教 学 楼」（按图 3 实拍改为红字！）
        const signNo3Mat = new THREE.MeshStandardMaterial({
          map: T.createRoofRedSloganTexture('三  号  教  学  楼'), transparent: true, alphaTest: 0.08,
          roughness: 0.38, emissive: new THREE.Color(0x991b1b), emissiveIntensity: 0.22, side: THREE.DoubleSide
        });
        const signNo3 = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 1.95), signNo3Mat);
        signNo3.rotation.y = Math.PI / 2;
        signNo3.position.set(-22.0, totalH + 1.65, 0);
        b3Grp.add(signNo3);

        addLBox(-31.6, -22.0, -25.6, 24.6, 0, totalH + 2);
      }

      // -------------------------------------------------------------------
      // 2) 北侧 4 层翼楼（右侧大楼，lx ∈ [-22.0, +27.0], lz ∈ [-25.6, -14.2]）
      //    严格还原图 3 右侧与图 4 对面楼：暖粉砖柱 + 橄榄绿窗间饰板 + 整齐空调外机！
      // -------------------------------------------------------------------
      {
        const w = 49.0, d = 11.4, cx = 2.5, cz = -19.9;
        makeBox(w, totalH, d, peachWallMat, cx, totalH / 2, cz);
        makeBox(w + 0.4, 0.35, d + 0.4, roofLightMat, cx, totalH + 0.18, cz);
        makeBox(w + 0.4, 0.78, 0.34, peachWallMat, cx, totalH + 0.40, -14.2);

        const bayCount = 11;
        const bayW = (w - 3.0) / bayCount;
        const acUnitMat = new THREE.MeshStandardMaterial({ color: 0xe8eaed, roughness: 0.48 });
        const acGrilleMat = new THREE.MeshStandardMaterial({ color: 0x26323e, roughness: 0.8 });
        for (let b = 0; b < bayCount; b++) {
          const bx = -22.0 + 1.5 + (b + 0.5) * bayW;
          // 竖向橄榄绿窗间条带（贯穿 1~4F 窗下墙）
          for (let fl = 0; fl < floors; fl++) {
            const fy = baseFloorY + fl * floorH;
            // 橄榄绿窗下饰板
            makeBox(bayW * 0.74, 1.05, 0.12, oliveSpandrelMat, bx, fy + 0.56, -14.18, b3Grp, false, true);
            // 双扇蓝灰玻璃窗 + 白窗楣
            const win = new THREE.Mesh(new THREE.PlaneGeometry(bayW * 0.72, 1.88), extGlassMat);
            win.position.set(bx, fy + 2.05, -14.13);
            b3Grp.add(win);
            makeBox(bayW * 0.78, 0.14, 0.38, whiteCorridorMat, bx, fy + 3.04, -14.02, b3Grp, true, false);
            // 窗侧白色空调外机（图 3 右侧与图 4 对面楼标志性细节！）
            if (b % 2 === 0 || fl > 0) {
              const acX = bx + bayW * 0.44;
              makeBox(0.76, 0.54, 0.34, acUnitMat, acX, fy + 1.45, -13.98);
              const fan = new THREE.Mesh(new THREE.CircleGeometry(0.19, 12), acGrilleMat);
              fan.position.set(acX - 0.1, fy + 1.45, -13.80);
              b3Grp.add(fan);
            }
          }
        }
        // 一楼墙边红色校园宣传栏（图 3 右侧一楼细节）
        makeBox(7.5, 2.25, 0.25, new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 }), -4.0, 1.35, -13.98);
        addLBox(-22.0, 27.0, -25.6, -14.05, 0, totalH + 2);
      }

      // -------------------------------------------------------------------
      // 3) 南侧东段：圆弧拱顶【阶梯教室】+ 屋顶「这一年 我们高三了」
      //    + 4K 级双幅超清可贴脸（0.35m）【高三年级 光荣榜 & 学习园地】（lx ∈ [+7.8, +27.0], lz ∈ [+14.2, +24.4]）
      // -------------------------------------------------------------------
      {
        const hallMinX = 7.8, hallMaxX = 27.0;
        const hallW = hallMaxX - hallMinX; // 19.2m
        const hallCX = (hallMinX + hallMaxX) / 2; // 17.4
        const hallMinZ = 14.2, hallMaxZ = 24.4;
        const hallD = hallMaxZ - hallMinZ; // 10.2m
        const hallCZ = (hallMinZ + hallMaxZ) / 2; // 19.3
        const hallH = 4.30; // 真实低矮阶梯教室檐高 4.30m！

        // 阶梯教室暖粉主体墙
        makeBox(hallW, hallH, hallD, peachWallMat, hallCX, hallH / 2, hallCZ);

        // 图 5 实拍同款：深灰蓝色圆弧拱形金属屋顶！
        const archShape = new THREE.Shape();
        archShape.moveTo(-hallD / 2 - 0.25, 0);
        archShape.quadraticCurveTo(0, 1.45, hallD / 2 + 0.25, 0);
        archShape.lineTo(-hallD / 2 - 0.25, 0);
        const archExtrude = new THREE.ExtrudeGeometry(archShape, { depth: hallW + 0.3, bevelEnabled: false, curveSegments: 18 });
        archExtrude.rotateY(Math.PI / 2);
        const archRoofMat = new THREE.MeshStandardMaterial({ color: 0x566370, roughness: 0.55, metalness: 0.28 });
        const archRoof = new THREE.Mesh(archExtrude, archRoofMat);
        archRoof.position.set(hallMinX - 0.15, hallH, hallCZ);
        archRoof.castShadow = true; archRoof.receiveShadow = true;
        b3Grp.add(archRoof);

        // 阶梯教室屋顶北前檐竖立大红立体字：「这 一 年  我 们 高 三 了」（图 3 & 图 5 真实位置与比例！）
        const sloganTex = T.createRoofRedSloganTexture('这 一 年   我 们 高 三 了');
        const sloganMat = new THREE.MeshStandardMaterial({
          map: sloganTex, transparent: true, alphaTest: 0.08, roughness: 0.38,
          emissive: new THREE.Color(0xb91c1c), emissiveIntensity: 0.20, side: THREE.DoubleSide
        });
        const sloganMesh = new THREE.Mesh(new THREE.PlaneGeometry(16.2, 1.85), sloganMat);
        sloganMesh.rotation.y = Math.PI; // 面朝 -Z 中庭广场！
        sloganMesh.position.set(hallCX - 0.6, hallH + 1.02, hallMinZ + 0.15);
        b3Grp.add(sloganMesh);
        // 立体字背后细钢支架（图 3 & 图 5 可见的黑色竖撑杆）
        for (let sx = hallMinX + 1.6; sx <= hallMaxX - 2.6; sx += 2.2) {
          makeBox(0.06, 1.75, 0.06, blackIronMat, sx, hallH + 0.88, hallMinZ + 0.22, b3Grp, false, false);
        }

        // 正北墙面（lz = 14.2，面朝 -Z 中庭）：
        // (a) 上部深黑底大红字灯箱匾额：「青春无悔   逐梦高考」（总宽 14.6m，高 0.88m，中心 y = 3.52m）
        const boardCX = hallMinX + 8.0; // lx = 15.8 (占据 [8.5, 23.1])
        makeBox(14.8, 3.82, 0.26, new THREE.MeshStandardMaterial({ color: 0x4a0e0e, roughness: 0.6 }), boardCX, 2.04, hallMinZ - 0.12);
        const topHdr = new THREE.Mesh(
          new THREE.PlaneGeometry(14.5, 0.86),
          new THREE.MeshStandardMaterial({ map: T.createHonorTopHeaderTexture(), roughness: 0.35 })
        );
        topHdr.rotation.y = Math.PI;
        topHdr.position.set(boardCX, 3.48, hallMinZ - 0.26);
        b3Grp.add(topHdr);

        // (b) 左下方独立 2K 超清【高三年级 光荣榜（72 位清晰人名与分数！）】（宽 9.1m × 高 2.76m，底离地 0.24m，中心 y = 1.62m，与人物身高 1.70m 平视对齐！）
        const honorPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(9.1, 2.76),
          new THREE.MeshStandardMaterial({
            map: T.createHonorRollNamesTexture(), roughness: 0.32, metalness: 0.06,
            emissive: new THREE.Color(0x241204), emissiveIntensity: 0.10
          })
        );
        honorPlane.rotation.y = Math.PI;
        // 注意面朝 -Z 时，观众看过去的“左边”是更大的 +X！
        // 观众站在 lz < 14 朝 +Z 看阶梯教室（等等：阶梯教室在南侧 lz = +14.2，观众在中庭 lz = 0 往南 +Z 看！）
        // 重要校验：观众往 +Z 看时，右手边是 -X，左手边是 +X！
        // 图 3 中观众面向西 (-X)，左前方是南翼 (+Z)：在南翼墙面上，靠近观众（东侧 +X）是蓝玻璃门 & 学习园地，远离观众（西侧 -X）是光荣榜？
        // 立刻核对图 3！！在图 3 里，观众面朝西 (-X)：
        //   画面最左边缘（最东 +X）是「高三年级 光荣榜」（在左边，离观众最近！），往右（往西 -X 远处延伸）依次是「高三年级 学习园地」、再往右（更西 -X）是「蓝灰双开玻璃门」和圆灌木花池！！
        //   太险了！核对图 3 立大功！！再确认一次图 3：
        //   图 3 观众看向西 (-X)：画面最左侧近处是「青春无悔 / 高三年级 光荣榜」，往右远处是「逐梦高考 / 高三年级 学习园地」，紧挨着学习园地右边（西端，连接教学楼处！）是蓝灰双开玻璃门和小圆灌木！！
        //   所以：东侧 (+X 大) = 光荣榜，西侧 (+X 小) = 学习园地，最西端 (靠近 lx = 8.2) = 蓝灰玻璃双开门！！
        //   同时再验算文字镜像：PlaneGeometry 默认正面朝 +Z；绕 Y 旋转 Math.PI 后法线朝 -Z（朝向中庭）：
        //   此时 Plane 的局部左 (-X) 旋转 180° 后指向世界 +X（即东侧近端！），局部右 (+X) 指向世界 -X（即西侧远端！）——
        //   所以站在中庭看向南墙 (+Z 方向) 时，从左到右正好是 +X 到 -X，文字 100% 正读不镜像，且左边 (+X) 是光荣榜、右边 (-X) 是学习园地、最右边是蓝灰玻璃双开门！！1000% 与图 3、图 5 完全吻合！！
        const doorW = 2.15;
        // 从东 (+X = 26.6) 到西 (+X = 8.2) 依次排布：光荣榜 (9.2m) -> 学习园地 (5.3m) -> 蓝灰玻璃门 (2.15m) -> 小花坛
        // 重新对齐灯箱与橱窗中心：
        // 光荣榜: lx ∈ [17.1, 26.3] (cx = 21.7, w = 9.2)
        // 学习园地: lx ∈ [11.6, 16.9] (cx = 14.25, w = 5.3)
        // 顶部黑底红字灯箱跨越 [11.5, 26.4] (cx = 18.95, w = 14.9)
        topHdr.geometry.dispose();
        topHdr.geometry = new THREE.PlaneGeometry(14.9, 0.86);
        topHdr.position.set(18.95, 3.48, hallMinZ - 0.26);
        // 调整背板位置到 cx = 18.95
        b3Grp.children[b3Grp.children.length - 2].position.x = 18.95;

        honorPlane.position.set(21.7, 1.62, hallMinZ - 0.26);
        b3Grp.add(honorPlane);

        const studyPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(5.3, 2.76),
          new THREE.MeshStandardMaterial({
            map: T.createStudyCornerTexture(), roughness: 0.32, metalness: 0.06,
            emissive: new THREE.Color(0x241204), emissiveIntensity: 0.10
          })
        );
        studyPlane.rotation.y = Math.PI;
        studyPlane.position.set(14.25, 1.62, hallMinZ - 0.26);
        b3Grp.add(studyPlane);

        // (c) 西端紧挨的真实人体比例蓝灰玻璃双开门（高 2.50m × 宽 2.10m，lx = 10.1）+ 门旁圆灌木花坛（lx = 8.4）
        const doorCX = 10.15, doorH = 2.52;
        makeBox(2.26, doorH + 0.16, 0.18, whiteCorridorMat, doorCX, (doorH + 0.16) / 2, hallMinZ - 0.08);
        const hallDoorGlass = new THREE.Mesh(
          new THREE.PlaneGeometry(1.96, doorH - 0.12),
          new THREE.MeshStandardMaterial({ color: 0x76abc9, roughness: 0.12, metalness: 0.58, envMapIntensity: 1.45 })
        );
        hallDoorGlass.rotation.y = Math.PI;
        hallDoorGlass.position.set(doorCX, doorH / 2 + 0.06, hallMinZ - 0.18);
        b3Grp.add(hallDoorGlass);
        makeBox(0.06, doorH, 0.06, metalFrameMat, doorCX, doorH / 2 + 0.06, hallMinZ - 0.20);
        makeBox(2.0, 0.06, 0.06, metalFrameMat, doorCX, 1.88, hallMinZ - 0.20);

        // 玻璃门右侧（西侧 lx = 8.45）砖石小花坛 + 圆球修剪冬青（图 3 细节！）
        makeBox(1.35, 0.58, 1.25, peachWallMat, 8.45, 0.29, hallMinZ - 0.62);
        const bush = new THREE.Mesh(new THREE.SphereGeometry(0.52, 12, 10), new THREE.MeshStandardMaterial({ color: 0x3f6e36, roughness: 0.85 }));
        bush.position.set(8.45, 0.92, hallMinZ - 0.62);
        bush.castShadow = true;
        b3Grp.add(bush);

        // 紧贴阶梯教室真实墙面的精确局部碰撞盒（北边界严格停在 lz = 13.94！玩家可零阻碍走到距离光荣榜 0.35m 贴脸看清每一个名字！）
        addLBox(hallMinX, hallMaxX, hallMinZ - 0.26, hallMaxZ, 0, hallH + 2.0);
      }

      // -------------------------------------------------------------------
      // 4) 南侧西段：4 层全实景可进入高三教学楼（1~4F 走廊 + 双跑楼梯 + 可进高三教室！）
      //    走廊区: lx ∈ [-22.0, +7.8], lz ∈ [+14.0, +16.8] (净宽 2.8m)
      //    教室&楼梯进深区: lx ∈ [-22.0, +7.8], lz ∈ [+16.8, +24.4] (深 7.6m)
      //      - 双跑楼梯间: lx ∈ [+1.8, +7.8] (宽 6.0m，1F 朝广场敞开入口！)
      //      - 东侧教室跨: lx ∈ [-10.0, +1.8] (宽 11.8m：2F 为主角班级「高三二部15班」，1F 为「高三一部1班」)
      //      - 西侧教室跨: lx ∈ [-21.8, -10.0] (宽 11.8m：2F 为「高三二部16班」，1F 为「高三一部2班」)
      // -------------------------------------------------------------------
      const ceilingFans = [];
      {
        const sMinX = -22.0, sMaxX = 7.8, sW = sMaxX - sMinX, sCX = (sMinX + sMaxX) / 2; // -7.1
        const corrMinZ = 14.0, corrMaxZ = 16.8, corrW = corrMaxZ - corrMinZ, corrCZ = 15.4;
        const roomMinZ = 16.8, roomMaxZ = 24.4, roomD = roomMaxZ - roomMinZ, roomCZ = 20.6;

        // 屋顶总盖板与女儿墙
        makeBox(sW + 0.4, 0.32, (roomMaxZ - corrMinZ) + 0.4, roofLightMat, sCX, totalH + 0.16, (corrMinZ + roomMaxZ) / 2);
        makeBox(sW + 0.4, 0.78, 0.32, peachWallMat, sCX, totalH + 0.40, corrMinZ);
        makeBox(sW + 0.4, 0.78, 0.32, peachWallMat, sCX, totalH + 0.40, roomMaxZ);

        // 南侧后外墙（1~4F 带采光玻璃窗与窗框）与东西山墙
        makeBox(0.32, totalH, roomMaxZ - corrMinZ, peachWallMat, sMinX, totalH / 2, (corrMinZ + roomMaxZ) / 2); // 西端墙
        makeBox(0.32, totalH, roomMaxZ - corrMinZ, pinkTileMat, sMaxX, totalH / 2, (corrMinZ + roomMaxZ) / 2);  // 东端墙
        addLBox(sMinX - 0.2, sMinX + 0.2, corrMinZ, roomMaxZ, 0, totalH + 1);
        addLBox(sMaxX - 0.2, sMaxX + 0.2, corrMinZ, roomMaxZ, 0, totalH + 1);
        addLBox(sMinX, sMaxX, roomMaxZ - 0.22, roomMaxZ + 0.22, 0, totalH + 1); // 南后外墙总碰撞

        // 走廊外侧白色结构方柱（间距约 4.96m，共 7 根）
        for (let i = 0; i <= 6; i++) {
          const px = sMinX + (i / 6) * sW;
          makeBox(0.36, totalH, 0.36, peachWallMat, px, totalH / 2, corrMinZ + 0.18);
          // 1F 柱子仅注册小柱体碰撞，柱间完全敞开供玩家自由出入一楼走廊与楼梯口！
          addLBox(px - 0.20, px + 0.20, corrMinZ, corrMinZ + 0.38, 0, baseFloorY + floorH);
        }

        const southBanners = [
          '争分夺秒   全力以赴   无悔青春   圆梦一高',
          '心中有目标   脚下有力量   眼里有光芒',
          '志存高远   自强不息   厚积薄发   天道酬勤',
          '博学之   审问之   慎思之   明辨之   笃行之'
        ];

        // 共享材质复用（大幅降低 Draw Call 与显存开销）
        const scheduleMat = new THREE.MeshStandardMaterial({ map: T.createStudyScheduleBoardTexture(), roughness: 0.5 });
        const starPosterMat = new THREE.MeshStandardMaterial({ map: T.createClassStarPosterTexture(), roughness: 0.48 });
        const blackboardMat = new THREE.MeshStandardMaterial({ map: T.createClassroomBlackboardTexture(), roughness: 0.65 });
        const upStairSignMat = new THREE.MeshStandardMaterial({ map: T.createFloorSignTexture('上楼 →', '#14532d', '#dcfce7'), roughness: 0.45 });
        const curtainMat = new THREE.MeshStandardMaterial({ color: 0x2b547e, roughness: 0.85, side: THREE.DoubleSide });
        const rollCurtainMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.72 });
        const tvScreenMat = new THREE.MeshStandardMaterial({ color: 0x090d14, roughness: 0.15, metalness: 0.5 });
        const blueBoxMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.45 });
        const purpleCupMat = new THREE.MeshStandardMaterial({ color: 0x4c1d95, roughness: 0.35 });
        const navyBagMat = new THREE.MeshStandardMaterial({ color: 0x172554, roughness: 0.75 });
        const redPipeMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.4, metalness: 0.4 });
        const bookStackMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 });

        const smartboardMat = new THREE.MeshStandardMaterial({ map: T.createSmartboardScreenTexture(), roughness: 0.22, emissive: new THREE.Color(0x0b2239), emissiveIntensity: 0.35 });
        const backPosterMat = new THREE.MeshStandardMaterial({ map: T.createClassBackPosterTexture(), roughness: 0.48 });
        const stainlessMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.25, metalness: 0.82 });
        const stoneBaseMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.75 });
        const textbookBlueMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.65 });
        const textbookGreenMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.65 });
        const textbookYellowMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65 });
        const firePipeMat = redPipeMat;

        // 走廊复习小课桌辅助函数（图 1 & 图 4 灵魂细节：木面铁腿桌 + 彩色书摞 + 紫色保温杯/深蓝书包）
        function addCorridorStudyDesk(dx, fy, dz, hasBag = false) {
          const dg = new THREE.Group();
          dg.position.set(dx, fy, dz);
          b3Grp.add(dg);
          makeBox(1.05, 0.04, 0.48, woodHandrailMat, 0, 0.74, 0, dg);
          [[-0.46, -0.19], [0.46, -0.19], [-0.46, 0.19], [0.46, 0.19]].forEach(([lx, lz]) => {
            makeBox(0.04, 0.74, 0.04, deskLegMat, lx, 0.37, lz, dg, false, false);
          });
          // 一摞复习资料书
          makeBox(0.28, 0.14, 0.22, bookStackMat, -0.22, 0.83, 0, dg, false, false);
          makeBox(0.26, 0.03, 0.20, redPipeMat, -0.22, 0.91, 0, dg, false, false);
          // 紫色保温杯
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 10), purpleCupMat);
          cup.position.set(0.22, 0.87, -0.06);
          dg.add(cup);
          if (hasBag) {
            makeBox(0.32, 0.36, 0.18, navyBagMat, 0.30, 0.94, 0.05, dg, false, false);
          }
        }

        // 室内柔和补光灯（不投阴影，确保走进 1F/2F 走廊和教室内光线明亮通透！）
        const inLight1 = new THREE.PointLight(0xfff6e5, 1.15, 26, 1.1);
        inLight1.position.set(-6.0, baseFloorY + floorH + 2.8, 18.2);
        const inLight2 = new THREE.PointLight(0xfff6e5, 1.05, 24, 1.1);
        inLight2.position.set(4.8, baseFloorY + floorH * 1.5, 20.5);
        b3Grp.add(inLight1, inLight2);

        // 逐层构建 1F ~ 4F 走廊、楼梯、护栏铁栅栏与教室！
        for (let fl = 0; fl < floors; fl++) {
          const fy = baseFloorY + fl * floorH;
          const ceilY = fy + floorH;

          // A. 走廊暗绿水磨石楼板 + 金属踢脚线 + 石材柱脚防撞墩
          makeBox(sW, 0.18, corrW, terrazzoMat, sCX, fy - 0.09, corrCZ, b3Grp, true, true);
          makeBox(sW, 0.12, 0.04, stoneBaseMat, sCX, fy + 0.06, roomMinZ - 0.11, b3Grp, false, false);
          for (let i = 0; i <= 6; i++) {
            const px = sMinX + (i / 6) * sW;
            makeBox(0.44, 0.22, 0.44, stoneBaseMat, px, fy + 0.11, corrMinZ + 0.18, b3Grp, false, false);
          }

          // 走廊天花板底面 + 吸顶长条暖光灯 + 吊杆金属桥架 + 并排红消防管卡箍阀门
          makeBox(sW, 0.14, corrW, interiorWhiteMat, sCX, ceilY - 0.07, corrCZ, b3Grp, false, true);
          makeBox(sW - 1.2, 0.05, 0.34, railBarMat, sCX, ceilY - 0.30, corrMinZ + 0.58, b3Grp, false, false);
          const firePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, sW - 1.2, 10), firePipeMat);
          firePipe.rotation.z = Math.PI / 2;
          firePipe.position.set(sCX, ceilY - 0.30, corrMinZ + 0.88);
          b3Grp.add(firePipe);
          for (let lx = -19.5; lx <= 5.5; lx += 5.0) {
            makeBox(1.15, 0.06, 0.32, corridorLightMat, lx, ceilY - 0.16, corrCZ + 0.15, b3Grp, false, false);
            // 桥架吊杆与消防管红色固定卡箍
            makeBox(0.03, 0.22, 0.52, railBarMat, lx + 1.5, ceilY - 0.20, corrMinZ + 0.72, b3Grp, false, false);
          }

          // 走廊丰富校园实景设施：红色立体消防栓箱 + 智能不锈钢温水饮水机 + 双色分类垃圾桶 + 壁挂广播音箱！
          // 1) 红色消防栓箱（带透明玻璃小窗与白色水带盘，贴在东墙旁走廊）
          makeBox(0.72, 0.96, 0.18, redPipeMat, sMaxX - 0.22, fy + 1.22, corrMinZ + 0.75, b3Grp, true, false);
          makeBox(0.56, 0.76, 0.04, clearWinGlassMat, sMaxX - 0.30, fy + 1.22, corrMinZ + 0.75, b3Grp, false, false);
          makeBox(0.05, 0.16, 0.05, stainlessMat, sMaxX - 0.32, fy + 1.22, corrMinZ + 0.96, b3Grp, false, false);
          // 2) 不锈钢校园智能温水饮水机（带双接水龙头与蓝光显示屏，放在楼梯西侧隔墙旁）
          makeBox(0.62, 1.32, 0.42, stainlessMat, 1.48, fy + 0.66, roomMinZ - 0.24, b3Grp, true, true);
          makeBox(0.52, 0.28, 0.04, tvScreenMat, 1.48, fy + 1.05, roomMinZ - 0.46, b3Grp, false, false);
          makeBox(0.56, 0.08, 0.24, deskLegMat, 1.48, fy + 0.72, roomMinZ - 0.48, b3Grp, false, false);
          // 3) 走廊蓝绿双色分类垃圾桶 + 壁挂广播音箱
          makeBox(0.32, 0.64, 0.30, blueBoxMat, -9.75, fy + 0.32, corrMinZ + 0.36, b3Grp, true, false);
          makeBox(0.32, 0.64, 0.30, dadoGreenMat, -9.38, fy + 0.32, corrMinZ + 0.36, b3Grp, true, false);
          makeBox(0.24, 0.32, 0.16, blackIronMat, -4.5, fy + 2.65, roomMinZ - 0.14, b3Grp, false, false);

          // 走廊东端墙面挂图 4 同款红底白字「1 F / 2 F / 3 F / 4 F」楼层牌！
          const fSign = new THREE.Mesh(
            new THREE.PlaneGeometry(0.86, 0.44),
            new THREE.MeshStandardMaterial({ map: T.createFloorSignTexture(`${fl + 1} F`, '#b83b24', '#ffffff'), roughness: 0.45 })
          );
          fSign.rotation.y = -Math.PI / 2;
          fSign.position.set(sMaxX - 0.18, fy + 2.05, corrCZ);
          b3Grp.add(fSign);

          // B. 走廊外侧（北侧 lz = 14.0）：2~4F 半高暖粉矮墙 + 外挂红横幅 + 图 4 同款银灰密集竖向防盗铁栅栏！
          if (fl > 0) {
            const wallH = 0.92;
            makeBox(sW, wallH, 0.18, peachWallMat, sCX, fy + wallH / 2, corrMinZ + 0.09);
            // 内侧金属扶手横杆 + 密集竖向防盗铁栏杆（直达梁底，间距 0.26m，用合并或轻量网格渲染！）
            makeBox(sW, 0.05, 0.06, railBarMat, sCX, fy + 1.08, corrMinZ + 0.15, b3Grp, false, false);
            makeBox(sW, 0.05, 0.06, railBarMat, sCX, ceilY - 0.22, corrMinZ + 0.15, b3Grp, false, false);
            const barH = (ceilY - 0.22) - (fy + wallH);
            for (let bx = sMinX + 0.35; bx < sMaxX - 0.2; bx += 0.32) {
              makeBox(0.025, barH, 0.025, railBarMat, bx, fy + wallH + barH / 2, corrMinZ + 0.15, b3Grp, false, false);
            }
            // 2~4F 走廊北侧防坠落护栏碰撞墙
            addLBox(sMinX, sMaxX, corrMinZ - 0.05, corrMinZ + 0.24, fy, ceilY);
          }
          // 1~4F 外立面励志红横幅
          const sBan = new THREE.Mesh(
            new THREE.PlaneGeometry(sW - 1.2, 0.76),
            new THREE.MeshStandardMaterial({ map: T.createCorridorBannerTexture(southBanners[fl]), roughness: 0.58 })
          );
          sBan.rotation.y = Math.PI;
          sBan.position.set(sCX, fl === 0 ? (fy + 2.76) : (fy + 0.48), corrMinZ - 0.02);
          b3Grp.add(sBan);

          // 2~4F 走廊边摆放高三走廊复习小课桌（紧贴北护栏内侧 lz = 14.48，不挡主通道！）
          if (fl >= 1) {
            [-17.5, -12.8, -6.8, -2.6].forEach((dx, idx) => addCorridorStudyDesk(dx, fy, corrMinZ + 0.48, idx % 2 === 1));
          }

          // C. 双跑折返楼梯间（lx ∈ [+1.8, +7.8], lz ∈ [+16.8, +24.4]）
          //    1F->2F, 2F->3F, 3F->4F 共三组双跑梯，4F 楼梯口设平台与安全栏杆
          makeBox(0.24, floorH, roomD, pinkTileMat, 1.8, fy + floorH / 2, roomCZ); // 楼梯间西隔墙
          addLBox(1.66, 1.94, roomMinZ, roomMaxZ, fy, ceilY);
          // 楼梯口走廊衔接平层地板
          makeBox(5.8, 0.18, 0.5, terrazzoMat, 4.8, fy - 0.09, 17.0, b3Grp, false, true);

          if (fl < floors - 1) {
            const yMid = fy + floorH * 0.5;
            const yNext = fy + floorH;
            const steps = 10;
            const runLen = 4.8; // lz: 17.1 -> 21.9
            const stepD = runLen / steps;
            const stepH = (floorH * 0.5) / steps;
            const treadMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.62 });

            // 第一跑（东侧 lx ∈ [4.85, 7.55]，从 lz=17.1 向南上行至 lz=21.9 半层平台）
            for (let s = 0; s < steps; s++) {
              const sy = fy + (s + 1) * stepH;
              const sz = 17.1 + (s + 0.5) * stepD;
              makeBox(2.7, stepH + 0.12, stepD + 0.04, treadMat, 6.2, sy - (stepH + 0.12) / 2, sz);
            }
            // 半层水磨石休息平台（lz ∈ [21.9, 24.25], lx ∈ [1.95, 7.65]，高度 yMid）
            makeBox(5.7, 0.22, 2.35, terrazzoMat, 4.8, yMid - 0.11, 23.08);
            // 楼梯间南侧实心外墙（挖出中央 2.4m × 1.35m 真实采光窗洞 + 墨绿窗框，四周严密不漏空！）
            makeBox(6.0, 1.10, 0.26, pinkTileMat, 4.8, yMid + 0.55, roomMaxZ);
            makeBox(6.0, floorH - 2.45, 0.26, pinkTileMat, 4.8, yMid + 2.45 + (floorH - 2.45) / 2, roomMaxZ);
            makeBox(1.8, 1.35, 0.26, pinkTileMat, 2.7, yMid + 1.775, roomMaxZ);
            makeBox(1.8, 1.35, 0.26, pinkTileMat, 6.9, yMid + 1.775, roomMaxZ);
            const stWin = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.35), clearWinGlassMat);
            stWin.rotation.y = Math.PI;
            stWin.position.set(4.8, yMid + 1.775, roomMaxZ - 0.14);
            b3Grp.add(stWin);
            makeBox(2.46, 0.07, 0.28, darkGreenFrameMat, 4.8, yMid + 1.12, roomMaxZ, b3Grp, false, false);
            makeBox(2.46, 0.07, 0.28, darkGreenFrameMat, 4.8, yMid + 2.43, roomMaxZ, b3Grp, false, false);
            makeBox(0.06, 1.35, 0.28, darkGreenFrameMat, 4.8, yMid + 1.775, roomMaxZ, b3Grp, false, false);
            // 图 2 同款「上楼 →」绿底指示牌（端正贴在窗户左侧实心粉瓷砖墙面上，不悬空！）
            const upSign = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.34), upStairSignMat);
            upSign.rotation.y = Math.PI;
            upSign.position.set(2.75, yMid + 1.75, roomMaxZ - 0.145);
            b3Grp.add(upSign);

            // 第二跑（西侧 lx ∈ [1.95, 4.65]，从 lz=21.9 向北折返上行至 lz=17.1 上一层走廊！）
            for (let s = 0; s < steps; s++) {
              const sy = yMid + (s + 1) * stepH;
              const sz = 21.9 - (s + 0.5) * stepD;
              makeBox(2.7, stepH + 0.12, stepD + 0.04, treadMat, 3.3, sy - (stepH + 0.12) / 2, sz);
            }

            // 图 2 同款：中井黑色铁艺立柱栏杆 + 原木色倾斜扶手（位于 lx = 4.75, lz ∈ [17.1, 21.9]）
            for (let b = 0; b <= 8; b++) {
              const f = b / 8;
              const bz1 = 17.1 + f * runLen, by1 = fy + f * (floorH * 0.5);
              makeBox(0.04, 0.92, 0.04, blackIronMat, 4.82, by1 + 0.46, bz1, b3Grp, false, false);
              const bz2 = 21.9 - f * runLen, by2 = yMid + f * (floorH * 0.5);
              makeBox(0.04, 0.92, 0.04, blackIronMat, 4.68, by2 + 0.46, bz2, b3Grp, false, false);
            }
            const railLen = Math.hypot(runLen, floorH * 0.5);
            const railSlope = Math.atan2(floorH * 0.5, runLen);
            const hr1 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, railLen, 8), woodHandrailMat);
            hr1.rotation.x = Math.PI / 2 - railSlope;
            hr1.position.set(4.82, fy + floorH * 0.25 + 0.92, 19.5);
            const hr2 = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, railLen, 8), woodHandrailMat);
            hr2.rotation.x = -(Math.PI / 2 - railSlope);
            hr2.position.set(4.68, yMid + floorH * 0.25 + 0.92, 19.5);
            b3Grp.add(hr1, hr2);

            // 中井防卡防坠薄碰撞隔条
            addLBox(4.64, 4.86, 17.1, 21.9, fy, yNext + 1.0);
            } else {
            // 4F 顶层楼梯间南侧封顶外墙 + 护栏
            makeBox(6.0, floorH + 1.8, 0.26, pinkTileMat, 4.8, fy + (floorH + 1.8) / 2 - 0.9, roomMaxZ);
            makeBox(2.7, 0.98, 0.12, blackIronMat, 6.2, fy + 0.49, 17.15);
            makeBox(0.12, 0.98, 4.8, blackIronMat, 4.82, fy + 0.49, 19.5);
            addLBox(4.78, 7.65, 17.08, 24.3, fy, ceilY);
          }
          // 1F 楼梯间地面与底层南墙裙封堵
          if (fl === 0) {
            makeBox(6.0, floorH * 0.5 + 0.2, 0.26, pinkTileMat, 4.8, (floorH * 0.5 + 0.2) / 2, roomMaxZ);
          }

          // D. 两间大教室（东教室 lx ∈ [-10.0, +1.8]；西教室 lx ∈ [-21.8, -10.0]）
          const roomConfigs = [
            { rMinX: -10.0, rMaxX: 1.8, name: fl === 1 ? '高三二部15班' : (fl === 0 ? '高三一部1班' : `高三${fl + 1}部${fl * 4 + 1}班`), fullInterior: fl <= 1 },
            { rMinX: -21.8, rMaxX: -10.0, name: fl === 1 ? '高三二部16班' : (fl === 0 ? '高三一部2班' : `高三${fl + 1}部${fl * 4 + 2}班`), fullInterior: fl <= 1 }
          ];

          roomConfigs.forEach((rc) => {
            const rw = rc.rMaxX - rc.rMinX; // 11.8m
            const rcx = (rc.rMinX + rc.rMaxX) / 2;

            // 教室地板、天花板与两教室间分户隔墙
            makeBox(rw, 0.18, roomD, classFloorMat, rcx, fy - 0.09, roomCZ, b3Grp, false, true);
            makeBox(rw, 0.14, roomD, interiorWhiteMat, rcx, ceilY - 0.07, roomCZ, b3Grp, false, true);
            makeBox(0.22, floorH, roomD, interiorWhiteMat, rc.rMinX, fy + floorH / 2, roomCZ);
            addLBox(rc.rMinX - 0.14, rc.rMinX + 0.14, roomMinZ, roomMaxZ, fy, ceilY);

            // 走廊与教室之间的隔墙（lz = 16.8）—— 精确留出前后两个 1.32m × 2.30m 常开真门洞！！
            //   前门（东侧靠近讲台）：中心 lx = rc.rMaxX - 1.55 -> 门洞 [rMaxX - 2.21, rMaxX - 0.89]
            //   后门（西侧靠近后排）：中心 lx = rc.rMinX + 1.35 -> 门洞 [rMinX + 0.69, rMinX + 2.01]
            const d1L = rc.rMinX + 0.69, d1R = rc.rMinX + 2.01, d1C = (d1L + d1R) / 2;
            const d2L = rc.rMaxX - 2.21, d2R = rc.rMaxX - 0.89, d2C = (d2L + d2R) / 2;
            const doorH = 2.30;

            // 三段实心隔墙（西门左段、两门中间窗墙段、东门右段）+ 门楣上方墙
            const buildWallSeg = (x1, x2) => {
              const sw = x2 - x1, scx = (x1 + x2) / 2;
              if (sw <= 0.05) return;
              // 下半部 1.1m 灰绿墙裙 + 上半部暖粉瓷砖墙（图 1 走廊实景配色！）
              makeBox(sw, 1.10, 0.22, dadoGreenMat, scx, fy + 0.55, roomMinZ);
              makeBox(sw, floorH - 1.10, 0.22, pinkTileMat, scx, fy + 1.10 + (floorH - 1.10) / 2, roomMinZ);
              addLBox(x1, x2, roomMinZ - 0.14, roomMinZ + 0.14, fy, ceilY);
            };

            buildWallSeg(rc.rMinX, d1L);
            buildWallSeg(d2R, rc.rMaxX);

            // 中间段（x ∈ [d1R, d2L]，长约 7.58m）：带两扇真实深墨绿框透明玻璃大窗（可从走廊直接看进教室！）
            {
              const mL = d1R, mR = d2L, mw = mR - mL, mcx = (mL + mR) / 2;
              // 窗台下实心墙（高 1.05m）与窗顶上墙
              makeBox(mw, 1.05, 0.22, dadoGreenMat, mcx, fy + 0.525, roomMinZ);
              makeBox(mw, floorH - 2.65, 0.22, pinkTileMat, mcx, fy + 2.65 + (floorH - 2.65) / 2, roomMinZ);
              // 左柱、中柱、右柱（包夹两扇 2.0m 宽透明玻璃窗）
              const w1C = mcx - 1.55, w2C = mcx + 1.35, winW = 1.90, winH = 1.58;
              makeBox((w1C - winW / 2) - mL, 1.60, 0.22, pinkTileMat, (mL + w1C - winW / 2) / 2, fy + 1.85, roomMinZ);
              makeBox((w2C - winW / 2) - (w1C + winW / 2), 1.60, 0.22, pinkTileMat, (w1C + w2C) / 2, fy + 1.85, roomMinZ);
              makeBox(mR - (w2C + winW / 2), 1.60, 0.22, pinkTileMat, (w2C + winW / 2 + mR) / 2, fy + 1.85, roomMinZ);

              [w1C, w2C].forEach((wc) => {
                makeBox(winW + 0.12, 0.08, 0.25, darkGreenFrameMat, wc, fy + 1.08, roomMinZ, b3Grp, false, false);
                makeBox(winW + 0.12, 0.08, 0.25, darkGreenFrameMat, wc, fy + 2.62, roomMinZ, b3Grp, false, false);
                makeBox(0.07, winH, 0.25, darkGreenFrameMat, wc - winW / 2, fy + 1.85, roomMinZ, b3Grp, false, false);
                makeBox(0.07, winH, 0.25, darkGreenFrameMat, wc, fy + 1.85, roomMinZ, b3Grp, false, false);
                makeBox(0.07, winH, 0.25, darkGreenFrameMat, wc + winW / 2, fy + 1.85, roomMinZ, b3Grp, false, false);
                const gPane = new THREE.Mesh(new THREE.PlaneGeometry(winW, winH), clearWinGlassMat);
                gPane.position.set(wc, fy + 1.85, roomMinZ);
                b3Grp.add(gPane);
              });
              // 整段窗墙对玩家设碰撞（不能穿窗，只能从两边敞开的大门走进教室！）
              addLBox(mL, mR, roomMinZ - 0.14, roomMinZ + 0.14, fy, ceilY);

              // 图 1 走廊文化墙细节：门右【学习标兵/进步之星】照片光荣榜 + 窗下励志大红横幅！
              const starP = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.42), starPosterMat);
              starP.rotation.y = Math.PI;
              starP.position.set(mR - 0.62, fy + 1.85, roomMinZ - 0.125);
              b3Grp.add(starP);

              const lowBan = new THREE.Mesh(
                new THREE.PlaneGeometry(4.6, 0.62),
                new THREE.MeshStandardMaterial({ map: T.createCorridorBannerTexture('拼搏百日   笑傲高考'), roughness: 0.6 })
              );
              lowBan.rotation.y = Math.PI;
              lowBan.position.set(mcx - 0.1, fy + 0.56, roomMinZ - 0.125);
              b3Grp.add(lowBan);
            }

            // 前后两个真实门洞装潢（深墨绿门框 + 上方采光亮窗 + 图 1 卷起的白色门帘圆筒！）
            [d1C, d2C].forEach((dc) => {
              const dw = 1.32;
              makeBox(dw, floorH - (doorH + 0.45), 0.22, pinkTileMat, dc, fy + doorH + 0.45 + (floorH - doorH - 0.45) / 2, roomMinZ);
              makeBox(0.08, doorH + 0.45, 0.25, darkGreenFrameMat, dc - dw / 2 + 0.04, fy + (doorH + 0.45) / 2, roomMinZ, b3Grp, false, false);
              makeBox(0.08, doorH + 0.45, 0.25, darkGreenFrameMat, dc + dw / 2 - 0.04, fy + (doorH + 0.45) / 2, roomMinZ, b3Grp, false, false);
              makeBox(dw, 0.08, 0.25, darkGreenFrameMat, dc, fy + doorH + 0.42, roomMinZ, b3Grp, false, false);
              // 卷在门顶高 2.28m 处的白色门帘圆卷 + 两条黑绑带（完全不碰玩家头顶，100% 还原图 1！）
              const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, dw - 0.08, 12), rollCurtainMat);
              roll.rotation.z = Math.PI / 2;
              roll.position.set(dc, fy + doorH - 0.02, roomMinZ - 0.13);
              b3Grp.add(roll);
              [-0.36, 0.36].forEach((bx) => {
                const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 10), blackIronMat);
                strap.rotation.z = Math.PI / 2;
                strap.position.set(dc + bx, fy + doorH - 0.02, roomMinZ - 0.13);
                b3Grp.add(strap);
              });
            });

            // 前门东侧墙面（x ∈ [d2R, rMaxX]）：挂图 1 同款【高三二部15班】红顶绿底教师牌 + 电子班牌 + 蓝意见箱 + 【本周自习安排】！
            {
              const px = d2R + 0.44;
              const plaque = new THREE.Mesh(
                new THREE.PlaneGeometry(0.56, 0.84),
                new THREE.MeshStandardMaterial({ map: T.createClassPlaqueTexture(rc.name), roughness: 0.45 })
              );
              plaque.rotation.y = Math.PI;
              plaque.position.set(px, fy + 2.02, roomMinZ - 0.125);
              b3Grp.add(plaque);

              // 银框黑屏电子班牌
              makeBox(0.68, 0.46, 0.04, railBarMat, px, fy + 1.26, roomMinZ - 0.13, b3Grp, false, false);
              makeBox(0.60, 0.38, 0.05, tvScreenMat, px, fy + 1.26, roomMinZ - 0.135, b3Grp, false, false);
              // 蓝色意见箱
              makeBox(0.26, 0.34, 0.08, blueBoxMat, px, fy + 0.74, roomMinZ - 0.14, b3Grp, false, false);

              // 门旁【本周自习安排】白板（贴在更东一点的空墙或走廊转角墙上）
              if (rc.rMaxX > 0) {
                const sch = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.80), scheduleMat);
                sch.rotation.y = -Math.PI / 2;
                sch.position.set(1.67, fy + 1.56, roomMinZ - 0.75);
                b3Grp.add(sch);
              }
            }

            // E. 教室南侧实心外墙（挖出 3 扇 2.0m × 1.60m 真实墨绿分格采光窗洞，内白外粉，严密不漏空！）
            {
              const winCenters = [rc.rMinX + 2.5, rc.rMinX + 5.9, rc.rMinX + 9.3];
              const ww = 2.0, wh = 1.60;
              // 窗台下实心墙（高 1.05m，内侧浅白，外侧暖粉）与窗顶上实心过梁墙
              makeBox(rw, 1.05, 0.14, interiorWhiteMat, rcx, fy + 0.525, roomMaxZ - 0.07);
              makeBox(rw, 1.05, 0.14, peachWallMat, rcx, fy + 0.525, roomMaxZ + 0.07);
              makeBox(rw, floorH - 2.65, 0.14, interiorWhiteMat, rcx, fy + 2.65 + (floorH - 2.65) / 2, roomMaxZ - 0.07);
              makeBox(rw, floorH - 2.65, 0.14, peachWallMat, rcx, fy + 2.65 + (floorH - 2.65) / 2, roomMaxZ + 0.07);
              // 4 段窗间实心墙柱
              const edges = [rc.rMinX, winCenters[0] - ww / 2, winCenters[0] + ww / 2, winCenters[1] - ww / 2, winCenters[1] + ww / 2, winCenters[2] - ww / 2, winCenters[2] + ww / 2, rc.rMaxX];
              for (let p = 0; p < edges.length; p += 2) {
                const x1 = edges[p], x2 = edges[p + 1], pw = x2 - x1;
                if (pw > 0.04) {
                  makeBox(pw, wh, 0.14, interiorWhiteMat, (x1 + x2) / 2, fy + 1.85, roomMaxZ - 0.07);
                  makeBox(pw, wh, 0.14, peachWallMat, (x1 + x2) / 2, fy + 1.85, roomMaxZ + 0.07);
                }
              }
              // 3 扇墨绿十字分格窗框 + 玻璃 + 室内蓝窗帘
              winCenters.forEach((wx) => {
                makeBox(ww + 0.10, 0.07, 0.28, darkGreenFrameMat, wx, fy + 1.08, roomMaxZ, b3Grp, false, false);
                makeBox(ww + 0.10, 0.07, 0.28, darkGreenFrameMat, wx, fy + 2.62, roomMaxZ, b3Grp, false, false);
                makeBox(0.06, wh, 0.28, darkGreenFrameMat, wx - ww / 2, fy + 1.85, roomMaxZ, b3Grp, false, false);
                makeBox(0.06, wh, 0.28, darkGreenFrameMat, wx, fy + 1.85, roomMaxZ, b3Grp, false, false);
                makeBox(0.06, wh, 0.28, darkGreenFrameMat, wx + ww / 2, fy + 1.85, roomMaxZ, b3Grp, false, false);
                makeBox(ww, 0.05, 0.28, darkGreenFrameMat, wx, fy + 1.95, roomMaxZ, b3Grp, false, false);
                const swin = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), clearWinGlassMat);
                swin.rotation.y = Math.PI;
                swin.position.set(wx, fy + 1.85, roomMaxZ);
                b3Grp.add(swin);
                if (rc.fullInterior) {
                  const curL = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 1.66), curtainMat);
                  curL.rotation.y = Math.PI;
                  curL.position.set(wx - 0.80, fy + 1.85, roomMaxZ - 0.16);
                  b3Grp.add(curL);
                }
              });
            }

            // F. 教室内部全精装建模（1F & 2F 全套精装可自由走入听课；3F & 4F 装黑板与灯管供窗外观赏）
            // 东墙内侧白墙面 + 深墨绿手写导数大黑板（与东北侧多媒体一体机错开留白，零重叠！）
            makeBox(0.16, floorH, roomD, interiorWhiteMat, rc.rMaxX - 0.08, fy + floorH / 2, roomCZ);
            const bb = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.38), blackboardMat);
            bb.rotation.y = -Math.PI / 2;
            bb.position.set(rc.rMaxX - 0.18, fy + 1.72, roomCZ + 0.55);
            b3Grp.add(bb);

            if (rc.fullInterior) {
              // 讲台木地台 + 讲桌 + 86寸壁挂多媒体触控一体机 + 粉笔盒/黑板擦/讲台麦克风！
              makeBox(1.15, 0.18, 4.6, woodHandrailMat, rc.rMaxX - 0.72, fy + 0.09, roomCZ + 0.35);
              makeBox(0.68, 0.92, 1.15, woodHandrailMat, rc.rMaxX - 0.95, fy + 0.64, roomCZ + 0.35);
              addLBox(rc.rMaxX - 1.32, rc.rMaxX - 0.58, roomCZ - 0.27, roomCZ + 0.97, fy, fy + 1.2);
              // 讲台粉笔盒、木质黑板擦与麦克风
              makeBox(0.18, 0.06, 0.12, textbookYellowMat, rc.rMaxX - 0.92, fy + 1.13, roomCZ + 0.07, b3Grp, false, false);
              makeBox(0.14, 0.04, 0.06, woodHandrailMat, rc.rMaxX - 0.88, fy + 1.12, roomCZ + 0.47, b3Grp, false, false);
              makeBox(0.03, 0.28, 0.03, blackIronMat, rc.rMaxX - 1.05, fy + 1.24, roomCZ + 0.67, b3Grp, false, false);
              // 讲台东北侧壁挂 86 寸高三数学多媒体一体机屏幕（独立置于黑板左侧，完美错开！）
              makeBox(0.08, 1.08, 1.78, blackIronMat, rc.rMaxX - 0.18, fy + 1.72, roomMinZ + 1.22, b3Grp, false, false);
              const sb = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.96), smartboardMat);
              sb.rotation.y = -Math.PI / 2;
              sb.position.set(rc.rMaxX - 0.23, fy + 1.72, roomMinZ + 1.22);
              b3Grp.add(sb);
              // 教室西侧后墙「拼搏百日 · 决胜高考」励志文化墙大海报
              const bp = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 1.75), backPosterMat);
              bp.rotation.y = Math.PI / 2;
              bp.position.set(rc.rMinX + 0.14, fy + 1.75, roomCZ);
              b3Grp.add(bp);

              // 天花板 4 盏吸顶日光灯盘 + 2 台实时缓慢旋转的白色三叶吊扇（图 1 教室实拍细节！）
              for (let li = 0; li < 4; li++) {
                const lx = rc.rMinX + 2.2 + (li % 2) * 4.8;
                const lz = roomMinZ + 2.1 + Math.floor(li / 2) * 3.4;
                makeBox(1.25, 0.05, 0.28, corridorLightMat, lx, ceilY - 0.16, lz, b3Grp, false, false);
              }
              [rcx - 2.0, rcx + 1.6].forEach((fx) => {
                const fanGrp = new THREE.Group();
                fanGrp.position.set(fx, ceilY - 0.48, roomCZ);
                b3Grp.add(fanGrp);
                const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.36, 6), interiorWhiteMat);
                rod.position.y = 0.18;
                const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12), interiorWhiteMat);
                fanGrp.add(rod, hub);
                for (let bl = 0; bl < 3; bl++) {
                  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.015, 0.12), interiorWhiteMat);
                  blade.rotation.y = (bl / 3) * Math.PI * 2;
                  blade.translateX(0.52);
                  fanGrp.add(blade);
                }
                ceilingFans.push(fanGrp);
              });

              // 4 排 × 4 组 = 16 套高三双人木面课桌椅（留出前排、后排与中央 1.25m 宽主过道，玩家可在教室里自由走动与坐下！）
              // x 方向 4 排（面向 +X 黑板）：rc.rMinX + [2.5, 4.1, 5.7, 7.3]
              // z 方向分为北侧两组与南侧两组，中间 roomCZ 留出 1.35m 宽中央纵过道！
              const rowXs = [rc.rMinX + 2.6, rc.rMinX + 4.2, rc.rMinX + 5.8, rc.rMinX + 7.4];
              const colZs = [roomMinZ + 1.65, roomMinZ + 2.85, roomMaxZ - 2.85, roomMaxZ - 1.65];
              rowXs.forEach((dx, ri) => {
                colZs.forEach((dz, ci) => {
                  // 课桌面 + 桌斗 + 铁腿
                  makeBox(0.52, 0.035, 0.96, woodHandrailMat, dx, fy + 0.74, dz, b3Grp, true, true);
                  makeBox(0.44, 0.14, 0.90, deskLegMat, dx - 0.02, fy + 0.64, dz, b3Grp, false, false);
                  makeBox(0.04, 0.72, 0.04, deskLegMat, dx + 0.21, fy + 0.36, dz - 0.43, b3Grp, false, false);
                  makeBox(0.04, 0.72, 0.04, deskLegMat, dx + 0.21, fy + 0.36, dz + 0.43, b3Grp, false, false);
                  // 高三课桌上的彩色学科书本摞、笔筒与水杯（丰富真实高三学习气息！）
                  const bookMats = [textbookBlueMat, textbookGreenMat, textbookYellowMat, bookStackMat];
                  makeBox(0.24, 0.04, 0.18, bookMats[(ri + ci) % 4], dx + 0.06, fy + 0.78, dz - 0.24, b3Grp, false, false);
                  makeBox(0.22, 0.04, 0.17, bookMats[(ri + ci + 1) % 4], dx + 0.07, fy + 0.82, dz - 0.23, b3Grp, false, false);
                  if ((ri + ci) % 2 === 0) {
                    makeBox(0.21, 0.05, 0.16, bookStackMat, dx + 0.06, fy + 0.865, dz - 0.24, b3Grp, false, false);
                    makeBox(0.06, 0.11, 0.06, purpleCupMat, dx + 0.12, fy + 0.815, dz + 0.28, b3Grp, false, false);
                  } else {
                    makeBox(0.06, 0.09, 0.06, blueBoxMat, dx + 0.12, fy + 0.805, dz + 0.26, b3Grp, false, false);
                  }
                  // 课椅（在课桌西侧 -X 0.44m）
                  makeBox(0.36, 0.035, 0.82, woodHandrailMat, dx - 0.44, fy + 0.44, dz, b3Grp, false, true);
                  makeBox(0.04, 0.38, 0.80, woodHandrailMat, dx - 0.60, fy + 0.64, dz, b3Grp, false, false);
                  // 课桌椅紧凑实体碰撞（留足 1.35m 宽中央纵过道与前后排过道自由穿行，不穿模课桌！）
                  addLBox(dx - 0.55, dx + 0.24, dz - 0.44, dz + 0.44, fy, fy + 0.85);
                });
              });
            }
          });
        }
      }

      // 吊扇缓缓旋转动画
      updatables.push((dt) => {
        for (let i = 0; i < ceilingFans.length; i++) {
          ceilingFans[i].rotation.y += dt * 2.6;
        }
      });

      // 中庭广场两棵对称小圆冠景观乔木（按图 3 真实比例 s = 0.56，下雪自动覆雪！）
      b3TreeWorldPositions.push(toWorld(-9.5, 4.2));
      b3TreeWorldPositions.push(toWorld(-13.2, -4.8));

      // -------------------------------------------------------------------
      // 导出三号教学楼多层爬楼高度场、精细局部碰撞与室内相机防穿墙接口！
      // -------------------------------------------------------------------
      b3Physics = {
        getSurfaceHeight(wx, wz, curY) {
          const { lx, lz } = toLocal(wx, wz);
          if (lx < -33 || lx > 30 || lz < -27 || lz > 26) return 0;

          let bestH = 0; // 基础地面
          const maxStepUp = curY + 0.72; // 单步最多自然踏上 0.72m（顺滑爬楼梯，不瞬移上天花板！）

          // 1) 南翼走廊与教室四层平层楼板 (lx ∈ [-22.1, 7.9], lz ∈ [13.9, 24.5])
          if (lx >= -22.1 && lx <= 7.9 && lz >= 13.9 && lz <= 24.5) {
            for (let fl = 0; fl < floors; fl++) {
              // 注意：当玩家正在楼梯井区间 (lx ∈ [1.85, 7.75], lz ∈ [17.08, 24.35]) 时，优先由斜坡楼梯决定高度！
              const inStairShaft = (lx >= 1.85 && lx <= 7.75 && lz >= 17.08 && lz <= 24.35);
              if (inStairShaft && fl > 0 && !(fl === floors - 1 && lx < 4.72 && lz < 17.25)) continue;
              const fy = baseFloorY + fl * floorH;
              if (fy <= maxStepUp && fy > bestH) bestH = fy;
            }
          }

          // 2) 1F -> 2F -> 3F -> 4F 双跑折返楼梯斜坡与半层休息平台精确高度！
          if (lx >= 1.85 && lx <= 7.75 && lz >= 16.95 && lz <= 24.35) {
            for (let fl = 0; fl < floors - 1; fl++) {
              const fy = baseFloorY + fl * floorH;
              const yMid = fy + floorH * 0.5;
              const yNext = fy + floorH;
              let h = -1;
              if (lz >= 21.85) {
                // 半层水磨石休息平台
                h = yMid;
              } else if (lx >= 4.74) {
                // 第一跑（东侧：从北 lz=17.1 往南 lz=21.9 上升 fy -> yMid）
                const t = Math.max(0, Math.min(1, (lz - 17.1) / 4.8));
                h = fy + t * (floorH * 0.5);
              } else {
                // 第二跑（西侧：从南 lz=21.9 往北 lz=17.1 折返上升 yMid -> yNext）
                const t = Math.max(0, Math.min(1, (21.9 - lz) / 4.8));
                h = yMid + t * (floorH * 0.5);
              }
              if (h >= 0 && h <= maxStepUp && h > bestH) bestH = h;
            }
          }
          return bestH;
        },

        resolveLocalCollisions(wx, wz, curY, outerRadius = 0.85) {
          let { lx, lz } = toLocal(wx, wz);
          if (lx < -35 || lx > 32 || lz < -29 || lz > 28) return { x: wx, z: wz, hit: false };
          // 在三号教学楼精细区域采用真实人体肩宽半径 0.31m（既能贴近光荣榜 0.32m 读人名，又能丝滑进出 1.32m 教室门！）
          const r = 0.31;
          const pMinY = curY + 0.28, pMaxY = curY + 1.55;
          let hit = false;
          for (let i = 0; i < localBoxes.length; i++) {
            const b = localBoxes[i];
            if (pMaxY <= b.minY || pMinY >= b.maxY) continue;
            if (lx + r > b.minX && lx - r < b.maxX && lz + r > b.minZ && lz - r < b.maxZ) {
              const dl = Math.abs((lx + r) - b.minX), dr = Math.abs(b.maxX - (lx - r));
              const dt = Math.abs((lz + r) - b.minZ), db = Math.abs(b.maxZ - (lz - r));
              const m = Math.min(dl, dr, dt, db);
              if (m === dl) lx = b.minX - r;
              else if (m === dr) lx = b.maxX + r;
              else if (m === dt) lz = b.minZ - r;
              else lz = b.maxZ + r;
              hit = true;
            }
          }
          const wp = toWorld(lx, lz);
          return { x: wp.x, z: wp.z, hit };
        },

        clampIndoorCamera(playerWX, playerWZ, playerY, camWX, camWZ, camY) {
          const pL = toLocal(playerWX, playerWZ);
          // 判断玩家是否正处于三号楼走廊、楼梯间或教室内 (lx ∈ [-22.0, 7.8], lz ∈ [13.95, 24.4])
          if (pL.lx < -22.0 || pL.lx > 7.8 || pL.lz < 13.95 || pL.lz > 24.4 || playerY > totalH) {
            return null;
          }
          const fl = Math.max(0, Math.min(floors - 1, Math.floor((playerY - baseFloorY + 0.6) / floorH)));
          const fy = baseFloorY + fl * floorH;
          const inStair = (pL.lx >= 1.85 && pL.lx <= 7.75 && pL.lz >= 16.9);
          const maxCamY = inStair ? Math.min(totalH - 0.35, playerY + 2.55) : (fy + floorH - 0.32);

          const cL = toLocal(camWX, camWZ);
          // 将相机优雅夹紧在当前所在走廊或教室房间内部，防止穿出天花板或退到墙外看不见主角！
          cL.lx = Math.max(-21.65, Math.min(7.45, cL.lx));
          if (pL.lz < 16.8) {
            // 玩家在走廊：相机保持在走廊范围 [14.22, 16.62]
            cL.lz = Math.max(14.22, Math.min(16.62, cL.lz));
          } else if (inStair) {
            cL.lx = Math.max(2.05, Math.min(7.45, cL.lx));
            cL.lz = Math.max(14.3, Math.min(24.05, cL.lz));
          } else {
            // 玩家在教室内：相机保持在当前教室内
            const inEastRoom = (pL.lx >= -10.0);
            cL.lx = inEastRoom ? Math.max(-9.72, Math.min(1.52, cL.lx)) : Math.max(-21.52, Math.min(-10.28, cL.lx));
            cL.lz = Math.max(17.05, Math.min(24.08, cL.lz));
          }
          const wp = toWorld(cL.lx, cL.lz);
          return {
            x: wp.x,
            y: Math.max(playerY + 0.85, Math.min(maxCamY, camY)),
            z: wp.z,
            maxDist: 1.85
          };
        }
      };

      indoorPhysicsList.push(b3Physics);

      // 注册两个超贴心快捷传送点：
      // 1) 三号教学楼中庭（站在广场东口正视三号楼+阶梯教室+超清光荣榜，向前几步即可贴脸看人名、向左进楼梯间爬楼！）
      const courtSpawn = toWorld(26.5, 1.5);
      registerLandmark(
        'building_no3', '三号教学楼（高三）',
        '1:1 真实比例：圆弧顶阶梯教室、超清人名光荣榜（可直接走近阅读），一楼楼梯可爬 1~4 楼并走进高三教室',
        0.256, 0.742, Math.PI / 2 - b3Rot + 0.16, 17, true, 0.205, 0.744, 0, courtSpawn.x, courtSpawn.z
      );
      // 2) 高三二部15班（2F 室内走廊门口，转身即进班看黑板吊扇，往东走几步即双跑楼梯间上 3F/4F！）
      const class15Spawn = toWorld(0.35, 15.35);
      registerLandmark(
        'gaosan_class15', '高三15班·走廊',
        '二楼绿水磨石走廊 · 右侧敞开门洞可直接走进「高三二部15班」教室，身后双跑楼梯可上下 1~4 楼',
        0.205, 0.760, Math.PI / 2 - b3Rot - 0.35, 12, false, 0.205, 0.760, baseFloorY + floorH, class15Spawn.x, class15Spawn.z
      );
    })();

    registerLandmark('teaching_west', '西部教学楼群（含光谦部）', '1号、2号 5 层真 3D 凹窗砖石 U 型连廊教学楼，配立体窗眉、窗台与空调外机', 0.148, 0.495, -Math.PI / 2, 23, true, 0.145, 0.48);

    // Center-East 4-Story Courtyard Lab Complex WITH Recessed Circular Open Atrium Well
    buildArchitecturalBlock({ u: 0.502, v: 0.445, du: 0.052, dv: 0.072, height: 15.5, floors: 4, mat: baseTeachMat, pMat: masonryPinkMat });
    buildArchitecturalBlock({ u: 0.548, v: 0.495, du: 0.068, dv: 0.088, height: 16.5, floors: 4, mat: baseTeachMat, pMat: masonryPinkMat });
    buildArchitecturalBlock({ u: 0.588, v: 0.545, du: 0.044, dv: 0.064, height: 15.0, floors: 4, mat: baseTeachMat, pMat: masonryPinkMat });
    const atriumWell = new THREE.Mesh(new THREE.CircleGeometry(7.6, 28), new THREE.MeshStandardMaterial({ color: 0x3b4840, roughness: 0.9 }));
    atriumWell.rotation.x = -Math.PI / 2; atriumWell.position.set(uvToX(0.556), 17.0, uvToZ(0.478)); scene.add(atriumWell);
    const atriumRing = new THREE.Mesh(new THREE.TorusGeometry(8.2, 1.35, 10, 32), creamWhiteMat);
    atriumRing.rotation.x = Math.PI / 2; atriumRing.position.set(uvToX(0.556), 17.35, uvToZ(0.478)); scene.add(atriumRing);
    registerLandmark('science', '科技实验楼群', '4 层暖红砖围合式实验综合体，配凹陷式圆形采光天井', 0.505, 0.562, -0.5, 24, true, 0.548, 0.495);

    // Southeast Dormitories & White-Roofed Wing
    buildArchitecturalBlock({ u: 0.680, v: 0.625, du: 0.076, dv: 0.032, height: 18.5, floors: 6, mat: baseDormMat, pMat: masonryDormMat, isDorm: true });
    buildArchitecturalBlock({ u: 0.660, v: 0.658, du: 0.030, dv: 0.056, height: 18.5, floors: 6, mat: baseDormMat, pMat: masonryDormMat, isDorm: true, hasEntrance: false });
    buildArchitecturalBlock({ u: 0.790, v: 0.612, du: 0.078, dv: 0.032, height: 18.5, floors: 6, mat: baseDormMat, pMat: masonryDormMat, isDorm: true });
    buildArchitecturalBlock({ u: 0.818, v: 0.642, du: 0.024, dv: 0.072, height: 18.5, floors: 6, mat: baseDormMat, pMat: masonryDormMat, isDorm: true, hasEntrance: false });
    buildArchitecturalBlock({ u: 0.622, v: 0.708, du: 0.076, dv: 0.038, height: 17.0, floors: 5, mat: baseDormMat, pMat: masonryDormMat, isDorm: true });
    // ===== 可进入精装地标 #4：第一学生餐厅（一食堂大厅 · 明档打饭窗口 + 16 组餐桌椅！）=====
    (function buildEnterableFirstCanteen() {
      const cX = uvToX(0.692), cZ = uvToZ(0.708);
      const cW = uLen(0.062), cD = vLen(0.058); // 约 36m × 25m
      const f1H = 4.6, upperH = 12.2, totalCH = f1H + upperH, floorY = 0.18;
      const g = new THREE.Group(); g.position.set(cX, 0, cZ);
      addAOSkirt(cX, cZ, cW, cD, 0);

      const cBoxes = [];
      const addCBox = (x1, x2, z1, z2, y1 = 0, y2 = f1H) => {
        cBoxes.push({ minX: Math.min(x1, x2), maxX: Math.max(x1, x2), minZ: Math.min(z1, z2), maxZ: Math.max(z1, z2), minY: y1, maxY: y2 });
      };

      const cantFloorMat = new THREE.MeshStandardMaterial({ map: T.createMarbleFloorTexture(10, 7), roughness: 0.26, metalness: 0.08 });
      const tileWallMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, normalMap: plasterNormalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.42 });
      const tableMintMat = new THREE.MeshStandardMaterial({ color: 0xd1fae5, roughness: 0.30, metalness: 0.06 });
      const tableCreamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.30, metalness: 0.06 });
      const counterTileMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, normalMap: plasterNormalMap, roughness: 0.36 });
      const foodColors = [0xdc2626, 0x16a34a, 0xd97706, 0xeab308, 0x92400e, 0xf97316];
      const ledPanelMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfffbeb, emissiveIntensity: 1.85, roughness: 0.20 });
      // 一食堂明亮柔和吸顶暖白光阵
      [[-8, 4.1, -3], [8, 4.1, -3], [0, 4.1, 5]].forEach(([lx, ly, lz]) => {
        const pl = new THREE.PointLight(0xfff7e6, 0.0, 30, 1.35);
        pl.position.set(cX + lx, ly, cZ + lz);
        scene.add(pl);
        indoorPointLights.push({ light: pl, x: cX, z: cZ, radius: 28, maxInt: 2.6 });
      });

      // 1F 地坪 + 吊顶 + 2F-5F 上部建筑主体（无缝衔接原白顶外立面 + 真 3D 凹窗！）
      const floorM = new THREE.Mesh(new THREE.BoxGeometry(cW, floorY, cD), cantFloorMat);
      floorM.position.y = floorY / 2; floorM.receiveShadow = true;
      const ceilSlab = new THREE.Mesh(new THREE.BoxGeometry(cW + 0.6, 0.38, cD + 0.6), creamWhiteMat);
      ceilSlab.position.y = f1H;
      const upperBody = new THREE.Mesh(new THREE.BoxGeometry(cW, upperH, cD), [creamWhiteMat, creamWhiteMat, roofLightMat, creamWhiteMat, creamWhiteMat, creamWhiteMat]);
      upperBody.position.y = f1H + upperH / 2; upperBody.castShadow = true; upperBody.receiveShadow = true;
      const topCorn = new THREE.Mesh(new THREE.BoxGeometry(cW + 1.2, 0.52, cD + 1.2), creamWhiteMat);
      topCorn.position.y = totalCH + 0.22;
      g.add(floorM, ceilSlab, upperBody, topCorn);

      // 给 2F-4F 排队真 3D 凹槽立体窗
      const uBays = 6, uSpan = cW / uBays;
      for (let f = 0; f < 3; f++) {
        const wy = f1H + 1.85 + f * 3.8;
        for (let b = 0; b < uBays; b++) {
          const lx = -cW / 2 + (b + 0.5) * uSpan;
          [-1, 1].forEach((side) => {
            winBayPositions.push({ x: cX + lx, y: wy, z: cZ + side * (cD / 2 + 0.04), rotY: side === 1 ? 0 : Math.PI, w: 3.1, h: 1.95 });
          });
        }
      }

      // 1F 四周玻璃与实墙（南面正中 lx ∈ [-2.6, +2.6] 敞开 5.2m 大门！）
      const hw = cW / 2, hd = cD / 2, dHalf = 2.6;
      const backW = new THREE.Mesh(new THREE.BoxGeometry(cW, f1H, 0.55), tileWallMat); backW.position.set(0, f1H / 2, -hd); g.add(backW);
      addCBox(-hw - 0.4, hw + 0.4, -hd - 0.4, -hd + 0.35);
      [-1, 1].forEach((s) => {
        const sideWall = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.0, cD), tileWallMat); sideWall.position.set(s * hw, 0.5, 0);
        const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.12, f1H - 1.0, cD - 1.2), clearGlassMat); sideGlass.position.set(s * hw, 1.0 + (f1H - 1.0) / 2, 0);
        g.add(sideWall, sideGlass);
        addCBox(s * hw - 0.4, s * hw + 0.4, -hd, hd);

        // 南面左右落地窗与门框
        const segW = hw - dHalf;
        const segCX = s * (dHalf + segW / 2);
        const sLow = new THREE.Mesh(new THREE.BoxGeometry(segW, 0.95, 0.42), creamWhiteMat); sLow.position.set(segCX, 0.475, hd);
        const sGls = new THREE.Mesh(new THREE.BoxGeometry(segW, f1H - 0.95, 0.12), clearGlassMat); sGls.position.set(segCX, 0.95 + (f1H - 0.95) / 2, hd);
        g.add(sLow, sGls);
        addCBox(segCX - segW / 2, segCX + segW / 2, hd - 0.35, hd + 0.35);
      });
      // 南门雨棚
      const cCanopy = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.38, 3.2), creamWhiteMat);
      cCanopy.position.set(0, f1H - 0.15, hd + 1.55); cCanopy.castShadow = true; g.add(cCanopy);

      // 1F 明亮吸顶 LED 灯阵 & 4 根大厅方柱
      for (let lx = -hw + 5.0; lx <= hw - 5.0; lx += 7.5) {
        for (let lz = -hd + 4.5; lz <= hd - 3.5; lz += 6.2) {
          const lp = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.65), ledPanelMat);
          lp.position.set(lx, f1H - 0.22, lz); g.add(lp);
        }
      }
      [[-8.5, -1.0], [8.5, -1.0], [-8.5, 6.2], [8.5, 6.2]].forEach(([px, pz]) => {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.68, f1H, 0.68), tileWallMat);
        col.position.set(px, f1H / 2, pz); g.add(col);
        addCBox(px - 0.38, px + 0.38, pz - 0.38, pz + 0.38);
      });

      // 北侧 4 大明档打饭窗口（发光高清菜牌灯箱 + 玻璃防飞沫挡板 + 不锈钢保温菜盆 + 刷卡机！）
      const stallDefs = [
        { title: '一窗口 · 河南烩面 / 牛肉拉面', color: '#dc2626', items: ['滋补羊肉烩面 ¥10', '兰州牛肉拉面 ¥10', '番茄鸡蛋拌面 ¥8', '卤蛋 / 烧饼 ¥2'] },
        { title: '二窗口 · 营养自选套餐',       color: '#059669', items: ['两荤一素套餐 ¥10', '一荤两素套餐 ¥8', '宫保鸡丁 / 鱼香肉丝', '米饭 / 紫菜汤免费'] },
        { title: '三窗口 · 特色瓦罐汤 / 煲仔饭', color: '#d97706', items: ['排骨莲藕瓦罐汤 ¥9', '腊味双拼煲仔饭 ¥11', '黑椒鸡排饭 ¥11', '皮蛋瘦肉粥 ¥5'] },
        { title: '四窗口 · 精品盖浇 / 川湘小炒', color: '#2563eb', items: ['农家小炒肉盖饭 ¥11', '青椒土豆丝盖饭 ¥8', '红烧茄子盖饭 ¥9', '麻辣香锅自选 ¥12'] }
      ];
      const counterZ = -hd + 3.2;
      const counterSpan = (cW - 4.0) / 4;
      stallDefs.forEach((st, idx) => {
        const sx = -hw + 2.0 + (idx + 0.5) * counterSpan;
        const cntr = new THREE.Mesh(new THREE.BoxGeometry(counterSpan - 0.4, 0.96, 1.35), counterTileMat);
        cntr.position.set(sx, floorY + 0.48, counterZ); cntr.castShadow = true;
        const sTop = new THREE.Mesh(new THREE.BoxGeometry(counterSpan - 0.36, 0.08, 1.44), silverMetalMat);
        sTop.position.set(sx, floorY + 0.98, counterZ);
        const sneezeG = new THREE.Mesh(new THREE.BoxGeometry(counterSpan - 0.6, 0.72, 0.06), clearGlassMat);
        sneezeG.position.set(sx, floorY + 1.36, counterZ + 0.52);
        // 发光菜牌灯箱
        const mTex = T.createCanteenMenuBoardTexture(st.title, st.color, st.items);
        const mMat = new THREE.MeshStandardMaterial({ map: mTex, emissiveMap: mTex, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.48, roughness: 0.3 });
        const mBoard = new THREE.Mesh(new THREE.BoxGeometry(counterSpan - 0.65, 1.35, 0.16), mMat);
        mBoard.position.set(sx, floorY + 3.15, counterZ - 0.25);
        g.add(cntr, sTop, sneezeG, mBoard);
        // 5 格彩色菜盆与刷卡 POS 机
        for (let t = -2; t <= 2; t++) {
          const tray = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.65), new THREE.MeshStandardMaterial({ color: foodColors[(idx * 3 + t + 6) % foodColors.length], roughness: 0.6 }));
          tray.position.set(sx + t * 1.18, floorY + 1.04, counterZ); g.add(tray);
        }
        const posM = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.24), metalFrameMat);
        posM.position.set(sx + counterSpan * 0.38, floorY + 1.16, counterZ + 0.46); g.add(posM);
      });
      addCBox(-hw + 0.6, hw - 0.6, -hd + 0.4, counterZ + 0.85, floorY, floorY + 2.4);

      // 16 组 4 人校园连体餐桌椅（4×4 整齐排布，留出宽敞中央与侧方通道！）
      const rowZs = [-3.2, 0.8, 4.8, 8.2];
      const colXs = [-11.5, -4.8, 4.8, 11.5];
      rowZs.forEach((tz, rIdx) => {
        colXs.forEach((tx, cIdx) => {
          const topM = ((rIdx + cIdx) % 2 === 0) ? tableMintMat : tableCreamMat;
          const tTop = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.08, 1.10), topM);
          tTop.position.set(tx, floorY + 0.74, tz); tTop.castShadow = true;
          const tLeg = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.72, 0.14), silverMetalMat);
          tLeg.position.set(tx, floorY + 0.36, tz);
          g.add(tTop, tLeg);
          [-0.78, 0.78].forEach((szOff) => {
            [-0.56, 0.56].forEach((sxOff) => {
              const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.06, 12), topM);
              stool.position.set(tx + sxOff, floorY + 0.44, tz + szOff);
              const sPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.44, 6), silverMetalMat);
              sPole.position.set(tx + sxOff, floorY + 0.22, tz + szOff);
              g.add(stool, sPole);
            });
          });
          addCBox(tx - 1.12, tx + 1.12, tz - 0.88, tz + 0.88, floorY, floorY + 1.0);
        });
      });

      // 免费汤桶与开水区（东南角）
      const soupSt = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.88, 1.0), counterTileMat);
      soupSt.position.set(hw - 2.6, floorY + 0.44, hd - 2.4);
      const soupPot = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.65, 16), silverMetalMat);
      soupPot.position.set(hw - 2.6, floorY + 1.20, hd - 2.4);
      g.add(soupSt, soupPot);
      addCBox(hw - 3.9, hw - 1.3, hd - 3.0, hd - 1.8, floorY, floorY + 1.6);

      scene.add(g);

      // 第一学生餐厅室内物理与防穿墙镜头
      indoorPhysicsList.push({
        getSurfaceHeight(wx, wz) {
          const lx = wx - cX, lz = wz - cZ;
          if (Math.abs(lx) <= hw + 0.5 && Math.abs(lz) <= hd + 0.5) return floorY;
          return 0;
        },
        resolveLocalCollisions(wx, wz, curY) {
          let lx = wx - cX, lz = wz - cZ;
          if (Math.abs(lx) > hw + 2.5 || Math.abs(lz) > hd + 2.5) return { x: wx, z: wz, hit: false };
          const r = 0.34, pMinY = curY + 0.25, pMaxY = curY + 1.55;
          let hit = false;
          for (let i = 0; i < cBoxes.length; i++) {
            const b = cBoxes[i];
            if (pMaxY <= b.minY || pMinY >= b.maxY) continue;
            if (lx + r > b.minX && lx - r < b.maxX && lz + r > b.minZ && lz - r < b.maxZ) {
              const dl = Math.abs((lx + r) - b.minX), dr = Math.abs(b.maxX - (lx - r));
              const dt = Math.abs((lz + r) - b.minZ), db = Math.abs(b.maxZ - (lz - r));
              const m = Math.min(dl, dr, dt, db);
              if (m === dl) lx = b.minX - r; else if (m === dr) lx = b.maxX + r; else if (m === dt) lz = b.minZ - r; else lz = b.maxZ + r;
              hit = true;
            }
          }
          return { x: cX + lx, z: cZ + lz, hit };
        },
        clampIndoorCamera(pwx, pwz, py, cwx, cwz, cy) {
          const plx = pwx - cX, plz = pwz - cZ;
          if (Math.abs(plx) > hw - 0.3 || Math.abs(plz) > hd - 0.3 || py > f1H) return null;
          return {
            x: cX + Math.max(-hw + 0.85, Math.min(hw - 0.85, cwx - cX)),
            y: Math.max(py + 0.85, Math.min(f1H - 0.45, cy)),
            z: cZ + Math.max(-hd + 0.85, Math.min(hd - 0.85, cwz - cZ)),
            maxDist: 2.8
          };
        }
      });

      registerLandmark('canteen_inside', '第一学生餐厅·室内', '明亮整洁一食堂大厅：4 大发光明档打饭窗口、不锈钢保温菜盆与 16 组校园餐桌椅', 0.692, 0.725, 0, 12, false, 0.692, 0.708, floorY, cX, cZ + hd - 2.6);
    })();
    buildArchitecturalBlock({ u: 0.785, v: 0.702, du: 0.078, dv: 0.034, height: 18.5, floors: 6, mat: baseDormMat, pMat: masonryDormMat, isDorm: true });
    buildArchitecturalBlock({ u: 0.758, v: 0.728, du: 0.024, dv: 0.066, height: 18.5, floors: 6, mat: baseDormMat, pMat: masonryDormMat, isDorm: true, hasEntrance: false });
    buildArchitecturalBlock({ u: 0.562, v: 0.788, du: 0.072, dv: 0.036, height: 18.5, floors: 6, mat: baseDormMat, pMat: masonryDormMat, isDorm: true });
    buildArchitecturalBlock({ u: 0.675, v: 0.788, du: 0.072, dv: 0.036, height: 18.5, floors: 6, mat: baseDormMat, pMat: masonryDormMat, isDorm: true });
    buildArchitecturalBlock({ u: 0.788, v: 0.788, du: 0.076, dv: 0.036, height: 18.5, floors: 6, mat: baseDormMat, pMat: masonryDormMat, isDorm: true });
    registerLandmark('canteen', '生活服务与餐厅区', '生活区核心配套，白顶主体楼与周边公寓紧密衔接', 0.622, 0.754, 0, 21, true, 0.655, 0.708);
    registerLandmark('dorms', '东南学生公寓区', '6 层暖粉砖石学生公寓群，配分户隔断阳台与太阳能阵列', 0.735, 0.752, -0.5, 25, true, 0.785, 0.702);

    // Flush ALL pooled TRUE 3D Recessed Windows WITH 3A Raymarched Interior-Mapping Parallax Room Shader!
    // （《漫威蜘蛛侠》/《赛博朋克 2077》同款真 3D 视差室内窗户：路过窗前可见室内天花灯/百叶窗/教室景深随视角真实错动！）
    if (winBayPositions.length > 0) {
      const nW = winBayPositions.length;
      const parallaxWinMat = new THREE.ShaderMaterial({
        uniforms: {
          uNightFactor: interiorParallaxUniforms.uNightFactor,
          uSkyColor: interiorParallaxUniforms.uSkyColor,
          uSunDir: interiorParallaxUniforms.uSunDir
        },
        vertexShader: `
          varying vec2 vUv;
          varying vec3 vWorldPos;
          varying vec3 vWorldNorm;
          varying vec3 vLocalView;
          varying float vRoomSeed;
          void main() {
            vUv = uv;
            mat4 mWorld = modelMatrix;
            #ifdef USE_INSTANCING
              mWorld = modelMatrix * instanceMatrix;
              vRoomSeed = fract(sin(dot(instanceMatrix[3].xyz, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            #else
              vRoomSeed = 0.5;
            #endif
            vec4 wp = mWorld * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            vec3 nAxis = normalize((mWorld * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
            vec3 tAxis = normalize((mWorld * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
            vec3 bAxis = normalize((mWorld * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
            vWorldNorm = nAxis;
            vec3 viewW = normalize(wp.xyz - cameraPosition);
            vLocalView = vec3(dot(viewW, tAxis), dot(viewW, bAxis), dot(viewW, nAxis));
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform float uNightFactor;
          uniform vec3 uSkyColor;
          uniform vec3 uSunDir;
          varying vec2 vUv;
          varying vec3 vWorldPos;
          varying vec3 vWorldNorm;
          varying vec3 vLocalView;
          varying float vRoomSeed;

          void main() {
            // 1. Ray-Box 真实 3D 视差室内投影（房间坐标 [-1, 1] x [-1, 1] x [-1.6, 0]）
            vec3 ro = vec3(vUv * 2.0 - 1.0, 0.0);
            vec3 rd = normalize(vec3(vLocalView.x, vLocalView.y, min(-0.18, vLocalView.z)));
            float tx = (rd.x > 0.0 ? (1.0 - ro.x) : (-1.0 - ro.x)) / (abs(rd.x) + 0.0001);
            float ty = (rd.y > 0.0 ? (1.0 - ro.y) : (-1.0 - ro.y)) / (abs(rd.y) + 0.0001);
            float tz = -1.65 / rd.z;
            float tMin = min(min(tx, ty), tz);
            vec3 hit = ro + rd * tMin;

            // 房间亮灯概率与暖冷色调变化（每间教室/宿舍各有不同生活细节！）
            float isLit = step(0.28, fract(vRoomSeed * 7.31));
            float roomLight = mix(0.32 + 0.25 * isLit, 0.14 + 1.05 * isLit, uNightFactor);
            vec3 wallTint = mix(vec3(0.76, 0.78, 0.80), vec3(0.88, 0.80, 0.68), fract(vRoomSeed * 3.7));
            vec3 roomCol = wallTint * 0.42;

            if (tMin == ty && rd.y > 0.0) {
              // 室内天花板 + 两条真实纵深感日光灯管！
              float lampStrip = smoothstep(0.28, 0.12, abs(hit.x - 0.35)) + smoothstep(0.28, 0.12, abs(hit.x + 0.35));
              float lampZ = smoothstep(-0.2, -0.45, hit.z) * smoothstep(-1.45, -1.15, hit.z);
              vec3 ceilCol = vec3(0.58, 0.62, 0.66) * (0.45 + 0.45 * roomLight);
              vec3 tubeCol = mix(vec3(0.88, 0.96, 1.0), vec3(1.0, 0.88, 0.62), uNightFactor) * (1.25 * roomLight);
              roomCol = mix(ceilCol, tubeCol, clamp(lampStrip * lampZ, 0.0, 1.0));
            } else if (tMin == ty && rd.y <= 0.0) {
              // 室内地面 + 暗色课桌轮廓
              float deskBand = smoothstep(0.1, 0.3, sin(hit.z * 9.0) * sin(hit.x * 5.0));
              roomCol = mix(vec3(0.30, 0.32, 0.35), vec3(0.45, 0.34, 0.24), deskBand) * (0.42 + 0.52 * roomLight);
            } else if (tMin == tz) {
              // 后墙（带黑板/书柜/窗帘纵深层次）
              float board = step(-0.55, hit.x) * step(hit.x, 0.55) * step(-0.15, hit.y) * step(hit.y, 0.58);
              vec3 backWall = wallTint * (0.46 + 0.62 * roomLight);
              vec3 boardCol = vec3(0.12, 0.24, 0.18) * (0.55 + 0.55 * roomLight);
              roomCol = mix(backWall, boardCol, board * step(0.4, vRoomSeed));
            } else {
              // 左右侧墙（纵深渐暗 AO）
              float depthAO = clamp(1.0 + hit.z * 0.36, 0.35, 1.0);
              roomCol = wallTint * 0.40 * depthAO * (0.48 + 0.58 * roomLight);
            }

            // 上部浅色百叶窗/拉帘（随机拉下不同高度，打破千篇一律！）
            float blindH = 0.64 + 0.26 * fract(vRoomSeed * 11.3);
            if (vUv.y > blindH) {
              float slats = 0.84 + 0.16 * sin(vUv.y * 120.0);
              roomCol = mix(roomCol, vec3(0.76, 0.80, 0.84) * slats * (0.55 + 0.45 * (1.0 - uNightFactor)), 0.78);
            }

            // 2. 物理 Schlick 菲涅尔玻璃反射（天空渐变 + 太阳高光反射）
            vec3 V = normalize(cameraPosition - vWorldPos);
            vec3 N = normalize(vWorldNorm);
            float ndv = clamp(dot(N, V), 0.0, 1.0);
            float fresnel = 0.08 + 0.68 * pow(1.0 - ndv, 3.6);
            vec3 R = reflect(-V, N);
            float skyT = clamp(R.y * 0.65 + 0.45, 0.0, 1.0);
            vec3 envRefl = mix(uSkyColor * 0.58, uSkyColor * 1.18 + vec3(0.12), skyT);
            float sunSpec = pow(clamp(dot(R, normalize(uSunDir)), 0.0, 1.0), 42.0) * (1.0 - uNightFactor) * 1.35;
            envRefl += vec3(1.0, 0.96, 0.86) * sunSpec;

            // 玻璃四周微暗框边投影 AO
            float edgeAO = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x)
                         * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
            vec3 finalCol = mix(roomCol * (0.65 + 0.35 * edgeAO), envRefl, fresnel * (1.0 - uNightFactor * 0.45));
            gl_FragColor = vec4(finalCol, 1.0);
          }
        `
      });

      const winAlumMat = new THREE.MeshStandardMaterial({ color: 0x24303e, roughness: 0.34, metalness: 0.76 });
      const glsInst  = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), parallaxWinMat, nW);
      const hBarInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.09, 0.24), winAlumMat, nW * 3);
      const vBarInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 1, 0.24), winAlumMat, nW * 3);
      hBarInst.castShadow = true;
      vBarInst.castShadow = true;

      for (let i = 0; i < nW; i++) {
        const p = winBayPositions[i];
        const nx = Math.sin(p.rotY), nz = Math.cos(p.rotY);
        const rx = Math.cos(p.rotY), rz = -Math.sin(p.rotY);

        // 1. 3A 视差真室内反射玻璃面
        dummy.rotation.set(0, p.rotY, 0);
        dummy.position.set(p.x + nx * 0.05, p.y, p.z + nz * 0.05);
        dummy.scale.set(p.w - 0.10, p.h - 0.10, 1);
        dummy.updateMatrix();
        glsInst.setMatrixAt(i, dummy.matrix);

        // 2. 3 条突出 3D 水平窗框与横棂（顶框、底框、上气窗横挺）
        const yOffs = [p.h * 0.5 - 0.04, -p.h * 0.5 + 0.04, p.h * 0.18];
        for (let k = 0; k < 3; k++) {
          dummy.position.set(p.x + nx * 0.13, p.y + yOffs[k], p.z + nz * 0.13);
          dummy.scale.set(p.w, 1, 1);
          dummy.updateMatrix();
          hBarInst.setMatrixAt(i * 3 + k, dummy.matrix);
        }

        // 3. 3 条突出 3D 竖向窗框与中挺（左边框、中间竖挺、右边框）
        const xOffs = [-p.w * 0.5 + 0.04, 0, p.w * 0.5 - 0.04];
        for (let k = 0; k < 3; k++) {
          dummy.position.set(p.x + rx * xOffs[k] + nx * 0.13, p.y, p.z + rz * xOffs[k] + nz * 0.13);
          dummy.scale.set(1, p.h, 1);
          dummy.updateMatrix();
          vBarInst.setMatrixAt(i * 3 + k, dummy.matrix);
        }
      }
      scene.add(glsInst, hBarInst, vBarInst);
    }

    // Flush ALL pooled 3D Sunshades, Window Sills & AC Units via 3 ultra-fast InstancedMeshes!
    if (sunshadePositions.length > 0) {
      const shInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.0, 0.16, 0.62), creamWhiteMat, sunshadePositions.length);
      shInst.castShadow = true;
      sunshadePositions.forEach((p, i) => { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.rotY, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); shInst.setMatrixAt(i, dummy.matrix); });
      scene.add(shInst);
    }
    if (sillPositions.length > 0) {
      const slInst = new THREE.InstancedMesh(new THREE.BoxGeometry(3.1, 0.14, 0.42), creamWhiteMat, sillPositions.length);
      sillPositions.forEach((p, i) => { dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.rotY, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); slInst.setMatrixAt(i, dummy.matrix); });
      scene.add(slInst);
    }
    if (acPositions.length > 0) {
      const acMat = new THREE.MeshStandardMaterial({ color: 0xe8eaed, roughness: 0.48, metalness: 0.20 });
      const fanMat = new THREE.MeshStandardMaterial({ color: 0x26323e, roughness: 0.82 });
      const acInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.82, 0.56, 0.34), acMat, acPositions.length);
      // Flush circular fan grille disc on OUTER face (ZERO poking half-cylinder shadow!)
      const fanInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.19, 0.19, 0.03, 14), fanMat, acPositions.length);
      const brkInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.88, 0.06, 0.42), creamWhiteMat, acPositions.length);
      acInst.castShadow = true;
      acPositions.forEach((p, i) => {
        const sDir = p.side || 1;
        const fx = p.x + Math.sin(p.rotY) * (sDir * 0.172);
        const fz = p.z + Math.cos(p.rotY) * (sDir * 0.172);
        const ox = fx - Math.cos(p.rotY) * 0.14;
        const oz = fz + Math.sin(p.rotY) * 0.14;
        dummy.rotation.order = 'XYZ';
        dummy.position.set(p.x, p.y, p.z); dummy.rotation.set(0, p.rotY, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); acInst.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x, p.y - 0.31, p.z); dummy.updateMatrix(); brkInst.setMatrixAt(i, dummy.matrix);
        dummy.rotation.order = 'YXZ';
        dummy.position.set(ox, p.y, oz); dummy.rotation.set(Math.PI / 2, p.rotY, 0); dummy.updateMatrix(); fanInst.setMatrixAt(i, dummy.matrix);
        dummy.rotation.order = 'XYZ';
      });
      scene.add(acInst, fanInst, brkInst);
    }

    // Real South Gate
    (function buildRealSouthGate() {
      const gx = uvToX(0.466), gz = uvToZ(0.865);
      const g = new THREE.Group(); g.position.set(gx, 0, gz);
      const med = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.45, 42), stonePlinthMat); med.position.set(-2.5, 0.22, 16); g.add(med);
      [-10.5, 8.5].forEach((ox) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.6, 5.2), metalFrameMat); b.position.set(ox, 1.8, 0); b.castShadow = true;
        const rf = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.55, 6.4), tileRoofDarkMat); rf.position.set(ox, 3.85, 0);
        const gl = new THREE.Mesh(new THREE.BoxGeometry(7.32, 2.0, 5.32), darkGlassMat); gl.position.set(ox, 2.0, 0);
        g.add(b, rf, gl);
      });
      const barrier = new THREE.Mesh(new THREE.BoxGeometry(11, 0.16, 0.16), silverMetalMat); barrier.position.set(-1.0, 1.0, 0); g.add(barrier);
      scene.add(g);
      registerLandmark('south_gate', '南门广场', '宽阔双向混凝土南入口大道，外接南侧红绿健身步道', 0.466, 0.892, 0, 10, true, 0.466, 0.865);
    })();

    // ---------------------------------------------------------------------
    // 8. CRESCENT LAKE, WHITE BRIDGE, CANAL & SPORTS ZONE
    // ---------------------------------------------------------------------
    const lakeCX = uvToX(0.352), lakeCZ = uvToZ(0.455);
    const lakeShape = new THREE.Shape();
    lakeShape.absarc(0, 0, 92, Math.PI * 0.62, Math.PI * 1.44, false);
    lakeShape.absarc(0, 0, 62, Math.PI * 1.44, Math.PI * 0.62, true);
    lakeShape.closePath();
    // Crescent Lake & Sleek Low Granite Embankment (does not block water sightline!)
    const lakeGeo = new THREE.ShapeGeometry(lakeShape, 64); lakeGeo.rotateX(-Math.PI / 2);
    const lakeMesh = new THREE.Mesh(lakeGeo, waterMat); lakeMesh.position.set(lakeCX, 0.23, lakeCZ); scene.add(lakeMesh);

    const curbOuter = new THREE.Mesh(new THREE.TorusGeometry(92.4, 0.42, 6, 64, Math.PI * 0.82), gateStoneMat);
    curbOuter.rotation.x = Math.PI / 2; curbOuter.rotation.z = Math.PI * 0.62; curbOuter.position.set(lakeCX, 0.20, lakeCZ);
    const curbInner = new THREE.Mesh(new THREE.TorusGeometry(61.6, 0.40, 6, 64, Math.PI * 0.82), gateStoneMat);
    curbInner.rotation.x = Math.PI / 2; curbInner.rotation.z = Math.PI * 0.62; curbInner.position.set(lakeCX, 0.20, lakeCZ);
    scene.add(curbOuter, curbInner);

    // 12 Modern Low Granite Garden Bollard Lights along Crescent Lake inner bank!
    for (let i = 0; i < 12; i++) {
      const ba = (0.66 + (i / 11) * 0.72) * Math.PI;
      const bx = lakeCX + Math.cos(ba) * 60.2, bz = lakeCZ - Math.sin(ba) * 60.2;
      const bl = new THREE.Group(); bl.position.set(bx, 0, bz);
      const bPost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.86, 8), gateStoneMat); bPost.position.y = 0.43; bPost.castShadow = true;
      const bLens = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.22, 8), corridorLightMat); bLens.position.y = 0.94;
      const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.20, 0.08, 8), metalFrameMat); bCap.position.y = 1.08;
      bl.add(bPost, bLens, bCap); scene.add(bl);
      const bSp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffdf94, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }));
      bSp.position.set(bx, 0.96, bz); bSp.scale.set(3.8, 3.8, 1); scene.add(bSp); lampGlowSprites.push(bSp);
    }

    // ===== Crescent Lake Animated Sparkling Water Fountain! =====
    const fAng = 1.04 * Math.PI, fRad = 77;
    const fountainX = lakeCX + Math.cos(fAng) * fRad;
    const fountainZ = lakeCZ - Math.sin(fAng) * fRad;
    const fGroup = new THREE.Group(); fGroup.position.set(fountainX, 0.20, fountainZ);
    const fBase1 = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 0.55, 28), creamWhiteMat); fBase1.position.y = 0.22; fBase1.receiveShadow = true;
    const fBase2 = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.0, 0.42, 24), gateStoneMat); fBase2.position.y = 0.62;
    const fNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.62, 0.72, 16), silverMetalMat); fNozzle.position.y = 1.05;
    const fRing = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.09, 8, 28), silverMetalMat); fRing.rotation.x = Math.PI / 2; fRing.position.y = 0.86;
    const rippleMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const ripple1 = new THREE.Mesh(new THREE.RingGeometry(4.8, 5.4, 32), rippleMat); ripple1.rotation.x = -Math.PI / 2; ripple1.position.y = 0.08;
    const ripple2 = new THREE.Mesh(new THREE.RingGeometry(6.8, 7.2, 32), rippleMat.clone()); ripple2.rotation.x = -Math.PI / 2; ripple2.position.y = 0.08;
    fGroup.add(fBase1, fBase2, fNozzle, fRing, ripple1, ripple2);
    scene.add(fGroup);

    const dropCount = 460;
    const dropPos = new Float32Array(dropCount * 3);
    const dropVel = new Float32Array(dropCount * 3);
    const dropLife = new Float32Array(dropCount);
    function respawnDrop(i, preAge = 0) {
      const isCenter = i < 160;
      const a = rng() * Math.PI * 2;
      const rOff = isCenter ? rng() * 0.20 : 1.9;
      dropPos[i * 3] = fountainX + Math.cos(a) * rOff;
      dropPos[i * 3 + 1] = isCenter ? 1.42 : 1.05;
      dropPos[i * 3 + 2] = fountainZ + Math.sin(a) * rOff;
      const spd = isCenter ? (10.8 + rng() * 2.4) : (6.6 + rng() * 1.6);
      const spread = isCenter ? (0.55 + rng() * 1.35) : (3.1 + rng() * 1.3);
      dropVel[i * 3] = Math.cos(a) * spread;
      dropVel[i * 3 + 1] = spd;
      dropVel[i * 3 + 2] = Math.sin(a) * spread;
      dropLife[i] = 0;
      if (preAge > 0) {
        dropPos[i * 3] += dropVel[i * 3] * preAge;
        dropPos[i * 3 + 1] += dropVel[i * 3 + 1] * preAge - 4.9 * preAge * preAge;
        dropPos[i * 3 + 2] += dropVel[i * 3 + 2] * preAge;
        dropVel[i * 3 + 1] -= 9.8 * preAge;
      }
    }
    for (let i = 0; i < dropCount; i++) respawnDrop(i, rng() * 1.4);
    const dropGeo = new THREE.BufferGeometry();
    dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
    const fountainDropMat = new THREE.PointsMaterial({
      map: T.createPetalTexture(),
      color: 0xf0f9ff,
      size: 0.26,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      blending: THREE.NormalBlending
    });
    scene.add(new THREE.Points(dropGeo, fountainDropMat));
    updatables.push((dt, elapsed) => {
      for (let i = 0; i < dropCount; i++) {
        dropVel[i * 3 + 1] -= 9.8 * dt;
        dropPos[i * 3] += dropVel[i * 3] * dt;
        dropPos[i * 3 + 1] += dropVel[i * 3 + 1] * dt;
        dropPos[i * 3 + 2] += dropVel[i * 3 + 2] * dt;
        if (dropPos[i * 3 + 1] < 0.28) respawnDrop(i, 0);
      }
      dropGeo.attributes.position.needsUpdate = true;
      const s1 = 1.0 + ((elapsed * 0.45) % 1.0) * 1.4;
      const s2 = 1.0 + (((elapsed * 0.45) + 0.5) % 1.0) * 1.4;
      ripple1.scale.set(s1, s1, 1); ripple1.material.opacity = (1.0 - (s1 - 1.0) / 1.4) * 0.48;
      ripple2.scale.set(s2, s2, 1); ripple2.material.opacity = (1.0 - (s2 - 1.0) / 1.4) * 0.42;
    });

    // Upgraded White Bridge with 3 Arched Concrete Piers, Sculpted Baluster Posts & Continuous Handrails!
    const whiteBridge = new THREE.Group(); whiteBridge.position.set(uvToX(0.258), 0, uvToZ(0.440)); whiteBridge.rotation.y = 0.28;
    const wbDeck = new THREE.Mesh(new THREE.BoxGeometry(36, 0.52, 4.8), creamWhiteMat); wbDeck.position.y = 1.05; wbDeck.castShadow = true; wbDeck.receiveShadow = true;
    whiteBridge.add(wbDeck);
    [-11, 0, 11].forEach((px) => {
      const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 1.35, 14), gateStoneMat);
      pier.position.set(px, 0.42, 0); pier.scale.set(0.85, 1, 2.4); pier.castShadow = true; whiteBridge.add(pier);
    });
    [-2.25, 2.25].forEach((rz) => {
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(36.2, 0.16, 0.26), creamWhiteMat); topRail.position.set(0, 1.98, rz); topRail.castShadow = true;
      const botCurb = new THREE.Mesh(new THREE.BoxGeometry(36.2, 0.22, 0.28), gateStoneMat); botCurb.position.set(0, 1.38, rz);
      whiteBridge.add(topRail, botCurb);
      for (let bx = -17.5; bx <= 17.5; bx += 2.5) {
        const isEnd = Math.abs(bx) > 16;
        const post = new THREE.Mesh(new THREE.BoxGeometry(isEnd ? 0.36 : 0.18, isEnd ? 0.92 : 0.65, isEnd ? 0.36 : 0.18), creamWhiteMat);
        post.position.set(bx, isEnd ? 1.72 : 1.66, rz); whiteBridge.add(post);
      }
    });
    scene.add(whiteBridge);

    const stageX = uvToX(0.300), stageZ = uvToZ(0.552);
    const st1 = new THREE.Mesh(new THREE.CylinderGeometry(11.2, 11.6, 0.35, 32), creamWhiteMat); st1.position.set(stageX, 0.22, stageZ); st1.receiveShadow = true;
    const st2 = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 8.5, 0.22, 32), gateStoneMat); st2.position.set(stageX, 0.48, stageZ); st2.receiveShadow = true;
    scene.add(st1, st2);

    const fpX = uvToX(0.312), fpZ = uvToZ(0.468);
    const fpDais = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.0, 0.35, 24), creamWhiteMat); fpDais.position.set(fpX, 0.22, fpZ);
    const fpPole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 15.5, 10), silverMetalMat); fpPole.position.set(fpX, 8.0, fpZ);
    const fGeo = new THREE.PlaneGeometry(4.2, 2.8, 12, 6);
    const flagBasePos = Float32Array.from(fGeo.attributes.position.array);
    const fpFlag = new THREE.Mesh(fGeo, new THREE.MeshStandardMaterial({ color: 0xdc2626, side: THREE.DoubleSide, roughness: 0.6 }));
    fpFlag.position.set(fpX + 2.15, 14.3, fpZ); scene.add(fpDais, fpPole, fpFlag);
    updatables.push((_, elapsed) => {
      const pos = fGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const bx = flagBasePos[i * 3], by = flagBasePos[i * 3 + 1];
        pos.setZ(i, Math.sin(bx * 1.4 - elapsed * 4.5 + by * 0.4) * 0.32 * ((bx + 2.1) / 4.2));
      }
      pos.needsUpdate = true; fGeo.computeVertexNormals();
    });
    registerLandmark('lake', '新月湖与白桥观景台', '弯月形生态湖、白色直桥、内岸垂柳与圆形亲水石台', 0.280, 0.455, -0.5, 12, true, 0.278, 0.515);

    // Routed cleanly south of basketball courts (v <= 0.419) & 400m track curve (ZERO court overlap!)
    const canalCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(uvToX(0.462), 0.16, uvToZ(0.428)), new THREE.Vector3(uvToX(0.555), 0.16, uvToZ(0.436)),
      new THREE.Vector3(uvToX(0.648), 0.16, uvToZ(0.482)), new THREE.Vector3(uvToX(0.745), 0.16, uvToZ(0.516)),
      new THREE.Vector3(uvToX(0.848), 0.16, uvToZ(0.472))
    ]);

    function buildRibbon(curve, width, y, mat, segs = 96) {
      const positions = [], uvs = [], indices = [], up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i <= segs; i++) {
        const t = i / segs, p = curve.getPoint(t), tan = curve.getTangent(t).normalize();
        const side = new THREE.Vector3().crossVectors(up, tan).normalize().multiplyScalar(width / 2);
        positions.push(p.x - side.x, y, p.z - side.z, p.x + side.x, y, p.z + side.z);
        uvs.push(0, t * 8, 1, t * 8);
        if (i < segs) { const k = i * 2; indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(indices); geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, mat); scene.add(mesh); return mesh;
    }
    buildRibbon(canalCurve, 11.4, 0.13, stonePlinthMat, 96);
    buildRibbon(canalCurve, 9.4, 0.24, riverWaterMat, 96);
    [0.28, 0.68].forEach((t) => {
      const p = canalCurve.getPoint(t), tan = canalCurve.getTangent(t);
      const bg = new THREE.Group(); bg.position.set(p.x, 0, p.z); bg.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI / 2;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.65, 13.8), creamWhiteMat); deck.position.y = 1.05; deck.castShadow = true; bg.add(deck);
      [-3.9, 3.9].forEach((ox) => { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.05, 13.6), creamWhiteMat); rail.position.set(ox, 1.75, 0); bg.add(rail); });
      scene.add(bg);
    });

    // Sports Zone
    const trackMesh = new THREE.Mesh(new THREE.PlaneGeometry(uLen(0.145), vLen(0.325)), new THREE.MeshStandardMaterial({ map: T.createTrackTexture(), roughness: 0.88 }));
    trackMesh.rotation.x = -Math.PI / 2; trackMesh.position.set(uvToX(0.738), 0.18, uvToZ(0.326)); trackMesh.receiveShadow = true; scene.add(trackMesh);
    pavedRects.push({ minX: uvToX(0.738 - 0.075), maxX: uvToX(0.738 + 0.075), minZ: uvToZ(0.326 - 0.165), maxZ: uvToZ(0.326 + 0.165) });
    const gsX = uvToX(0.812), gsZ = uvToZ(0.326);
    const gs = new THREE.Group(); gs.position.set(gsX, 0, gsZ);
    const seatColors = [0x2563eb, 0xdc2626, 0x3b82f6, 0xe2e8f0, 0x2563eb];
    for (let i = 0; i < 5; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.92 * (i + 1), 40), new THREE.MeshStandardMaterial({ color: seatColors[i], roughness: 0.72 }));
      step.position.set(i * 1.9, (0.92 * (i + 1)) / 2, 0); step.castShadow = true; step.receiveShadow = true; gs.add(step);
    }
    const memGeo = new THREE.CylinderGeometry(18, 18, 42, 24, 1, true, Math.PI * 0.14, Math.PI * 0.46); memGeo.rotateX(Math.PI / 2); memGeo.rotateZ(Math.PI * 0.36);
    const membrane = new THREE.Mesh(memGeo, new THREE.MeshStandardMaterial({ color: 0xf8fafc, side: THREE.DoubleSide, roughness: 0.28, envMapIntensity: 1.25 }));
    membrane.position.set(14.5, -4.0, 0); membrane.castShadow = true; gs.add(membrane);
    [-19, 0, 19].forEach((oz) => { const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 13.5, 8), silverMetalMat); mast.position.set(9.2, 6.6, oz); mast.rotation.z = 0.22; gs.add(mast); });
    scene.add(gs); addBoxCollider(gsX + 4, gsZ, 10, 40, 8, 0);

    [[-39, -56], [39, -56], [-39, 56], [39, 56]].forEach(([ox, oz]) => {
      const fx = uvToX(0.738) + ox, fz = uvToZ(0.326) + oz;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.48, 22, 8), metalFrameMat); pole.position.set(fx, 11, fz);
      const rack = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.4, 0.7), silverMetalMat); rack.position.set(fx, 22, fz); rack.lookAt(uvToX(0.738), 2, uvToZ(0.326));
      scene.add(pole, rack);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xfff8dc, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.position.set(fx, 22, fz); sp.scale.set(20, 20, 1); scene.add(sp); lampGlowSprites.push(sp);
      const pl = new THREE.PointLight(0xfff4d6, 0, 130, 1.4); pl.position.set(fx, 21.5, fz); scene.add(pl); stadiumSpotLights.push(pl);
    });
    const goalPostMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.4 });
    const netMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, transparent: true, opacity: 0.25, side: THREE.DoubleSide });
    [-1, 1].forEach((dir) => {
      const gz = uvToZ(0.326) + dir * 48, gx = uvToX(0.738);
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.6, 8), goalPostMat); gl.position.set(gx - 3.6, 1.3, gz);
      const gr = gl.clone(); gr.position.x = gx + 3.6;
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 7.3, 8), goalPostMat); bar.rotation.z = Math.PI / 2; bar.position.set(gx, 2.6, gz);
      const net = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.5), netMat); net.position.set(gx, 1.35, gz + dir * 1.4);
      scene.add(gl, gr, bar, net);
    });
    registerLandmark('track', '标准 400m 田径场', '8 道塑胶跑道与足球场，东侧配白色张拉膜看台与照明灯塔', 0.692, 0.326, -Math.PI / 2, 16, true, 0.738, 0.326);

    const courtsMesh = new THREE.Mesh(new THREE.PlaneGeometry(uLen(0.172), vLen(0.248)), new THREE.MeshStandardMaterial({ map: T.createCourtsTexture(), roughness: 0.88 }));
    courtsMesh.rotation.x = -Math.PI / 2; courtsMesh.position.set(uvToX(0.576), 0.18, uvToZ(0.295)); courtsMesh.receiveShadow = true; scene.add(courtsMesh);
    pavedRects.push({ minX: uvToX(0.576 - 0.088), maxX: uvToX(0.576 + 0.088), minZ: uvToZ(0.295 - 0.126), maxZ: uvToZ(0.295 + 0.126) });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.4, metalness: 0.4 });
    const glassBoardMat = new THREE.MeshStandardMaterial({ color: 0xe2f1fa, transparent: true, opacity: 0.72, roughness: 0.1, metalness: 0.4, envMapIntensity: 1.45 });
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
      const hx = uvToX(0.506 + c * 0.031), hz = uvToZ(0.215 + r * 0.072);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.25, 6), metalFrameMat); pole.position.set(hx, 1.62, hz);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 1.0), metalFrameMat); arm.position.set(hx, 3.05, hz + 0.5);
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.08, 0.07), glassBoardMat); board.position.set(hx, 3.08, hz + 1.0);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 6, 12), rimMat); rim.rotation.x = Math.PI / 2; rim.position.set(hx, 2.86, hz + 1.28);
      scene.add(pole, arm, board, rim);
    }
    registerLandmark('courts', '篮球与综合球场区', '十余片标准篮球场、亮青色球场与东侧红蓝综合球场', 0.576, 0.375, 0, 12, true, 0.576, 0.295);

    // ---------------------------------------------------------------------
    // 9. SURROUNDING CONTEXT
    // ---------------------------------------------------------------------
    const riverCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(uvToX(-0.18), 0.14, uvToZ(-0.24)), new THREE.Vector3(uvToX(-0.14), 0.14, uvToZ(0.12)),
      new THREE.Vector3(uvToX(-0.16), 0.14, uvToZ(0.45)), new THREE.Vector3(uvToX(-0.12), 0.14, uvToZ(0.82)),
      new THREE.Vector3(uvToX(-0.10), 0.14, uvToZ(1.22))
    ]);
    // Smooth flowing Zhaohe River (0.11m bed clearance + 96 segments + organic FBM flow shader!)
    buildRibbon(riverCurve, 62, 0.11, stonePlinthMat, 96);
    buildRibbon(riverCurve, 58, 0.24, riverWaterMat, 96);

    // Two sleek concrete highway bridges carrying Ping'an Ave & South Road cleanly across Zhaohe River!
    [
      { v: 0.069, depth: vLen(0.058), hasMedian: true },
      { v: 0.933, depth: vLen(0.050), hasMedian: false }
    ].forEach(({ v, depth, hasMedian }) => {
      const targetZ = uvToZ(v);
      let bestX = uvToX(-0.14), bestDz = 1e9;
      for (let i = 0; i <= 120; i++) {
        const pt = riverCurve.getPoint(i / 120);
        const dz = Math.abs(pt.z - targetZ);
        if (dz < bestDz) { bestDz = dz; bestX = pt.x; }
      }
      const hb = new THREE.Group();
      hb.position.set(bestX, 0, targetZ);
      const deck = new THREE.Mesh(new THREE.BoxGeometry(72, 0.56, depth + 2.2), gateStoneMat);
      deck.position.y = 0.26; deck.receiveShadow = true; hb.add(deck);
      const roadTop = new THREE.Mesh(new THREE.BoxGeometry(72, 0.10, depth), makeRoadMat(72, depth));
      roadTop.position.y = 0.56; roadTop.receiveShadow = true; hb.add(roadTop);
      if (hasMedian) {
        const med = new THREE.Mesh(new THREE.BoxGeometry(72, 0.18, 2.8), medianGrassMat);
        med.position.y = 0.63; hb.add(med);
      } else {
        const yLine = new THREE.Mesh(new THREE.BoxGeometry(72, 0.08, 0.8), yellowLineMat);
        yLine.position.y = 0.62; hb.add(yLine);
      }
      [-depth / 2 - 0.6, depth / 2 + 0.6].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(72, 1.15, 0.65), creamWhiteMat);
        rail.position.set(0, 1.05, rz); rail.castShadow = true; hb.add(rail);
      });
      scene.add(hb);
    });

    const huiWallMat = new THREE.MeshStandardMaterial({ color: 0xf4f0e8, roughness: 0.84 });
    for (let row = 0; row < 2; row++) for (let i = 0; i < 8; i++) {
      const ux = uvToX(0.05 + i * 0.058), uz = uvToZ(-0.068 - row * 0.072), bw = 24 + rng() * 8, bd = 16 + rng() * 5;
      const body = new THREE.Mesh(new THREE.BoxGeometry(bw, 7.2, bd), huiWallMat); body.position.set(ux, 3.6, uz); body.castShadow = true;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 2.0, 1.8, bd + 2.0), tileRoofDarkMat); roof.position.set(ux, 7.9, uz);
      [-bw / 2 - 0.3, bw / 2 + 0.3].forEach((gx) => {
        const g1 = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9.4, bd * 0.7), huiWallMat); g1.position.set(ux + gx, 4.7, uz);
        const g2 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 10.8, bd * 0.34), huiWallMat); g2.position.set(ux + gx, 5.4, uz);
        scene.add(g1, g2);
      });
      scene.add(body, roof);
    }

    const whiteSiloMat = new THREE.MeshStandardMaterial({ color: 0xf1f3f5, roughness: 0.52, metalness: 0.18 });
    const solarRoofMat = new THREE.MeshStandardMaterial({ color: 0x1e3858, metalness: 0.78, roughness: 0.22, envMapIntensity: 1.3 });
    for (let c = 0; c < 4; c++) {
      const sx = uvToX(0.06 + c * 0.036), sz = uvToZ(1.03);
      const silo = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 14, 20), whiteSiloMat); silo.position.set(sx, 7, sz); silo.castShadow = true;
      const cone = new THREE.Mesh(new THREE.ConeGeometry(10.8, 3.5, 20), silverMetalMat); cone.position.set(sx, 15.7, sz); scene.add(silo, cone);
    }
    for (let r = 0; r < 2; r++) for (let c = 0; c < 6; c++) {
      const tallSilo = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 6.8, 28, 16), whiteSiloMat);
      tallSilo.position.set(uvToX(0.05 + c * 0.025), 14, uvToZ(1.11 + r * 0.045)); tallSilo.castShadow = true; scene.add(tallSilo);
    }
    [[0.29, 1.05, 0.15, 0.09, true], [0.46, 1.06, 0.13, 0.10, true], [0.68, 1.05, 0.15, 0.08, false], [0.87, 1.06, 0.14, 0.08, true]].forEach(([u, v, du, dv, hasSolar]) => {
      const bw = uLen(du), bd = vLen(dv);
      const b = new THREE.Mesh(new THREE.BoxGeometry(bw, 10.5, bd), whiteSiloMat); b.position.set(uvToX(u), 5.25, uvToZ(v)); b.castShadow = true;
      const rf = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.6, 0.55, bd + 0.6), hasSolar ? solarRoofMat : roofLightMat); rf.position.set(uvToX(u), 10.75, uvToZ(v)); scene.add(b, rf);
    });
    // Background East High-Rise Apartments with crisp windowed residential facade (replaces plain white boxes!)
    const ctxFacadeBundle = T.createFacadeBundle({ wallColor: '#e4ddd2', plinthColor: '#9c9288', bandColor: '#f5f2eb', accentColor: '#c0b6a8', floors: 12, cols: 6, style: 'dorm' });
    const ctxTowerMat = new THREE.MeshStandardMaterial({ map: ctxFacadeBundle.map, normalMap: ctxFacadeBundle.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.82 });
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) {
      const th = 42 + rng() * 24;
      const tw = new THREE.Mesh(new THREE.BoxGeometry(22, th, 16), [ctxTowerMat, ctxTowerMat, roofLightMat, roofLightMat, ctxTowerMat, ctxTowerMat]);
      tw.position.set(uvToX(0.95 + c * 0.09), th / 2, uvToZ(0.18 + r * 0.22)); scene.add(tw);
    }

    // ---------------------------------------------------------------------
    // 10. ULTRA-HD SCULPTED FOLIAGE + STRICT WATER/PAVEMENT EXCLUSION + TRUE WILLOWS
    // ---------------------------------------------------------------------
    const canalSamples = [];
    for (let i = 0; i <= 48; i++) canalSamples.push(canalCurve.getPoint(i / 48));

    // ===== 精准桥梁/石台承托面与全水域（新月湖/景观河/赵河）游泳物理检测 =====
    const bridgeSpecs = [
      { cx: uvToX(0.258), cz: uvToZ(0.440), rotY: 0.28, halfL: 18.2, halfW: 2.45, deckY: 1.31, rampLen: 3.4 }
    ];
    [0.28, 0.68].forEach((t) => {
      const p = canalCurve.getPoint(t), tan = canalCurve.getTangent(t);
      bridgeSpecs.push({
        cx: p.x, cz: p.z, rotY: Math.atan2(tan.x, tan.z) + Math.PI / 2,
        halfL: 4.15, halfW: 7.0, deckY: 1.38, rampLen: 2.6, alongZ: true
      });
    });
    const riverSamples = [];
    for (let i = 0; i <= 60; i++) riverSamples.push(riverCurve.getPoint(i / 60));

    function getBridgeHeight(wx, wz) {
      let best = -1;
      for (let i = 0; i < bridgeSpecs.length; i++) {
        const b = bridgeSpecs[i];
        const dx = wx - b.cx, dz = wz - b.cz;
        const c = Math.cos(-b.rotY), s = Math.sin(-b.rotY);
        const lx = dx * c + dz * s;
        const lz = -dx * s + dz * c;
        const mainAxis = b.alongZ ? Math.abs(lz) : Math.abs(lx);
        const crossAxis = b.alongZ ? Math.abs(lx) : Math.abs(lz);
        const mainHalf = b.alongZ ? b.halfW : b.halfL;
        const crossHalf = b.alongZ ? b.halfL : b.halfW;
        if (crossAxis <= crossHalf && mainAxis <= mainHalf + b.rampLen) {
          let h = b.deckY;
          if (mainAxis > mainHalf) {
            const frac = 1.0 - (mainAxis - mainHalf) / b.rampLen;
            h = 0.14 + Math.max(0, Math.min(1, frac)) * (b.deckY - 0.14);
          }
          if (h > best) best = h;
        }
      }
      const dStage = Math.hypot(wx - stageX, wz - stageZ);
      if (dStage < 8.4) best = Math.max(best, 0.59);
      else if (dStage < 11.4) best = Math.max(best, 0.40);
      if (Math.hypot(wx - fpX, wz - fpZ) < 5.8) best = Math.max(best, 0.40);
      if (Math.abs(wz - uvToZ(0.069)) < vLen(0.032) && Math.abs(wx - uvToX(-0.14)) < 42) best = Math.max(best, 0.61);
      if (Math.abs(wz - uvToZ(0.933)) < vLen(0.028) && Math.abs(wx - uvToX(-0.12)) < 42) best = Math.max(best, 0.61);
      return best;
    }

    function getOutdoorGroundHeight(wx, wz) {
      const bH = getBridgeHeight(wx, wz);
      if (bH >= 0) return bH;
      let bestY = 0.0;
      if (Math.hypot(wx - gardenX, wz - gardenZ) < 36.2) bestY = Math.max(bestY, 0.15);
      for (let i = 0; i < pavedRects.length; i++) {
        const pr = pavedRects[i];
        if (wx >= pr.minX && wx <= pr.maxX && wz >= pr.minZ && wz <= pr.maxZ) {
          const py = (typeof pr.y === 'number') ? pr.y : 0.115;
          if (py > bestY) bestY = py;
        }
      }
      return bestY;
    }

    function getWaterInfo(wx, wz) {
      if (getBridgeHeight(wx, wz) >= 0) return { inWater: false, waterY: 0.24, depth: 0, onBridge: true };
      const dx = wx - lakeCX, dz = -(wz - lakeCZ);
      const r = Math.hypot(dx, dz);
      if (r >= 62.2 && r <= 91.8) {
        let ang = Math.atan2(dz, dx);
        if (ang < 0) ang += Math.PI * 2;
        if (ang >= 0.618 * Math.PI && ang <= 1.475 * Math.PI) {
          const edgeDist = Math.min(r - 62.2, 91.8 - r);
          const depth = Math.min(1.65, 0.45 + edgeDist * 0.28);
          return { inWater: true, waterY: 0.24, depth, onBridge: false };
        }
      }
      for (let i = 0; i < canalSamples.length; i++) {
        const d = Math.hypot(wx - canalSamples[i].x, wz - canalSamples[i].z);
        if (d < 4.55) {
          const depth = Math.min(1.35, 0.48 + (4.55 - d) * 0.35);
          return { inWater: true, waterY: 0.24, depth, onBridge: false };
        }
      }
      for (let i = 0; i < riverSamples.length; i++) {
        const d = Math.hypot(wx - riverSamples[i].x, wz - riverSamples[i].z);
        if (d < 28.5) {
          const depth = Math.min(1.85, 0.55 + (28.5 - d) * 0.25);
          return { inWater: true, waterY: 0.24, depth, onBridge: false };
        }
      }
      return { inWater: false, waterY: 0.24, depth: 0, onBridge: false };
    }

    function isInWater(x, z, margin = 2.6) {
      // Crescent Lake exact rotated polar bounds (shape rotated -PI/2 around X => z_world = lakeCZ - y_shape)
      const dx = x - lakeCX, dz = -(z - lakeCZ);
      const r = Math.hypot(dx, dz);
      if (r >= 62 - margin && r <= 92 + margin) {
        let ang = Math.atan2(dz, dx);
        if (ang < 0) ang += Math.PI * 2;
        if (ang >= 0.615 * Math.PI && ang <= 1.48 * Math.PI) return true;
      }
      // Campus canal ribbon check
      const cRad = 5.4 + margin;
      for (let i = 0; i < canalSamples.length; i++) {
        if (Math.hypot(x - canalSamples[i].x, z - canalSamples[i].z) < cRad) return true;
      }
      return false;
    }

    function isOnPavedOrBuilding(x, z, margin = 1.0) {
      // Check Taiji circular plaza, flag dais & lakeside stage
      if (Math.hypot(x - gardenX, z - gardenZ) < 36.2 + margin) return true;
      if (Math.hypot(x - stageX, z - stageZ) < 11.8 + margin) return true;
      if (Math.hypot(x - fpX, z - fpZ) < 6.4 + margin) return true;
      // Check all recorded plazas, roads, courts & tracks
      for (let i = 0; i < pavedRects.length; i++) {
        const pr = pavedRects[i];
        if (x > pr.minX - margin && x < pr.maxX + margin && z > pr.minZ - margin && z < pr.maxZ + margin) return true;
      }
      // Check building colliders
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (x > c.minX - margin && x < c.maxX + margin && z > c.minZ - margin && z < c.maxZ + margin) return true;
      }
      return false;
    }

    const broadleaf = [], willows = [], pines = [], bamboos = [], shrubs = [], grassTufts = [];
    const pushBroad = (u, v, s = 1.0) => broadleaf.push({ x: uvToX(u), z: uvToZ(v), s });
    const pushPine = (u, v, s = 1.0) => pines.push({ x: uvToX(u), z: uvToZ(v), s });
    const pushBamboo = (u, v, s = 1.0) => bamboos.push({ x: uvToX(u), z: uvToZ(v), s });
    const pushShrub = (u, v, s = 1.0) => shrubs.push({ x: uvToX(u), z: uvToZ(v), s });

    // Photo 2 Real Detail: Plant 4 graceful ornamental trees squarely centered inside the 4 North Gate granite tree pits!
    const gatePitBaseX = uvToX(0.353), gatePitBaseZ = uvToZ(0.208);
    [[-32, 23], [-24, 23], [-16, 23], [-28, 31]].forEach(([px, pz]) => {
      broadleaf.push({ x: gatePitBaseX + px, z: gatePitBaseZ + pz, s: 0.66, keep: true });
    });
    // 三号教学楼中庭两棵对称圆冠小景观树（按图 3 真实比例 s = 0.54~0.58，支持自动覆雪与暴风雨摇曳）
    b3TreeWorldPositions.forEach((tp, idx) => {
      broadleaf.push({ x: tp.x, z: tp.z, s: idx === 0 ? 0.58 : 0.53, keep: true });
    });

    // Dense 3D Bamboo Grove behind North Gate Red Arch
    for (let u = 0.295; u <= 0.455; u += 0.012) {
      pushBamboo(u, 0.296, 1.02 + rng() * 0.25);
      pushBamboo(u + 0.006, 0.305, 0.95 + rng() * 0.25);
      if (Math.abs(u - 0.353) > 0.014) pushBroad(u, 0.314, 0.96 + rng() * 0.22);
    }
    for (let i = 0; i < 6; i++) pushShrub(0.365 + i * 0.006, 0.193, 0.85 + rng() * 0.2);
    for (let i = 0; i < 5; i++) pushShrub(0.382 + i * 0.012, 0.244, 0.9 + rng() * 0.2);
    for (let i = 0; i < 4; i++) pushBroad(0.382 + i * 0.013, 0.246, 0.72);

    for (let u = 0.04; u <= 0.88; u += 0.026) {
      if (Math.abs(u - 0.353) > 0.072) pushBroad(u, 0.112, 0.95 + rng() * 0.24);
      if (Math.abs(u - 0.466) > 0.042) pushBroad(u, 0.872, 0.92 + rng() * 0.24);
      pushBroad(u, 0.975, 1.0 + rng() * 0.28);
    }
    for (let v = 0.14; v <= 0.86; v += 0.042) {
      pushBroad(0.040, v, 0.95 + rng() * 0.25); pushBroad(0.068, v, 0.92 + rng() * 0.25);
    }

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      broadleaf.push({ x: gardenX - 10 + Math.cos(a) * 10.5, z: gardenZ - 11 + Math.sin(a) * 8, s: 0.9 + rng() * 0.28 });
      broadleaf.push({ x: gardenX + 11 + Math.cos(a) * 10.5, z: gardenZ + 11 + Math.sin(a) * 8, s: 0.92 + rng() * 0.28 });
      shrubs.push({ x: gardenX - 10 + Math.cos(a) * 14, z: gardenZ - 11 + Math.sin(a) * 10, s: 1.0 });
      shrubs.push({ x: gardenX + 11 + Math.cos(a) * 14, z: gardenZ + 11 + Math.sin(a) * 10, s: 1.0 });
    }

    // TRUE Crescent Lake Weeping Willows along BOTH outer (r=97m) and inner (r=56m) banks!
    for (let a = 0.66 * Math.PI; a <= 1.40 * Math.PI; a += 0.14) {
      willows.push({ x: lakeCX + Math.cos(a) * 97.5, z: lakeCZ - Math.sin(a) * 97.5, s: 1.02 + rng() * 0.24 });
      if (a > 0.72 * Math.PI && a < 1.34 * Math.PI) {
        willows.push({ x: lakeCX + Math.cos(a) * 56.5, z: lakeCZ - Math.sin(a) * 56.5, s: 0.94 + rng() * 0.22 });
      }
    }
    for (let i = 0; i < 10; i++) pushBroad(0.285 + rng() * 0.045, 0.455 + rng() * 0.145, 0.72 + rng() * 0.28);
    for (let i = 1; i <= 10; i++) {
      const p = canalCurve.getPoint(i / 11);
      if (i % 2 === 0) willows.push({ x: p.x - 9.8, z: p.z - 9.8, s: 0.95 + rng() * 0.22 });
      else broadleaf.push({ x: p.x + 10.2, z: p.z + 10.2, s: 0.96 + rng() * 0.2 });
    }
    for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) pushBroad(0.396 + c * 0.015, 0.440 + r * 0.020, 0.64);
    for (let u = 0.088; u <= 0.178; u += 0.026) { pushBroad(u, 0.492, 0.88 + rng() * 0.15); pushBroad(u, 0.676, 0.84 + rng() * 0.15); }
    for (let i = 0; i < 55; i++) pushBroad(0.830 + rng() * 0.075, 0.190 + rng() * 0.26, 1.0 + rng() * 0.55);
    for (let i = 0; i < 34; i++) pushBroad(-0.095 + rng() * 0.06, -0.05 + rng() * 1.05, 1.1 + rng() * 0.55);
    for (let i = 0; i < 34; i++) pushBroad(0.065 + rng() * 0.34, 0.79 + rng() * 0.065, 0.9 + rng() * 0.4);
    // Extra green canopy clusters around southeast dorm lawns
    for (let i = 0; i < 20; i++) pushBroad(0.54 + rng() * 0.30, 0.81 + rng() * 0.05, 0.95 + rng() * 0.35);
    for (let v = 0.74; v <= 0.84; v += 0.024) { pushPine(0.434, v, 0.95); pushPine(0.498, v, 0.95); }

    // Filter ALL trees & shrubs so ZERO trees ever sit inside the lake or canal!
    const cleanBroadleaf = broadleaf.filter((t) => t.keep || !isInWater(t.x, t.z, 3.2));
    const cleanWillows = willows.filter((t) => !isInWater(t.x, t.z, 2.2));
    const cleanPines = pines.filter((t) => !isInWater(t.x, t.z, 2.8));
    const cleanShrubs = shrubs.filter((t) => !isInWater(t.x, t.z, 1.8));

    // Natural 3D Ground Grass Blade Tufts strictly on grass (ZERO grass poking through stone/pavement/water!)
    cleanBroadleaf.forEach((t, i) => {
      if (i % 2 === 0) {
        for (let k = 0; k < 2; k++) {
          const a = rng() * Math.PI * 2, rad = 0.8 + rng() * 1.8;
          const gx = t.x + Math.cos(a) * rad, gz = t.z + Math.sin(a) * rad;
          if (!isInWater(gx, gz, 2.2) && !isOnPavedOrBuilding(gx, gz, 1.2)) grassTufts.push({ x: gx, z: gz, s: 0.8 + rng() * 0.55 });
        }
      }
    });
    for (let i = 0; i < 160; i++) {
      const gx1 = uvToX(0.08 + rng() * 0.11), gz1 = uvToZ(0.465 + rng() * 0.055);
      if (!isInWater(gx1, gz1, 2.2) && !isOnPavedOrBuilding(gx1, gz1, 1.4)) grassTufts.push({ x: gx1, z: gz1, s: 0.85 + rng() * 0.5 });
      const gx2 = uvToX(0.28 + rng() * 0.05), gz2 = uvToZ(0.46 + rng() * 0.12);
      if (!isInWater(gx2, gz2, 2.2) && !isOnPavedOrBuilding(gx2, gz2, 1.4)) grassTufts.push({ x: gx2, z: gz2, s: 0.8 + rng() * 0.5 });
    }

    const foliageCtrl = window.ZPYG_FOLIAGE.buildRealisticCampusFoliage(scene, {
      broadleaf: cleanBroadleaf,
      willows: cleanWillows,
      pines: cleanPines,
      bamboos,
      shrubs: cleanShrubs,
      grassTufts
    });

    // ---------------------------------------------------------------------
    // 10A. ARCHITECTURAL LIFE PROPS: Building Plaques, Culture Notice Boards & Lakeside Benches!
    // ---------------------------------------------------------------------
    function addBuildingPlaque(u, v, y, w, h, rotY, title, sub = '') {
      const tex = T.createBuildingPlaqueTexture(title, sub);
      const pg = new THREE.Group();
      pg.position.set(uvToX(u), y, uvToZ(v)); pg.rotation.y = rotY;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.36, h + 0.30, 0.24), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.65 }));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42 }));
      face.position.z = 0.13;
      pg.add(frame, face);
      scene.add(pg);
    }
    // Seated cleanly centered on 2nd-floor band (y=5.55) and pushed forward past protruding slab trims!
    addBuildingPlaque(0.145, 0.464, 5.55, 7.6, 1.72, -0.10, '光谦部教学楼', '厚德博学 · 笃行致远');
    addBuildingPlaque(0.145, 0.654, 5.55, 6.8, 1.64, 0.09, '明理教学楼', '求有知健体 · 达喻事明理');
    addBuildingPlaque(0.341, 0.556, 6.00, 7.2, 1.70, -Math.PI / 2, '图书阅览中心', 'LIBRARY');
    addBuildingPlaque(0.502, 0.487, 5.55, 6.8, 1.64, 0, '科技实验楼', 'SCIENCE CENTER');
    addBuildingPlaque(0.692, 0.742, 5.55, 6.4, 1.60, 0, '第一学生餐厅', 'DINING HALL');

    // 6 Campus Cultural Showcase Notice Boards ("高考光荣榜" / "校园风采")
    const nbTexA = T.createNoticeBoardTexture('镇平一高 · 高考光荣榜');
    const nbTexB = T.createNoticeBoardTexture('求有知健体 · 校园风采');
    [
      [0.338, 0.245, Math.PI / 2, nbTexA],
      [0.368, 0.245, -Math.PI / 2, nbTexB],
      [0.338, 0.275, Math.PI / 2, nbTexB],
      [0.368, 0.275, -Math.PI / 2, nbTexA],
      [0.168, 0.485, Math.PI / 2, nbTexA],
      [0.452, 0.618, Math.PI / 2, nbTexB]
    ].forEach(([u, v, ry, tex]) => {
      const nb = new THREE.Group();
      nb.position.set(uvToX(u), 0, uvToZ(v)); nb.rotation.y = ry;
      const postL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.75, 0.16), redArchMat); postL.position.set(-2.1, 1.375, 0); postL.castShadow = true;
      const postR = postL.clone(); postR.position.x = 2.1;
      const caseBox = new THREE.Mesh(new THREE.BoxGeometry(4.3, 2.05, 0.28), metalFrameMat); caseBox.position.set(0, 1.75, 0); caseBox.castShadow = true;
      const fMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 });
      const front = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.82), fMat); front.position.set(0, 1.75, 0.15);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 1.82), fMat); back.position.set(0, 1.75, -0.15); back.rotation.y = Math.PI;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(4.9, 0.22, 1.05), tileRoofDarkMat); roof.position.set(0, 2.90, 0); roof.castShadow = true;
      nb.add(postL, postR, caseBox, front, back, roof);
      scene.add(nb);
    });

    // 4 Campus Wayfinding Directional Signposts along main walkways!
    function addWayfindingPost(u, v, rotY, lines) {
      const wg = new THREE.Group();
      wg.position.set(uvToX(u), 0, uvToZ(v)); wg.rotation.y = rotY;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 2.75, 10), metalFrameMat); post.position.y = 1.375; post.castShadow = true;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.18, 12), stonePlinthMat); base.position.y = 0.09;
      const board = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.85, 0.14), metalFrameMat); board.position.y = 2.05; board.castShadow = true;
      const sTex = T.createWayfindingSignTexture(lines);
      const sMat = new THREE.MeshStandardMaterial({ map: sTex, roughness: 0.36 });
      const front = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.72), sMat); front.position.set(0, 2.05, 0.08);
      const back = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 1.72), sMat); back.position.set(0, 2.05, -0.08); back.rotation.y = Math.PI;
      wg.add(base, post, board, front, back);
      scene.add(wg);
    }
    addWayfindingPost(0.369, 0.228, Math.PI, [
      { arrow: '↓', zh: '红门广场 · 钟楼', en: 'Red Arch & Clock Tower' },
      { arrow: '→', zh: '光谦部教学楼', en: 'Teaching Building West' },
      { arrow: '←', zh: '篮球场 · 400m 田径场', en: 'Courts & Track' },
      { arrow: '↓', zh: '新月湖 · 图书馆', en: 'Crescent Lake & Library' }
    ]);
    addWayfindingPost(0.342, 0.312, Math.PI, [
      { arrow: '↑', zh: '镇平一高北门', en: 'North Main Gate' },
      { arrow: '→', zh: '新月湖白桥观景台', en: 'Crescent Lake Bridge' },
      { arrow: '←', zh: '综合球场 · 操场', en: 'Sports Complex' },
      { arrow: '↓', zh: '科技实验楼 · 餐厅', en: 'Labs & Dining Hall' }
    ]);
    addWayfindingPost(0.246, 0.440, -Math.PI * 0.42, [
      { arrow: '→', zh: '新月湖水景喷泉', en: 'Lake Fountain' },
      { arrow: '←', zh: '光谦部教学楼群', en: 'West Teaching Blocks' },
      { arrow: '↑', zh: '镇平一高北门', en: 'North Gate Plaza' },
      { arrow: '↓', zh: '图书阅览中心', en: 'Library Galleria' }
    ]);
    addWayfindingPost(0.195, 0.502, Math.PI / 2, [
      { arrow: '←', zh: '光谦部教学楼', en: 'Guangqian Hall' },
      { arrow: '→', zh: '明理教学楼', en: 'Mingli Hall' },
      { arrow: '↑', zh: '新月湖白桥', en: 'White Bridge' },
      { arrow: '↓', zh: '南门文化广场', en: 'South Gate' }
    ]);

    // 14 Real Wooden Park Benches around Crescent Lake, White Bridge & Taiji Garden!
    function addParkBench(x, z, rotY) {
      const bg = new THREE.Group(); bg.position.set(x, 0, z); bg.rotation.y = rotY;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.10, 0.56), woodMat); seat.position.y = 0.48; seat.castShadow = true;
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.46, 0.08), woodMat); back.position.set(0, 0.78, -0.24); back.rotation.x = -0.18; back.castShadow = true;
      [-0.86, 0.86].forEach((lx) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.48, 0.52), metalFrameMat); leg.position.set(lx, 0.24, 0); bg.add(leg);
      });
      bg.add(seat, back);
      scene.add(bg);
    }
    for (let a = 0.72 * Math.PI; a <= 1.32 * Math.PI; a += 0.15) {
      addParkBench(lakeCX + Math.cos(a) * 59.0, lakeCZ - Math.sin(a) * 59.0, -a - Math.PI / 2);
    }
    for (let a = 0.78 * Math.PI; a <= 1.24 * Math.PI; a += 0.16) {
      addParkBench(lakeCX + Math.cos(a) * 94.8, lakeCZ - Math.sin(a) * 94.8, -a + Math.PI / 2);
    }
    [0, 1.57, 3.14, 4.71].forEach((a) => {
      addParkBench(gardenX + Math.cos(a) * 28, gardenZ + Math.sin(a) * 28, -a - Math.PI / 2);
    });
    if (foliageCtrl && foliageCtrl.updateWind) {
      updatables.push((_, elapsed) => { foliageCtrl.updateWind(elapsed); });
    }

    // Ambient floating pollen / firefly particles
    const pCount = 110, pPositions = new Float32Array(pCount * 3), pSeeds = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      pPositions[i * 3] = uvToX(0.22 + rng() * 0.42); pPositions[i * 3 + 1] = 1.0 + rng() * 12.0; pPositions[i * 3 + 2] = uvToZ(0.28 + rng() * 0.52);
      pSeeds[i * 3] = rng() * 6.28; pSeeds[i * 3 + 1] = 0.5 + rng() * 1.0;
    }
    const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const ambientParticleMat = new THREE.PointsMaterial({ map: T.createPetalTexture(), color: 0xfff8dc, size: 0.55, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending });
    scene.add(new THREE.Points(pGeo, ambientParticleMat));
    let particleNightMode = false;
    updatables.push((dt, elapsed) => {
      const arr = pGeo.attributes.position.array;
      for (let i = 0; i < pCount; i++) {
        const ph = pSeeds[i * 3], spd = pSeeds[i * 3 + 1];
        if (particleNightMode) { arr[i * 3] += Math.sin(elapsed * 0.9 + ph) * 0.7 * dt; arr[i * 3 + 1] = 1.2 + Math.abs(Math.sin(elapsed * 0.6 * spd + ph)) * 4.2; arr[i * 3 + 2] += Math.cos(elapsed * 0.8 + ph) * 0.7 * dt; }
        else { arr[i * 3] += Math.sin(elapsed * 0.6 + ph) * 0.8 * dt; arr[i * 3 + 1] -= spd * 0.75 * dt; if (arr[i * 3 + 1] < 0.3) arr[i * 3 + 1] = 11.0 + (i % 4); }
      }
      pGeo.attributes.position.needsUpdate = true;
    });

    // ---------------------------------------------------------------------
    // 10B. 3-LAYER CAMERA-FOLLOWING SNOWFALL & SMOOTH DYNAMIC SNOW ACCUMULATION
    // ---------------------------------------------------------------------
    const snowTex = T.createSnowflakeTexture();
    const snowLayers = [
      { count: 420, size: 0.68, speedY: 4.1, sway: 2.0, spreadXZ: 82, height: 38, opacity: 0.86 },
      { count: 1400, size: 0.50, speedY: 3.0, sway: 1.5, spreadXZ: 145, height: 56, opacity: 0.76 },
      { count: 900, size: 0.36, speedY: 2.1, sway: 1.0, spreadXZ: 220, height: 74, opacity: 0.54 }
    ].map((cfg) => {
      const pos = new Float32Array(cfg.count * 3);
      const seed = new Float32Array(cfg.count * 2);
      for (let i = 0; i < cfg.count; i++) {
        pos[i * 3] = (rng() - 0.5) * cfg.spreadXZ;
        pos[i * 3 + 1] = rng() * cfg.height;
        pos[i * 3 + 2] = (rng() - 0.5) * cfg.spreadXZ;
        seed[i * 2] = rng() * 6.283;
        seed[i * 2 + 1] = 0.72 + rng() * 0.56;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const mat = new THREE.PointsMaterial({
        map: snowTex,
        color: 0xffffff,
        size: cfg.size,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        sizeAttenuation: true
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      pts.visible = false;
      scene.add(pts);
      return { cfg, pos, seed, geo, mat, pts };
    });

    const roofBaseCol = new THREE.Color(0xffffff);
    const roofLightBaseCol = new THREE.Color(0xe6e4de);
    const pinkParapetBaseCol = new THREE.Color(0xc89a8c);
    const snowRoofCol = new THREE.Color(0xf4f8fc);
    const snowPinkCol = new THREE.Color(0xdfd8d8);
    let snowTarget = 0.0;
    let snowFactor = 0.0;

    function applySnowVisuals(f) {
      snowGroundOverlay.visible = f > 0.01;
      snowGroundMat.opacity = f * 0.90;
      roofMat.color.copy(roofBaseCol).lerp(snowRoofCol, f * 0.85);
      roofMat.emissive.setHex(0xbcd0e2);
      roofMat.emissiveIntensity = f * 0.36;
      roofLightMat.color.copy(roofLightBaseCol).lerp(snowRoofCol, f * 0.92);
      pinkParapetMat.color.copy(pinkParapetBaseCol).lerp(snowPinkCol, f * 0.65);
      skyUniforms.uSnowFactor.value = f;
      if (foliageCtrl && foliageCtrl.setSnowFactor) foliageCtrl.setSnowFactor(f);
      waterUniformsList.forEach((u) => { u.uSnowFactor.value = f; });
      snowLayers.forEach((l) => {
        l.pts.visible = f > 0.01;
        l.mat.opacity = f * l.cfg.opacity;
      });
    }

    function setSnowEnabled(enabled, instant = false) {
      snowTarget = enabled ? 1.0 : 0.0;
      if (instant) {
        snowFactor = snowTarget;
        applySnowVisuals(snowFactor);
      }
    }

    function updateSnow(dt, elapsed, camPos) {
      if (Math.abs(snowTarget - snowFactor) > 0.001) {
        const rate = snowTarget > snowFactor ? 0.55 : 0.48;
        snowFactor += Math.sign(snowTarget - snowFactor) * Math.min(Math.abs(snowTarget - snowFactor), rate * dt);
        applySnowVisuals(snowFactor);
      }
      if (snowFactor <= 0.01) return;

      for (const l of snowLayers) {
        const { count, speedY, sway, spreadXZ, height } = l.cfg;
        const half = spreadXZ * 0.5;
        const arr = l.pos;
        const minY = Math.max(0.2, camPos.y - height * 0.55);
        for (let i = 0; i < count; i++) {
          const ph = l.seed[i * 2], sp = l.seed[i * 2 + 1];
          let x = arr[i * 3] + Math.sin(elapsed * 0.8 + ph) * sway * dt;
          let y = arr[i * 3 + 1] - speedY * sp * dt;
          let z = arr[i * 3 + 2] + Math.cos(elapsed * 0.65 + ph * 1.3) * sway * 0.72 * dt;

          // Seamless toroidal wrap around the active camera position (works on ground AND drone altitude!)
          if (y < minY) y += height;
          else if (y > minY + height) y -= height;

          const dx = x - camPos.x;
          if (dx > half) x -= spreadXZ;
          else if (dx < -half) x += spreadXZ;

          const dz = z - camPos.z;
          if (dz > half) z -= spreadXZ;
          else if (dz < -half) z += spreadXZ;

          arr[i * 3] = x; arr[i * 3 + 1] = y; arr[i * 3 + 2] = z;
        }
        l.geo.attributes.position.needsUpdate = true;
      }
    }

    // ---------------------------------------------------------------------
    // 10C. 多天气氛围引擎（细雨 Rain / 暴风雨 Storm + 3D 闪电雷光 + 水花 + 湿润反光 / 飞花微风 Sakura）
    // ---------------------------------------------------------------------
    let weatherMode = 'clear'; // 'clear' | 'rain' | 'storm' | 'snow' | 'sakura'
    let rainTarget = 0.0, rainFactor = 0.0;
    let stormTarget = 0.0, stormFactor = 0.0;
    let sakuraTarget = 0.0, sakuraFactor = 0.0;
    let lightningFlash = 0.0;
    let lightningTimer = 2.2;
    let lightningSecondary = 0;

    // 1) 3600 根 3D 高速倾斜雨丝（THREE.LineSegments，细雨柔斜 / 暴雨狂倾）
    const rainCount = 3600;
    const rainSpread = 96;
    const rainHeight = 46;
    const rainBasePos = new Float32Array(rainCount * 3);
    const rainSeed = new Float32Array(rainCount);
    const rainLinePos = new Float32Array(rainCount * 6);
    for (let i = 0; i < rainCount; i++) {
      rainBasePos[i * 3] = (rng() - 0.5) * rainSpread;
      rainBasePos[i * 3 + 1] = rng() * rainHeight;
      rainBasePos[i * 3 + 2] = (rng() - 0.5) * rainSpread;
      rainSeed[i] = 0.78 + rng() * 0.48;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(rainLinePos, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.0,
      depthWrite: false
    });
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    rainLines.frustumCulled = false;
    rainLines.visible = false;
    scene.add(rainLines);

    // 2) 真实 3D 锯齿分叉闪电束（已按用户要求彻底移除地面雨滴圆环，保持纯粹真实的倾盆雨丝与湿润反光！）
    const boltMaxSegs = 28;
    const boltPos = new Float32Array(boltMaxSegs * 6);
    const boltGeo = new THREE.BufferGeometry();
    boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3));
    const boltMat = new THREE.LineBasicMaterial({
      color: 0xeef6ff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const boltLines = new THREE.LineSegments(boltGeo, boltMat);
    boltLines.frustumCulled = false;
    boltLines.visible = false;
    scene.add(boltLines);

    function spawnLightningBolt(camPos) {
      // 在视野高空远方随机位置生成一道震撼的 3D 分叉锯齿闪电
      const ang = Math.random() * Math.PI * 2;
      const dist = 160 + Math.random() * 190;
      let cx = camPos.x + Math.cos(ang) * dist;
      let cz = camPos.z + Math.sin(ang) * dist;
      let cy = 265;
      let segIdx = 0;

      const mainSteps = 16;
      const stepY = 235 / mainSteps;
      let branchOrigin = null;
      for (let s = 0; s < mainSteps && segIdx < boltMaxSegs; s++) {
        const nx = cx + (Math.random() - 0.5) * 26;
        const ny = cy - stepY;
        const nz = cz + (Math.random() - 0.5) * 26;
        boltPos[segIdx * 6] = cx; boltPos[segIdx * 6 + 1] = cy; boltPos[segIdx * 6 + 2] = cz;
        boltPos[segIdx * 6 + 3] = nx; boltPos[segIdx * 6 + 4] = ny; boltPos[segIdx * 6 + 5] = nz;
        segIdx++;
        if (s === 4 || s === 8) branchOrigin = { x: nx, y: ny, z: nz };
        cx = nx; cy = ny; cz = nz;
      }
      // 分叉副闪电
      if (branchOrigin) {
        let bx = branchOrigin.x, by = branchOrigin.y, bz = branchOrigin.z;
        for (let b = 0; b < 6 && segIdx < boltMaxSegs; b++) {
          const nx = bx + (Math.random() - 0.25) * 24;
          const ny = by - 19;
          const nz = bz + (Math.random() - 0.5) * 24;
          boltPos[segIdx * 6] = bx; boltPos[segIdx * 6 + 1] = by; boltPos[segIdx * 6 + 2] = bz;
          boltPos[segIdx * 6 + 3] = nx; boltPos[segIdx * 6 + 4] = ny; boltPos[segIdx * 6 + 5] = nz;
          segIdx++;
          bx = nx; by = ny; bz = nz;
        }
      }
      // 清零剩余段
      for (let r = segIdx; r < boltMaxSegs; r++) {
        for (let k = 0; k < 6; k++) boltPos[r * 6 + k] = 0;
      }
      boltGeo.attributes.position.needsUpdate = true;
      boltLines.visible = true;
      lightningFlash = 1.0;
      lightningSecondary = Math.random() < 0.65 ? 1 : 0;
      if (window.ZPYG_AUDIO && window.ZPYG_AUDIO.playThunder) {
        window.ZPYG_AUDIO.playThunder(0.75 + Math.random() * 0.45);
      }
    }

    // 4) 900 片浪漫粉白樱花瓣（飞花微风天气随风旋舞）
    const sakuraCount = 900;
    const sakuraSpread = 105;
    const sakuraHeight = 36;
    const sakuraPos = new Float32Array(sakuraCount * 3);
    const sakuraSeed = new Float32Array(sakuraCount * 2);
    for (let i = 0; i < sakuraCount; i++) {
      sakuraPos[i * 3] = (rng() - 0.5) * sakuraSpread;
      sakuraPos[i * 3 + 1] = rng() * sakuraHeight;
      sakuraPos[i * 3 + 2] = (rng() - 0.5) * sakuraSpread;
      sakuraSeed[i * 2] = rng() * 6.283;
      sakuraSeed[i * 2 + 1] = 0.65 + rng() * 0.7;
    }
    const sakuraGeo = new THREE.BufferGeometry();
    sakuraGeo.setAttribute('position', new THREE.BufferAttribute(sakuraPos, 3));
    const sakuraMat = new THREE.PointsMaterial({
      map: T.createSakuraPetalTexture(),
      color: 0xffd6ea,
      size: 0.64,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      sizeAttenuation: true
    });
    const sakuraPts = new THREE.Points(sakuraGeo, sakuraMat);
    sakuraPts.frustumCulled = false;
    sakuraPts.visible = false;
    scene.add(sakuraPts);

    const wetDarkTint = new THREE.Color(0x6e7885);
    function applyWetSurfaces(w) {
      for (let i = 0; i < wetSurfaceMats.length; i++) {
        const m = wetSurfaceMats[i];
        const baseR = m.userData._baseRough !== undefined ? m.userData._baseRough : 0.82;
        m.roughness = baseR + (0.24 - baseR) * w;
        m.envMapIntensity = 1.0 + w * 0.95;
        if (m.userData._baseColor) {
          m.color.copy(m.userData._baseColor).lerp(wetDarkTint, w * 0.28);
        }
      }
    }

    function setWeatherMode(mode, instant = false) {
      weatherMode = mode || 'clear';
      snowTarget   = (weatherMode === 'snow') ? 1.0 : 0.0;
      rainTarget   = (weatherMode === 'rain') ? 0.55 : (weatherMode === 'storm' ? 1.0 : 0.0);
      stormTarget  = (weatherMode === 'storm') ? 1.0 : 0.0;
      sakuraTarget = (weatherMode === 'sakura') ? 1.0 : 0.0;

      if (instant) {
        snowFactor = snowTarget;
        rainFactor = rainTarget;
        stormFactor = stormTarget;
        sakuraFactor = sakuraTarget;
        applySnowVisuals(snowFactor);
        applyWetSurfaces(rainFactor);
      }
      if (weatherMode === 'storm') {
        // 切入暴风雨 1.2 秒后立刻给一道震撼的见面礼闪电！
        lightningTimer = Math.min(lightningTimer, 1.2);
      } else {
        lightningFlash = 0;
        boltLines.visible = false;
      }
      if (window.ZPYG_AUDIO && window.ZPYG_AUDIO.setWeather) {
        window.ZPYG_AUDIO.setWeather(weatherMode);
      }
    }

    function getWeatherState() {
      const windIntensity = 0.14 + rainFactor * 0.26 + stormFactor * 0.65 + sakuraFactor * 0.32 + snowFactor * 0.18;
      return {
        mode: weatherMode,
        rainFactor,
        stormFactor,
        snowFactor,
        sakuraFactor,
        lightningFlash,
        windIntensity
      };
    }

    function updateWeather(dt, elapsed, camPos) {
      // 1) 原有积雪/雪花系统平滑更新
      updateSnow(dt, elapsed, camPos);

      // 2) 平滑过渡雨量、暴风雨强度、落花强度
      const stepTo = (cur, tgt, rate) => {
        if (Math.abs(tgt - cur) < 0.001) return tgt;
        return cur + Math.sign(tgt - cur) * Math.min(Math.abs(tgt - cur), rate * dt);
      };
      const prevRain = rainFactor;
      rainFactor   = stepTo(rainFactor,   rainTarget,   0.95);
      stormFactor  = stepTo(stormFactor,  stormTarget,  0.85);
      sakuraFactor = stepTo(sakuraFactor, sakuraTarget, 0.90);

      if (Math.abs(rainFactor - prevRain) > 0.002) {
        applyWetSurfaces(rainFactor);
      }
      skyUniforms.uStormFactor.value = Math.max(stormFactor, rainFactor * 0.55);

      // 联动全校树木风力（晴天 1.0 -> 细雨/落花 1.7 -> 暴风雨 4.3 剧烈狂舞！）
      if (foliageCtrl && foliageCtrl.setWeatherWind) {
        const treeWind = 1.0 + rainFactor * 0.8 + stormFactor * 2.55 + sakuraFactor * 0.72;
        foliageCtrl.setWeatherWind(treeWind);
      }

      // 3) 3D 倾斜雨丝更新
      if (rainFactor > 0.01) {
        rainLines.visible = true;
        rainMat.opacity = rainFactor * (0.48 + stormFactor * 0.28);
        const fallSpeed = 24 + stormFactor * 18;
        const windVX = -5.5 - stormFactor * 13.5 + Math.sin(elapsed * 2.3) * stormFactor * 4.0;
        const windVZ =  3.2 + stormFactor * 7.8;
        const streakLen = 0.045 + stormFactor * 0.032; // 雨丝长度系数
        const half = rainSpread * 0.5;
        const minY = Math.max(0.2, camPos.y - rainHeight * 0.45);
        const activeCount = Math.floor(rainCount * (0.45 + 0.55 * rainFactor));

        for (let i = 0; i < rainCount; i++) {
          if (i >= activeCount) {
            rainLinePos[i * 6 + 1] = -999;
            rainLinePos[i * 6 + 4] = -999;
            continue;
          }
          const sp = rainSeed[i];
          let x = rainBasePos[i * 3] + windVX * sp * dt;
          let y = rainBasePos[i * 3 + 1] - fallSpeed * sp * dt;
          let z = rainBasePos[i * 3 + 2] + windVZ * sp * dt;
          if (y < minY) y += rainHeight;
          else if (y > minY + rainHeight) y -= rainHeight;
          const dx = x - camPos.x; if (dx > half) x -= rainSpread; else if (dx < -half) x += rainSpread;
          const dz = z - camPos.z; if (dz > half) z -= rainSpread; else if (dz < -half) z += rainSpread;
          rainBasePos[i * 3] = x; rainBasePos[i * 3 + 1] = y; rainBasePos[i * 3 + 2] = z;

          rainLinePos[i * 6] = x;
          rainLinePos[i * 6 + 1] = y;
          rainLinePos[i * 6 + 2] = z;
          rainLinePos[i * 6 + 3] = x - windVX * streakLen * sp;
          rainLinePos[i * 6 + 4] = y + fallSpeed * streakLen * sp;
          rainLinePos[i * 6 + 5] = z - windVZ * streakLen * sp;
        }
        rainGeo.attributes.position.needsUpdate = true;
      } else {
        rainLines.visible = false;
      }

      // 4) 暴风雨真实闪电 + 二次余闪
      if (stormFactor > 0.35) {
        lightningTimer -= dt;
        if (lightningTimer <= 0) {
          spawnLightningBolt(camPos);
          lightningTimer = 3.8 + Math.random() * 5.2;
        }
        if (lightningFlash > 0) {
          lightningFlash = Math.max(0, lightningFlash - dt * 4.4);
          if (lightningFlash < 0.25 && lightningSecondary > 0) {
            lightningSecondary = 0;
            lightningFlash = 0.82; // 真实闪电常见的二次复闪！
          }
          boltMat.opacity = Math.min(1, lightningFlash * 1.35);
          boltLines.visible = lightningFlash > 0.08;
        } else {
          boltLines.visible = false;
        }
      } else {
        lightningFlash = Math.max(0, lightningFlash - dt * 6.0);
        boltLines.visible = false;
      }
      skyUniforms.uLightningFlash.value = lightningFlash;

      // 5) 浪漫樱花/落花微风粒子更新
      if (sakuraFactor > 0.01) {
        sakuraPts.visible = true;
        sakuraMat.opacity = sakuraFactor * 0.90;
        const half = sakuraSpread * 0.5;
        const minY = Math.max(0.25, camPos.y - sakuraHeight * 0.45);
        for (let i = 0; i < sakuraCount; i++) {
          const ph = sakuraSeed[i * 2], sp = sakuraSeed[i * 2 + 1];
          let x = sakuraPos[i * 3] + (-2.8 + Math.sin(elapsed * 1.45 + ph) * 1.65) * sp * dt;
          let y = sakuraPos[i * 3 + 1] - (1.25 + 0.45 * Math.cos(elapsed * 1.9 + ph)) * sp * dt;
          let z = sakuraPos[i * 3 + 2] + (1.6 + Math.cos(elapsed * 1.15 + ph * 1.3) * 1.35) * sp * dt;
          if (y < minY) y += sakuraHeight;
          else if (y > minY + sakuraHeight) y -= sakuraHeight;
          const dx = x - camPos.x; if (dx > half) x -= sakuraSpread; else if (dx < -half) x += sakuraSpread;
          const dz = z - camPos.z; if (dz > half) z -= sakuraSpread; else if (dz < -half) z += sakuraSpread;
          sakuraPos[i * 3] = x; sakuraPos[i * 3 + 1] = y; sakuraPos[i * 3 + 2] = z;
        }
        sakuraGeo.attributes.position.needsUpdate = true;
      } else {
        sakuraPts.visible = false;
      }
    }

    // ---------------------------------------------------------------------
    // 11. STREET LAMPS, 10 CHECK-IN BEACONS, 30 SCULPTED NPCs & VEHICLES
    // ---------------------------------------------------------------------
    // Moved center axis lamp off the red arch banner to a clean symmetric pair!
    const lampCoords = [
      [0.320, 0.145], [0.386, 0.145], [0.334, 0.258], [0.372, 0.258], [0.454, 0.74], [0.478, 0.74], [0.466, 0.825],
      [0.24, 0.296], [0.32, 0.296], [0.42, 0.296], [0.45, 0.45], [0.47, 0.54], [0.56, 0.665],
      [0.68, 0.665], [0.58, 0.752], [0.74, 0.752], [0.635, 0.43], [0.715, 0.50]
    ];
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff8dc, emissive: 0xffd166, emissiveIntensity: 0.12 });
    lampCoords.forEach(([u, v], idx) => {
      const lx = uvToX(u), lz = uvToZ(v);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 6.4, 6), metalFrameMat); pole.position.set(lx, 3.2, lz);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 0.12), metalFrameMat); cross.position.set(lx, 6.25, lz);
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), bulbMat); b1.position.set(lx - 0.95, 6.45, lz);
      const b2 = b1.clone(); b2.position.x = lx + 0.95; scene.add(pole, cross, b1, b2);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd97d, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }));
      sp.position.set(lx, 6.45, lz); sp.scale.set(9.5, 9.5, 1); scene.add(sp); lampGlowSprites.push(sp);
      if (idx < 6) { const pt = new THREE.PointLight(0xffcf75, 0, 52, 1.5); pt.position.set(lx, 6.1, lz); scene.add(pt); nightLampLights.push(pt); }
    });

    const checkInDefs = [
      { id: 'north_gate', name: '镇平一高北门', u: 0.353, v: 0.175 },
      { id: 'red_arch', name: '红门拱廊广场', u: 0.353, v: 0.258 },
      { id: 'auditorium', name: '钟楼与报告厅', u: 0.405, v: 0.448 },
      { id: 'lake', name: '新月湖白桥', u: 0.280, v: 0.455 },
      { id: 'library', name: '圆形阅览报告厅', u: 0.398, v: 0.552 },
      { id: 'teaching_west', name: '西部教学楼庭院', u: 0.148, v: 0.495 },
      { id: 'taiji', name: '中心太极花园', u: 0.475, v: 0.595 },
      { id: 'science', name: '实验楼天井', u: 0.505, v: 0.562 },
      { id: 'track', name: '400m 田径场', u: 0.692, v: 0.326 },
      { id: 'dorms', name: '东南学生公寓区', u: 0.622, v: 0.754 }
    ];
    const beaconGroup = new THREE.Group();
    checkInDefs.forEach((def, idx) => {
      const bx = uvToX(def.u), bz = uvToZ(def.v);
      const bg = new THREE.Group(); bg.position.set(bx, 0.24, bz);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(2.0, 2.55, 28), ringMat); ring.rotation.x = -Math.PI / 2;
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 4.4, 20, 1, true), beamMat); beam.position.y = 2.2;
      const crystalMat = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 0.65, metalness: 0.6, roughness: 0.2 });
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), crystalMat); crystal.position.y = 2.4;
      bg.add(ring, beam, crystal); beaconGroup.add(bg);
      checkInBeacons.push({ id: def.id, name: def.name, u: def.u, v: def.v, x: bx, z: bz, checked: false, group: bg, ringMat, beamMat, crystalMat, crystal, phase: idx * 0.7 });
    });
    scene.add(beaconGroup);
    updatables.push((_, elapsed) => {
      if (!beaconGroup.visible) return;
      for (const b of checkInBeacons) {
        b.crystal.rotation.y = elapsed * 1.8 + b.phase;
        b.crystal.position.y = 2.35 + Math.sin(elapsed * 2.6 + b.phase) * 0.3;
        const pulse = 1.0 + Math.sin(elapsed * 3.0 + b.phase) * 0.08;
        b.group.scale.set(pulse, 1, pulse);
      }
    });

    // 14 High-Craft Real VRM Student NPCs (sharing GPU buffers across 3 official VRoid models for silky 60 FPS!)
    const npcRoutes = [
      // Stay cleanly clear of the right-side guardhouse & scissor gate!
      [[0.344, 0.220], [0.364, 0.220], [0.364, 0.268], [0.344, 0.268]],
      [[0.312, 0.145], [0.392, 0.145]],
      [[0.22, 0.295], [0.46, 0.295]],
      [[0.185, 0.38], [0.185, 0.72]],
      [[0.115, 0.495], [0.175, 0.495]],
      [[0.466, 0.58], [0.466, 0.84]],
      [[0.61, 0.752], [0.78, 0.752]],
      [[0.738, 0.21], [0.79, 0.24], [0.79, 0.41], [0.738, 0.44], [0.686, 0.41], [0.686, 0.24]]
    ];
    const npcs = [];
    for (let i = 0; i < 14; i++) {
      const rIdx = i % npcRoutes.length;
      const route = npcRoutes[rIdx].map(([u, v]) => new THREE.Vector3(uvToX(u), 0, uvToZ(v)));
      const isTrackRunner = (rIdx === 7);
      // 3 种真实 VRM 造型在每条路线上均匀交替（0=少年, 1=短发少女A, 2=双马尾少女B），避免同屏撞脸
      const modelSlot = i % 3;
      const isGirlNpc = (modelSlot !== 0);
      const m = window.ZPYG_CHAR.createStudentCharacter({
        isGirl: isGirlNpc,
        isHero: false,
        variant: modelSlot === 1 ? 0 : 1,
        castShadow: true
      });
      const hScale = 0.96 + ((i * 17) % 9) * 0.01;
      m.scale.set(hScale, hScale, hScale);
      // Evenly stagger starting positions along each route (prime-offset frac guarantees ZERO overlapping NPC pairs!)
      const startIdx = i % route.length;
      const nextIdx = (startIdx + 1) % route.length;
      const frac = ((i * 0.37) % 1.0) * 0.84 + 0.08;
      m.position.lerpVectors(route[startIdx], route[nextIdx], frac);
      const initYaw = Math.atan2(route[nextIdx].x - route[startIdx].x, route[nextIdx].z - route[startIdx].z);
      m.rotation.y = initYaw;
      scene.add(m);
      npcs.push({
        mesh: m, route, idx: nextIdx,
        targetSpeed: isTrackRunner ? (5.2 + rng() * 1.6) : (1.75 + rng() * 0.85),
        curSpeed: 0,
        curYaw: initYaw,
        pauseTimer: 0,
        isRunning: isTrackRunner,
        phase: rng() * Math.PI * 2
      });
    }

    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
    const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
    const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const carColors = [0xf8fafc, 0x1e293b, 0x94a3b8, 0xb91c1c, 0x1d4ed8, 0x475569];
    const cars = [];
    for (let i = 0; i < 6; i++) {
      const cg = new THREE.Group();
      const cMat = new THREE.MeshStandardMaterial({ color: carColors[i], roughness: 0.2, metalness: 0.72, envMapIntensity: 1.4 });
      const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.72, 4.5), cMat); chassis.position.y = 0.68; chassis.castShadow = true;
      const cab = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.64, 2.35), darkGlassMat); cab.position.set(0, 1.30, -0.2);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.1, 1.9), cMat); roof.position.set(0, 1.64, -0.22);
      cg.add(chassis, cab, roof);
      [[-0.98, 1.35], [0.98, 1.35], [-0.98, -1.35], [0.98, -1.35]].forEach(([wx, wz]) => {
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12), wheelMat); wh.rotation.z = Math.PI / 2; wh.position.set(wx, 0.36, wz); cg.add(wh);
      });
      [-0.7, 0.7].forEach((lx) => {
        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), headLightMat); hl.position.set(lx, 0.72, 2.26);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.16, 0.08), tailLightMat); tl.position.set(lx, 0.76, -2.26); cg.add(hl, tl);
      });
      const isNorthAve = (i < 4), dir = (i % 2 === 0) ? 1 : -1;
      if (isNorthAve) { cg.position.set(uvToX(rng()), 0, uvToZ(dir > 0 ? 0.084 : 0.052)); cg.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
      else { cg.position.set(uvToX(dir > 0 ? 0.018 : -0.008), 0, uvToZ(rng())); cg.rotation.y = dir > 0 ? 0 : Math.PI; }
      scene.add(cg); cars.push({ mesh: cg, isNorthAve, dir, speed: 18 + rng() * 10 });
    }

    updatables.push((dt, elapsed) => {
      for (const n of npcs) {
        if (n.pauseTimer > 0) {
          n.pauseTimer -= dt;
          n.curSpeed += (0 - n.curSpeed) * (1 - Math.exp(-5.0 * dt));
          window.ZPYG_CHAR.animateStudent(n.mesh, dt, {
            phase: n.phase, horizSpeed: n.curSpeed, isRunning: false,
            onGround: true, velY: 0, turnRate: 0, elapsed
          });
          continue;
        }
        const tgt = n.route[n.idx], dx = tgt.x - n.mesh.position.x, dz = tgt.z - n.mesh.position.z, dist = Math.hypot(dx, dz);
        if (dist < 2.6) {
          n.idx = (n.idx + 1) % n.route.length;
          if (!n.isRunning && rng() < 0.22) n.pauseTimer = 2.0 + rng() * 2.2;
        }
        n.curSpeed += (n.targetSpeed - n.curSpeed) * (1 - Math.exp(-4.5 * dt));
        let turnRate = 0;
        if (dist > 0.05) {
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - n.curYaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const rotStep = diff * (1 - Math.exp(-6.2 * dt));
          n.curYaw += rotStep;
          turnRate = rotStep / Math.max(0.001, dt);
          n.mesh.rotation.y = n.curYaw;
          n.mesh.position.x += Math.sin(n.curYaw) * n.curSpeed * dt;
          n.mesh.position.z += Math.cos(n.curYaw) * n.curSpeed * dt;
        }
        const stride = n.isRunning ? 2.35 : 1.55;
        n.phase += (n.curSpeed / stride) * Math.PI * 2 * dt;
        // Subtle friendly gaze when player walks close to a strolling NPC (< 5.0m)
        let lookAtYaw = null;
        if (!n.isRunning) {
          const pdx = playerPosRef.x - n.mesh.position.x, pdz = playerPosRef.z - n.mesh.position.z;
          if (pdx * pdx + pdz * pdz < 25.0) {
            let rel = Math.atan2(pdx, pdz) - n.curYaw;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;
            if (Math.abs(rel) < 1.35) lookAtYaw = rel * 0.65;
          }
        }
        window.ZPYG_CHAR.animateStudent(n.mesh, dt, {
          phase: n.phase, horizSpeed: n.curSpeed, isRunning: n.isRunning,
          onGround: true, velY: 0, turnRate, elapsed, lookAtYaw
        });
      }
      for (const c of cars) {
        if (c.isNorthAve) { c.mesh.position.x += c.dir * c.speed * dt; if (c.mesh.position.x > WORLD_W * 0.78) c.mesh.position.x = -WORLD_W * 0.78; if (c.mesh.position.x < -WORLD_W * 0.78) c.mesh.position.x = WORLD_W * 0.78; }
        else { c.mesh.position.z += c.dir * c.speed * dt; if (c.mesh.position.z > WORLD_H * 0.78) c.mesh.position.z = -WORLD_H * 0.78; if (c.mesh.position.z < -WORLD_H * 0.78) c.mesh.position.z = WORLD_H * 0.78; }
      }
    });

    function updateClockHands(hourFloat) {
      const hAng = -((hourFloat % 12) / 12) * Math.PI * 2;
      const mAng = -((hourFloat % 1)) * Math.PI * 2;
      for (const s of clockHandSets) {
        s.hourPivot.rotation.z = hAng;
        s.minPivot.rotation.z = mAng;
      }
    }

    function setAmbientVisualMode(isNight) {
      particleNightMode = isNight;
      birdGroup.visible = !isNight;
      jadeLanternMats.forEach((m) => { m.emissiveIntensity = isNight ? 1.55 : 0.24; });
      if (isNight) {
        ambientParticleMat.color.setHex(0xfde047); ambientParticleMat.size = 1.1; ambientParticleMat.opacity = 0.85;
        fountainDropMat.color.setHex(0x99f6e4); fountainDropMat.size = 0.32; fountainDropMat.opacity = 0.88; fountainDropMat.blending = THREE.AdditiveBlending;
      } else {
        ambientParticleMat.color.setHex(0xfff8dc); ambientParticleMat.size = 0.55; ambientParticleMat.opacity = 0.35;
        fountainDropMat.color.setHex(0xf0f9ff); fountainDropMat.size = 0.26; fountainDropMat.opacity = 0.68; fountainDropMat.blending = THREE.NormalBlending;
      }
      ambientParticleMat.needsUpdate = true;
      fountainDropMat.needsUpdate = true;
    }

    function setCorridorLightIntensity(lampF) {
      corridorLightMats.forEach((m) => { m.emissiveIntensity = 0.06 + lampF * 1.95; });
      clockDialMats.forEach((m) => { m.emissiveIntensity = 0.16 + lampF * 1.15; });
    }

    function setPlayerPos(x, z) {
      playerPosRef.x = x; playerPosRef.z = z;
      // 动态开启主角所在或临近室内的暖光点光源（离远自动归 0，兼顾电影光影与 60FPS！）
      for (let i = 0; i < indoorPointLights.length; i++) {
        const item = indoorPointLights[i];
        const d = Math.hypot(x - item.x, z - item.z);
        item.light.intensity = (d < item.radius) ? item.maxInt * (1.0 - (d / item.radius) * 0.35) : 0.0;
      }
    }

    function syncBuildingShaders(nightF, skyCol, sunDir) {
      interiorParallaxUniforms.uNightFactor.value = nightF || 0;
      if (skyCol) interiorParallaxUniforms.uSkyColor.value.copy(skyCol);
      if (sunDir) interiorParallaxUniforms.uSunDir.value.copy(sunDir);
    }

    return {
      WORLD_W, WORLD_H, uvToX, uvToZ,
      colliders, landmarks, labelElements, groundPatches,
      windowEmissiveMats, lampGlowSprites, stadiumSpotLights, nightLampLights,
      bulbMat, skyUniforms, waterUniforms, waterUniformsList, cloudMat, updatables,
      checkInBeacons, beaconGroup, setAmbientVisualMode, updateClockHands,
      setCorridorLightIntensity, setPlayerPos, syncBuildingShaders, getWaterInfo,
      setSnowEnabled, updateSnow, getSnowFactor: () => snowFactor,
      setWeatherMode, updateWeather, getWeatherState, foliageCtrl,
      getSurfaceHeight: (x, z, curY) => {
        let best = getOutdoorGroundHeight(x, z);
        for (let i = 0; i < indoorPhysicsList.length; i++) {
          const h = indoorPhysicsList[i].getSurfaceHeight(x, z, curY);
          if (h > best) best = h;
        }
        return best;
      },
      resolveCustomCollisions: (x, z, curY, r) => {
        let cx = x, cz = z, anyHit = false;
        for (let i = 0; i < indoorPhysicsList.length; i++) {
          const res = indoorPhysicsList[i].resolveLocalCollisions(cx, cz, curY, r);
          if (res.hit) { cx = res.x; cz = res.z; anyHit = true; }
        }
        return { x: cx, z: cz, hit: anyHit };
      },
      clampIndoorCamera: (px, pz, py, cx, cz, cy) => {
        for (let i = 0; i < indoorPhysicsList.length; i++) {
          const cl = indoorPhysicsList[i].clampIndoorCamera(px, pz, py, cx, cz, cy);
          if (cl) return cl;
        }
        return null;
      },
      getSatOverlay: () => satOverlayMesh
    };
  }

  window.ZPYG_BUILD = { buildCampusWorld, createSkyEnvMap, WORLD_W, WORLD_H, uvToX, uvToZ };
})();
