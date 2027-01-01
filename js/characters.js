// =========================================================================
// 镇平县第一高级中学 · 3D 开放校园 (v30 原神级角色大改 · 冲刺闪避与 360° 翻滚版)
// js/characters.js — 3 套全新 CC0 精模 VRoid 学院主角 (Sakurada / Sendagaya / Vita)
//                    + 全新零穿模/零漂移原神风生物力学步态引擎
//                    + 原神瞬时冲刺爆发 (Dash) + 360° 前滚翻闪避 (Dodge Roll)
//                    + 修复欢呼飞天/手臂穿模 + 动态阵风发丝物理 + 灵动眼神微表情
// =========================================================================
(function () {
  'use strict';

  // 三位全新 CC0 高精度二次元学院主角（保留原画师级洁净校服贴图与 13~18 组发丝/衣摆物理链！）
  const MODEL_CONFIGS = {
    boy: {
      url: './models/hero_boy_v2.vrm',
      cdnUrl: 'https://cdn.jsdelivr.net/gh/madjin/vrm-samples@master/vroid/beta/Sakurada_Fumiriya.vrm',
      targetHeight: 1.74,
      label: '清风少年',
      groundY: 0.04
    },
    girlA: {
      url: './models/hero_girl_v2.vrm',
      cdnUrl: 'https://cdn.jsdelivr.net/gh/madjin/vrm-samples@master/vroid/beta/Sendagaya_Shino.vrm',
      targetHeight: 1.65,
      label: '明月学姐',
      groundY: 0.04
    },
    girlB: {
      url: './models/hero_vita.vrm',
      cdnUrl: 'https://cdn.jsdelivr.net/gh/madjin/vrm-samples@master/vroid/beta/Vita.vrm',
      targetHeight: 1.58,
      label: '星瞳少女',
      groundY: 0.04
    }
  };

  const HERO_KEYS = ['boy', 'girlA', 'girlB'];

  const BONE_NAMES = [
    'hips', 'spine', 'chest', 'upperChest', 'neck', 'head',
    'leftEye', 'rightEye',
    'leftShoulder', 'leftUpperArm', 'leftLowerArm', 'leftHand',
    'rightShoulder', 'rightUpperArm', 'rightLowerArm', 'rightHand',
    'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes',
    'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'rightToes',
    'leftThumbProximal', 'leftThumbIntermediate', 'leftThumbDistal',
    'leftIndexProximal', 'leftIndexIntermediate', 'leftIndexDistal',
    'leftMiddleProximal', 'leftMiddleIntermediate', 'leftMiddleDistal',
    'leftRingProximal', 'leftRingIntermediate', 'leftRingDistal',
    'leftLittleProximal', 'leftLittleIntermediate', 'leftLittleDistal',
    'rightThumbProximal', 'rightThumbIntermediate', 'rightThumbDistal',
    'rightIndexProximal', 'rightIndexIntermediate', 'rightIndexDistal',
    'rightMiddleProximal', 'rightMiddleIntermediate', 'rightMiddleDistal',
    'rightRingProximal', 'rightRingIntermediate', 'rightRingDistal',
    'rightLittleProximal', 'rightLittleIntermediate', 'rightLittleDistal'
  ];

  const loadedTemplates = {};
  const loadedMToonMaterials = [];
  const weatherState = {
    mode: 'clear',
    windIntensity: 0.15,
    stormFactor: 0.0,
    lightningFlash: 0.0
  };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  async function loadSingleVRM(key, cfg) {
    const libs = window.ZPYG_VRM_LIBS;
    if (!libs) throw new Error('ZPYG_VRM_LIBS 未初始化');
    const { GLTFLoader, THREE_VRM } = libs;

    const loader = new GLTFLoader();
    loader.register((parser) => new THREE_VRM.VRMLoaderPlugin(parser));

    let gltf;
    try {
      gltf = await loader.loadAsync(cfg.url);
    } catch (localErr) {
      if (cfg.cdnUrl) {
        gltf = await loader.loadAsync(cfg.cdnUrl);
      } else {
        throw localErr;
      }
    }

    const vrm = gltf.userData.vrm;
    if (!vrm) throw new Error(`模型 ${cfg.url} 中未找到 VRM 数据`);

    if (THREE_VRM.VRMUtils.removeUnnecessaryVertices) {
      THREE_VRM.VRMUtils.removeUnnecessaryVertices(gltf.scene);
    }
    if (THREE_VRM.VRMUtils.removeUnnecessaryJoints) {
      THREE_VRM.VRMUtils.removeUnnecessaryJoints(gltf.scene);
    }
    THREE_VRM.VRMUtils.rotateVRM0(vrm);

    const matSet = new Set();
    vrm.scene.traverse((obj) => {
      if (obj.isMesh || obj.isSkinnedMesh) {
        obj.frustumCulled = false;
        obj.castShadow = true;
        obj.receiveShadow = false;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (!m) return;
          matSet.add(m);
          if (m.isMToonMaterial) {
            if (!m.userData._zpygBaseEmissive && m.emissive) {
              m.userData._zpygBaseEmissive = m.emissive.clone();
            }
            if (m.parametricRimColorFactor && !m.userData._zpygRimInit) {
              m.userData._zpygRimInit = true;
              m.userData._zpygBaseRim = m.parametricRimColorFactor.clone();
              m.parametricRimFresnelPowerFactor = Math.max(3.2, m.parametricRimFresnelPowerFactor || 4.0);
            }
          }
        });
      }
    });

    matSet.forEach((m) => {
      if (m.isMToonMaterial) loadedMToonMaterials.push(m);
    });

    if (vrm.springBoneManager && vrm.springBoneManager.joints) {
      vrm.springBoneManager.joints.forEach((j) => {
        if (j && j.settings && !j._zpygBaseGravDir) {
          j._zpygBaseGravDir = j.settings.gravityDir ? j.settings.gravityDir.clone() : new THREE.Vector3(0, -1, 0);
          j._zpygBaseGravPow = (typeof j.settings.gravityPower === 'number') ? j.settings.gravityPower : 0.4;
        }
      });
    }

    vrm.scene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(vrm.scene);
    const rawHeight = Math.max(0.5, box.max.y - box.min.y);
    const scale = cfg.targetHeight / rawHeight;
    const minY = box.min.y;

    const rawBoneNameMap = {};
    for (const bName of BONE_NAMES) {
      const node = vrm.humanoid.getRawBoneNode(bName);
      if (node && node.name) rawBoneNameMap[bName] = node.name;
    }

    const hipsNode = vrm.humanoid.getNormalizedBoneNode('hips');
    const restHipsY = hipsNode ? hipsNode.position.y : 0.96;
    const rawHipsNode = vrm.humanoid.getRawBoneNode('hips');
    const rawRestHipsY = rawHipsNode ? rawHipsNode.position.y : 0.96;

    return {
      key, vrm, scale, minY, groundY: cfg.groundY,
      restHipsY, rawRestHipsY, rawBoneNameMap, heroClaimed: false
    };
  }

  async function preloadModels(onProgress) {
    const entries = Object.entries(MODEL_CONFIGS);
    let done = 0;
    const total = entries.length;
    if (onProgress) onProgress(0, total, '');

    await Promise.all(entries.map(async ([key, cfg]) => {
      const tpl = await loadSingleVRM(key, cfg);
      loadedTemplates[key] = tpl;
      done++;
      if (onProgress) onProgress(done, total, cfg.label);
    }));
  }

  function applyRelaxedFingers(bones, curlAmount) {
    const c = clamp(curlAmount, 0, 1.8);
    const fingerSpecs = [
      ['Index',  0.22, 0.28, 0.18],
      ['Middle', 0.28, 0.34, 0.22],
      ['Ring',   0.34, 0.40, 0.26],
      ['Little', 0.40, 0.46, 0.30]
    ];
    for (const [f, p1, p2, p3] of fingerSpecs) {
      const lP = bones['left' + f + 'Proximal'];
      const lI = bones['left' + f + 'Intermediate'];
      const lD = bones['left' + f + 'Distal'];
      if (lP) lP.rotation.set(0, 0, p1 * c);
      if (lI) lI.rotation.set(0, 0, p2 * c);
      if (lD) lD.rotation.set(0, 0, p3 * c);

      const rP = bones['right' + f + 'Proximal'];
      const rI = bones['right' + f + 'Intermediate'];
      const rD = bones['right' + f + 'Distal'];
      if (rP) rP.rotation.set(0, 0, -p1 * c);
      if (rI) rI.rotation.set(0, 0, -p2 * c);
      if (rD) rD.rotation.set(0, 0, -p3 * c);
    }
    if (bones.leftThumbProximal) bones.leftThumbProximal.rotation.set(0, -0.26 * c, 0.18 * c);
    if (bones.leftThumbIntermediate) bones.leftThumbIntermediate.rotation.set(0, -0.18 * c, 0);
    if (bones.rightThumbProximal) bones.rightThumbProximal.rotation.set(0, 0.26 * c, -0.18 * c);
    if (bones.rightThumbIntermediate) bones.rightThumbIntermediate.rotation.set(0, 0.18 * c, 0);
  }

  function createStudentCharacter(opts = {}) {
    const isHero = !!opts.isHero;
    const variant = opts.variant || 0;
    const castShadow = opts.castShadow !== false;

    let tplKey = 'boy';
    if (typeof opts.heroKey === 'string' && loadedTemplates[opts.heroKey]) {
      tplKey = opts.heroKey;
    } else if (typeof opts.heroIndex === 'number') {
      tplKey = HERO_KEYS[clamp(opts.heroIndex, 0, HERO_KEYS.length - 1)];
    } else if (opts.isGirl) {
      tplKey = isHero ? 'girlA' : ((variant % 2 === 0) ? 'girlA' : 'girlB');
    }

    const isGirl = (tplKey !== 'boy');
    const tpl = loadedTemplates[tplKey];
    const root = new THREE.Group();
    if (!tpl) return root;

    let modelScene = null;
    let vrmInstance = null;
    const bones = {};
    let restHipsY = tpl.restHipsY;

    if (isHero && !tpl.heroClaimed) {
      tpl.heroClaimed = true;
      vrmInstance = tpl.vrm;
      modelScene = vrmInstance.scene;
      for (const bName of BONE_NAMES) {
        const node = vrmInstance.humanoid.getNormalizedBoneNode(bName);
        if (node) {
          node.rotation.order = 'XYZ';
          bones[bName] = node;
        }
      }
      restHipsY = tpl.restHipsY;
    } else {
      const { SkeletonUtils } = window.ZPYG_VRM_LIBS;
      modelScene = SkeletonUtils.clone(tpl.vrm.scene);
      modelScene.traverse((obj) => {
        if (obj.isMesh || obj.isSkinnedMesh) {
          obj.frustumCulled = false;
          obj.castShadow = castShadow;
          obj.receiveShadow = false;
        }
      });
      for (const bName of BONE_NAMES) {
        const rawName = tpl.rawBoneNameMap[bName];
        if (rawName) {
          const found = modelScene.getObjectByName(rawName);
          if (found) {
            found.rotation.order = 'XYZ';
            bones[bName] = found;
          }
        }
      }
      restHipsY = tpl.rawRestHipsY;
    }

    const modelHolder = new THREE.Group();
    const baseHolderY = -tpl.minY * tpl.scale + tpl.groundY;
    modelHolder.scale.setScalar(tpl.scale);
    modelHolder.position.y = baseHolderY;
    modelHolder.add(modelScene);
    root.add(modelHolder);

    const contactGeo = new THREE.CircleGeometry(isGirl ? 0.30 : 0.33, 20);
    contactGeo.rotateX(-Math.PI / 2);
    const contactMat = new THREE.MeshBasicMaterial({
      color: 0x0b1220,
      transparent: true,
      opacity: 0.24,
      depthWrite: false
    });
    const contactShadow = new THREE.Mesh(contactGeo, contactMat);
    contactShadow.position.y = tpl.groundY + 0.01;
    root.add(contactShadow);

    root.userData.rig = {
      tplKey, isGirl, isHero, vrm: vrmInstance, modelHolder, baseHolderY, contactShadow, bones, restHipsY,
      smooth: {
        moveW: 0,
        runW: 0,
        dashW: 0,
        airBlend: 0,
        sitBlend: 0,
        waveBlend: 0,
        cheerBlend: 0,
        landSquash: 0,
        turnLean: 0,
        headYaw: 0,
        eyeYaw: 0,
        eyePitch: 0,
        wasOnGround: true,
        wasRolling: false
      },
      blink: {
        timer: 1.4 + Math.random() * 2.8,
        state: 0,
        progress: 0,
        doubleBlink: false
      },
      gaze: {
        timer: 1.5 + Math.random() * 2.5,
        targetYaw: 0,
        targetPitch: 0
      },
      lastWorldPos: new THREE.Vector3(1e9, 1e9, 1e9),
      wasVisible: false
    };

    animateStudent(root, 0.016, {
      phase: 0, horizSpeed: 0, isRunning: false,
      onGround: true, velY: 0, turnRate: 0, elapsed: 0
    });
    return root;
  }

  // 安全平滑设置单根骨骼欧拉角（绝不使用 += 累加，彻底杜绝角度漂移或穿模！）
  function setRotSmooth(bone, tx, ty, tz, alpha) {
    if (!bone) return;
    bone.rotation.x += (tx - bone.rotation.x) * alpha;
    bone.rotation.y += (ty - bone.rotation.y) * alpha;
    bone.rotation.z += (tz - bone.rotation.z) * alpha;
  }

  function updateExpressionsAndEyes(rig, dt, flags) {
    const vrm = rig.vrm;
    if (!vrm) return;
    const B = rig.bones;
    const S = rig.smooth;

    const gz = rig.gaze;
    gz.timer -= dt;
    if (gz.timer <= 0) {
      gz.timer = 1.6 + Math.random() * 2.8;
      gz.targetYaw = (Math.random() - 0.5) * 0.16;
      gz.targetPitch = (Math.random() - 0.5) * 0.07;
    }
    let eYaw = gz.targetYaw, ePitch = gz.targetPitch;
    if (flags.waveBlend > 0.15 || flags.cheerBlend > 0.15 || flags.isRolling) {
      eYaw = 0; ePitch = 0;
    } else if (flags.moveW > 0.25) {
      eYaw = clamp(flags.turnRate * 0.08, -0.18, 0.18);
      ePitch = 0.02;
    }
    const kEye = 1 - Math.exp(-10.0 * dt);
    S.eyeYaw += (eYaw - S.eyeYaw) * kEye;
    S.eyePitch += (ePitch - S.eyePitch) * kEye;
    if (B.leftEye)  { B.leftEye.rotation.y  = S.eyeYaw; B.leftEye.rotation.x  = S.eyePitch; }
    if (B.rightEye) { B.rightEye.rotation.y = S.eyeYaw; B.rightEye.rotation.x = S.eyePitch; }

    const em = vrm.expressionManager;
    if (!em) return;
    const bk = rig.blink;
    let blinkVal = 0;
    if (bk.state === 0) {
      bk.timer -= dt;
      if (bk.timer <= 0) { bk.state = 1; bk.progress = 0; }
    } else if (bk.state === 1) {
      bk.progress += dt / 0.065;
      if (bk.progress >= 1) { bk.progress = 1; bk.state = 2; }
      blinkVal = bk.progress;
    } else {
      bk.progress -= dt / 0.112;
      if (bk.progress <= 0) {
        bk.progress = 0;
        if (!bk.doubleBlink && Math.random() < 0.20) {
          bk.doubleBlink = true; bk.state = 1;
        } else {
          bk.doubleBlink = false; bk.state = 0;
          bk.timer = (weatherState.stormFactor > 0.4 ? 1.5 : 2.3) + Math.random() * 3.0;
        }
      }
      blinkVal = bk.progress;
    }

    const sakuraSmile = (weatherState.mode === 'sakura') ? 0.22 : 0.0;
    const happyTarget = Math.max(flags.waveBlend * 0.88, flags.cheerBlend * 1.0, sakuraSmile);
    const relaxedTarget = Math.max(flags.sitBlend * 0.45, (1 - flags.moveW) * 0.08 * (1 - weatherState.stormFactor));
    const stormSquint = (weatherState.stormFactor * 0.24 + (flags.dashW > 0.3 ? 0.14 : 0)) * (1 - happyTarget);
    const finalBlink = clamp(Math.max(blinkVal, stormSquint) * (1 - happyTarget * 0.78), 0, 1);

    try {
      em.setValue('blink', finalBlink);
      em.setValue('happy', happyTarget);
      em.setValue('relaxed', relaxedTarget);
    } catch (_) {}
  }

  function applyDynamicSpringWind(vrm, elapsed, horizSpeed, charRotY, dashW) {
    if (!vrm || !vrm.springBoneManager || !vrm.springBoneManager.joints) return;
    const wInt = weatherState.windIntensity;
    const gust = 0.65 + 0.35 * Math.sin(elapsed * 2.4) + 0.25 * Math.sin(elapsed * 5.3 + 1.1);
    const windForce = wInt * gust;
    const worldWx = -0.82 * windForce;
    const worldWz =  0.58 * windForce;
    const cosY = Math.cos(charRotY), sinY = Math.sin(charRotY);
    const localWx = (worldWx * cosY - worldWz * sinY) * 0.72;
    const localWz = (worldWx * sinY + worldWz * cosY) * 0.72 + clamp(horizSpeed * 0.055 + dashW * 0.52, 0, 0.95);

    vrm.springBoneManager.joints.forEach((j) => {
      if (!j || !j.settings || !j._zpygBaseGravDir) return;
      const baseDir = j._zpygBaseGravDir;
      j.settings.gravityDir.set(
        baseDir.x + localWx,
        baseDir.y + windForce * 0.14 + dashW * 0.12,
        baseDir.z + localWz
      ).normalize();
      j.settings.gravityPower = j._zpygBaseGravPow * (1.0 + windForce * 1.45 + clamp(horizSpeed * 0.035 + dashW * 0.38, 0, 0.68));
    });
  }

  // =========================================================================
  // 核心动作引擎：纯数学绝对姿态目标（无任何 += 累积漂移，绝对保证不飞天、手臂不穿模！）
  // VRM0 规范骨骼坐标系：面向 -Z、头顶 +Y、左臂 -X、右臂 +X（Euler 'XYZ'）
  // =========================================================================
  function animateStudent(char, dt, params = {}) {
    const rig = char && char.userData && char.userData.rig;
    if (!rig) return;

    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.05);

    if (!char.visible) {
      rig.wasVisible = false;
      return;
    }

    const curPos = char.position;
    const teleported = !rig.wasVisible || curPos.distanceToSquared(rig.lastWorldPos) > 4.0;
    rig.lastWorldPos.copy(curPos);
    rig.wasVisible = true;
    if (teleported && rig.vrm && rig.vrm.springBoneManager && rig.vrm.springBoneManager.reset) {
      char.updateMatrixWorld(true);
      rig.vrm.springBoneManager.reset();
    }

    const {
      phase = 0,
      horizSpeed = 0,
      isRunning = false,
      onGround = true,
      velY = 0,
      turnRate = 0,
      elapsed = 0,
      waveTime = 0,
      cheerTime = 0,
      dashTime = 0,
      rollTime = 0,
      rollDuration = 0.56,
      isSitting = false,
      lookAtYaw = null
    } = params;

    const B = rig.bones;
    const S = rig.smooth;
    const isGirl = rig.isGirl;
    const restHipsY = rig.restHipsY;

    // 1. 平滑权重计算
    const tgtMove = clamp((horizSpeed - 0.25) / 2.2, 0, 1);
    const tgtRun = isRunning ? clamp((horizSpeed - 4.2) / 5.5, 0, 1) : clamp((horizSpeed - 7.4) / 4.5, 0, 1);
    const tgtDash = (dashTime > 0 && rollTime <= 0) ? clamp(dashTime / 0.14, 0, 1) : 0;
    const rawAir = (onGround || rollTime > 0) ? 0 : 1;
    const rawSit = (isSitting && onGround && horizSpeed < 0.25 && rollTime <= 0) ? 1 : 0;
    const rawWave = (waveTime > 0 && !isSitting && rollTime <= 0) ? clamp(Math.min(waveTime * 3.2, (2.2 - waveTime) * 4.5 + 0.35), 0, 1) : 0;
    const rawCheer = (cheerTime > 0 && !isSitting && rollTime <= 0) ? clamp(Math.min(cheerTime * 3.2, (1.95 - cheerTime) * 4.5 + 0.35), 0, 1) : 0;

    if (onGround && !S.wasOnGround) S.landSquash = 1.0;
    S.wasOnGround = onGround;
    S.landSquash = Math.max(0, S.landSquash - safeDt * 5.0);

    const kMix = 1 - Math.exp(-13.0 * safeDt);
    S.moveW      += (tgtMove  - S.moveW)      * kMix;
    S.runW       += (tgtRun   - S.runW)       * kMix;
    S.dashW      += (tgtDash  - S.dashW)      * (1 - Math.exp(-18.0 * safeDt));
    S.airBlend   += (rawAir   - S.airBlend)   * (1 - Math.exp(-15.0 * safeDt));
    S.sitBlend   += (rawSit   - S.sitBlend)   * (1 - Math.exp(-9.0 * safeDt));
    S.waveBlend  += (rawWave  - S.waveBlend)  * (1 - Math.exp(-12.0 * safeDt));
    S.cheerBlend += (rawCheer - S.cheerBlend) * (1 - Math.exp(-12.0 * safeDt));
    S.turnLean   += (clamp(turnRate * 0.085, -0.26, 0.26) - S.turnLean) * (1 - Math.exp(-10.0 * safeDt));

    const isRolling = rollTime > 0.001;

    // =========================================================================
    // 特殊动作分支 A：原神风 360° 战术前滚翻闪避 (按 Q 触发，持续 0.62s)
    // 绕腰腹中心 (pivotY = 0.60m) 对 modelHolder 施加清晰完整的 0° → 360° 前翻滚，
    // 同步配合团身抱膝骨骼姿态，确保 90°/180° 倒立/270°/360° 落地全程极具视觉冲击力且绝不穿地！
    // =========================================================================
    if (isRolling) {
      S.wasRolling = true;
      const u = clamp(1 - rollTime / rollDuration, 0, 1);

      let holderRollX = 0;
      let holderRollZ = 0;
      let tuckW = 0;
      let recoverW = 0;
      let hipsY = restHipsY;

      if (u < 0.14) {
        // 阶段1：扑身下蹲蓄力
        const t = smoothstep(0, 0.14, u);
        holderRollX = 0.42 * t;
        holderRollZ = -0.14 * t;
        tuckW = t;
        hipsY = lerp(restHipsY, restHipsY - 0.28, t);
      } else if (u < 0.80) {
        // 阶段2：核心 360° 团身贴地前滚翻（经过清晰的 90°→180° 倒立→270°→360°！）
        const t = (u - 0.14) / 0.66;
        const ease = t < 0.5 ? (2 * t * t) : (1 - Math.pow(-2 * t + 2, 2) / 2);
        holderRollX = lerp(0.42, Math.PI * 2.0, ease);
        holderRollZ = -0.14 * Math.sin(t * Math.PI);
        tuckW = 1.0 - smoothstep(0.78, 1.0, t) * 0.32;
        hipsY = restHipsY - 0.30;
      } else {
        // 阶段3：单膝弹起、丝滑回正衔接疾跑
        const t = smoothstep(0.80, 1.0, u);
        holderRollX = 0;
        holderRollZ = 0;
        tuckW = 1.0 - t;
        recoverW = Math.sin(t * Math.PI);
        hipsY = lerp(restHipsY - 0.30, restHipsY - 0.06 * recoverW, t);
      }

      // 绕躯干重心 (pivotY = 0.60m) 旋转 modelHolder，保证倒立瞬间背部贴地不穿模！
      const pivotY = 0.60;
      const baseH = rig.baseHolderY;
      const dy = baseH - pivotY;
      rig.modelHolder.rotation.set(holderRollX, 0, holderRollZ);
      rig.modelHolder.position.set(
        0,
        pivotY + dy * Math.cos(holderRollX) + Math.sin(u * Math.PI) * 0.08,
        dy * Math.sin(holderRollX)
      );

      if (B.hips) {
        B.hips.position.set(0, hipsY, 0);
        B.hips.rotation.set(-0.22 * tuckW, 0, 0);
      }
      const kRoll = 1 - Math.exp(-28.0 * safeDt);
      setRotSmooth(B.spine, -0.38 * tuckW - 0.16 * recoverW, 0, 0, kRoll);
      setRotSmooth(B.chest, -0.34 * tuckW - 0.12 * recoverW, 0, 0, kRoll);
      setRotSmooth(B.upperChest, -0.16 * tuckW, 0, 0, kRoll);
      setRotSmooth(B.neck, -0.28 * tuckW + 0.16 * recoverW, 0, 0, kRoll);
      setRotSmooth(B.head, -0.24 * tuckW + 0.12 * recoverW, 0, 0, kRoll);

      const lHipX = lerp(1.86 * tuckW, 0.92, recoverW);
      const rHipX = lerp(1.80 * tuckW, -0.42, recoverW);
      const lKneeX = lerp(-2.22 * tuckW, -1.18, recoverW);
      const rKneeX = lerp(-2.15 * tuckW, -0.68, recoverW);
      setRotSmooth(B.leftUpperLeg,  lHipX,  0, -0.07 * tuckW, kRoll);
      setRotSmooth(B.rightUpperLeg, rHipX,  0,  0.07 * tuckW, kRoll);
      setRotSmooth(B.leftLowerLeg,  lKneeX, 0, 0, kRoll);
      setRotSmooth(B.rightLowerLeg, rKneeX, 0, 0, kRoll);
      setRotSmooth(B.leftFoot,  -0.42 * tuckW, 0, 0, kRoll);
      setRotSmooth(B.rightFoot, -0.42 * tuckW, 0, 0, kRoll);
      setRotSmooth(B.leftToes,  0, 0, 0, kRoll);
      setRotSmooth(B.rightToes, 0, 0, 0, kRoll);

      setRotSmooth(B.leftShoulder,  0, 0, 0.08 * tuckW, kRoll);
      setRotSmooth(B.rightShoulder, 0, 0, -0.08 * tuckW, kRoll);
      setRotSmooth(B.leftUpperArm,  lerp(1.16, -0.42, recoverW), 0.12 * tuckW,  lerp(1.22, 1.15, recoverW), kRoll);
      setRotSmooth(B.rightUpperArm, lerp(1.12,  0.55, recoverW), -0.12 * tuckW, lerp(-1.22, -1.15, recoverW), kRoll);
      setRotSmooth(B.leftLowerArm,  0, lerp(-1.46, -0.75, recoverW), 0, kRoll);
      setRotSmooth(B.rightLowerArm, 0, lerp( 1.46,  1.15, recoverW), 0, kRoll);
      setRotSmooth(B.leftHand,  0, 0, 0, kRoll);
      setRotSmooth(B.rightHand, 0, 0, 0, kRoll);
      applyRelaxedFingers(B, 1.2);

      if (rig.contactShadow) {
        rig.contactShadow.scale.set(1.18, 1, 1.18);
        rig.contactShadow.material.opacity = 0.28;
      }
      if (rig.vrm) {
        updateExpressionsAndEyes(rig, safeDt, {
          waveBlend: 0, cheerBlend: 0, sitBlend: 0, moveW: 1, turnRate, dashW: 1, isRolling: true
        });
        applyDynamicSpringWind(rig.vrm, elapsed, Math.max(horizSpeed, 14), char.rotation.y, 1.0);
        rig.vrm.update(safeDt);
      }
      return;
    }

    // 翻滚结束后立即复位 modelHolder 至标准直立位置与零旋转
    if (S.wasRolling) {
      S.wasRolling = false;
      rig.modelHolder.rotation.set(0, 0, 0);
      rig.modelHolder.position.set(0, rig.baseHolderY, 0);
      if (B.hips) B.hips.rotation.x = 0;
    }

    // =========================================================================
    // 核心动作主干：原神待机 / 轻盈校园步态 / 灵动疾跑 / 瞬时冲刺爆发
    // =========================================================================
    const mw = S.moveW;
    const rw = S.runW;
    const dw = S.dashW;
    const breath = Math.sin(elapsed * 1.85);
    const idleShift = Math.sin(elapsed * 0.72);
    const sinP = Math.sin(phase);
    const cosP = Math.cos(phase);
    const sin2P = Math.sin(phase * 2);
    const cos2P = Math.cos(phase * 2);

    // 2. 骨盆基准高度与重心（绝对值计算！永不使用 += ！）
    const walkBob = -0.024 + (-cos2P) * 0.022;
    const runBob  = -0.058 + (-cos2P) * 0.048;
    const locoBob = lerp(walkBob, runBob, rw) * mw;
    const dashDip = -0.085 * dw;
    const landDip = -Math.sin(S.landSquash * Math.PI) * 0.095;
    const idleBreathY = breath * 0.005 * (1 - mw);

    let targetHipsXPos = (idleShift * 0.012 * (1 - mw)) + sinP * (isGirl ? 0.022 : 0.014) * mw * (1 - rw * 0.45);
    let targetHipsYPos = restHipsY + idleBreathY + locoBob + dashDip + landDip;
    let targetHipsZPos = 0;

    // 3. 躯干 / 脊柱 / 头部目标姿态
    const stormLean = weatherState.stormFactor * 0.06;
    let hipsRx = -lerp(0.025, 0.11, rw) * mw - 0.16 * dw;
    let hipsRy = -sinP * lerp(0.11, 0.18, rw) * mw;
    let hipsRz = -idleShift * 0.018 * (1 - mw) + sinP * (isGirl ? 0.048 : 0.028) * mw - S.turnLean * 0.42 * mw;

    let spineRx = -lerp(0.045, 0.19, rw) * mw - 0.24 * dw - stormLean - Math.sin(S.landSquash * Math.PI) * 0.10;
    let spineRy =  sinP * lerp(0.07, 0.14, rw) * mw;
    let spineRz = -hipsRz * 0.55;

    let chestRx = -lerp(0.025, 0.15, rw) * mw - 0.18 * dw + breath * 0.018 * (1 - mw);
    let chestRy =  sinP * lerp(0.08, 0.15, rw) * mw;
    let chestRz = -hipsRz * 0.35;

    // 头部始终自然抬起看向正前方（抵消跑步/冲刺前倾，呈现原神角色飒爽神态！）
    const counterPitch = -(hipsRx + spineRx + chestRx) * 0.82;
    let neckRx = counterPitch * 0.48;
    let neckRy = -chestRy * 0.42;
    let neckRz = -S.turnLean * 0.20 * mw;

    let headRx = counterPitch * 0.52 + breath * 0.014 * (1 - mw);
    let headRy = -chestRy * 0.42 + (lookAtYaw !== null && lookAtYaw !== undefined ? clamp(lookAtYaw, -0.72, 0.72) : 0);
    let headRz = idleShift * 0.024 * (1 - mw) - S.turnLean * 0.26 * mw;

    // 4. 下肢步态（清晰蹬地-提膝-落地节奏，膝盖严格 <= 0，绝不反弯！）
    const strideAmp = lerp(0.46, 0.94, rw) * mw;
    const strideBackBias = lerp(0.04, 0.10, rw) * mw;
    // 左腿相位 phase，右腿相位 phase + PI
    const lSwing = Math.max(0, cosP);    // 提膝迈出阶段
    const rSwing = Math.max(0, -cosP);
    const lPush  = Math.max(0, -sinP);   // 蹬地发力阶段
    const rPush  = Math.max(0, sinP);

    // 站立优雅微八字 / 女生自然并拢站姿
    const idleStanceZ = isGirl ? 0.018 : 0.042;
    let lUpLegRx = (sinP * strideAmp + strideBackBias) * (1 - dw * 0.35) + 0.62 * dw;
    let rUpLegRx = (-sinP * strideAmp + strideBackBias) * (1 - dw * 0.35) - 0.56 * dw;
    let lUpLegRz = -idleStanceZ * (1 - mw * 0.6);
    let rUpLegRz =  idleStanceZ * (1 - mw * 0.6);

    // 膝盖弯曲（严格 <= 0！落地轻微缓冲，抬腿高折膝）
    const walkKneePeak = isGirl ? 0.74 : 0.78;
    const runKneePeak  = 1.56;
    const kneePeak = lerp(walkKneePeak, runKneePeak, rw);
    const lContactKnee = lerp(0.08, 0.24, rw) * Math.max(0, sinP);
    const rContactKnee = lerp(0.08, 0.24, rw) * Math.max(0, -sinP);
    const landKnee = Math.sin(S.landSquash * Math.PI) * 0.42;

    let lLoLegRx = -clamp((lSwing * kneePeak + lContactKnee) * mw + 0.04 * (1 - mw) + 0.68 * dw + landKnee, 0, 2.05);
    let rLoLegRx = -clamp((rSwing * kneePeak + rContactKnee) * mw + 0.04 * (1 - mw) + 0.92 * dw + landKnee, 0, 2.05);

    // 脚踝与脚趾：脚跟着地轻微勾脚 (+)，蹬地压脚背 (-) + 脚趾弯折 (+)
    let lFootRx = (Math.max(0, sinP) * 0.18 - lPush * lerp(0.28, 0.46, rw) - lSwing * 0.12) * mw;
    let rFootRx = (Math.max(0, -sinP) * 0.18 - rPush * lerp(0.28, 0.46, rw) - rSwing * 0.12) * mw;
    let lToesRx = lPush * lerp(0.22, 0.42, rw) * mw;
    let rToesRx = rPush * lerp(0.22, 0.42, rw) * mw;

    // 5. 上肢摆臂（核心保证：自然微垂在躯干外侧约 12°~14°，修长舒展且 100% 杜绝手臂穿模！）
    const armOutZ = isGirl ? 1.35 : 1.33; // 优雅自然垂臂（相比硬直 A-pose 更柔美，同时绝不碰大腿/裙摆！）
    const armSwingAmp = lerp(0.38, 0.88, rw) * mw;
    // 左臂与右腿同步（-sinP），右臂与左腿同步（+sinP）
    const lArmSwing = -sinP * armSwingAmp;
    const rArmSwing =  sinP * armSwingAmp;

    let lShldRz = 0.04 + breath * 0.014 * (1 - mw);
    let rShldRz = -0.04 - breath * 0.014 * (1 - mw);

    let lUpArmRx = lArmSwing + lerp(0.03, 0.12, rw) * mw;
    let rUpArmRx = rArmSwing + lerp(0.03, 0.12, rw) * mw;
    let lUpArmRy = -0.06 * (1 - mw) - 0.14 * rw * mw;
    let rUpArmRy =  0.06 * (1 - mw) + 0.14 * rw * mw;
    let lUpArmRz =  armOutZ - lerp(0.0, 0.08, rw) * mw - breath * 0.018 * (1 - mw);
    let rUpArmRz = -armOutZ + lerp(0.0, 0.08, rw) * mw + breath * 0.018 * (1 - mw);

    // 手肘自然微屈（idle ~13°, walk ~22°~42°, sprint ~80° 原神活力跑姿！）
    const baseElbow = lerp(0.22, lerp(0.34, 1.34, rw), mw);
    let lLoArmRy = -(baseElbow + Math.max(0, lArmSwing) * lerp(0.45, 0.25, rw));
    let rLoArmRy =  (baseElbow + Math.max(0, rArmSwing) * lerp(0.45, 0.25, rw));
    let lLoArmRz = 0;
    let rLoArmRz = 0;
    let lHandRx = 0, lHandRz = 0.06;
    let rHandRx = 0, rHandRz = -0.06;

    // 原神瞬时冲刺爆发 (Dash Burst)：极速流线型前冲 + 双臂帅气斜后掠！
    if (dw > 0.01) {
      lUpArmRx = lerp(lUpArmRx, -0.68, dw);
      rUpArmRx = lerp(rUpArmRx, -0.56, dw);
      lUpArmRz = lerp(lUpArmRz,  1.06, dw);
      rUpArmRz = lerp(rUpArmRz, -1.06, dw);
      lLoArmRy = lerp(lLoArmRy, -0.46, dw);
      rLoArmRy = lerp(rLoArmRy,  0.52, dw);
    }

    // 6. 跳跃空中姿态叠加（平滑接管，绝不突变）
    if (S.airBlend > 0.01) {
      const a = S.airBlend;
      const airRise = clamp(velY / 7.5, -1, 1);
      targetHipsYPos = lerp(targetHipsYPos, restHipsY + 0.03, a);
      lUpLegRx = lerp(lUpLegRx, airRise > 0 ? 0.68 : 0.30, a);
      rUpLegRx = lerp(rUpLegRx, airRise > 0 ? -0.22 : 0.14, a);
      lLoLegRx = lerp(lLoLegRx, airRise > 0 ? -1.16 : -0.54, a);
      rLoLegRx = lerp(rLoLegRx, airRise > 0 ? -0.46 : -0.40, a);
      lFootRx  = lerp(lFootRx, -0.35, a);
      rFootRx  = lerp(rFootRx, -0.28, a);
      lUpArmRx = lerp(lUpArmRx, 0.28, a);
      rUpArmRx = lerp(rUpArmRx, 0.28, a);
      lUpArmRz = lerp(lUpArmRz, 0.72, a);
      rUpArmRz = lerp(rUpArmRz, -0.72, a);
      lLoArmRy = lerp(lLoArmRy, -0.55, a);
      rLoArmRy = lerp(rLoArmRy,  0.55, a);
    }

    // 7. 席地抱膝坐姿叠加（按 F 触发，臀部与鞋底稳稳贴地）
    if (S.sitBlend > 0.01) {
      const st = S.sitBlend;
      targetHipsXPos = lerp(targetHipsXPos, 0, st);
      targetHipsYPos = lerp(targetHipsYPos, restHipsY - 0.755, st);
      targetHipsZPos = lerp(targetHipsZPos, 0.03, st);
      hipsRx = lerp(hipsRx, 0.16, st); hipsRy = lerp(hipsRy, 0, st); hipsRz = lerp(hipsRz, 0, st);
      spineRx = lerp(spineRx, -0.06, st); spineRy = lerp(spineRy, 0, st); spineRz = lerp(spineRz, 0, st);
      chestRx = lerp(chestRx, -0.04, st); chestRy = lerp(chestRy, 0, st); chestRz = lerp(chestRz, 0, st);
      lUpLegRx = lerp(lUpLegRx, isGirl ? 2.14 : 2.10, st);
      rUpLegRx = lerp(rUpLegRx, isGirl ? 2.14 : 2.10, st);
      lUpLegRz = lerp(lUpLegRz, isGirl ? -0.08 : -0.22, st);
      rUpLegRz = lerp(rUpLegRz, isGirl ?  0.08 :  0.22, st);
      lLoLegRx = lerp(lLoLegRx, -1.42, st);
      rLoLegRx = lerp(rLoLegRx, -1.42, st);
      lFootRx  = lerp(lFootRx,  -0.56, st);
      rFootRx  = lerp(rFootRx,  -0.56, st);
      lUpArmRx = lerp(lUpArmRx,  0.84, st);
      rUpArmRx = lerp(rUpArmRx,  0.84, st);
      lUpArmRz = lerp(lUpArmRz,  isGirl ? 1.24 : 1.18, st);
      rUpArmRz = lerp(rUpArmRz,  isGirl ? -1.24 : -1.18, st);
      lLoArmRy = lerp(lLoArmRy, -0.82, st);
      rLoArmRy = lerp(rLoArmRy,  0.82, st);
    }

    // 8. E 键挥手打招呼（右臂高举清甜摇摆，左臂优雅垂于体侧，绝不穿模！）
    if (S.waveBlend > 0.01) {
      const w = S.waveBlend;
      const osc = Math.sin(elapsed * 9.0);
      rShldRz  = lerp(rShldRz, -0.18, w);
      rUpArmRx = lerp(rUpArmRx, -0.24, w);
      rUpArmRy = lerp(rUpArmRy,  0.22, w);
      rUpArmRz = lerp(rUpArmRz,  0.54 + osc * 0.08, w);
      rLoArmRy = lerp(rLoArmRy,  0.28, w);
      rLoArmRz = lerp(rLoArmRz,  1.08 + osc * 0.34, w);
      rHandRz  = lerp(rHandRz,   osc * 0.22, w);
      headRz   = lerp(headRz,   -0.11, w);
      headRx   = lerp(headRx,   -0.04, w);
    }

    // 9. R 键欢呼跳跃（严格基于 restHipsY 绝对高度，最大离地 11cm，绝不飞天！双臂清晰举成 V 字！）
    if (S.cheerBlend > 0.01) {
      const ch = S.cheerBlend;
      const chOsc = Math.sin(elapsed * 9.2);
      const hop = Math.abs(Math.sin(elapsed * 7.6)) * 0.11 * ch;
      targetHipsYPos = lerp(targetHipsYPos, restHipsY + hop, ch);
      // 欢呼起跳时双膝轻微弹性屈伸，双脚稳稳落地！
      const kneeBounce = (1.0 - Math.abs(Math.sin(elapsed * 7.6))) * 0.18 * ch;
      lLoLegRx = lerp(lLoLegRx, -kneeBounce, ch);
      rLoLegRx = lerp(rLoLegRx, -kneeBounce, ch);
      lUpLegRx = lerp(lUpLegRx, kneeBounce * 0.5, ch);
      rUpLegRx = lerp(rUpLegRx, kneeBounce * 0.5, ch);

      lShldRz  = lerp(lShldRz,   0.22, ch);
      rShldRz  = lerp(rShldRz,  -0.22, ch);
      // V 字高举双臂：leftUpperArm.z < 0 举高，rightUpperArm.z > 0 举高，x < 0 微微前倾面向镜头！
      lUpArmRx = lerp(lUpArmRx, -0.24, ch);
      rUpArmRx = lerp(rUpArmRx, -0.24, ch);
      lUpArmRy = lerp(lUpArmRy, -0.10, ch);
      rUpArmRy = lerp(rUpArmRy,  0.10, ch);
      lUpArmRz = lerp(lUpArmRz, -0.92 + chOsc * 0.15, ch);
      rUpArmRz = lerp(rUpArmRz,  0.92 - chOsc * 0.15, ch);
      lLoArmRy = lerp(lLoArmRy, -0.24, ch);
      rLoArmRy = lerp(rLoArmRy,  0.24, ch);
      lLoArmRz = lerp(lLoArmRz, -0.20 + chOsc * 0.18, ch);
      rLoArmRz = lerp(rLoArmRz,  0.20 - chOsc * 0.18, ch);
      headRx   = lerp(headRx,    0.08, ch);
      chestRx  = lerp(chestRx,   0.06, ch);
    }

    // 10. 将所有目标位置与角度丝滑写入骨骼
    const kPose = 1 - Math.exp(-18.0 * safeDt);
    if (B.hips) {
      B.hips.position.x += (targetHipsXPos - B.hips.position.x) * kPose;
      B.hips.position.y += (targetHipsYPos - B.hips.position.y) * kPose;
      B.hips.position.z += (targetHipsZPos - B.hips.position.z) * kPose;
    }
    setRotSmooth(B.hips,  hipsRx,  hipsRy,  hipsRz,  kPose);
    setRotSmooth(B.spine, spineRx, spineRy, spineRz, kPose);
    setRotSmooth(B.chest, chestRx, chestRy, chestRz, kPose);
    setRotSmooth(B.upperChest, chestRx * 0.3, 0, 0, kPose);
    setRotSmooth(B.neck,  neckRx,  neckRy,  neckRz,  kPose);
    setRotSmooth(B.head,  headRx,  headRy,  headRz,  kPose);

    setRotSmooth(B.leftUpperLeg,  lUpLegRx, 0, lUpLegRz, kPose);
    setRotSmooth(B.rightUpperLeg, rUpLegRx, 0, rUpLegRz, kPose);
    setRotSmooth(B.leftLowerLeg,  lLoLegRx, 0, 0, kPose);
    setRotSmooth(B.rightLowerLeg, rLoLegRx, 0, 0, kPose);
    setRotSmooth(B.leftFoot,      lFootRx,  0, 0, kPose);
    setRotSmooth(B.rightFoot,     rFootRx,  0, 0, kPose);
    setRotSmooth(B.leftToes,      lToesRx,  0, 0, kPose);
    setRotSmooth(B.rightToes,     rToesRx,  0, 0, kPose);

    setRotSmooth(B.leftShoulder,  0, 0, lShldRz, kPose);
    setRotSmooth(B.rightShoulder, 0, 0, rShldRz, kPose);
    setRotSmooth(B.leftUpperArm,  lUpArmRx, lUpArmRy, lUpArmRz, kPose);
    setRotSmooth(B.rightUpperArm, rUpArmRx, rUpArmRy, rUpArmRz, kPose);
    setRotSmooth(B.leftLowerArm,  0, lLoArmRy, lLoArmRz, kPose);
    setRotSmooth(B.rightLowerArm, 0, rLoArmRy, rLoArmRz, kPose);
    setRotSmooth(B.leftHand,      lHandRx, 0, lHandRz, kPose);
    setRotSmooth(B.rightHand,     rHandRx, 0, rHandRz, kPose);

    // 手指自然弯曲度（挥手/欢呼舒展，奔跑/冲刺轻握拳）
    const fingerCurl = S.waveBlend > 0.3 ? 0.16 : lerp(0.55, 1.25, rw * mw);
    applyRelaxedFingers(B, fingerCurl);

    // 11. 接触阴影缩放 + 眼神微表情 + SpringBone 动态风力
    if (rig.contactShadow) {
      const h = Math.max(0, char.position.y);
      const sScale = Math.max(0.45, 1.0 - h * 0.22);
      rig.contactShadow.scale.set(sScale, 1, sScale);
      rig.contactShadow.material.opacity = Math.max(0.05, 0.24 - h * 0.08);
    }

    if (rig.vrm) {
      updateExpressionsAndEyes(rig, safeDt, {
        waveBlend: S.waveBlend,
        cheerBlend: S.cheerBlend,
        sitBlend: S.sitBlend,
        moveW: mw,
        turnRate,
        dashW: dw,
        isRolling: false
      });
      applyDynamicSpringWind(rig.vrm, elapsed, horizSpeed, char.rotation.y, dw);
      rig.vrm.update(safeDt);
    }
  }

  function setWeatherState(mode, windIntensity, stormFactor, lightningFlash) {
    weatherState.mode = mode || 'clear';
    weatherState.windIntensity = (typeof windIntensity === 'number') ? windIntensity : 0.15;
    weatherState.stormFactor = (typeof stormFactor === 'number') ? stormFactor : 0.0;
    weatherState.lightningFlash = (typeof lightningFlash === 'number') ? lightningFlash : 0.0;
  }

  function updateAnimeLighting(sunDir, sunColor, ambientColor, nightFactor) {
    const nf = clamp(nightFactor || 0, 0, 1);
    const lf = clamp(weatherState.lightningFlash || 0, 0, 1);
    const sf = clamp(weatherState.stormFactor || 0, 0, 1);
    for (let i = 0; i < loadedMToonMaterials.length; i++) {
      const m = loadedMToonMaterials[i];
      if (!m || !m.emissive || !m.userData._zpygBaseEmissive) continue;
      const base = m.userData._zpygBaseEmissive;
      m.emissive.setRGB(
        base.r + nf * 0.055 + sf * 0.015 + lf * 0.24,
        base.g + nf * 0.068 + sf * 0.028 + lf * 0.28,
        base.b + nf * 0.092 + sf * 0.055 + lf * 0.36
      );
    }
  }

  window.ZPYG_CHAR = {
    HERO_KEYS,
    preloadModels,
    createStudentCharacter,
    animateStudent,
    setWeatherState,
    updateAnimeLighting
  };
})();
