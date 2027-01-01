// =========================================================================
// 镇平县第一高级中学 · 3D 开放校园 (v29 真人动捕步态 · 学院校服精修版)
// js/characters.js — VRoid VRM 骨骼二次元模型
//                    + Three.js 官方 Mixamo 52 骨骼专业动捕 (Idle / Walk / Run 无缝混合)
//                    + 青春学院风校服质感重塑 + 动态阵风 SpringBone 发丝物理 + 灵动微表情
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
    windIntensity: 0.15,
    stormFactor: 0.0,
    lightningFlash: 0.0
  };

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  // =========================================================================
  // 青春学院风校服质感重塑：保留原图 100% 真实褶皱与缝线阴影，将默认暗沉便服
  // 升级为明快清爽、高对比度的「镇平一高」学院风校服与百搭深蓝学院裤！
  // =========================================================================
  function restyleUniformTexture(mat, roleKey, partType) {
    try {
      if (!mat || !mat.map || !mat.map.image) return;
      const img = mat.map.image;
      const w = img.width || 1024, h = img.height || 1024;
      if (w < 64 || h < 64) return;

      const cvs = document.createElement('canvas');
      cvs.width = w; cvs.height = h;
      const ctx = cvs.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);

      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;

      if (roleKey === 'boy' && partType === 'tops') {
        // 清风少年上衣：把黑灰暗沉冲锋衣重染为「晴空藏青 × 学院雪白」亮眼拼色校服外套！
        for (let i = 0; i < d.length; i += 4) {
          const a = d[i + 3];
          if (a < 10) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255.0;
          const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / 255.0;
          if (sat > 0.22 && r > g + 25) {
            // 原红拉链绳细节提亮为学院金红徽章色
            d[i] = clamp(r * 1.15, 0, 255);
            d[i + 1] = clamp(g * 1.1, 0, 255);
            d[i + 2] = clamp(b * 0.9, 0, 255);
          } else if (lum < 0.36) {
            // 原深黑衣袖/领口 -> 质感学院藏青蓝（保留褶皱阴影层次！）
            const k = 0.55 + lum * 1.45;
            d[i]     = clamp(Math.round(28 * k + 8), 0, 255);
            d[i + 1] = clamp(Math.round(62 * k + 18), 0, 255);
            d[i + 2] = clamp(Math.round(132 * k + 28), 0, 255);
          } else {
            // 原浅灰衣身 -> 明亮洁净雪白运动校服面（微微带冷调晴空高光）
            const k = 0.72 + (lum - 0.36) * 0.48;
            d[i]     = clamp(Math.round(240 * k), 0, 255);
            d[i + 1] = clamp(Math.round(246 * k), 0, 255);
            d[i + 2] = clamp(Math.round(255 * k), 0, 255);
          }
        }
        ctx.putImageData(imgData, 0, 0);
        // 在男主左胸前位置绣上一枚精致的「一高」红金校徽（精细尺寸）
        const bx = Math.round(w * 0.56), by = Math.round(h * 0.31), br = Math.max(10, Math.round(w * 0.018));
        ctx.fillStyle = '#b91c1c';
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = Math.max(2, br * 0.22); ctx.stroke();
      } else if (roleKey === 'boy' && partType === 'bottoms') {
        // 男生校服长裤：从纯黑炭色升级为有立体褶皱层次的「学院深海藏青」校服裤
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 10) continue;
          const lum = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255.0;
          const k = 0.65 + lum * 1.35;
          d[i]     = clamp(Math.round(30 * k + 6), 0, 255);
          d[i + 1] = clamp(Math.round(44 * k + 10), 0, 255);
          d[i + 2] = clamp(Math.round(74 * k + 18), 0, 255);
        }
        ctx.putImageData(imgData, 0, 0);
      } else if (roleKey === 'girlA' && partType === 'tops') {
        // 明月少女上衣：从暗米灰开衫升级为「学院月白 × 晴空蓝滚边」清新少女针织校服！
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 10) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255.0;
          const sat = (Math.max(r, g, b) - Math.min(r, g, b)) / 255.0;
          if (b > r + 15 && sat > 0.15) {
            // 原蓝色织带滚边提纯为清亮宝石学院蓝
            d[i]     = clamp(Math.round(28 + lum * 35), 0, 255);
            d[i + 1] = clamp(Math.round(105 + lum * 65), 0, 255);
            d[i + 2] = clamp(Math.round(205 + lum * 45), 0, 255);
          } else if (lum > 0.52) {
            // 针织开衫提亮为温柔奶油白
            d[i]     = clamp(Math.round(r * 1.06 + 10), 0, 255);
            d[i + 1] = clamp(Math.round(g * 1.07 + 12), 0, 255);
            d[i + 2] = clamp(Math.round(b * 1.12 + 18), 0, 255);
          } else if (lum < 0.28) {
            // 内搭深色背心调整为深海藏青学院风
            d[i]     = clamp(Math.round(24 + lum * 80), 0, 255);
            d[i + 1] = clamp(Math.round(42 + lum * 110), 0, 255);
            d[i + 2] = clamp(Math.round(86 + lum * 150), 0, 255);
          }
        }
        ctx.putImageData(imgData, 0, 0);
      } else {
        return;
      }

      const newTex = new THREE.CanvasTexture(cvs);
      newTex.colorSpace = THREE.SRGBColorSpace;
      newTex.flipY = mat.map.flipY;
      newTex.needsUpdate = true;
      mat.map = newTex;
      if (mat.shadeColorFactor) {
        // 同步调整衣服卡通阴影颜色，保证阳光下色彩透亮不发脏
        mat.shadeColorFactor.setHex(roleKey === 'girlA' ? 0xcad9ef : 0xb8cbe6);
      }
      mat.needsUpdate = true;
    } catch (_) {
      // 若浏览器跨域或贴图未就绪则静默保留原版精致贴图
    }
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
      const mName = (m.name || '');
      if (mName.includes('Tops')) restyleUniformTexture(m, key, 'tops');
      else if (mName.includes('Bottoms')) restyleUniformTexture(m, key, 'bottoms');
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

  // =========================================================================
  // 将提取的专业 Mixamo 动捕数据 (window.ZPYG_MOCAP) 编译为绑定到当前骨骼的
  // Three.js AnimationClip（支持 Idle / Walk / Run 丝滑无缝混合！）
  // =========================================================================
  function buildMocapMixer(modelScene, bones, restHipsY, isGirl) {
    const mocap = window.ZPYG_MOCAP;
    if (!mocap) return null;

    // 统一命名所有规范化骨骼为 __zpyg_${bName}，确保 AnimationMixer 精确寻址
    for (const bName of BONE_NAMES) {
      if (bones[bName]) {
        bones[bName].name = `__zpyg_${bName}`;
      }
    }

    const mixer = new THREE.AnimationMixer(modelScene);
    const actions = {};
    const clipNames = ['idle', 'walk', 'run'];

    for (const cname of clipNames) {
      const cdata = mocap[cname];
      if (!cdata) continue;
      const tracks = [];
      for (const tr of cdata.tracks) {
        const node = bones[tr.bone];
        if (!node) continue;
        if (tr.type === 'quaternion') {
          tracks.push(new THREE.QuaternionKeyframeTrack(
            `__zpyg_${tr.bone}.quaternion`,
            tr.times,
            tr.values
          ));
        } else if (tr.type === 'position' && tr.bone === 'hips') {
          // 保留动捕骨盆自然起伏与微摆，同时锚定到当前 VRM 真实骨盆基准高度 restHipsY！
          const vals = tr.values.slice();
          const swayScale = isGirl ? 0.85 : 1.0;
          for (let i = 0; i < vals.length; i += 3) {
            vals[i]     = vals[i] * swayScale;
            vals[i + 1] = restHipsY + vals[i + 1];
            vals[i + 2] = 0;
          }
          tracks.push(new THREE.Vector3KeyframeTrack(
            `__zpyg_hips.position`,
            tr.times,
            vals
          ));
        }
      }
      const clip = new THREE.AnimationClip(cname, cdata.duration, tracks);
      const action = mixer.clipAction(clip);
      action.enabled = true;
      action.setEffectiveWeight(cname === 'idle' ? 1.0 : 0.0);
      action.play();
      actions[cname] = action;
    }

    return { mixer, actions };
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

    const mocapCtrl = buildMocapMixer(modelScene, bones, restHipsY, isGirl);

    root.userData.rig = {
      isGirl, isHero, vrm: vrmInstance, modelHolder, contactShadow, bones, restHipsY,
      mocapCtrl,
      smooth: {
        idleW: 1,
        walkW: 0,
        runW: 0,
        airBlend: 0,
        sitBlend: 0,
        waveBlend: 0,
        cheerBlend: 0,
        landSquash: 0,
        turnLean: 0,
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

    if (mocapCtrl) {
      mocapCtrl.mixer.update(Math.random() * 1.2);
    }
    animateStudent(root, 0.016, {
      phase: 0, horizSpeed: 0, isRunning: false,
      onGround: true, velY: 0, turnRate: 0, elapsed: 0
    });
    return root;
  }

  function blendRot(bone, tx, ty, tz, alpha) {
    if (!bone) return;
    bone.rotation.x += (tx - bone.rotation.x) * alpha;
    bone.rotation.y += (ty - bone.rotation.y) * alpha;
    bone.rotation.z += (tz - bone.rotation.z) * alpha;
  }

  function slerpRot(bone, tx, ty, tz, weight) {
    if (!bone || weight <= 0.001) return;
    const e = new THREE.Euler(tx, ty, tz, 'XYZ');
    const qTarget = new THREE.Quaternion().setFromEuler(e);
    bone.quaternion.slerp(qTarget, clamp(weight, 0, 1));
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
    if (flags.waveBlend > 0.15 || flags.cheerBlend > 0.15) {
      eYaw = 0; ePitch = 0;
    } else if (flags.moveW > 0.25) {
      eYaw = clamp(flags.turnRate * 0.08, -0.18, 0.18);
      ePitch = 0.02;
    }
    S.eyeYaw += (eYaw - S.eyeYaw) * (1 - Math.exp(-10.0 * dt));
    S.eyePitch += (ePitch - S.eyePitch) * (1 - Math.exp(-10.0 * dt));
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
    const stormSquint = weatherState.stormFactor * 0.24 * (1 - happyTarget);
    const finalBlink = clamp(Math.max(blinkVal, stormSquint) * (1 - happyTarget * 0.78), 0, 1);

    try {
      em.setValue('blink', finalBlink);
      em.setValue('happy', happyTarget);
      em.setValue('relaxed', relaxedTarget);
    } catch (_) {}
  }

  function applyDynamicSpringWind(vrm, elapsed, horizSpeed, charRotY) {
    if (!vrm || !vrm.springBoneManager || !vrm.springBoneManager.joints) return;
    const wInt = weatherState.windIntensity;
    const gust = 0.65 + 0.35 * Math.sin(elapsed * 2.4) + 0.25 * Math.sin(elapsed * 5.3 + 1.1);
    const windForce = wInt * gust;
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

    // 1. 计算三态动捕权重：Idle / Walk / Run（根据真实移速平滑过渡，0 突变！）
    let tgtIdle = 0, tgtWalk = 0, tgtRun = 0;
    if (horizSpeed < 0.35) {
      tgtIdle = 1.0;
    } else if (horizSpeed < 7.2 && !isRunning) {
      const t = clamp((horizSpeed - 0.35) / 2.2, 0, 1);
      tgtIdle = 1.0 - t;
      tgtWalk = t;
    } else {
      const tRun = isRunning ? clamp((horizSpeed - 4.8) / 5.5, 0, 1) : clamp((horizSpeed - 7.2) / 5.0, 0, 1);
      const tMove = clamp((horizSpeed - 0.35) / 1.8, 0, 1);
      tgtIdle = 1.0 - tMove;
      tgtWalk = tMove * (1.0 - tRun);
      tgtRun  = tMove * tRun;
    }

    const kMix = 1 - Math.exp(-11.0 * safeDt);
    S.idleW += (tgtIdle - S.idleW) * kMix;
    S.walkW += (tgtWalk - S.walkW) * kMix;
    S.runW  += (tgtRun  - S.runW)  * kMix;

    const rawAir   = onGround ? 0 : 1;
    const rawSit   = (isSitting && onGround && horizSpeed < 0.25) ? 1 : 0;
    const rawWave  = (waveTime > 0 && !isSitting) ? clamp(Math.min(waveTime * 3.0, (2.2 - waveTime) * 4.5 + 0.35), 0, 1) : 0;
    const rawCheer = (cheerTime > 0 && !isSitting) ? clamp(Math.min(cheerTime * 3.2, (1.95 - cheerTime) * 4.5 + 0.35), 0, 1) : 0;

    if (onGround && !S.wasOnGround) S.landSquash = 1.0;
    S.wasOnGround = onGround;
    S.landSquash = Math.max(0, S.landSquash - safeDt * 4.8);

    S.airBlend   += (rawAir   - S.airBlend)   * (1 - Math.exp(-15.0 * safeDt));
    S.sitBlend   += (rawSit   - S.sitBlend)   * (1 - Math.exp(-8.5 * safeDt));
    S.waveBlend  += (rawWave  - S.waveBlend)  * (1 - Math.exp(-11.0 * safeDt));
    S.cheerBlend += (rawCheer - S.cheerBlend) * (1 - Math.exp(-11.0 * safeDt));
    S.turnLean   += (clamp(turnRate * 0.085, -0.22, 0.22) - S.turnLean) * (1 - Math.exp(-9.0 * safeDt));

    const moveW = clamp(S.walkW + S.runW, 0, 1);

    // 2. 运行真实专业动捕混合器（步速动态匹配实际移动速度，彻底告别滑步与僵硬！）
    if (rig.mocapCtrl) {
      const { mixer, actions } = rig.mocapCtrl;
      const locoScale = (1 - S.sitBlend) * (1 - S.airBlend * 0.82);

      if (actions.idle) {
        actions.idle.setEffectiveWeight(S.idleW * locoScale);
        actions.idle.setEffectiveTimeScale(1.0);
      }
      if (actions.walk) {
        actions.walk.setEffectiveWeight(S.walkW * locoScale);
        // Xbot walk 原始循环约 1.55m/0.967s ≈ 1.6m/s，按实速适配（保持舒适视觉步频）
        actions.walk.setEffectiveTimeScale(clamp(horizSpeed / 3.8, 0.72, 1.48));
      }
      if (actions.run) {
        actions.run.setEffectiveWeight(S.runW * locoScale);
        actions.run.setEffectiveTimeScale(clamp(horizSpeed / 9.2, 0.85, 1.45));
      }
      mixer.update(safeDt);

      // 稍微柔和收拢动捕静态双臂角度（防止不同体型 VRM 手臂微穿衣摆）
      if (S.idleW > 0.25 && locoScale > 0.5) {
        const armSoft = S.idleW * 0.16 * locoScale;
        if (B.leftUpperArm)  B.leftUpperArm.rotation.z  += armSoft;
        if (B.rightUpperArm) B.rightUpperArm.rotation.z -= armSoft;
      }
    }

    // 3. 叠加转弯倾身、落地缓冲与暴风雨顶风
    if (B.hips && Math.abs(S.turnLean) > 0.01 && moveW > 0.1) {
      B.hips.rotation.z -= S.turnLean * 0.45 * moveW;
    }
    if (B.spine && (weatherState.stormFactor > 0.1 || S.landSquash > 0.02)) {
      B.spine.rotation.x -= weatherState.stormFactor * 0.07 * (1 - S.sitBlend) + Math.sin(S.landSquash * Math.PI) * 0.12;
    }

    // 4. 跳跃空中姿态叠加（Slerp 平滑接管，落地柔和回弹）
    if (S.airBlend > 0.02) {
      const a = S.airBlend;
      const airRise = clamp(velY / 7.5, -1, 1);
      if (B.hips) B.hips.position.y = lerp(B.hips.position.y, rig.restHipsY + 0.03, a);
      slerpRot(B.leftUpperLeg,  airRise > 0 ? 0.62 : 0.28, 0, -0.05, a);
      slerpRot(B.rightUpperLeg, airRise > 0 ? -0.18 : 0.15, 0, 0.05, a);
      slerpRot(B.leftLowerLeg,  airRise > 0 ? -1.12 : -0.52, 0, 0, a);
      slerpRot(B.rightLowerLeg, airRise > 0 ? -0.48 : -0.42, 0, 0, a);
      slerpRot(B.leftUpperArm,  0.22, 0.05, 0.65, a);
      slerpRot(B.rightUpperArm, 0.22, -0.05, -0.65, a);
      slerpRot(B.leftLowerArm,  0, -0.48, 0, a);
      slerpRot(B.rightLowerArm, 0, 0.48, 0, a);
    }

    // 5. 席地抱膝坐姿叠加（按 F 触发，臀部与双脚精准贴地）
    if (S.sitBlend > 0.01) {
      const st = S.sitBlend;
      if (B.hips) {
        B.hips.position.y = lerp(B.hips.position.y, rig.restHipsY - 0.765, st);
        B.hips.position.z = lerp(B.hips.position.z, 0.03, st);
      }
      slerpRot(B.hips, 0.16, 0, 0, st);
      slerpRot(B.spine, -0.06, 0, 0, st);
      slerpRot(B.chest, -0.04, 0, 0, st);
      slerpRot(B.leftUpperLeg,  isGirl ? 2.15 : 2.12, 0, isGirl ? -0.07 : -0.24, st);
      slerpRot(B.rightUpperLeg, isGirl ? 2.15 : 2.12, 0, isGirl ?  0.07 :  0.24, st);
      slerpRot(B.leftLowerLeg,  isGirl ? -1.42 : -1.40, 0, 0, st);
      slerpRot(B.rightLowerLeg, isGirl ? -1.42 : -1.40, 0, 0, st);
      slerpRot(B.leftFoot,  isGirl ? -0.56 : -0.58, 0, 0, st);
      slerpRot(B.rightFoot, isGirl ? -0.56 : -0.58, 0, 0, st);
      slerpRot(B.leftUpperArm,  0.88, 0.06, isGirl ? 1.34 : 1.24, st);
      slerpRot(B.rightUpperArm, 0.88, -0.06, isGirl ? -1.34 : -1.24, st);
      slerpRot(B.leftLowerArm,  0, -0.82, 0, st);
      slerpRot(B.rightLowerArm, 0,  0.82, 0, st);
    }

    // 6. E 键挥手与 R 键欢呼动作叠加（上半身四元数球面插值，可与动捕呼吸/站姿无缝融合！）
    if (S.waveBlend > 0.01) {
      const w = S.waveBlend;
      const osc = Math.sin(elapsed * 9.5);
      slerpRot(B.rightShoulder, 0, 0, 0.22, w);
      slerpRot(B.rightUpperArm, 0.42, 0.35, 0.58 + osc * 0.14, w);
      slerpRot(B.rightLowerArm, 0, 0.85, 0.42 + osc * 0.34, w);
      slerpRot(B.rightHand, 0, 0, osc * 0.24, w);
      slerpRot(B.head, -0.04, 0.08, -0.12, w * 0.8);
    }

    if (S.cheerBlend > 0.01) {
      const ch = S.cheerBlend;
      const chOsc = Math.sin(elapsed * 10.0);
      if (B.hips) B.hips.position.y += Math.abs(Math.sin(elapsed * 8.5)) * 0.085 * ch;
      slerpRot(B.leftShoulder,  0, 0, -0.24, ch);
      slerpRot(B.rightShoulder, 0, 0,  0.24, ch);
      slerpRot(B.leftUpperArm,  0.35,  0.08, -0.78 + chOsc * 0.18, ch);
      slerpRot(B.rightUpperArm, 0.35, -0.08,  0.78 - chOsc * 0.18, ch);
      slerpRot(B.leftLowerArm,  0, -0.42, -0.25 + chOsc * 0.22, ch);
      slerpRot(B.rightLowerArm, 0,  0.42,  0.25 - chOsc * 0.22, ch);
    }

    // 7. NPC 靠近友好注视头部微调
    if (lookAtYaw !== null && lookAtYaw !== undefined && B.head) {
      S.headYaw += (clamp(lookAtYaw, -0.72, 0.72) - S.headYaw) * (1 - Math.exp(-7.5 * safeDt));
      B.head.rotation.y += S.headYaw;
    }

    // 8. 接触阴影缩放 + 眼神微表情 + SpringBone 动态风力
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
