// =========================================================================
// 镇平县第一高级中学 · 3D 开放校园 (v27 旗舰电影级VRM人物与步态版)
// js/characters.js — VRoid 官方 VRM 骨骼二次元模型
//                    + 54 骨骼三段式自然步态（起步加速/急停回刹/肩胯微旋/腕指滞后）
//                    + 动态阵风驱动 SpringBone 发丝飘扬 + 眼神微动 + 暴风雨神态与雷光响应
// =========================================================================
(function () {
  'use strict';

  const MODEL_CONFIGS = {
    boy:   { url: './models/hero_boy.vrm',    cdnUrl: 'https://cdn.jsdelivr.net/gh/madjin/vrm-samples@master/vroid/stable/AvatarSample_C.vrm', targetHeight: 1.72, label: '清风少年', groundY: 0.075 },
    girlA: { url: './models/hero_girl_a.vrm', cdnUrl: 'https://cdn.jsdelivr.net/gh/madjin/vrm-samples@master/vroid/stable/AvatarSample_A.vrm', targetHeight: 1.62, label: '明月少女', groundY: 0.075 },
    girlB: { url: './models/hero_girl_b.vrm', cdnUrl: 'https://cdn.jsdelivr.net/gh/madjin/vrm-samples@master/vroid/stable/AvatarSample_B.vrm', targetHeight: 1.60, label: '校园同学', groundY: 0.075 }
  };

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
    windIntensity: 0.15, // 0.15 晴日微风 -> 1.0 狂风暴雨
    stormFactor: 0.0,
    lightningFlash: 0.0
  };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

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
            // 柔和提升动漫边缘高光质感，让角色在阳光与黄昏下更具原神般通透立体感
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

    // 记录 SpringBone 初始重力设定，供动态阵风与暴风雨实时调制！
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
    const restHipsY = hipsNode ? hipsNode.position.y : 0.98;
    const rawHipsNode = vrm.humanoid.getRawBoneNode('hips');
    const rawRestHipsY = rawHipsNode ? rawHipsNode.position.y : 0.98;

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
    const c = clamp(curlAmount, 0, 1.7);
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
      if (lP) lP.rotation.z = p1 * c;
      if (lI) lI.rotation.z = p2 * c;
      if (lD) lD.rotation.z = p3 * c;

      const rP = bones['right' + f + 'Proximal'];
      const rI = bones['right' + f + 'Intermediate'];
      const rD = bones['right' + f + 'Distal'];
      if (rP) rP.rotation.z = -p1 * c;
      if (rI) rI.rotation.z = -p2 * c;
      if (rD) rD.rotation.z = -p3 * c;
    }
    if (bones.leftThumbProximal) {
      bones.leftThumbProximal.rotation.y = -0.26 * c;
      bones.leftThumbProximal.rotation.z = 0.18 * c;
    }
    if (bones.leftThumbIntermediate) bones.leftThumbIntermediate.rotation.y = -0.18 * c;
    if (bones.rightThumbProximal) {
      bones.rightThumbProximal.rotation.y = 0.26 * c;
      bones.rightThumbProximal.rotation.z = -0.18 * c;
    }
    if (bones.rightThumbIntermediate) bones.rightThumbIntermediate.rotation.y = 0.18 * c;
  }

  function createStudentCharacter(opts = {}) {
    const isGirl = !!opts.isGirl;
    const isHero = !!opts.isHero;
    const variant = opts.variant || 0;
    const castShadow = opts.castShadow !== false;

    let tplKey = 'boy';
    if (isGirl) {
      tplKey = isHero ? 'girlA' : ((variant % 2 === 0) ? 'girlA' : 'girlB');
    }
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
        if (node) bones[bName] = node;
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
          if (found) bones[bName] = found;
        }
      }
      restHipsY = tpl.rawRestHipsY;
    }

    const modelHolder = new THREE.Group();
    modelHolder.scale.setScalar(tpl.scale);
    modelHolder.position.y = -tpl.minY * tpl.scale + tpl.groundY;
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
    contactShadow.position.y = tpl.groundY + 0.012;
    root.add(contactShadow);

    root.userData.rig = {
      isGirl, isHero, vrm: vrmInstance, modelHolder, contactShadow, bones, restHipsY,
      smooth: {
        moveBlend: 0,
        jogBlend: 0,
        runBlend: 0,
        airBlend: 0,
        sitBlend: 0,
        waveBlend: 0,
        cheerBlend: 0,
        landSquash: 0,
        turnLean: 0,
        accelLean: 0,
        stopRebound: 0,
        prevSpeed: 0,
        headYaw: 0,
        headPitch: 0,
        eyeYaw: 0,
        eyePitch: 0,
        wasOnGround: true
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

    applyRelaxedFingers(bones, 1.05);
    animateStudent(root, 0.016, {
      phase: 0, horizSpeed: 0, isRunning: false,
      onGround: true, velY: 0, turnRate: 0, elapsed: 0
    });
    return root;
  }

  // =========================================================================
  // v27 三段式解剖学步态（慢走 Walk → 轻跑 Jog → 疾跑 Sprint 无缝融合）
  // =========================================================================
  function evalLegGait(phase, jogBlend, runBlend) {
    const s = Math.sin(phase);
    const c = Math.cos(phase);
    const s2 = Math.sin(phase * 2);
    const c2 = Math.cos(phase * 2);

    // 三段步幅：散步舒缓优雅 -> 轻跑有弹性 -> 疾跑大跨步冲刺
    const fwdAmp  = lerp(lerp(0.42, 0.66, jogBlend), 0.98, runBlend);
    const backAmp = lerp(lerp(0.34, 0.50, jogBlend), 0.72, runBlend);

    // 加入微弱 2 次与 3 次谐波，令着地减速、蹬离加速更有生物力学弹性！
    const rawHip = c + 0.16 * s2 - 0.03 * Math.cos(phase * 3);
    const hipX = rawHip >= 0 ? rawHip * fwdAmp : rawHip * backAmp;

    // 膝盖严格 <= 0（仅向后弯）：
    // - 摆动抽腿期：高屈膝折叠
    // - 支撑吸收冲击期：着地瞬间柔和微屈再蹬直
    const swingPeak = Math.pow(Math.max(0, Math.sin(phase - 2.38)), 1.32);
    const stanceFlex = Math.pow(Math.max(0, Math.sin(phase + 0.52)), 2.1);
    const swingKneeAmp = lerp(lerp(0.90, 1.34, jogBlend), 1.78, runBlend);
    const stanceKneeAmp = lerp(lerp(0.14, 0.24, jogBlend), 0.34, runBlend);
    const kneeX = -(swingPeak * swingKneeAmp + stanceFlex * stanceKneeAmp + 0.045);

    // 脚踝细腻滚动：脚跟着地背屈(+0.22) -> 全掌平踩 -> 脚尖蹬离跖屈(-0.40~-0.62) -> 摆动轻提防拖地
    const heelStrike = Math.pow(Math.max(0, Math.cos(phase + 0.14)), 2.8);
    const toeOff = Math.pow(Math.max(0, Math.cos(phase - Math.PI + 0.16)), 2.1);
    const swingLift = Math.pow(Math.max(0, Math.sin(phase - 3.30)), 1.9);
    const footX =
      heelStrike * lerp(0.22, 0.12, runBlend)
      - toeOff * lerp(lerp(0.38, 0.48, jogBlend), 0.62, runBlend)
      + swingLift * lerp(0.12, 0.18, runBlend)
      - 0.03 * s;

    // 脚趾蹬离发力翘曲
    const toesX = toeOff * lerp(lerp(0.36, 0.46, jogBlend), 0.58, runBlend);

    return { hipX, kneeX, footX, toesX, c, s, c2, s2 };
  }

  function blendRot(bone, tx, ty, tz, alpha) {
    if (!bone) return;
    bone.rotation.x += (tx - bone.rotation.x) * alpha;
    bone.rotation.y += (ty - bone.rotation.y) * alpha;
    bone.rotation.z += (tz - bone.rotation.z) * alpha;
  }

  // 实时自然眨眼、微表情与灵动眼神追踪
  function updateExpressionsAndEyes(rig, dt, elapsed, flags) {
    const vrm = rig.vrm;
    if (!vrm) return;
    const B = rig.bones;
    const S = rig.smooth;

    // 1. 灵动眼神微动（自然扫视校园，转弯提前瞄向弯心，挥手/欢呼温柔注视镜头）
    const gz = rig.gaze;
    gz.timer -= dt;
    if (gz.timer <= 0) {
      gz.timer = 1.6 + Math.random() * 2.8;
      gz.targetYaw = (Math.random() - 0.5) * 0.18;
      gz.targetPitch = (Math.random() - 0.5) * 0.08;
    }
    let eYaw = gz.targetYaw;
    let ePitch = gz.targetPitch;
    if (flags.waveBlend > 0.15 || flags.cheerBlend > 0.15) {
      eYaw = 0; ePitch = 0;
    } else if (flags.moveW > 0.3) {
      eYaw = clamp(flags.turnRate * 0.08, -0.18, 0.18);
      ePitch = 0.02;
    }
    S.eyeYaw += (eYaw - S.eyeYaw) * (1 - Math.exp(-10.0 * dt));
    S.eyePitch += (ePitch - S.eyePitch) * (1 - Math.exp(-10.0 * dt));
    if (B.leftEye)  { B.leftEye.rotation.y  = S.eyeYaw; B.leftEye.rotation.x  = S.eyePitch; }
    if (B.rightEye) { B.rightEye.rotation.y = S.eyeYaw; B.rightEye.rotation.x = S.eyePitch; }

    // 2. 眨眼与微表情融合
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
    // 暴风雨下微眯眼/微皱眉氛围感
    const stormSquint = weatherState.stormFactor * 0.24 * (1 - happyTarget);
    const finalBlink = clamp(Math.max(blinkVal, stormSquint) * (1 - happyTarget * 0.78), 0, 1);

    try {
      em.setValue('blink', finalBlink);
      em.setValue('happy', happyTarget);
      em.setValue('relaxed', relaxedTarget);
    } catch (_) {}
  }

  // 动态阵风驱动 VRM SpringBone（晴日微风轻拂 / 暴风雨狂风吹得发丝衣摆翻飞！）
  function applyDynamicSpringWind(vrm, elapsed, horizSpeed, charRotY) {
    if (!vrm || !vrm.springBoneManager || !vrm.springBoneManager.joints) return;
    const wInt = weatherState.windIntensity;
    // 阵风波浪（世界空间东北风吹向西南）
    const gust = 0.65 + 0.35 * Math.sin(elapsed * 2.4) + 0.25 * Math.sin(elapsed * 5.3 + 1.1);
    const windForce = wInt * gust;
    // 世界风向 (wx, wz) 转换到角色局部空间（考虑角色朝向与 VRM0 旋转）
    const worldWx = -0.82 * windForce;
    const worldWz =  0.58 * windForce;
    const cosY = Math.cos(charRotY), sinY = Math.sin(charRotY);
    const localWx = (worldWx * cosY - worldWz * sinY) * 0.72;
    const localWz = (worldWx * sinY + worldWz * cosY) * 0.72 + clamp(horizSpeed * 0.045, 0, 0.55);

    vrm.springBoneManager.joints.forEach((j) => {
      if (!j || !j.settings || !j._zpygBaseGravDir) return;
      const baseDir = j._zpygBaseGravDir;
      j.settings.gravityDir.set(
        baseDir.x + localWx,
        baseDir.y + windForce * 0.14,
        baseDir.z + localWz
      ).normalize();
      j.settings.gravityPower = j._zpygBaseGravPow * (1.0 + windForce * 1.45 + clamp(horizSpeed * 0.03, 0, 0.38));
    });
  }

  function animateStudent(char, dt, params = {}) {
    const rig = char && char.userData && char.userData.rig;
    if (!rig) return;

    const safeDt = Math.min(Math.max(dt || 0.016, 0.001), 0.05);

    if (!char.visible) {
      rig.wasVisible = false;
      return;
    }

    const curPos = char.position;
    const teleported = !rig.wasVisible || curPos.distanceToSquared(rig.lastWorldPos) > 2.25;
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
      isSitting = false,
      lookAtYaw = null
    } = params;

    const B = rig.bones;
    const S = rig.smooth;
    const isGirl = rig.isGirl;

    // 1. 起步加速与急停回刹惯性检测！
    const speedDelta = (horizSpeed - S.prevSpeed) / safeDt;
    S.prevSpeed = horizSpeed;
    const targetAccelLean = clamp(speedDelta * 0.011, -0.14, 0.16);
    S.accelLean += (targetAccelLean - S.accelLean) * (1 - Math.exp(-9.0 * safeDt));
    if (speedDelta < -10 && horizSpeed < 2.2 && onGround) {
      S.stopRebound = Math.min(1.0, S.stopRebound + 0.55);
    }
    S.stopRebound = Math.max(0, S.stopRebound - safeDt * 4.2);

    // 2. 三段运动权重平滑混合（散步 Walk / 轻跑 Jog / 疾跑 Sprint）
    const rawMove = clamp(horizSpeed / 1.9, 0, 1);
    const rawJog  = clamp((horizSpeed - 3.6) / 3.4, 0, 1);
    const rawRun  = isRunning ? clamp((horizSpeed - 6.8) / 6.2, 0, 1) : clamp((horizSpeed - 8.5) / 5.5, 0, 1);
    const rawAir  = onGround ? 0 : 1;
    const rawSit  = (isSitting && onGround && horizSpeed < 0.25) ? 1 : 0;
    const rawWave = (waveTime > 0 && !isSitting) ? clamp(Math.min(waveTime * 3.0, (2.2 - waveTime) * 4.5 + 0.35), 0, 1) : 0;
    const rawCheer = (cheerTime > 0 && !isSitting) ? clamp(Math.min(cheerTime * 3.2, (1.95 - cheerTime) * 4.5 + 0.35), 0, 1) : 0;

    if (onGround && !S.wasOnGround) S.landSquash = 1.0;
    S.wasOnGround = onGround;
    S.landSquash = Math.max(0, S.landSquash - safeDt * 4.6);

    const kState = 1 - Math.exp(-13.0 * safeDt);
    S.moveBlend  += (rawMove  - S.moveBlend)  * kState;
    S.jogBlend   += (rawJog   - S.jogBlend)   * kState;
    S.runBlend   += (rawRun   - S.runBlend)   * kState;
    S.airBlend   += (rawAir   - S.airBlend)   * (1 - Math.exp(-16.0 * safeDt));
    S.sitBlend   += (rawSit   - S.sitBlend)   * (1 - Math.exp(-8.5 * safeDt));
    S.waveBlend  += (rawWave  - S.waveBlend)  * (1 - Math.exp(-11.0 * safeDt));
    S.cheerBlend += (rawCheer - S.cheerBlend) * (1 - Math.exp(-11.0 * safeDt));
    S.turnLean   += (clamp(turnRate * 0.095, -0.26, 0.26) - S.turnLean) * (1 - Math.exp(-9.5 * safeDt));

    const moveW = S.moveBlend * (1 - S.airBlend) * (1 - S.sitBlend);
    const idleW = (1 - S.moveBlend) * (1 - S.airBlend) * (1 - S.sitBlend);
    const jogB  = S.jogBlend;
    const runB  = S.runBlend;
    const poseLerp = 1 - Math.exp(-19.0 * safeDt);

    const legL = evalLegGait(phase, jogB, runB);
    const legR = evalLegGait(phase + Math.PI, jogB, runB);

    // 呼吸与待机自然重心换脚周期（每 ~8 秒柔和切换一次承重腿，像真人站着一样生动！）
    const breath = Math.sin(elapsed * 2.0);
    const weightShift = Math.sin(elapsed * 0.42);
    const stormBrace = weatherState.stormFactor * (1 - S.sitBlend);

    // =========================================================================
    // A. 骨盆 (Hips)
    // =========================================================================
    const gaitBob = -Math.cos(phase * 2) * lerp(lerp(0.025, 0.042, jogB), 0.058, runB) * moveW;
    const strideDrop = -(lerp(lerp(0.026, 0.046, jogB), 0.070, runB)) * moveW;
    const squashDrop = -Math.sin(S.landSquash * Math.PI) * 0.095 - S.stopRebound * 0.032;
    const cheerHop = S.cheerBlend > 0.05 ? Math.abs(Math.sin(elapsed * 8.5)) * 0.085 * S.cheerBlend : 0;
    const sitDrop = -0.765 * S.sitBlend;
    const idleBob = breath * 0.0045 * idleW;

    const gaitSwayX = Math.sin(phase) * lerp(0.020, 0.026, runB) * moveW + weightShift * 0.014 * idleW;

    if (B.hips) {
      const targetHipsY = rig.restHipsY + gaitBob + strideDrop + squashDrop + cheerHop + sitDrop + idleBob;
      B.hips.position.y += (targetHipsY - B.hips.position.y) * poseLerp;
      B.hips.position.x += (gaitSwayX - B.hips.position.x) * poseLerp;
      B.hips.position.z += ((0.03 * S.sitBlend) - B.hips.position.z) * poseLerp;
    }

    const hipPitch =
      -lerp(lerp(0.03, 0.07, jogB), 0.11, runB) * moveW
      - S.accelLean * 0.35
      - 0.14 * Math.sin(S.landSquash * Math.PI)
      + 0.16 * S.sitBlend
      - 0.08 * S.airBlend;
    const hipYaw =
      -Math.cos(phase) * lerp(lerp(0.11, 0.16, jogB), 0.22, runB) * moveW
      + (isGirl ? 0.055 : 0.03) * weightShift * idleW;
    const hipRoll =
      Math.sin(phase) * lerp(0.050, 0.072, runB) * moveW
      - S.turnLean * 0.68 * moveW
      + weightShift * (isGirl ? 0.028 : 0.016) * idleW;

    blendRot(B.hips, hipPitch, hipYaw, hipRoll, poseLerp);

    // =========================================================================
    // B. 脊柱与胸腔 (Spine / Chest / UpperChest)：前倾/急停惯性/暴风雨顶风/反向扭转
    // =========================================================================
    const forwardLean =
      -(lerp(lerp(0.045, 0.11, jogB), 0.22, runB) * moveW)
      - S.accelLean * 0.65
      - stormBrace * 0.085
      - 0.12 * Math.sin(S.landSquash * Math.PI)
      - 0.08 * S.sitBlend;
    const counterYaw = Math.cos(phase) * lerp(lerp(0.13, 0.19, jogB), 0.26, runB) * moveW;
    const spineRoll = -hipRoll * 0.58 - S.turnLean * 0.48 * moveW;

    blendRot(B.spine, forwardLean * 0.45 + breath * 0.012, counterYaw * 0.42, spineRoll * 0.5, poseLerp);
    blendRot(
      B.chest,
      forwardLean * 0.35 + breath * 0.018 + 0.08 * S.cheerBlend,
      counterYaw * 0.45 + (S.waveBlend * -0.06),
      spineRoll * 0.35 + (S.waveBlend * 0.04),
      poseLerp
    );
    blendRot(
      B.upperChest,
      forwardLean * 0.20 + breath * 0.014,
      counterYaw * 0.25,
      spineRoll * 0.2,
      poseLerp
    );

    // =========================================================================
    // C. 颈部与头部 (Neck / Head)
    // =========================================================================
    let targetHeadYaw = 0;
    let targetHeadPitch = 0;
    let targetHeadRoll = 0;

    if (lookAtYaw !== null && lookAtYaw !== undefined) {
      targetHeadYaw = clamp(lookAtYaw, -0.75, 0.75);
    } else if (S.waveBlend > 0.08) {
      targetHeadYaw = 0.08 * S.waveBlend;
      targetHeadPitch = -0.04 * S.waveBlend;
      targetHeadRoll = -0.14 * S.waveBlend;
    } else if (S.cheerBlend > 0.08) {
      targetHeadPitch = 0.14 * S.cheerBlend;
      targetHeadRoll = Math.sin(elapsed * 7.5) * 0.10 * S.cheerBlend;
    } else if (moveW > 0.22) {
      targetHeadYaw = clamp(turnRate * 0.20, -0.42, 0.42);
      targetHeadPitch = -forwardLean * 0.62 - stormBrace * 0.10;
      targetHeadRoll = -S.turnLean * 0.22;
    } else {
      // 待机时温柔欣赏校园，樱花天偶微抬头看飘花，暴风雨微低头避风
      targetHeadYaw = Math.sin(elapsed * 0.48) * 0.15;
      targetHeadPitch = Math.sin(elapsed * 0.72) * 0.05 + (weatherState.mode === 'sakura' ? 0.08 : -0.015) - stormBrace * 0.12;
      targetHeadRoll = Math.sin(elapsed * 0.40) * 0.04;
    }

    S.headYaw += (targetHeadYaw - S.headYaw) * (1 - Math.exp(-8.0 * safeDt));
    S.headPitch += (targetHeadPitch - S.headPitch) * (1 - Math.exp(-8.0 * safeDt));

    blendRot(B.neck, S.headPitch * 0.4, S.headYaw * 0.45 - counterYaw * 0.15, targetHeadRoll * 0.35, poseLerp);
    blendRot(B.head, S.headPitch * 0.6, S.headYaw * 0.55 - counterYaw * 0.15, targetHeadRoll * 0.65, poseLerp);

    // =========================================================================
    // D. 双腿与双脚 (UpperLeg / LowerLeg / Foot / Toes)
    // =========================================================================
    const squatKnee = Math.sin(S.landSquash * Math.PI) * 0.48 + S.stopRebound * 0.16;
    const airRise = clamp(velY / 7.5, -1, 1);

    const standSpread = isGirl ? 0.030 : 0.050;
    const standToeOut = isGirl ? 0.05 : 0.09;

    // 待机承重腿自然微微放松另一侧膝盖（真人站姿核心秘密！）
    const idleLRelax = Math.max(0, weightShift) * 0.08 * idleW;
    const idleRRelax = Math.max(0, -weightShift) * 0.08 * idleW;

    let lHipX = legL.hipX * moveW + (0.04 * idleW + idleLRelax) + squatKnee * 0.55;
    let lHipZ = -standSpread * (1 - moveW * 0.6) - hipRoll * 0.5;
    let lKneeX = legL.kneeX * moveW - (0.03 * idleW + idleLRelax * 1.45) - squatKnee;
    let lFootX = legL.footX * moveW + 0.02 * idleW + squatKnee * 0.45;
    let lToesX = legL.toesX * moveW;

    let rHipX = legR.hipX * moveW + (-0.02 * idleW + idleRRelax) + squatKnee * 0.55;
    let rHipZ = standSpread * (1 - moveW * 0.6) - hipRoll * 0.5;
    let rKneeX = legR.kneeX * moveW - (0.04 * idleW + idleRRelax * 1.45) - squatKnee;
    let rFootX = legR.footX * moveW + 0.03 * idleW + squatKnee * 0.45;
    let rToesX = legR.toesX * moveW;

    if (S.airBlend > 0.01) {
      const a = S.airBlend;
      lHipX = lerp(lHipX, airRise > 0 ? 0.65 : 0.30, a);
      rHipX = lerp(rHipX, airRise > 0 ? -0.18 : 0.16, a);
      lKneeX = lerp(lKneeX, airRise > 0 ? -1.18 : -0.58, a);
      rKneeX = lerp(rKneeX, airRise > 0 ? -0.52 : -0.45, a);
      lFootX = lerp(lFootX, -0.28, a);
      rFootX = lerp(rFootX, -0.22, a);
    }

    if (S.sitBlend > 0.01) {
      const st = S.sitBlend;
      if (isGirl) {
        lHipX = lerp(lHipX, 2.15, st); rHipX = lerp(rHipX, 2.15, st);
        lHipZ = lerp(lHipZ, -0.07, st); rHipZ = lerp(rHipZ, 0.07, st);
        lKneeX = lerp(lKneeX, -1.42, st); rKneeX = lerp(rKneeX, -1.42, st);
        lFootX = lerp(lFootX, -0.56, st); rFootX = lerp(rFootX, -0.56, st);
      } else {
        lHipX = lerp(lHipX, 2.12, st); rHipX = lerp(rHipX, 2.12, st);
        lHipZ = lerp(lHipZ, -0.24, st); rHipZ = lerp(rHipZ, 0.24, st);
        lKneeX = lerp(lKneeX, -1.40, st); rKneeX = lerp(rKneeX, -1.40, st);
        lFootX = lerp(lFootX, -0.58, st); rFootX = lerp(rFootX, -0.58, st);
      }
      lToesX = lerp(lToesX, 0.05 * st, st);
      rToesX = lerp(rToesX, 0.05 * st, st);
    }

    lKneeX = Math.min(0, lKneeX);
    rKneeX = Math.min(0, rKneeX);

    blendRot(B.leftUpperLeg,  lHipX,  standToeOut * (1 - S.sitBlend),  lHipZ, poseLerp);
    blendRot(B.leftLowerLeg,  lKneeX, 0, 0, poseLerp);
    blendRot(B.leftFoot,      lFootX, 0, 0, poseLerp);
    blendRot(B.leftToes,      lToesX, 0, 0, poseLerp);

    blendRot(B.rightUpperLeg, rHipX, -standToeOut * (1 - S.sitBlend), rHipZ, poseLerp);
    blendRot(B.rightLowerLeg, rKneeX, 0, 0, poseLerp);
    blendRot(B.rightFoot,     rFootX, 0, 0, poseLerp);
    blendRot(B.rightToes,     rToesX, 0, 0, poseLerp);

    // =========================================================================
    // E. 双肩与双臂：肩部微韵律 + 滞后小臂摆动 + 手腕二次跟随惯性
    // =========================================================================
    const shoulderRest = isGirl ? 0.10 : 0.07;
    const shSwing = Math.cos(phase) * lerp(0.035, 0.075, runB) * moveW;
    let lShZ = shoulderRest - breath * 0.015 + shSwing;
    let rShZ = -shoulderRest + breath * 0.015 + shSwing;

    const armRestDown = isGirl ? 1.39 : 1.35;
    const armSwingAmp = lerp(lerp(0.40, 0.68, jogB), 1.08, runB);
    const lArmSwingX = -Math.cos(phase) * armSwingAmp * moveW;
    const rArmSwingX =  Math.cos(phase) * armSwingAmp * moveW;

    const lElbowBase = lerp(lerp(0.24, 0.85, jogB), 1.44, runB) * moveW + 0.20 * idleW;
    const rElbowBase = lerp(lerp(0.24, 0.85, jogB), 1.44, runB) * moveW + 0.20 * idleW;
    const lElbowDyn  = Math.max(0, -Math.cos(phase - 0.40)) * lerp(0.36, 0.48, runB) * moveW;
    const rElbowDyn  = Math.max(0,  Math.cos(phase - 0.40)) * lerp(0.36, 0.48, runB) * moveW;

    // 手腕二次惯性跟随（比前臂再滞后 ~0.65 rad，挥手/走路流畅到像真人！）
    let lHandX = -Math.cos(phase - 0.72) * lerp(0.10, 0.04, runB) * moveW;
    let rHandX =  Math.cos(phase - 0.72) * lerp(0.10, 0.04, runB) * moveW;
    let lHandZ = 0.06;
    let rHandZ = -0.06;

    let lUpX = lArmSwingX + 0.04 * idleW;
    let lUpY = 0.08;
    let lUpZ = armRestDown - lerp(0.03, 0.12, runB) * moveW;
    let lLoX = 0;
    let lLoY = -(lElbowBase + lElbowDyn);
    let lLoZ = 0;

    let rUpX = rArmSwingX + 0.04 * idleW;
    let rUpY = -0.08;
    let rUpZ = -(armRestDown - lerp(0.03, 0.12, runB) * moveW);
    let rLoX = 0;
    let rLoY = (rElbowBase + rElbowDyn);
    let rLoZ = 0;

    if (S.airBlend > 0.01) {
      const a = S.airBlend;
      lUpZ = lerp(lUpZ, 0.62, a); rUpZ = lerp(rUpZ, -0.62, a);
      lUpX = lerp(lUpX, 0.25, a); rUpX = lerp(rUpX, 0.25, a);
      lLoY = lerp(lLoY, -0.52, a); rLoY = lerp(rLoY, 0.52, a);
    }

    if (S.sitBlend > 0.01) {
      const st = S.sitBlend;
      lUpX = lerp(lUpX, 0.88, st); rUpX = lerp(rUpX, 0.88, st);
      lUpZ = lerp(lUpZ, isGirl ? 1.34 : 1.24, st);
      rUpZ = lerp(rUpZ, isGirl ? -1.34 : -1.24, st);
      lLoY = lerp(lLoY, -0.82, st); rLoY = lerp(rLoY, 0.82, st);
    }

    if (S.waveBlend > 0.01) {
      const w = S.waveBlend;
      const waveOsc = Math.sin(elapsed * 9.5);
      rShZ = lerp(rShZ, 0.22, w);
      rUpX = lerp(rUpX, 0.42, w); rUpY = lerp(rUpY, 0.35, w);
      rUpZ = lerp(rUpZ, 0.58 + waveOsc * 0.14, w);
      rLoY = lerp(rLoY, 0.85, w); rLoZ = lerp(rLoZ, 0.42 + waveOsc * 0.34, w);
      rHandZ = lerp(rHandZ, waveOsc * 0.26, w);
      lUpZ = lerp(lUpZ, 1.34, w); lLoY = lerp(lLoY, -0.34, w);
    }

    if (S.cheerBlend > 0.01) {
      const ch = S.cheerBlend;
      const chOsc = Math.sin(elapsed * 10.0);
      lShZ = lerp(lShZ, -0.24, ch); rShZ = lerp(rShZ, 0.24, ch);
      lUpX = lerp(lUpX, 0.35, ch);  rUpX = lerp(rUpX, 0.35, ch);
      lUpZ = lerp(lUpZ, -0.78 + chOsc * 0.18, ch);
      rUpZ = lerp(rUpZ,  0.78 - chOsc * 0.18, ch);
      lLoY = lerp(lLoY, -0.42, ch); rLoY = lerp(rLoY, 0.42, ch);
      lLoZ = lerp(lLoZ, -0.25 + chOsc * 0.22, ch);
      rLoZ = lerp(rLoZ,  0.25 - chOsc * 0.22, ch);
    }

    blendRot(B.leftShoulder,  0, 0, lShZ, poseLerp);
    blendRot(B.rightShoulder, 0, 0, rShZ, poseLerp);
    blendRot(B.leftUpperArm,  lUpX, lUpY, lUpZ, poseLerp);
    blendRot(B.leftLowerArm,  lLoX, lLoY, lLoZ, poseLerp);
    blendRot(B.leftHand,      lHandX, 0, lHandZ, poseLerp);
    blendRot(B.rightUpperArm, rUpX, rUpY, rUpZ, poseLerp);
    blendRot(B.rightLowerArm, rLoX, rLoY, rLoZ, poseLerp);
    blendRot(B.rightHand,     rHandX, 0, rHandZ, poseLerp);

    const fingerCurl = S.waveBlend > 0.2 ? lerp(1.0, 0.15, S.waveBlend)
      : (runB > 0.25 ? lerp(1.05, 1.65, runB * moveW) : 1.06);
    applyRelaxedFingers(B, fingerCurl);

    if (rig.contactShadow) {
      const h = Math.max(0, char.position.y);
      const sScale = Math.max(0.45, 1.0 - h * 0.22);
      rig.contactShadow.scale.set(sScale, 1, sScale);
      rig.contactShadow.material.opacity = Math.max(0.05, 0.24 - h * 0.08);
    }

    if (rig.vrm) {
      updateExpressionsAndEyes(rig, safeDt, elapsed, {
        waveBlend: S.waveBlend,
        cheerBlend: S.cheerBlend,
        sitBlend: S.sitBlend,
        moveW,
        turnRate
      });
      applyDynamicSpringWind(rig.vrm, elapsed, horizSpeed, char.rotation.y);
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
      // 夜晚柔和提亮 + 暴风雨冷蓝氛围微调 + 闪电炸响瞬间冷白雷光闪照！
      m.emissive.setRGB(
        base.r + nf * 0.055 + sf * 0.015 + lf * 0.24,
        base.g + nf * 0.068 + sf * 0.028 + lf * 0.28,
        base.b + nf * 0.092 + sf * 0.055 + lf * 0.36
      );
    }
  }

  window.ZPYG_CHAR = {
    preloadModels,
    createStudentCharacter,
    animateStudent,
    setWeatherState,
    updateAnimeLighting
  };
})();
