// =========================================================================
// 镇平县第一高级中学 · 3D 开放校园 (v33 3A 级次时代画质引擎版)
// js/postfx.js — WebGL2 硬件深度图 SSAO（接触阴影）+ HDR 电影级选择性泛光 (Bloom)
//               + ACES 电影胶片调色与微锐化后处理管线（零外部依赖，自适应高画质/流畅档）
// =========================================================================
(function () {
  'use strict';

  function createPostFX(renderer, scene, camera) {
    let width = Math.max(2, Math.floor(window.innerWidth * renderer.getPixelRatio()));
    let height = Math.max(2, Math.floor(window.innerHeight * renderer.getPixelRatio()));
    let enabled = true;
    let highQuality = true;

    // 1. 主场景离屏 HDR/RGBA 缓冲 + 硬件 DepthTexture（供真 SSAO 屏幕空间接触阴影读取！）
    const depthTexture = new THREE.DepthTexture(width, height);
    depthTexture.type = THREE.UnsignedIntType;
    depthTexture.minFilter = THREE.NearestFilter;
    depthTexture.magFilter = THREE.NearestFilter;

    const sceneRT = new THREE.WebGLRenderTarget(width, height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.HalfFloatType,
      depthBuffer: true,
      depthTexture
    });

    // 2. 四分之一分辨率双缓冲乒乓高斯泛光（HDR Selective Bloom）
    const bloomW = Math.max(2, Math.floor(width / 4));
    const bloomH = Math.max(2, Math.floor(height / 4));
    const bloomRT1 = new THREE.WebGLRenderTarget(bloomW, bloomH, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat, type: THREE.HalfFloatType, depthBuffer: false
    });
    const bloomRT2 = new THREE.WebGLRenderTarget(bloomW, bloomH, {
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat, type: THREE.HalfFloatType, depthBuffer: false
    });

    const postScene = new THREE.Scene();
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quadGeo = new THREE.PlaneGeometry(2, 2);

    const basicVert = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `;

    // Pass A: 提取高亮像素（太阳光晕、LED 巨幕、食堂灯箱、窗面高光、路灯）
    const brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: sceneRT.texture },
        uThreshold: { value: 0.92 }
      },
      vertexShader: basicVert,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uThreshold;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float knee = smoothstep(uThreshold - 0.18, uThreshold + 0.42, lum);
          gl_FragColor = vec4(c * knee * 0.92, 1.0);
        }
      `,
      depthTest: false, depthWrite: false
    });

    // Pass B: 可分离 9-tap 高斯模糊（丝滑电影光晕）
    const blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uDir: { value: new THREE.Vector2(1 / bloomW, 0) }
      },
      vertexShader: basicVert,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform vec2 uDir;
        varying vec2 vUv;
        void main() {
          vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
          sum += texture2D(tDiffuse, vUv + uDir * 1.3846).rgb * 0.316216;
          sum += texture2D(tDiffuse, vUv - uDir * 1.3846).rgb * 0.316216;
          sum += texture2D(tDiffuse, vUv + uDir * 3.2308).rgb * 0.070270;
          sum += texture2D(tDiffuse, vUv - uDir * 3.2308).rgb * 0.070270;
          gl_FragColor = vec4(sum, 1.0);
        }
      `,
      depthTest: false, depthWrite: false
    });

    // Pass C: 3A 最终合成（硬件深度 SSAO 接触阴影 + 柔和 HDR 泛光 + 微锐化 + ACES 电影级调色！）
    const compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: sceneRT.texture },
        tDepth: { value: depthTexture },
        tBloom: { value: bloomRT1.texture },
        uResolution: { value: new THREE.Vector2(width, height) },
        uCamNear: { value: camera.near },
        uCamFar: { value: camera.far },
        uBloomStrength: { value: 0.32 },
        uAoStrength: { value: 0.56 },
        uExposure: { value: 1.06 }
      },
      vertexShader: basicVert,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform sampler2D tDepth;
        uniform sampler2D tBloom;
        uniform vec2 uResolution;
        uniform float uCamNear;
        uniform float uCamFar;
        uniform float uBloomStrength;
        uniform float uAoStrength;
        uniform float uExposure;
        varying vec2 vUv;

        float linearizeDepth(float d) {
          float z = d * 2.0 - 1.0;
          return (2.0 * uCamNear * uCamFar) / max(0.0001, (uCamFar + uCamNear - z * (uCamFar - uCamNear)));
        }

        // 高速 8 方向螺旋噪声 SSAO（深度敏感防溢色，仅在真实几何缝隙/桌脚/墙角/窗凹处压暗！）
        float computeSSAO(vec2 uv, float centerDepth) {
          if (centerDepth > 135.0 || uAoStrength <= 0.01) return 1.0;
          vec2 texel = 1.0 / uResolution;
          float radiusPx = clamp(24.0 / max(centerDepth * 0.28, 1.0), 3.0, 20.0);
          float angleSeed = fract(sin(dot(uv * uResolution, vec2(12.9898, 78.233))) * 43758.5453) * 6.28318;
          float occ = 0.0;
          for (int i = 0; i < 8; i++) {
            float ang = angleSeed + float(i) * 0.785398;
            float ring = (mod(float(i), 2.0) == 0.0) ? 0.52 : 1.0;
            vec2 off = vec2(cos(ang), sin(ang)) * texel * radiusPx * ring;
            float sd = linearizeDepth(texture2D(tDepth, clamp(uv + off, 0.001, 0.999)).x);
            float diff = centerDepth - sd;
            float rangeCheck = smoothstep(0.0, 1.0, 1.25 / (abs(diff) + 0.35));
            occ += step(0.035, diff) * smoothstep(0.035, 0.55, diff) * rangeCheck;
          }
          float ao = 1.0 - (occ / 8.0) * uAoStrength;
          // 远景渐隐，避免天空与地平线产生假阴影
          float distFade = 1.0 - smoothstep(65.0, 130.0, centerDepth);
          return mix(1.0, clamp(ao, 0.42, 1.0), distFade);
        }

        // ACES Filmic 电影级色调映射
        vec3 acesFilm(vec3 x) {
          const float a = 2.51;
          const float b = 0.03;
          const float c = 2.43;
          const float d = 0.59;
          const float e = 0.14;
          return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
        }

        void main() {
          vec2 texel = 1.0 / uResolution;
          vec3 base = texture2D(tDiffuse, vUv).rgb;
          float rawD = texture2D(tDepth, vUv).x;
          float linD = linearizeDepth(rawD);

          // 轻微自适应锐化（增强 3D 砖纹、叶脉与发丝边缘清晰度，天空除外）
          vec3 sharp = base;
          if (linD < 260.0) {
            vec3 n1 = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
            vec3 n2 = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;
            vec3 n3 = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
            vec3 n4 = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
            vec3 blur4 = (n1 + n2 + n3 + n4) * 0.25;
            sharp = base + (base - blur4) * 0.24;
          }

          float ao = computeSSAO(vUv, linD);
          // 保持自然彩色阴影（暗部带微凉蓝调，不发死黑！）
          vec3 aoTint = mix(vec3(0.76, 0.82, 0.94), vec3(1.0), ao);
          vec3 col = sharp * aoTint;

          // 叠加 HDR 电影泛光
          vec3 bloom = texture2D(tBloom, vUv).rgb;
          col += bloom * uBloomStrength;

          // ACES 胶片映射 + 柔和暖高光/自然饱和度微调
          col *= uExposure;
          col = acesFilm(col);
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = mix(vec3(luma), col, 1.09);

          // 极轻微电影感暗角（提升视觉中心聚焦）
          vec2 d = vUv - 0.5;
          float vig = 1.0 - dot(d, d) * 0.22;
          col *= clamp(vig, 0.82, 1.0);

          // Linear -> sRGB 输出
          col = pow(max(col, 0.0), vec3(1.0 / 2.2));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthTest: false, depthWrite: false
    });

    const quadMesh = new THREE.Mesh(quadGeo, compositeMat);
    postScene.add(quadMesh);

    function resize() {
      const pr = renderer.getPixelRatio();
      width = Math.max(2, Math.floor(window.innerWidth * pr));
      height = Math.max(2, Math.floor(window.innerHeight * pr));
      sceneRT.setSize(width, height);
      const bw = Math.max(2, Math.floor(width / 4));
      const bh = Math.max(2, Math.floor(height / 4));
      bloomRT1.setSize(bw, bh);
      bloomRT2.setSize(bw, bh);
      compositeMat.uniforms.uResolution.value.set(width, height);
    }

    function setQuality(isHigh) {
      highQuality = !!isHigh;
      compositeMat.uniforms.uAoStrength.value = highQuality ? 0.56 : 0.28;
      compositeMat.uniforms.uBloomStrength.value = highQuality ? 0.32 : 0.18;
    }

    function render(exposure = 1.05, nightFactor = 0.0) {
      if (!enabled) {
        renderer.render(scene, camera);
        return;
      }
      // 离屏渲染使用线性 HDR，由最终合成着色器统一做 ACES 电影色调映射，防止双重 ToneMapping 过暗！
      const prevTM = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;

      // 1. 渲染主场景 + 深度图
      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);

      // 2. 提取 HDR 高光 -> bloomRT1
      brightMat.uniforms.uThreshold.value = nightFactor > 0.5 ? 0.72 : 0.92;
      quadMesh.material = brightMat;
      renderer.setRenderTarget(bloomRT1);
      renderer.render(postScene, postCam);

      // 3. 水平 + 垂直两遍高斯模糊
      const bw = bloomRT1.width, bh = bloomRT1.height;
      quadMesh.material = blurMat;
      blurMat.uniforms.tDiffuse.value = bloomRT1.texture;
      blurMat.uniforms.uDir.value.set(1.35 / bw, 0);
      renderer.setRenderTarget(bloomRT2);
      renderer.render(postScene, postCam);

      blurMat.uniforms.tDiffuse.value = bloomRT2.texture;
      blurMat.uniforms.uDir.value.set(0, 1.35 / bh);
      renderer.setRenderTarget(bloomRT1);
      renderer.render(postScene, postCam);

      // 4. 最终 3A 合成输出到屏幕
      compositeMat.uniforms.uCamNear.value = camera.near;
      compositeMat.uniforms.uCamFar.value = camera.far;
      compositeMat.uniforms.uExposure.value = exposure;
      compositeMat.uniforms.uBloomStrength.value = (highQuality ? 0.30 : 0.18) + nightFactor * 0.22;
      quadMesh.material = compositeMat;
      renderer.setRenderTarget(null);
      renderer.render(postScene, postCam);

      renderer.toneMapping = prevTM;
    }

    return {
      render,
      resize,
      setQuality,
      setEnabled: (v) => { enabled = !!v; }
    };
  }

  window.ZPYG_POSTFX = { createPostFX };
})();
