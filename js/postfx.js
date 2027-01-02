// =========================================================================
// 镇平县第一高级中学 · 3D 开放校园 (v34 4K 超清锐利画质 · FXAA + AMD CAS 锐化版)
// js/postfx.js — 硬件深度图 SSAO（精准接触阴影）
//               + 真 HDR 高阈值选择性泛光（绝不糊白墙/地面/人物！）
//               + FXAA 边缘抗锯齿 + AMD FidelityFX CAS 自适应超清锐化 + ACES 电影级调色
// =========================================================================
(function () {
  'use strict';

  function createPostFX(renderer, scene, camera) {
    const drawSize = new THREE.Vector2();
    renderer.getDrawingBufferSize(drawSize);
    let width = Math.max(2, Math.floor(drawSize.x));
    let height = Math.max(2, Math.floor(drawSize.y));
    let enabled = true;
    let highQuality = true;

    // 1. 全物理分辨率 HDR 离屏缓冲 + 硬件深度纹理（与 Retina DPR 1:1 对齐，零降采样模糊！）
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

    // 2. 四分之一分辨率乒乓高斯泛光（仅对真正 HDR 发光光源生效！）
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

    // Pass A: 严格高阈值 HDR 发光提取（白天阈值 1.55，彻底杜绝白墙/地砖/衣服泛白发糊！）
    const brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: sceneRT.texture },
        uThreshold: { value: 1.55 }
      },
      vertexShader: basicVert,
      fragmentShader: `
        uniform sampler2D tDiffuse;
        uniform float uThreshold;
        varying vec2 vUv;
        void main() {
          vec3 c = texture2D(tDiffuse, vUv).rgb;
          float maxC = max(c.r, max(c.g, c.b));
          float knee = smoothstep(uThreshold, uThreshold + 0.55, maxC);
          gl_FragColor = vec4(c * knee * 0.78, 1.0);
        }
      `,
      depthTest: false, depthWrite: false
    });

    // Pass B: 可分离 9-tap 高斯模糊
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

    // Pass C: FXAA 抗锯齿 + 精准深度 SSAO + 干净 HDR 泛光 + ACES 映射 + AMD FidelityFX CAS 超清锐化！
    const compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: sceneRT.texture },
        tDepth: { value: depthTexture },
        tBloom: { value: bloomRT1.texture },
        uResolution: { value: new THREE.Vector2(width, height) },
        uCamNear: { value: camera.near },
        uCamFar: { value: camera.far },
        uBloomStrength: { value: 0.14 },
        uAoStrength: { value: 0.48 },
        uSharpness: { value: 0.68 },
        uExposure: { value: 1.05 }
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
        uniform float uSharpness;
        uniform float uExposure;
        varying vec2 vUv;

        float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

        float linearizeDepth(float d) {
          float z = d * 2.0 - 1.0;
          return (2.0 * uCamNear * uCamFar) / max(0.0001, (uCamFar + uCamNear - z * (uCamFar - uCamNear)));
        }

        // 快速高质量 FXAA 边缘抗锯齿（仅平滑锯齿边缘，绝不模糊平面纹理细节！）
        vec3 sampleFXAA(vec2 uv, vec2 texel) {
          vec3 rgbM  = texture2D(tDiffuse, uv).rgb;
          vec3 rgbNW = texture2D(tDiffuse, uv + vec2(-texel.x, -texel.y)).rgb;
          vec3 rgbNE = texture2D(tDiffuse, uv + vec2( texel.x, -texel.y)).rgb;
          vec3 rgbSW = texture2D(tDiffuse, uv + vec2(-texel.x,  texel.y)).rgb;
          vec3 rgbSE = texture2D(tDiffuse, uv + vec2( texel.x,  texel.y)).rgb;

          float lumaM  = luma(rgbM);
          float lumaNW = luma(rgbNW);
          float lumaNE = luma(rgbNE);
          float lumaSW = luma(rgbSW);
          float lumaSE = luma(rgbSE);
          float lumaMin = min(lumaM, min(min(lumaNW, lumaNE), min(lumaSW, lumaSE)));
          float lumaMax = max(lumaM, max(max(lumaNW, lumaNE), max(lumaSW, lumaSE)));
          if (lumaMax - lumaMin < max(0.05, lumaMax * 0.125)) return rgbM;

          vec2 dir;
          dir.x = -((lumaNW + lumaNE) - (lumaSW + lumaSE));
          dir.y =  ((lumaNW + lumaSW) - (lumaNE + lumaSE));
          float dirReduce = max((lumaNW + lumaNE + lumaSW + lumaSE) * 0.03125, 0.0078125);
          float rcpDirMin = 1.0 / (min(abs(dir.x), abs(dir.y)) + dirReduce);
          dir = clamp(dir * rcpDirMin, vec2(-4.0), vec2(4.0)) * texel;

          vec3 rgbA = 0.5 * (
            texture2D(tDiffuse, uv + dir * (1.0 / 3.0 - 0.5)).rgb +
            texture2D(tDiffuse, uv + dir * (2.0 / 3.0 - 0.5)).rgb
          );
          vec3 rgbB = rgbA * 0.5 + 0.25 * (
            texture2D(tDiffuse, uv + dir * -0.5).rgb +
            texture2D(tDiffuse, uv + dir *  0.5).rgb
          );
          float lumaB = luma(rgbB);
          return (lumaB < lumaMin || lumaB > lumaMax) ? rgbA : rgbB;
        }

        // AMD FidelityFX CAS (Contrast-Adaptive Sharpening)：3A 游戏标配防白边锐化！
        vec3 applyCAS(vec3 center, vec2 uv, vec2 texel, float sharp) {
          vec3 n = texture2D(tDiffuse, uv + vec2(0.0, -texel.y)).rgb;
          vec3 s = texture2D(tDiffuse, uv + vec2(0.0,  texel.y)).rgb;
          vec3 w = texture2D(tDiffuse, uv + vec2(-texel.x, 0.0)).rgb;
          vec3 e = texture2D(tDiffuse, uv + vec2( texel.x, 0.0)).rgb;

          vec3 minRGB = min(center, min(min(n, s), min(w, e)));
          vec3 maxRGB = max(center, max(max(n, s), max(w, e)));
          vec3 rcpM = 1.0 / max(maxRGB, vec3(0.001));
          vec3 amp = clamp(min(minRGB, 2.0 - maxRGB) * rcpM, 0.0, 1.0);
          amp = sqrt(amp);
          float peak = -1.0 / mix(8.0, 4.2, sharp);
          vec3 wgt = amp * peak;
          vec3 outC = (center + (n + s + w + e) * wgt) / (1.0 + 4.0 * wgt);
          return max(outC, vec3(0.0));
        }

        float computeSSAO(vec2 uv, float centerDepth) {
          if (centerDepth > 120.0 || uAoStrength <= 0.01) return 1.0;
          vec2 texel = 1.0 / uResolution;
          float radiusPx = clamp(20.0 / max(centerDepth * 0.30, 1.0), 2.5, 16.0);
          float angleSeed = fract(sin(dot(uv * uResolution, vec2(12.9898, 78.233))) * 43758.5453) * 6.28318;
          float occ = 0.0;
          for (int i = 0; i < 8; i++) {
            float ang = angleSeed + float(i) * 0.785398;
            float ring = (mod(float(i), 2.0) == 0.0) ? 0.50 : 1.0;
            vec2 off = vec2(cos(ang), sin(ang)) * texel * radiusPx * ring;
            float sd = linearizeDepth(texture2D(tDepth, clamp(uv + off, 0.001, 0.999)).x);
            float diff = centerDepth - sd;
            float rangeCheck = smoothstep(0.0, 1.0, 1.15 / (abs(diff) + 0.32));
            occ += step(0.032, diff) * smoothstep(0.032, 0.48, diff) * rangeCheck;
          }
          float ao = 1.0 - (occ / 8.0) * uAoStrength;
          float distFade = 1.0 - smoothstep(55.0, 115.0, centerDepth);
          return mix(1.0, clamp(ao, 0.46, 1.0), distFade);
        }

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
          float rawD = texture2D(tDepth, vUv).x;
          float linD = linearizeDepth(rawD);

          vec3 base = sampleFXAA(vUv, texel);
          // 对所有近中远建筑/地面/树木/人物执行 AMD CAS 锐化（天空保持丝滑）
          if (linD < 320.0) {
            base = applyCAS(base, vUv, texel, uSharpness);
          }

          float ao = computeSSAO(vUv, linD);
          vec3 aoTint = mix(vec3(0.78, 0.84, 0.94), vec3(1.0), ao);
          vec3 col = base * aoTint;

          // 仅叠加真正的高亮光源泛光（彻底清除白日白雾糊感！）
          vec3 bloom = texture2D(tBloom, vUv).rgb;
          col += bloom * uBloomStrength;

          col *= uExposure;
          col = acesFilm(col);
          // 适度通透饱和与清晰对比
          float lum = luma(col);
          col = mix(vec3(lum), col, 1.11);

          col = pow(max(col, 0.0), vec3(1.0 / 2.2));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      depthTest: false, depthWrite: false
    });

    const quadMesh = new THREE.Mesh(quadGeo, compositeMat);
    postScene.add(quadMesh);

    function resize() {
      renderer.getDrawingBufferSize(drawSize);
      width = Math.max(2, Math.floor(drawSize.x));
      height = Math.max(2, Math.floor(drawSize.y));
      sceneRT.setSize(width, height);
      const bw = Math.max(2, Math.floor(width / 4));
      const bh = Math.max(2, Math.floor(height / 4));
      bloomRT1.setSize(bw, bh);
      bloomRT2.setSize(bw, bh);
      compositeMat.uniforms.uResolution.value.set(width, height);
    }

    function setQuality(isHigh) {
      highQuality = !!isHigh;
      compositeMat.uniforms.uAoStrength.value = highQuality ? 0.48 : 0.24;
      compositeMat.uniforms.uSharpness.value = highQuality ? 0.68 : 0.45;
    }

    function render(exposure = 1.05, nightFactor = 0.0) {
      if (!enabled) {
        renderer.render(scene, camera);
        return;
      }
      const prevTM = renderer.toneMapping;
      renderer.toneMapping = THREE.NoToneMapping;

      renderer.setRenderTarget(sceneRT);
      renderer.render(scene, camera);

      // 白天严控 1.55 高阈值（绝不糊砖墙地砖），夜晚 0.98 让路灯与教室暖灯浪漫发光！
      brightMat.uniforms.uThreshold.value = nightFactor > 0.45 ? 0.98 : 1.55;
      quadMesh.material = brightMat;
      renderer.setRenderTarget(bloomRT1);
      renderer.render(postScene, postCam);

      const bw = bloomRT1.width, bh = bloomRT1.height;
      quadMesh.material = blurMat;
      blurMat.uniforms.tDiffuse.value = bloomRT1.texture;
      blurMat.uniforms.uDir.value.set(1.25 / bw, 0);
      renderer.setRenderTarget(bloomRT2);
      renderer.render(postScene, postCam);

      blurMat.uniforms.tDiffuse.value = bloomRT2.texture;
      blurMat.uniforms.uDir.value.set(0, 1.25 / bh);
      renderer.setRenderTarget(bloomRT1);
      renderer.render(postScene, postCam);

      compositeMat.uniforms.uCamNear.value = camera.near;
      compositeMat.uniforms.uCamFar.value = camera.far;
      compositeMat.uniforms.uExposure.value = exposure;
      compositeMat.uniforms.uBloomStrength.value = (highQuality ? 0.14 : 0.09) + nightFactor * 0.24;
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
