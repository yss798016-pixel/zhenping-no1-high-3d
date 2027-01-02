// =========================================================================
// 镇平县第一高级中学 · 3D 开放校园 (v30 原神级角色大改 · 冲刺闪避与 360° 翻滚版)
// js/characters.js — 3 套全新 CC0 精模 VRoid 学院主角 (Sakurada / Sendagaya / Vita)
//                    + 全新零穿模/零漂移原神风生物力学步态引擎
//                    + 原神瞬时冲刺爆发 (Dash) + 360° 前滚翻闪避 (Dodge Roll)
//                    + 修复欢呼飞天/手臂穿模 + 动态阵风发丝物理 + 灵动眼神微表情
// =========================================================================
(function () {
  'use strict';

  // 四位高精度二次元主角：全新「青霄仙子·混元3D原画1:1精模 (170cm·22骨骼绑定)」+ 三位学院主角！
  const MODEL_CONFIGS = {
    orientalLady: {
      url: './models/hero_oriental_hunyuan_rigged.glb?v=38',
      cdnUrl: null,
      targetHeight: 1.70,
      label: '青霄仙子',
      groundY: 0.015,
      isRawGlb: true,
      isAPoseRig: true,
      armRestZ: 1.047
    },
    boy: {
      url: './models/hero_boy_v2.vrm',
      cdnUrl: 'https://cdn.jsdelivr.net/gh/madjin/vrm-samples@master/vroid/beta/Sakurada_Fumiriya.vrm',
      targetHeight: 1.74,
      label: '清风少年',
      groundY: 0.015
    },
    girlA: {
      url: './models/hero_girl_v2.vrm',
      cdnUrl: 'https://cdn.jsdelivr.net/gh/madjin/vrm-samples@master/vroid/beta/Sendagaya_Shino.vrm',
      targetHeight: 1.65,
      label: '明月学姐',
      groundY: 0.015
    },
    girlB: {
      url: './models/hero_vita.vrm',
      cdnUrl: 'https://cdn.jsdelivr.net/gh/madjin/vrm-samples@master/vroid/beta/Vita.vrm',
      targetHeight: 1.58,
      label: '星瞳少女',
      groundY: 0.015
    }
  };

  const HERO_KEYS = ['orientalLady', 'boy', 'girlA', 'girlB'];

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

  // 周期 Catmull-Rom 样条插值：用真实 8 相位生物力学关键帧驱动丝滑 C² 步态曲线
  // 相位 u ∈ [0, 1): 0=左脚跟着地 1=左缓冲下沉 2=左支撑顶点 3=左蹬离前 4=右脚跟着地/左离地 5=左屈膝提腿 6=左中摆 7=左伸腿落地前
  function sampleCyclic(keys, u) {
    const n = keys.length;
    const x = (((u % 1) + 1) % 1) * n;
    const i1 = Math.floor(x) % n;
    const t = x - Math.floor(x);
    const p0 = keys[(i1 - 1 + n) % n];
    const p1 = keys[i1];
    const p2 = keys[(i1 + 1) % n];
    const p3 = keys[(i1 + 2) % n];
    const t2 = t * t, t3 = t2 * t;
    return 0.5 * (
      (2 * p1) +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3
    );
  }

  // 三档原神风生物力学关键帧库：漫步 (WALK) / 默认轻跑 (JOG) / 冲刺疾跑 (SPRINT)
  const GAIT_PROFILES = {
    walk: {
      hipX:     [ 0.42,  0.24,  0.02, -0.22, -0.35, -0.16,  0.24,  0.48],
      kneeX:    [-0.08, -0.24, -0.09, -0.14, -0.44, -0.88, -0.90, -0.24],
      footX:    [ 0.16, -0.04,  0.03,  0.10, -0.30, -0.20,  0.04,  0.14],
      toesX:    [ 0.00,  0.00,  0.00,  0.16,  0.32,  0.10,  0.00,  0.00],
      armX:     [-0.28, -0.20, -0.03,  0.16,  0.30,  0.22,  0.03, -0.18],
      elbowY:   [ 0.22,  0.24,  0.28,  0.38,  0.48,  0.42,  0.30,  0.24],
      pelvisY:  [-0.018, -0.028, 0.018, 0.004, -0.018, -0.028, 0.018, 0.004],
      pelvisX:  [-0.006, -0.016, -0.022, -0.012, 0.006, 0.016, 0.022, 0.012],
      pelvisRy: [-0.090, -0.068, -0.014, 0.052, 0.090, 0.068, 0.014, -0.052],
      pelvisRz: [ 0.008, -0.020, -0.038, -0.018, -0.008, 0.020, 0.038, 0.018],
      leanSpine: -0.035, leanChest: -0.020, leanHips: -0.018
    },
    jog: {
      hipX:     [ 0.56,  0.26, -0.06, -0.42, -0.50, -0.12,  0.44,  0.68],
      kneeX:    [-0.16, -0.48, -0.32, -0.24, -0.78, -1.34, -1.08, -0.36],
      footX:    [ 0.10, -0.06,  0.10, -0.18, -0.42, -0.22,  0.02,  0.08],
      toesX:    [ 0.00,  0.00,  0.08,  0.26,  0.36,  0.08,  0.00,  0.00],
      armX:     [-0.48, -0.30,  0.02,  0.36,  0.56,  0.36,  0.02, -0.34],
      elbowY:   [ 0.74,  0.80,  0.92,  1.08,  1.20,  1.08,  0.90,  0.78],
      pelvisY:  [-0.044, -0.066, -0.014, 0.024, -0.044, -0.066, -0.014, 0.024],
      pelvisX:  [-0.004, -0.010, -0.014, -0.006, 0.004, 0.010, 0.014, 0.006],
      pelvisRy: [-0.125, -0.088, -0.012, 0.078, 0.125, 0.088, 0.012, -0.078],
      pelvisRz: [ 0.006, -0.018, -0.028, -0.010, -0.006, 0.018, 0.028, 0.010],
      leanSpine: -0.105, leanChest: -0.075, leanHips: -0.055
    },
    sprint: {
      hipX:     [ 0.76,  0.32, -0.14, -0.64, -0.76, -0.18,  0.66,  0.98],
      kneeX:    [-0.22, -0.60, -0.40, -0.34, -1.04, -1.76, -1.32, -0.44],
      footX:    [ 0.04, -0.08,  0.14, -0.26, -0.52, -0.26,  0.00,  0.04],
      toesX:    [ 0.00,  0.00,  0.12,  0.36,  0.44,  0.10,  0.00,  0.00],
      armX:     [-0.76, -0.46,  0.06,  0.60,  0.88,  0.56,  0.04, -0.54],
      elbowY:   [ 1.08,  1.16,  1.28,  1.44,  1.52,  1.40,  1.24,  1.12],
      pelvisY:  [-0.066, -0.092, -0.022, 0.036, -0.066, -0.092, -0.022, 0.036],
      pelvisX:  [-0.003, -0.007, -0.009, -0.004, 0.003, 0.007, 0.009, 0.004],
      pelvisRy: [-0.175, -0.118, -0.014, 0.108, 0.175, 0.118, 0.014, -0.108],
      pelvisRz: [ 0.005, -0.016, -0.024, -0.008, -0.005, 0.016, 0.024, 0.008],
      leanSpine: -0.195, leanChest: -0.145, leanHips: -0.105
    }
  };

  function sampleGaitChannel(ch, u, jogW, sprintW) {
    const vWalk = sampleCyclic(GAIT_PROFILES.walk[ch], u);
    const vJog  = sampleCyclic(GAIT_PROFILES.jog[ch], u);
    const vSpr  = sampleCyclic(GAIT_PROFILES.sprint[ch], u);
    return lerp(lerp(vWalk, vJog, jogW), vSpr, sprintW);
  }

  async function loadSingleVRM(key, cfg) {
    const libs = window.ZPYG_VRM_LIBS;
    if (!libs) throw new Error('ZPYG_VRM_LIBS 未初始化');
    const { GLTFLoader, THREE_VRM } = libs;

    const loader = new GLTFLoader();
    if (!cfg.isRawGlb) {
      loader.register((parser) => new THREE_VRM.VRMLoaderPlugin(parser));
    }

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

    // 分支 A：标准绑定 GLB 精模（如混元 3D 1:1 东方风成女体，22 根标准人形骨骼，正面对齐 +Z！）
    if (cfg.isRawGlb) {
      const sceneObj = gltf.scene;
      sceneObj.rotation.y = Math.PI;
      sceneObj.traverse((obj) => {
        if (obj.isMesh || obj.isSkinnedMesh) {
          obj.frustumCulled = false;
          obj.castShadow = true;
          obj.receiveShadow = false;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            if (!m) return;
            // 针对二次元日系三渲二通透观感微调材质：柔和微自发光消除死黑阴影、保持原画明快青白金质感！
            if (typeof m.metalness === 'number') m.metalness = Math.min(m.metalness, 0.12);
            if (typeof m.roughness === 'number') m.roughness = Math.max(m.roughness, 0.72);
            if ('envMapIntensity' in m) m.envMapIntensity = 0.65;
            if (m.emissive) {
              m.emissive.setHex(0x363b40);
              m.emissiveIntensity = 0.30;
              m.userData._zpygBaseEmissive = m.emissive.clone();
              loadedMToonMaterials.push(m);
            }
            if (m.map) m.map.anisotropy = 8;
            m.needsUpdate = true;
          });
        }
      });

      sceneObj.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(sceneObj);
      const rawHeight = Math.max(0.5, box.max.y - box.min.y);
      const scale = cfg.targetHeight / rawHeight;
      const minY = box.min.y;

      const rawBoneNameMap = {};
      for (const bName of BONE_NAMES) {
        const node = sceneObj.getObjectByName(bName);
        if (node) rawBoneNameMap[bName] = bName;
      }
      const hipsNode = sceneObj.getObjectByName('hips');
      const restHipsY = hipsNode ? hipsNode.position.y : 0.90;

      return {
        key, vrm: null, scene: sceneObj, isRawGlb: true,
        isAPoseRig: !!cfg.isAPoseRig, armRestZ: cfg.armRestZ || 0,
        scale, minY, groundY: cfg.groundY,
        restHipsY, rawRestHipsY: restHipsY, rawBoneNameMap, heroClaimed: false
      };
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

    if (cfg.isOrientalLady) {
      applyOrientalLadyTextures(vrm);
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

  // 为「青霄仙子·东方风成女体」动态替换三渲二东方青白鎏金 UV 贴图（同时更新 MToon 亮部与阴影贴图！）
  function applyOrientalLadyTextures(vrm) {
    const texLoader = new THREE.TextureLoader();
    const loadTex = (path) => {
      const t = texLoader.load(path);
      t.flipY = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    const texMap = {
      EyeIris_00_EYE:   loadTex('./textures/oriental_iris.png?v=37'),
      Tops_01_CLOTH:    loadTex('./textures/oriental_tops.png?v=37'),
      Bottoms_01_CLOTH: loadTex('./textures/oriental_bottoms.png?v=37'),
      Body_00_SKIN:     loadTex('./textures/oriental_body.png?v=37'),
      Shoes_01_CLOTH:   loadTex('./textures/oriental_shoes.png?v=37')
    };

    vrm.scene.traverse((obj) => {
      if (!obj.isMesh && !obj.isSkinnedMesh) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (!m || !m.name) return;
        // 隐藏校服蓝领结，留出洁净胸口区域精准安放 3D 胸口风元素徽章！
        if (m.name.includes('AccessoryNeck')) {
          m.transparent = true;
          m.opacity = 0;
          m.visible = false;
          m.depthWrite = false;
          return;
        }
        // 长发微调为墨青黑高光质感，与东方仙侠青白金服饰浑然一体
        if (m.name.includes('HairBack') || m.name.includes('Hair_00_HAIR_01')) {
          if (m.color) m.color.setHex(0x16262e);
          if (m.shadeColorFactor) m.shadeColorFactor.setHex(0x0b161d);
        }
        for (const key in texMap) {
          if (m.name.includes(key)) {
            m.map = texMap[key];
            if ('shadeMultiplyTexture' in m && m.shadeMultiplyTexture) {
              m.shadeMultiplyTexture = texMap[key];
            }
            if (key === 'Tops_01_CLOTH' || key === 'Bottoms_01_CLOTH' || key === 'Shoes_01_CLOTH') {
              if (m.shadeColorFactor) m.shadeColorFactor.setHex(0xb8d4d2);
            }
            m.needsUpdate = true;
            break;
          }
        }
      });
    });
  }

  // 构建「青霄仙子·东方风成女体」全套立体 3D 仙侠服饰与配饰（独立拆件、实体厚度、动态物理飘动！）
  function buildOrientalLadyOutfitAndAccessories(vrm) {
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe6be68, metalness: 0.86, roughness: 0.22, envMapIntensity: 1.55
    });
    const jadeMat = new THREE.MeshStandardMaterial({
      color: 0x2dd4bf, emissive: 0x14b8a6, emissiveIntensity: 1.55,
      metalness: 0.15, roughness: 0.14
    });
    const jadeDarkMat = new THREE.MeshStandardMaterial({
      color: 0x144a4e, roughness: 0.52, metalness: 0.16, side: THREE.DoubleSide
    });
    const jadeMidMat = new THREE.MeshStandardMaterial({
      color: 0x267674, roughness: 0.48, metalness: 0.14, side: THREE.DoubleSide
    });
    const ivorySilkMat = new THREE.MeshStandardMaterial({
      color: 0xf7f4ec, roughness: 0.58, metalness: 0.04, side: THREE.DoubleSide
    });
    const ribbonSilkMat = new THREE.MeshStandardMaterial({
      color: 0x99f6e4, emissive: 0x2dd4bf, emissiveIntensity: 0.22,
      roughness: 0.28, metalness: 0.08, transparent: true, opacity: 0.58,
      depthWrite: false, side: THREE.DoubleSide
    });

    const animHandles = { swallowtails: [], ribbons: [], tassel: null, visionGem: null };

    // 1. 7头身成女体头身比精修（轻微收小头部至 0.915，立显高挑优雅 170cm 成女气场！）
    const rawHead = vrm.humanoid.getRawBoneNode('head');
    if (rawHead) rawHead.scale.setScalar(0.915);

    // 2. 【胸口核心风元素徽章 · 神之眼式立体宝石镶嵌结构】（挂载于 upperChest 正中锁骨下方）
    const rawUpperChest = vrm.humanoid.getRawBoneNode('upperChest') || vrm.humanoid.getRawBoneNode('chest');
    if (rawUpperChest) {
      const emblem = new THREE.Group();
      emblem.name = 'Accessories_ChestElementalEmblem';
      emblem.position.set(0, 0.052, -0.097);
      emblem.rotation.x = -0.16;

      // 八角鎏金莲台底座（保留清晰体块厚度）
      const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.041, 0.012, 8), goldMat);
      bezel.rotation.x = Math.PI / 2;
      bezel.rotation.y = Math.PI / 8;
      // 内嵌黛青玉圈
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.0045, 8, 16), jadeDarkMat);
      innerRing.position.z = -0.004;
      // 四向鎏金云纹莲瓣扣爪
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        const prong = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.022, 4), goldMat);
        prong.position.set(Math.sin(a) * 0.038, Math.cos(a) * 0.038, -0.003);
        prong.rotation.z = -a;
        emblem.add(prong);
      }
      // 菱面发光青翠风核宝石
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.023, 1), jadeMat);
      gem.scale.set(1.0, 1.12, 0.48);
      gem.position.z = -0.007;
      // 宝石中心鎏金风纹浮雕
      const crest = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0022, 6, 12), goldMat);
      crest.position.z = -0.016;
      const topBead = new THREE.Mesh(new THREE.OctahedronGeometry(0.007, 0), goldMat);
      topBead.position.set(0, 0.048, -0.004);
      emblem.add(bezel, innerRing, gem, crest, topBead);
      rawUpperChest.add(emblem);
      animHandles.visionGem = gem;

      // 3. 【飞天薄纱披帛飘带】（扁平真丝带截面 + 优雅贴肩 S 型弧线，轻盈通透绝不显粗硬！）
      const buildFlatRibbonGeo = (curvePts, widthStart, widthEnd, segs) => {
        const curve = new THREE.CatmullRomCurve3(curvePts);
        const pos = [], nrm = [], uv = [], idx = [];
        const pts = curve.getPoints(segs);
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const p = pts[i];
          const tang = curve.getTangent(t).normalize();
          // 丝带展宽方向保持轻柔斜展，呈现仙侠薄纱自然翻折感
          const sideVec = new THREE.Vector3(0, 0, 1).cross(tang);
          if (sideVec.lengthSq() < 0.01) sideVec.set(1, 0, 0);
          sideVec.normalize();
          const halfW = lerp(widthStart, widthEnd, t) * 0.5;
          const pL = p.clone().addScaledVector(sideVec, -halfW);
          const pR = p.clone().addScaledVector(sideVec,  halfW);
          const n = tang.clone().cross(sideVec).normalize();
          pos.push(pL.x, pL.y, pL.z, pR.x, pR.y, pR.z);
          nrm.push(n.x, n.y, n.z, n.x, n.y, n.z);
          uv.push(0, t, 1, t);
          if (i < segs) {
            const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
            idx.push(a, c, b, b, c, d);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        return geo;
      };

      [-1, 1].forEach((side) => {
        const ribRoot = new THREE.Group();
        ribRoot.name = side < 0 ? 'Accessories_Ribbon_L' : 'Accessories_Ribbon_R';
        ribRoot.position.set(side * 0.075, 0.055, 0.068);
        // 贴合肩背与手肘的纤巧扁平薄纱披帛拱弧（告别粗管感！）
        const archPts = [
          new THREE.Vector3(0, -0.01, 0.01),
          new THREE.Vector3(side * 0.085, 0.058, 0.005),
          new THREE.Vector3(side * 0.148, 0.018, -0.032),
          new THREE.Vector3(side * 0.168, -0.095, -0.005)
        ];
        const archMesh = new THREE.Mesh(buildFlatRibbonGeo(archPts, 0.024, 0.040, 18), ribbonSilkMat);
        ribRoot.add(archMesh);

        // 下垂三段柔顺 S 曲线渐变薄纱尾带（无突兀硬横杠，自然收尖飘逸！）
        const segs = [];
        let parentNode = ribRoot;
        let anchorPos = new THREE.Vector3(side * 0.168, -0.095, -0.005);
        for (let s = 0; s < 3; s++) {
          const piv = new THREE.Group();
          piv.position.copy(anchorPos);
          const len = 0.21 - s * 0.015;
          const wTop = 0.040 + s * 0.010;
          const wBot = s === 2 ? 0.004 : (0.052 + s * 0.010);
          const swayX = side * (s === 0 ? 0.015 : (s === 1 ? 0.028 : 0.018));
          const segPts = [
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(swayX * 0.5, -len * 0.5, 0.018),
            new THREE.Vector3(swayX, -len, 0.006)
          ];
          const pMesh = new THREE.Mesh(buildFlatRibbonGeo(segPts, wTop, wBot, 8), ribbonSilkMat);
          pMesh.rotation.y = side * 0.28;
          piv.add(pMesh);
          parentNode.add(piv);
          segs.push(piv);
          parentNode = piv;
          anchorPos = new THREE.Vector3(swayX, -len, 0.006);
        }
        rawUpperChest.add(ribRoot);
        animHandles.ribbons.push({ side, segs });
      });
    }

    // 4. 【不对称左侧广袖】（实体双层月白+黛青鎏金广袖，挂载于 leftLowerArm 沿 -X 自然舒展！）
    const rawLeftForearm = vrm.humanoid.getRawBoneNode('leftLowerArm');
    if (rawLeftForearm) {
      const sleeveGrp = new THREE.Group();
      sleeveGrp.name = 'Outfit_Top_AsymWideLeftSleeve';
      // 外层月白丝绸宽袖筒
      const outerSlv = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.044, 0.21, 18, 1, true), ivorySilkMat);
      outerSlv.rotation.z = Math.PI / 2;
      outerSlv.position.set(-0.115, -0.010, 0);
      // 黛青阔袖口边
      const cuffTeal = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.088, 0.052, 18, 1, true), jadeDarkMat);
      cuffTeal.rotation.z = Math.PI / 2;
      cuffTeal.position.set(-0.195, -0.014, 0);
      // 鎏金袖缘包边环
      const cuffGold = new THREE.Mesh(new THREE.TorusGeometry(0.104, 0.0055, 8, 20), goldMat);
      cuffGold.rotation.y = Math.PI / 2;
      cuffGold.position.set(-0.218, -0.015, 0);
      const midGold = new THREE.Mesh(new THREE.TorusGeometry(0.087, 0.0045, 8, 20), goldMat);
      midGold.rotation.y = Math.PI / 2;
      midGold.position.set(-0.168, -0.012, 0);
      sleeveGrp.add(outerSlv, cuffTeal, cuffGold, midGold);
      rawLeftForearm.add(sleeveGrp);
    }

    // 5. 【不对称右侧紧身黛青鎏金护腕】（挂载于 rightLowerArm 沿 +X 干练持剑！）
    const rawRightForearm = vrm.humanoid.getRawBoneNode('rightLowerArm');
    if (rawRightForearm) {
      const bracerGrp = new THREE.Group();
      bracerGrp.name = 'Outfit_Top_AsymRightBracer';
      const bracerBody = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.185, 14), jadeDarkMat);
      bracerBody.rotation.z = -Math.PI / 2;
      bracerBody.position.set(0.11, 0, 0);
      const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.0045, 8, 16), goldMat);
      ring1.rotation.y = Math.PI / 2; ring1.position.set(0.025, 0, 0);
      const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.005, 8, 16), goldMat);
      ring2.rotation.y = Math.PI / 2; ring2.position.set(0.195, 0, 0);
      const gemStud = new THREE.Mesh(new THREE.OctahedronGeometry(0.009, 0), jadeMat);
      gemStud.position.set(0.16, 0.038, 0);
      bracerGrp.add(bracerBody, ring1, ring2, gemStud);
      rawRightForearm.add(bracerGrp);
    }

    // 6. 【双肩鎏金云肩饰片】
    const rawLUp = vrm.humanoid.getRawBoneNode('leftUpperArm');
    const rawRUp = vrm.humanoid.getRawBoneNode('rightUpperArm');
    [[-1, rawLUp], [1, rawRUp]].forEach(([side, bone]) => {
      if (!bone) return;
      const paul = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), jadeMidMat);
      paul.scale.set(1.15, 0.55, 0.95);
      paul.position.set(side * 0.032, 0.038, 0);
      paul.rotation.z = -side * 0.35;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.004, 6, 14), goldMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(0, 0.008, 0);
      paul.add(rim);
      bone.add(paul);
    });

    // 7. 【腰间立体玉扣、玉佩流苏 + 四片多层不对称燕尾仙侠长摆】（挂载于 hips，零穿模物理摆动！）
    const rawHips = vrm.humanoid.getRawBoneNode('hips');
    if (rawHips) {
      // 腰前八角金玉扣
      const waistBuckle = new THREE.Group();
      waistBuckle.name = 'Accessories_WaistJadeBuckle';
      waistBuckle.position.set(-0.025, 0.095, -0.136);
      const wGold = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.032, 0.012, 8), goldMat);
      wGold.rotation.x = Math.PI / 2;
      const wGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.017, 0), jadeMat);
      wGem.scale.set(1, 1, 0.55); wGem.position.z = -0.007;
      waistBuckle.add(wGold, wGem);

      // 悬垂玉佩与青色丝绸流苏（可动态摆动）
      const tasselPivot = new THREE.Group();
      tasselPivot.position.set(0, -0.028, -0.008);
      const jBead = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 8), jadeMat);
      jBead.position.y = -0.025;
      const tCap = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.018, 8), goldMat);
      tCap.position.y = -0.048;
      const tBody = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.018, 0.135, 10), jadeMidMat);
      tBody.position.y = -0.120;
      tasselPivot.add(jBead, tCap, tBody);
      waistBuckle.add(tasselPivot);
      rawHips.add(waistBuckle);
      animHandles.tassel = tasselPivot;

      // 多层独立燕尾裙摆工厂（带立体厚度、金边云纹，外扩避开裙身与大腿，随行走/风速摆动！）
      const makePanel = (name, x, y, z, rotY, tiltX, tiltZ, wTop, wBot, len, mat, tipLen) => {
        const piv = new THREE.Group();
        piv.name = name;
        piv.position.set(x, y, z);
        piv.rotation.set(tiltX, rotY, tiltZ);
        const sh = new THREE.Shape();
        sh.moveTo(-wTop * 0.5, 0);
        sh.lineTo( wTop * 0.5, 0);
        sh.lineTo( wBot * 0.5, -len);
        if (tipLen > 0) sh.lineTo(0, -len - tipLen);
        sh.lineTo(-wBot * 0.5, -len);
        sh.closePath();
        const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.0045, bevelEnabled: false });
        geo.translate(0, 0, -0.0022);
        const mesh = new THREE.Mesh(geo, mat);
        // 底部鎏金镶边
        const border = new THREE.Mesh(new THREE.BoxGeometry(wBot * 0.94, 0.012, 0.007), goldMat);
        border.position.set(0, -len + 0.012, 0);
        mesh.add(border);
        piv.add(mesh);
        rawHips.add(piv);
        animHandles.swallowtails.push({ piv, baseRx: tiltX, baseRz: tiltZ, phase: x * 4 + z * 3 });
      };

      // 前斜不对称黛青织金垂襟（偏向右侧，露出一侧月白裙摆）
      makePanel('Outfit_Bottom_FrontApron', -0.025, 0.065, -0.142, 0.14, -0.15, -0.04, 0.095, 0.135, 0.34, jadeDarkMat, 0.08);
      // 左/右双侧翼月白金纹长摆
      makePanel('Outfit_Bottom_WingL', -0.165, 0.055, -0.01, -Math.PI * 0.50, 0.0, -0.22, 0.11, 0.18, 0.42, ivorySilkMat, 0.09);
      makePanel('Outfit_Bottom_WingR',  0.165, 0.055, -0.01,  Math.PI * 0.50, 0.0,  0.22, 0.11, 0.18, 0.42, ivorySilkMat, 0.09);
      // 后方标志性双开叉青绿燕尾仙摆（垂至小腿肚，高辨识度剪影！）
      makePanel('Outfit_Bottom_SwallowtailL', -0.095, 0.060, 0.125, -0.26, 0.20, -0.12, 0.125, 0.185, 0.62, jadeMidMat, 0.14);
      makePanel('Outfit_Bottom_SwallowtailR',  0.095, 0.060, 0.125,  0.26, 0.20,  0.12, 0.125, 0.185, 0.62, jadeMidMat, 0.14);
    }

    // 8. 【金玉凤凰发冠、斜插步摇发簪 + 青玉水滴耳坠】（挂载于 head）
    if (rawHead) {
      const crown = new THREE.Group();
      crown.name = 'Accessories_PhoenixHairpin';
      crown.position.set(0, 0.215, 0.025);
      // 鎏金莲瓣发冠
      const crownCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.018, 0), jadeMat);
      crownCore.scale.set(0.9, 1.3, 0.6);
      crownCore.position.set(0, 0.018, -0.022);
      const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.058, 4), goldMat);
      wingL.position.set(-0.032, 0.024, -0.018); wingL.rotation.z = 0.68;
      const wingR = wingL.clone(); wingR.position.x = 0.032; wingR.rotation.z = -0.68;
      // 斜插鎏金玉簪杆
      const pinRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0032, 0.0022, 0.27, 8), goldMat);
      pinRod.rotation.z = Math.PI * 0.44;
      pinRod.position.set(0.01, 0.016, -0.01);
      // 簪尾凤羽金饰 + 垂落青玉步摇珠
      const pinOrn = new THREE.Mesh(new THREE.OctahedronGeometry(0.016, 0), goldMat);
      pinOrn.scale.set(1.4, 0.7, 0.6);
      pinOrn.position.set(-0.122, 0.042, -0.01);
      const dropPearl = new THREE.Mesh(new THREE.ConeGeometry(0.007, 0.022, 6), jadeMat);
      dropPearl.rotation.x = Math.PI;
      dropPearl.position.set(-0.126, 0.004, -0.01);
      crown.add(crownCore, wingL, wingR, pinRod, pinOrn, dropPearl);
      rawHead.add(crown);

      // 双侧青玉水滴耳坠
      [-1, 1].forEach((side) => {
        const ear = new THREE.Group();
        ear.position.set(side * 0.084, 0.022, -0.015);
        const stud = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 6, 6), goldMat);
        const drop = new THREE.Mesh(new THREE.OctahedronGeometry(0.0085, 0), jadeMat);
        drop.scale.set(0.65, 1.55, 0.65);
        drop.position.y = -0.018;
        ear.add(stud, drop);
        rawHead.add(ear);
      });
    }

    return animHandles;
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

  function applyRelaxedFingers(bones, curlAmount, rightGrip = false) {
    const c = clamp(curlAmount, 0, 1.85);
    // 真实人手自然并拢 + 梯度微蜷（Proximal.y 内收消除 VRM 默认海星式张指，食指->小指柔和递进弯曲！）
    // [名称, 内收角Y(左正右负向中指靠拢), 近节Z, 中节Z, 远节Z]
    const fingerSpecs = [
      ['Index',   0.10, 0.42, 0.52, 0.34],
      ['Middle',  0.00, 0.52, 0.64, 0.42],
      ['Ring',   -0.08, 0.64, 0.76, 0.50],
      ['Little', -0.15, 0.76, 0.88, 0.58]
    ];
    const rCurl = rightGrip ? 1.55 : c;
    const addFactor = clamp(c, 0.4, 1.0);
    for (const [f, addY, p1, p2, p3] of fingerSpecs) {
      const lP = bones['left' + f + 'Proximal'];
      const lI = bones['left' + f + 'Intermediate'];
      const lD = bones['left' + f + 'Distal'];
      if (lP) lP.rotation.set(0, addY * addFactor, p1 * c);
      if (lI) lI.rotation.set(0, 0, p2 * c);
      if (lD) lD.rotation.set(0, 0, p3 * c);

      const rP = bones['right' + f + 'Proximal'];
      const rI = bones['right' + f + 'Intermediate'];
      const rD = bones['right' + f + 'Distal'];
      if (rP) rP.rotation.set(0, -addY * (rightGrip ? 1.0 : addFactor), -p1 * rCurl);
      if (rI) rI.rotation.set(0, 0, -p2 * rCurl);
      if (rD) rD.rotation.set(0, 0, -p3 * rCurl);
    }
    // 拇指严格正运动学贴合：自然下垂顺贴食指前内侧（彻底消除侧视拇指前翘缝隙！）；握武器时环扣剑柄！
    const lTh = clamp(c, 0.3, 1.35);
    if (bones.leftThumbProximal)      bones.leftThumbProximal.rotation.set(-0.05 * lTh,  0.74 * lTh,  0.11 * lTh);
    if (bones.leftThumbIntermediate)  bones.leftThumbIntermediate.rotation.set(0,        0.27 * lTh,  0.20 * lTh);
    if (bones.leftThumbDistal)        bones.leftThumbDistal.rotation.set(0,              0.16 * lTh,  0.16 * lTh);
    if (rightGrip) {
      if (bones.rightThumbProximal)     bones.rightThumbProximal.rotation.set(-0.18, -0.50, -0.44);
      if (bones.rightThumbIntermediate) bones.rightThumbIntermediate.rotation.set(0,   -0.24, -0.38);
      if (bones.rightThumbDistal)       bones.rightThumbDistal.rotation.set(0,         -0.12, -0.28);
    } else {
      if (bones.rightThumbProximal)     bones.rightThumbProximal.rotation.set(-0.05 * lTh, -0.74 * lTh, -0.11 * lTh);
      if (bones.rightThumbIntermediate) bones.rightThumbIntermediate.rotation.set(0,       -0.27 * lTh, -0.20 * lTh);
      if (bones.rightThumbDistal)       bones.rightThumbDistal.rotation.set(0,             -0.16 * lTh, -0.16 * lTh);
    }
  }

  // =========================================================================
  // 三主角专属原神风 3D 武器工坊（剑刃朝 -Z 方向，柄心位于原点，精准握于右手掌心！）
  // boy: 苍穹风华·风系长剑 | girlA: 霜月流光·紫霜太刀 | girlB: 星辉权杖·元素法杖
  // =========================================================================
  function buildHeroWeapon(tplKey) {
    const grp = new THREE.Group();
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.90, roughness: 0.16, envMapIntensity: 1.65 });
    const goldMat  = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.24, envMapIntensity: 1.45 });
    const wrapMat  = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.10 });
    let spinPart = null;
    let accentHex = 0x38bdf8;

    if (tplKey === 'orientalLady') {
      // 【青霄玉剑 · 东方仙侠青玉鎏金长剑】
      accentHex = 0x2dd4bf;
      const jadeGlowMat = new THREE.MeshStandardMaterial({ color: 0x99f6e4, emissive: 0x2dd4bf, emissiveIntensity: 1.85, roughness: 0.14 });
      const tealWrapMat = new THREE.MeshStandardMaterial({ color: 0x134e4a, roughness: 0.66, metalness: 0.12 });
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.25, 10), tealWrapMat);
      hilt.rotation.x = Math.PI / 2; hilt.position.z = 0.05;
      const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), jadeGlowMat);
      pommel.position.z = 0.185;
      // 东方云纹莲花鎏金剑格
      const guardC = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 0.032, 8), goldMat);
      guardC.rotation.x = Math.PI / 2; guardC.position.z = -0.085;
      const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.11, 4), goldMat);
      wingL.rotation.z = Math.PI * 0.42; wingL.position.set(-0.075, 0, -0.095);
      const wingR = wingL.clone(); wingR.rotation.z = -Math.PI * 0.42; wingR.position.x = 0.075;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024, 0), jadeGlowMat);
      gem.position.z = -0.092;
      // 纤长明镜双刃仙剑身 + 青翠灵纹剑脊
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.010, 0.90), steelMat);
      blade.position.z = -0.55; blade.castShadow = true;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.19, 4), steelMat);
      tip.rotation.x = -Math.PI / 2; tip.rotation.z = Math.PI / 4; tip.scale.set(1.18, 0.22, 1.0); tip.position.z = -1.09;
      const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.014, 0.78), jadeGlowMat);
      fuller.position.z = -0.51;
      grp.add(hilt, pommel, guardC, wingL, wingR, gem, blade, tip, fuller);
    } else if (tplKey === 'boy') {
      // 【苍穹风华 · 单手长剑】
      accentHex = 0x38bdf8;
      const glowMat = new THREE.MeshStandardMaterial({ color: 0xa5f3fc, emissive: 0x38bdf8, emissiveIntensity: 1.75, roughness: 0.15 });
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.24, 10), wrapMat);
      hilt.rotation.x = Math.PI / 2; hilt.position.z = 0.04;
      const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), glowMat);
      pommel.position.z = 0.175;
      // 展翼金纹护手
      const guardC = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.042), goldMat);
      guardC.position.z = -0.085;
      const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.055), goldMat);
      wingL.position.set(-0.125, 0, -0.11); wingL.rotation.y = 0.42;
      const wingR = wingL.clone(); wingR.position.x = 0.125; wingR.rotation.y = -0.42;
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), glowMat);
      gem.position.z = -0.085;
      // 修长双刃精钢剑身 + 青蓝风元素血槽流光
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.012, 0.86), steelMat);
      blade.position.z = -0.53; blade.castShadow = true;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.18, 4), steelMat);
      tip.rotation.x = -Math.PI / 2; tip.rotation.z = Math.PI / 4; tip.scale.set(1.2, 0.24, 1.0); tip.position.z = -1.05;
      const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.72), glowMat);
      fuller.position.z = -0.48;
      grp.add(hilt, pommel, guardC, wingL, wingR, gem, blade, tip, fuller);
    } else if (tplKey === 'girlA') {
      // 【霜月流光 · 优雅太刀】
      accentHex = 0xc084fc;
      const glowMat = new THREE.MeshStandardMaterial({ color: 0xf3e8ff, emissive: 0xa855f7, emissiveIntensity: 1.80, roughness: 0.14 });
      const tsukaMat = new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.68 });
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.29, 10), tsukaMat);
      hilt.rotation.x = Math.PI / 2; hilt.position.z = 0.06;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.03, 10), goldMat);
      cap.rotation.x = Math.PI / 2; cap.position.z = 0.21;
      // 精致镂空圆形金锷（Tsuba）
      const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.014, 16), goldMat);
      tsuba.rotation.x = Math.PI / 2; tsuba.position.z = -0.09;
      // 优雅微弧三段太刀刃 + 紫霞流光刃纹
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.038, 0.42), steelMat);
      b1.position.set(0, 0.002, -0.30); b1.castShadow = true;
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.035, 0.40), steelMat);
      b2.position.set(0, 0.016, -0.70); b2.rotation.x = 0.05; b2.castShadow = true;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.18, 4), steelMat);
      tip.rotation.x = -Math.PI / 2 + 0.08; tip.scale.set(0.32, 1.0, 1.0); tip.position.set(0, 0.032, -0.98);
      const edgeGlow = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.010, 0.80), glowMat);
      edgeGlow.position.set(0, -0.004, -0.50); edgeGlow.rotation.x = 0.026;
      grp.add(hilt, cap, tsuba, b1, b2, tip, edgeGlow);
    } else {
      // 【星辉权杖 · 天体元素法杖】
      accentHex = 0xfacc15;
      const glowMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfacc15, emissiveIntensity: 1.95, roughness: 0.12 });
      const shaftMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.55, roughness: 0.25 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 1.48, 12), shaftMat);
      shaft.rotation.x = Math.PI / 2; shaft.position.z = -0.36; shaft.castShadow = true;
      const ringBot = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.012, 0.10, 10), goldMat);
      ringBot.rotation.x = Math.PI / 2; ringBot.position.z = 0.40;
      const crownBase = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.12, 8), goldMat);
      crownBase.rotation.x = -Math.PI / 2; crownBase.position.z = -1.10;
      // 杖顶自旋金环 + 悬浮发光星晶核心！
      spinPart = new THREE.Group();
      spinPart.position.z = -1.25;
      const outerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.014, 10, 28), goldMat);
      const innerHalo = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.009, 8, 24), goldMat);
      innerHalo.rotation.y = Math.PI / 3;
      const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), glowMat);
      spinPart.add(outerHalo, innerHalo, starCore);
      grp.add(shaft, ringBot, crownBase, spinPart);
    }

    return { mesh: grp, spinPart, accentHex };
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

    if (tpl.isRawGlb) {
      if (isHero && !tpl.heroClaimed) {
        tpl.heroClaimed = true;
        modelScene = tpl.scene;
      } else {
        const { SkeletonUtils } = window.ZPYG_VRM_LIBS;
        modelScene = SkeletonUtils.clone(tpl.scene);
      }
      for (const bName of BONE_NAMES) {
        const found = modelScene.getObjectByName(bName);
        if (found) {
          found.rotation.order = 'XYZ';
          bones[bName] = found;
        }
      }
      restHipsY = tpl.restHipsY;
    } else if (isHero && !tpl.heroClaimed) {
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

    // 为四位主角挂载专属原神武器（右手握持 / 背部浮空双形态随时切换！）
    let weaponCtrl = null;
    if (isHero && (vrmInstance || tpl.isRawGlb)) {
      const rawHand = vrmInstance
        ? vrmInstance.humanoid.getRawBoneNode('rightHand')
        : bones.rightHand;
      const rawChest = vrmInstance
        ? (vrmInstance.humanoid.getRawBoneNode('chest') || vrmInstance.humanoid.getRawBoneNode('spine'))
        : (bones.chest || bones.spine);
      if (rawHand && rawChest) {
        const wBuilt = buildHeroWeapon(tplKey);
        const handAnchor = new THREE.Group();
        // 正运动学精准解算右手掌心握持姿态：
        // orientalLady (A-Pose 精模): 右手坐标 -Z 朝前，剑刃斜指前下方 (+0.18, -0.48, -0.86)
        // boy 长剑 / girlA 太刀：剑刃朝正前下方；girlB 星辉权杖：杖顶星环高举朝正前上方！
        if (tpl.isAPoseRig) {
          handAnchor.position.set(0.036, -0.048, -0.008);
          handAnchor.rotation.set(-0.34, -0.22, 0.0);
        } else if (tplKey === 'girlB') {
          handAnchor.position.set(0.078, -0.032, -0.012);
          handAnchor.rotation.set(0.524, 0.785, 0.0);
        } else if (tplKey === 'girlA') {
          handAnchor.position.set(0.082, -0.036, -0.010);
          handAnchor.rotation.set(0.349, -0.873, -1.571);
        } else {
          handAnchor.position.set(0.082, -0.036, -0.010);
          handAnchor.rotation.set(0.349, -0.873, 0.0);
        }
        rawHand.add(handAnchor);

        const backAnchor = new THREE.Group();
        // 原神同款背部浮空斜背：剑柄在右肩后上方、剑身斜向背心左下方（绝不朝天竖成天线！）
        backAnchor.position.set(0.06, tpl.isAPoseRig ? 0.16 : 0.24, tpl.isAPoseRig ? 0.20 : 0.22);
        backAnchor.rotation.set(-Math.PI * 0.56, 0.14, 0.52);
        rawChest.add(backAnchor);

        handAnchor.add(wBuilt.mesh);
        weaponCtrl = {
          mesh: wBuilt.mesh,
          spinPart: wBuilt.spinPart,
          accentHex: wBuilt.accentHex,
          handAnchor,
          backAnchor,
          drawn: true
        };
      }
    }

    root.userData.rig = {
      tplKey, isGirl, isHero, vrm: vrmInstance, isAPoseRig: !!tpl.isAPoseRig, armRestZ: tpl.armRestZ || 0,
      modelHolder, baseHolderY, contactShadow, bones, restHipsY,
      weaponCtrl, orientalAnim: null,
      smooth: {
        moveW: 0,
        jogW: 0,
        runW: 0,
        dashW: 0,
        airBlend: 0,
        sitBlend: 0,
        swimBlend: 0,
        swimPitch: 0,
        waveBlend: 0,
        cheerBlend: 0,
        attackBlend: 0,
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
      attackTime = 0,
      attackDuration = 0.46,
      attackCombo = 0,
      isSitting = false,
      isSwimming = false,
      lookAtYaw = null
    } = params;

    const B = rig.bones;
    const S = rig.smooth;
    const isGirl = rig.isGirl;
    const restHipsY = rig.restHipsY;

    // 1. 三档丝滑步态权重：漫步 (0..3.4 m/s) -> 原神轻跑 (3.4..7.6 m/s) -> 原神疾跑 (7.6+ m/s)
    const tgtMove = clamp((horizSpeed - 0.18) / 1.45, 0, 1);
    const tgtJog  = clamp((horizSpeed - 2.9) / 2.0, 0, 1);
    const tgtRun  = isRunning ? clamp((horizSpeed - 6.4) / 4.2, 0, 1) : clamp((horizSpeed - 7.8) / 4.0, 0, 1);
    const tgtDash = (dashTime > 0 && rollTime <= 0) ? clamp(dashTime / 0.14, 0, 1) : 0;
    const rawAir = (onGround || rollTime > 0 || isSwimming) ? 0 : 1;
    const rawSit = (isSitting && onGround && horizSpeed < 0.25 && rollTime <= 0 && !isSwimming) ? 1 : 0;
    const rawSwim = (isSwimming && rollTime <= 0) ? 1 : 0;
    const rawWave = (waveTime > 0 && !isSitting && rollTime <= 0 && !isSwimming) ? clamp(Math.min(waveTime * 3.2, (2.2 - waveTime) * 4.5 + 0.35), 0, 1) : 0;
    const rawCheer = (cheerTime > 0 && !isSitting && rollTime <= 0 && !isSwimming) ? clamp(Math.min(cheerTime * 3.2, (1.95 - cheerTime) * 4.5 + 0.35), 0, 1) : 0;

    if (onGround && !S.wasOnGround) S.landSquash = 1.0;
    S.wasOnGround = onGround;
    S.landSquash = Math.max(0, S.landSquash - safeDt * 5.0);

    const kMix = 1 - Math.exp(-11.5 * safeDt);
    S.moveW      += (tgtMove  - S.moveW)      * kMix;
    S.jogW       += (tgtJog   - S.jogW)       * kMix;
    S.runW       += (tgtRun   - S.runW)       * kMix;
    S.dashW      += (tgtDash  - S.dashW)      * (1 - Math.exp(-18.0 * safeDt));
    S.airBlend   += (rawAir   - S.airBlend)   * (1 - Math.exp(-15.0 * safeDt));
    S.sitBlend   += (rawSit   - S.sitBlend)   * (1 - Math.exp(-9.0 * safeDt));
    S.swimBlend  += (rawSwim  - S.swimBlend)  * (1 - Math.exp(-8.5 * safeDt));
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

      const aRest = rig.armRestZ || 0;
      setRotSmooth(B.leftShoulder,  0, 0, 0.08 * tuckW, kRoll);
      setRotSmooth(B.rightShoulder, 0, 0, -0.08 * tuckW, kRoll);
      setRotSmooth(B.leftUpperArm,  lerp(1.16, -0.42, recoverW), 0.12 * tuckW,  lerp(1.22, 1.15, recoverW) - aRest, kRoll);
      setRotSmooth(B.rightUpperArm, lerp(1.12,  0.55, recoverW), -0.12 * tuckW, lerp(-1.22, -1.15, recoverW) + aRest, kRoll);
      if (rig.isAPoseRig) {
        const lEl = lerp(1.15, 0.55, recoverW);
        const rEl = lerp(1.15, 0.85, recoverW);
        setRotSmooth(B.leftLowerArm,  lEl * 0.78, -lEl * 0.35, 0, kRoll);
        setRotSmooth(B.rightLowerArm, rEl * 0.78,  rEl * 0.35, 0, kRoll);
      } else {
        setRotSmooth(B.leftLowerArm,  0, lerp(-1.46, -0.75, recoverW), 0, kRoll);
        setRotSmooth(B.rightLowerArm, 0, lerp( 1.46,  1.15, recoverW), 0, kRoll);
      }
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
    // 核心动作主干：八相位生物力学样条曲线（漫步 / 原神轻跑 / 原神疾跑 / 瞬时冲刺爆发）
    // 彻底修正骨盆高低颠倒、支撑脚重心错相与后蹬僵直木偶腿！
    // =========================================================================
    const mw = S.moveW;
    const jw = S.jogW;
    const rw = S.runW;
    const dw = S.dashW;
    const breath = Math.sin(elapsed * 1.85);
    const idleShift = Math.sin(elapsed * 0.72);

    // 归一化步态周期 uL ∈ [0, 1)，右腿严格半周期镜像 uR = (uL + 0.5) % 1
    const uL = phase / (Math.PI * 2);
    const uR = uL + 0.5;
    // 上肢摆臂微滞后 0.035 周期，呈现真实人体惯性跟随感！
    const uArmL = uL - 0.035;
    const uArmR = uR - 0.035;

    // 2. 骨盆基准高度与支撑脚重心偏移（绝对值计算！落脚最低、支撑最高，绝不漂浮或倒置！）
    const locoBob  = sampleGaitChannel('pelvisY', uL, jw, rw) * mw;
    const swayAmp  = isGirl ? 1.18 : 0.82;
    const locoSway = sampleGaitChannel('pelvisX', uL, jw, rw) * swayAmp * mw;
    const dashDip  = -0.082 * dw;
    const landDip  = -Math.sin(S.landSquash * Math.PI) * 0.095;
    const idleBreathY = breath * 0.005 * (1 - mw);

    let targetHipsXPos = ((0.014 + idleShift * 0.008) * (1 - mw)) + locoSway;
    let targetHipsYPos = restHipsY + idleBreathY + locoBob + dashDip + landDip;
    let targetHipsZPos = 0;

    // 3. 躯干 / 脊柱 / 胸腔反旋与抬头（静止时自然微侧重心 Contrapposto，像真人一样松弛不僵硬！）
    const stormLean = weatherState.stormFactor * 0.06;
    const leanHips  = lerp(lerp(GAIT_PROFILES.walk.leanHips,  GAIT_PROFILES.jog.leanHips,  jw), GAIT_PROFILES.sprint.leanHips,  rw) * mw;
    const leanSpine = lerp(lerp(GAIT_PROFILES.walk.leanSpine, GAIT_PROFILES.jog.leanSpine, jw), GAIT_PROFILES.sprint.leanSpine, rw) * mw;
    const leanChest = lerp(lerp(GAIT_PROFILES.walk.leanChest, GAIT_PROFILES.jog.leanChest, jw), GAIT_PROFILES.sprint.leanChest, rw) * mw;

    const pelRy = sampleGaitChannel('pelvisRy', uL, jw, rw) * (isGirl ? 1.15 : 0.92) * mw;
    const pelRz = sampleGaitChannel('pelvisRz', uL, jw, rw) * (isGirl ? 1.25 : 0.80) * mw;

    let hipsRx = leanHips - 0.15 * dw;
    let hipsRy = pelRy - 0.04 * (1 - mw);
    let hipsRz = (0.022 - idleShift * 0.010) * (1 - mw) + pelRz - S.turnLean * 0.40 * mw;

    let spineRx = leanSpine - 0.22 * dw - stormLean - Math.sin(S.landSquash * Math.PI) * 0.10;
    let spineRy = -pelRy * 0.65 + 0.03 * (1 - mw);
    let spineRz = -hipsRz * 0.65;

    let chestRx = leanChest - 0.16 * dw + breath * 0.016 * (1 - mw);
    let chestRy = -pelRy * 0.82;
    let chestRz = -hipsRz * 0.35;

    // 头部稳稳水平注视前方，完全抵消躯干前倾与左右微摆
    const counterPitch = -(hipsRx + spineRx + chestRx) * 0.86;
    let neckRx = counterPitch * 0.48;
    let neckRy = -chestRy * 0.38;
    let neckRz = -S.turnLean * 0.18 * mw;

    let headRx = counterPitch * 0.52 + breath * 0.012 * (1 - mw);
    let headRy = -chestRy * 0.36 + (lookAtYaw !== null && lookAtYaw !== undefined ? clamp(lookAtYaw, -0.72, 0.72) : (-0.035 * (1 - mw)));
    let headRz = (0.026 + idleShift * 0.014) * (1 - mw) - S.turnLean * 0.22 * mw;

    // 4. 下肢八相位生物力学样条采样（静止时左膝微松弛、右腿承重，告别军姿立正！）
    const idleStanceZ = isGirl ? 0.018 : 0.042;
    const strideScale = isGirl ? 0.94 : 1.0;

    let lUpLegRx = (0.08 * (1 - mw)) + sampleGaitChannel('hipX', uL, jw, rw) * strideScale * mw * (1 - dw * 0.35) + 0.62 * dw;
    let rUpLegRx = (-0.02 * (1 - mw)) + sampleGaitChannel('hipX', uR, jw, rw) * strideScale * mw * (1 - dw * 0.35) - 0.56 * dw;
    const walkAdduct = isGirl ? 0.022 : -0.010;
    let lUpLegRz = lerp(-idleStanceZ - 0.015, walkAdduct, mw);
    let rUpLegRz = lerp( idleStanceZ, -walkAdduct, mw);

    const landKnee = Math.sin(S.landSquash * Math.PI) * 0.42;
    let lLoLegRx = -clamp(-sampleGaitChannel('kneeX', uL, jw, rw) * mw + 0.13 * (1 - mw) + 0.66 * dw + landKnee, 0, 2.08);
    let rLoLegRx = -clamp(-sampleGaitChannel('kneeX', uR, jw, rw) * mw + 0.03 * (1 - mw) + 0.90 * dw + landKnee, 0, 2.08);

    let lFootRx = sampleGaitChannel('footX', uL, jw, rw) * mw + 0.045 * (1 - mw);
    let rFootRx = sampleGaitChannel('footX', uR, jw, rw) * mw;
    let lToesRx = sampleGaitChannel('toesX', uL, jw, rw) * mw;
    let rToesRx = sampleGaitChannel('toesX', uR, jw, rw) * mw;

    // 5. 上肢自然姿态与摆臂（彻底告别死板垂臂与僵硬外翻手掌！）
    //    静止待机：优雅微曲手肘、前臂轻微内旋使掌心柔和朝内贴近大腿外侧、手腕内收自然松弛；
    //    手持专属武器时：右手帅气斜持剑/太刀/法杖，刀尖微斜朝前下方，极具原神主角气场！
    const wCtrl = rig.weaponCtrl;
    const holdingWeapon = !!(wCtrl && wCtrl.drawn && !isSitting && !isSwimming && S.waveBlend < 0.2 && S.cheerBlend < 0.2);
    if (wCtrl && wCtrl.spinPart) {
      wCtrl.spinPart.rotation.z += safeDt * 1.9;
      wCtrl.spinPart.rotation.y += safeDt * 1.1;
    }
    if (wCtrl && !wCtrl.drawn) {
      // 收剑浮空背负时轻微悬浮呼吸起伏
      wCtrl.backAnchor.position.y = 0.18 + Math.sin(elapsed * 2.2) * 0.032;
    }

    // 东方风成女体「青霄仙子」专属动态布料物理：燕尾长摆、飞天双披帛、腰间玉佩流苏与胸口风核微呼吸！
    if (rig.orientalAnim) {
      const oa = rig.orientalAnim;
      const windA = weatherState.windIntensity * 0.35 + clamp(horizSpeed * 0.055 + dw * 0.45, 0, 0.72);
      for (let i = 0; i < oa.swallowtails.length; i++) {
        const st = oa.swallowtails[i];
        const wave = Math.sin(elapsed * (2.6 + mw * 4.5) + st.phase) * (0.045 + windA * 0.18);
        st.piv.rotation.x = st.baseRx + windA * 0.36 + wave;
        st.piv.rotation.z = st.baseRz + Math.cos(elapsed * 2.1 + st.phase) * (0.03 + windA * 0.08);
      }
      for (let i = 0; i < oa.ribbons.length; i++) {
        const rb = oa.ribbons[i];
        for (let s = 0; s < rb.segs.length; s++) {
          const seg = rb.segs[s];
          const lag = s * 0.95;
          seg.rotation.x = (0.08 + windA * 0.42) + Math.sin(elapsed * (2.9 + mw * 3.8) - lag) * (0.07 + windA * 0.16);
          seg.rotation.z = rb.side * (0.05 + windA * 0.12) + Math.cos(elapsed * 2.3 - lag) * (0.06 + windA * 0.11);
        }
      }
      if (oa.tassel) {
        oa.tassel.rotation.x = windA * 0.25 + Math.sin(elapsed * 3.2) * (0.04 + mw * 0.12);
        oa.tassel.rotation.z = Math.sin(elapsed * 2.4 + 0.8) * (0.05 + mw * 0.14) - S.turnLean * 0.4;
      }
      if (oa.visionGem && oa.visionGem.material) {
        oa.visionGem.material.emissiveIntensity = 1.45 + 0.35 * Math.sin(elapsed * 2.8);
      }
    }

    const idleW = 1 - mw;
    // 真人正运动学精确解算肩臂参数：
    // 1) 肩膀自然斜溜下沉 (男 0.12 / 女 0.08)，彻底消除衣架硬肩！
    // 2) 女生肩窄且有百褶裙摆，大臂外展留出 2.5cm 优雅余量 (armOutZ=1.25)，双手完整垂于裙摆外侧零穿模！
    // 3) 大臂贴合肋侧微后垂 (-0.08)，小臂轻柔微屈 11° (lowerArm.y=∓0.20)，掌心自然朝向大腿！
    const armOutZ = lerp(isGirl ? 1.25 : 1.36, isGirl ? 1.24 : 1.31, mw);
    const lArmSw = sampleGaitChannel('armX', uArmL, jw, rw) * mw;
    const rArmSw = sampleGaitChannel('armX', uArmR, jw, rw) * mw;
    const lElb   = lerp(0.20, sampleGaitChannel('elbowY', uArmL, jw, rw), mw);
    const rElb   = lerp(0.20, sampleGaitChannel('elbowY', uArmR, jw, rw), mw);

    const idleShld = isGirl ? 0.08 : 0.12;
    let lShldRz =  lerp(idleShld, 0.05, mw) + breath * 0.012 * idleW - lArmSw * 0.08;
    let rShldRz = -lerp(holdingWeapon ? 0.10 : idleShld, 0.05, mw) - breath * 0.012 * idleW + rArmSw * 0.08;

    let lUpArmRx = lArmSw + lerp(0.05, 0.08, jw) * mw - 0.08 * idleW;
    let rUpArmRx = rArmSw + lerp(0.05, 0.08, jw) * mw + (holdingWeapon ? -0.06 : -0.07) * idleW;
    let lUpArmRy = -(0.08 * jw + 0.06 * rw) * mw;
    let rUpArmRy =  (0.08 * jw + 0.06 * rw) * mw;
    let lUpArmRz =  armOutZ - (0.04 * jw + 0.08 * rw) * mw - breath * 0.010 * idleW;
    let rUpArmRz = holdingWeapon
      ? lerp(-1.24, -armOutZ + (0.04 * jw + 0.08 * rw), mw) + breath * 0.010 * idleW
      : (-armOutZ + (0.04 * jw + 0.08 * rw) * mw + breath * 0.010 * idleW);

    // 极轻微前臂旋前 (-0.06)，让手背顺滑朝外、掌心自然朝向大腿（绝不过度拧手！）
    let lLoArmRx = -0.06 * idleW;
    let rLoArmRx = (holdingWeapon ? -0.08 : -0.06) * idleW;
    let lLoArmRy = -lElb;
    let rLoArmRy =  holdingWeapon ? lerp(0.34, rElb, mw) : rElb;
    let lLoArmRz = 0;
    let rLoArmRz = 0;

    // 手腕顺直柔和微内贴（左 +0.06 / 右 -0.06），持剑时手腕微扣使剑锋直指前下方！
    let lHandRx = -lArmSw * 0.10;
    let lHandRy = -0.04 * idleW;
    let lHandRz =  0.06 * idleW + 0.03 * mw;
    let rHandRx = holdingWeapon ? lerp(0.04, -rArmSw * 0.10, mw) : (-rArmSw * 0.10);
    let rHandRy = holdingWeapon ? lerp(0.10, 0.04, mw) : (0.04 * idleW);
    let rHandRz = holdingWeapon ? -0.08 : (-0.06 * idleW - 0.03 * mw);

    // 原神元素挥斩二连击（按 X 或点击 ⚡ 挥斩触发，持续 0.46s！）
    if (attackTime > 0.001 && !isSwimming && !isSitting) {
      const au = clamp(1 - attackTime / attackDuration, 0, 1);
      const env = Math.sin(au * Math.PI);
      const isSecond = (attackCombo % 2 === 1);
      // 第一段：右上至左下潇洒斜劈；第二段：左横扫至右优雅回斩！
      const sweep = smoothstep(0.12, 0.78, au);
      const twist = isSecond ? lerp(-0.42, 0.48, sweep) : lerp(0.36, -0.44, sweep);
      spineRy = lerp(spineRy, twist * 0.55, env);
      chestRy = lerp(chestRy, twist * 0.85, env);
      spineRx = lerp(spineRx, -0.16, env);
      rShldRz = lerp(rShldRz, -0.18, env);
      if (!isSecond) {
        rUpArmRx = lerp(rUpArmRx, lerp(-0.35, 1.38, sweep), env);
        rUpArmRy = lerp(rUpArmRy, lerp(-0.55, 0.92, sweep), env);
        rUpArmRz = lerp(rUpArmRz, lerp( 0.42, -0.92, sweep), env);
        rLoArmRy = lerp(rLoArmRy, lerp(0.95, 0.22, sweep), env);
      } else {
        rUpArmRx = lerp(rUpArmRx, lerp(1.15, 0.28, sweep), env);
        rUpArmRy = lerp(rUpArmRy, lerp(0.88, -0.95, sweep), env);
        rUpArmRz = lerp(rUpArmRz, lerp(-0.35, -0.48, sweep), env);
        rLoArmRy = lerp(rLoArmRy, lerp(0.65, 0.18, sweep), env);
      }
      rHandRy = lerp(rHandRy, 0.18, env);
      // 左臂顺势后展保持战斗平衡美感
      lUpArmRx = lerp(lUpArmRx, -0.42, env);
      lUpArmRz = lerp(lUpArmRz, 1.05, env);
      lLoArmRy = lerp(lLoArmRy, -0.58, env);
    }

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

    // 9B. 原神风真实下水游泳 & 踩水姿态（进湖/进河不再水上漂，胸口浸水蛙泳划臂 + 踩水浮沉！）
    const tgtSwimPitch = S.swimBlend > 0.02 ? (S.swimBlend * clamp(horizSpeed / 2.2, 0.08, 1.0) * 0.86) : 0;
    S.swimPitch += (tgtSwimPitch - S.swimPitch) * (1 - Math.exp(-7.5 * safeDt));
    if (S.swimBlend > 0.01 || S.swimPitch > 0.005) {
      const sw = S.swimBlend;
      const moveSw = clamp(horizSpeed / 2.2, 0, 1);
      const stroke = elapsed * (2.8 + moveSw * 2.4);
      const armSweep = Math.sin(stroke);
      const armLift  = Math.cos(stroke);
      const kick = Math.sin(stroke * 2.0);
      // 整个身体在水中前倾游动（头部自然抬出水面呼吸！）
      rig.modelHolder.rotation.set(S.swimPitch, 0, 0);
      rig.modelHolder.position.set(0, rig.baseHolderY + S.swimPitch * 0.36, -S.swimPitch * 0.42);

      targetHipsYPos = lerp(targetHipsYPos, restHipsY + Math.sin(elapsed * 2.4) * 0.035, sw);
      spineRx = lerp(spineRx, -0.08 * moveSw, sw);
      chestRx = lerp(chestRx,  0.14 * moveSw, sw);
      neckRx  = lerp(neckRx,   0.38 * moveSw, sw);
      headRx  = lerp(headRx,   0.34 * moveSw, sw);
      // 蛙泳划水双臂 vs 原地踩水双臂
      lUpArmRx = lerp(lUpArmRx, lerp(0.32 + armSweep * 0.22, 0.95 + armSweep * 0.72, moveSw), sw);
      rUpArmRx = lerp(rUpArmRx, lerp(0.32 - armSweep * 0.22, 0.95 + armSweep * 0.72, moveSw), sw);
      lUpArmRz = lerp(lUpArmRz, lerp(0.75 + armLift * 0.24,  0.42 + (1 - armLift) * 0.45, moveSw), sw);
      rUpArmRz = lerp(rUpArmRz, lerp(-0.75 - armLift * 0.24, -0.42 - (1 - armLift) * 0.45, moveSw), sw);
      lLoArmRy = lerp(lLoArmRy, -0.68 - armSweep * 0.28, sw);
      rLoArmRy = lerp(rLoArmRy,  0.68 + armSweep * 0.28, sw);
      // 水下打腿 / 蛙泳蹬腿
      lUpLegRx = lerp(lUpLegRx, -0.22 + kick * 0.38, sw);
      rUpLegRx = lerp(rUpLegRx, -0.22 - kick * 0.38, sw);
      lLoLegRx = lerp(lLoLegRx, -0.52 - Math.max(0, -kick) * 0.48, sw);
      rLoLegRx = lerp(rLoLegRx, -0.52 - Math.max(0,  kick) * 0.48, sw);
    } else if (!S.wasRolling) {
      rig.modelHolder.rotation.set(0, 0, 0);
      rig.modelHolder.position.set(0, rig.baseHolderY, 0);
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

    if (rig.isAPoseRig) {
      // A-Pose 混元 3D 精模专属骨骼映射：
      // 1) 上臂扣除原生 60° A-Pose 下垂基角 (armRestZ=1.047)，待机肩腋几乎零形变、完美保留原画广袖与薄纱肩弧！
      // 2) 前臂沿斜下方向自然前屈 (rx=+bend*0.78, ry=∓bend*0.42)，挥手/奔跑/挥剑屈肘完全合乎人体解剖！
      const aRest = rig.armRestZ || 1.047;
      const idleScale = lerp(0.55, 1.0, mw);
      setRotSmooth(B.leftShoulder,  0, 0, lShldRz * 0.42, kPose);
      setRotSmooth(B.rightShoulder, 0, 0, rShldRz * 0.42, kPose);
      const lRzAPose = (lUpArmRz - aRest) * (S.cheerBlend > 0.1 || S.airBlend > 0.1 ? 0.85 : lerp(0.68, 0.90, mw));
      const rRzAPose = (rUpArmRz + aRest) * (S.waveBlend > 0.1 || S.cheerBlend > 0.1 || S.airBlend > 0.1 ? 0.85 : lerp(0.68, 0.90, mw));
      setRotSmooth(B.leftUpperArm,  lUpArmRx * lerp(0.65, 1.0, mw), lUpArmRy, lRzAPose, kPose);
      setRotSmooth(B.rightUpperArm, rUpArmRx * lerp(0.65, 1.0, mw), rUpArmRy, rRzAPose, kPose);
      const lBend = clamp(-lLoArmRy, 0, 1.65) * idleScale;
      const rBend = clamp( rLoArmRy, 0, 1.65) * (holdingWeapon ? 0.65 : idleScale);
      setRotSmooth(B.leftLowerArm,  lBend * 0.78, -lBend * 0.36, lLoArmRz * 0.85, kPose);
      setRotSmooth(B.rightLowerArm, rBend * 0.78,  rBend * 0.36, rLoArmRz * 0.85, kPose);
      setRotSmooth(B.leftHand,      lHandRx * 0.5, lHandRy * 0.5, lHandRz * 0.5, kPose);
      setRotSmooth(B.rightHand,     rHandRx * 0.5, rHandRy * 0.5, rHandRz * 0.5, kPose);
    } else {
      setRotSmooth(B.leftShoulder,  0, 0, lShldRz, kPose);
      setRotSmooth(B.rightShoulder, 0, 0, rShldRz, kPose);
      setRotSmooth(B.leftUpperArm,  lUpArmRx, lUpArmRy, lUpArmRz, kPose);
      setRotSmooth(B.rightUpperArm, rUpArmRx, rUpArmRy, rUpArmRz, kPose);
      setRotSmooth(B.leftLowerArm,  lLoArmRx, lLoArmRy, lLoArmRz, kPose);
      setRotSmooth(B.rightLowerArm, rLoArmRx, rLoArmRy, rLoArmRz, kPose);
      setRotSmooth(B.leftHand,      lHandRx,  lHandRy,  lHandRz,  kPose);
      setRotSmooth(B.rightHand,     rHandRx,  rHandRy,  rHandRz,  kPose);
    }

    // 手指自然并拢微蜷（待机柔和 0.92，彻底消除张开僵手！握武器时右手紧握剑柄！）
    const fingerCurl = S.waveBlend > 0.3 ? 0.18 : lerp(0.92, 1.32, rw * mw);
    applyRelaxedFingers(B, fingerCurl, holdingWeapon || attackTime > 0);

    // 11. 接触阴影缩放 + 眼神微表情 + SpringBone 动态风力
    if (rig.contactShadow) {
      rig.contactShadow.visible = S.swimBlend < 0.35;
      const h = Math.max(0, char.position.y - 0.12);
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

  function setWeaponDrawn(char, drawn) {
    const rig = char && char.userData && char.userData.rig;
    if (!rig || !rig.weaponCtrl) return false;
    const wc = rig.weaponCtrl;
    wc.drawn = !!drawn;
    if (wc.drawn) wc.handAnchor.add(wc.mesh);
    else wc.backAnchor.add(wc.mesh);
    return wc.drawn;
  }

  function getWeaponInfo(char) {
    const rig = char && char.userData && char.userData.rig;
    if (!rig || !rig.weaponCtrl) return null;
    return { drawn: rig.weaponCtrl.drawn, accentHex: rig.weaponCtrl.accentHex, tplKey: rig.tplKey };
  }

  window.ZPYG_CHAR = {
    HERO_KEYS,
    preloadModels,
    createStudentCharacter,
    animateStudent,
    setWeaponDrawn,
    getWeaponInfo,
    setWeatherState,
    updateAnimeLighting
  };
})();
