// =========================================================================
// 镇平县第一高级中学 · 3D 开放校园 (v26 真·VRM二次元重制版)
// js/boot.js — 本地 ES Module 引导器（零外部 CDN，按序加载依赖并预载 VRM 模型）
// =========================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import * as THREE_VRM from '@pixiv/three-vrm';

// 挂载到全局，无缝兼容现有校园建造与渲染脚本
window.THREE = THREE;
window.ZPYG_VRM_LIBS = {
  GLTFLoader,
  SkeletonUtils,
  THREE_VRM
};

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = false;
    s.onload = () => resolve();
    s.onerror = (e) => reject(new Error(`加载脚本失败: ${src}`));
    document.body.appendChild(s);
  });
}

async function boot() {
  const startBtn = document.getElementById('start-btn');
  const setStatus = (text, ready = false) => {
    if (!startBtn) return;
    startBtn.textContent = text;
    startBtn.disabled = !ready;
    startBtn.style.opacity = ready ? '1' : '0.82';
    startBtn.style.cursor = ready ? 'pointer' : 'wait';
  };

  setStatus('正在初始化 3D 校园引擎...', false);

  try {
    const v = '29';
    await loadScript(`./js/textures.js?v=${v}`);
    await loadScript(`./js/audio.js?v=${v}`);
    await loadScript(`./js/mocap_data.js?v=${v}`);
    await loadScript(`./js/characters.js?v=${v}`);
    await loadScript(`./js/foliage.js?v=${v}`);
    await loadScript(`./js/builders.js?v=${v}`);

    if (window.ZPYG_CHAR && window.ZPYG_CHAR.preloadModels) {
      await window.ZPYG_CHAR.preloadModels((done, total, label) => {
        setStatus(`正在加载高精度二次元模型 (${done}/${total}) ${label || ''}`, false);
      });
    }

    setStatus('正在构建镇平一高 3D 校园...', false);
    await loadScript(`./js/main.js?v=${v}`);
    setStatus('踏入校园 · 开始漫游', true);
  } catch (err) {
    console.error('[ZPYG Boot Error]', err);
    setStatus('资源加载失败，请刷新重试', false);
  }
}

boot();
