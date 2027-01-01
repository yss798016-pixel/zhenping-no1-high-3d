// =========================================================================
// 镇平县第一高级中学 · 3D 校园漫游 (v27 暴风雨多天气音效版)
// js/audio.js — 纯 Web Audio API 环境微风/细雨/倾盆暴雨/呼啸狂风/真实雷鸣/鸟鸣/夜虫/脚步/打卡提示音
// =========================================================================
(function () {
  'use strict';

  let ctx = null;
  let masterGain = null;
  let windGain = null;
  let windFilter = null;
  let rainGain = null;
  let rainFilter = null;
  let noiseBuf = null;
  let enabled = false;
  let isNight = false;
  let weatherMode = 'clear'; // 'clear' | 'rain' | 'storm' | 'snow' | 'sakura'
  let ambientTimer = null;

  function initAudio() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0;
    masterGain.connect(ctx.destination);

    // 3 秒无接缝粉红噪声缓冲（供微风/狂风/雨声/雷鸣复用）
    const bufLen = ctx.sampleRate * 3;
    noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < bufLen; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.015) * 0.65;
    }

    // 1. 风声轨道（晴天微风 / 暴风雨呼啸狂风）
    const windNoise = ctx.createBufferSource();
    windNoise.buffer = noiseBuf;
    windNoise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 340;
    windFilter.Q.value = 0.85;
    windGain = ctx.createGain();
    windGain.gain.value = 0.14;
    windNoise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(masterGain);
    windNoise.start();

    // 2. 雨声轨道（细雨轻声沙沙 / 暴雨倾盆轰鸣）
    const rainNoise = ctx.createBufferSource();
    rainNoise.buffer = noiseBuf;
    rainNoise.loop = true;
    rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'highpass';
    rainFilter.frequency.value = 1150;
    rainFilter.Q.value = 0.55;
    rainGain = ctx.createGain();
    rainGain.gain.value = 0.0001;
    rainNoise.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    rainNoise.start();

    applyWeatherAudio(true);
    ambientTimer = setInterval(triggerNatureSound, 3000);
  }

  function applyWeatherAudio(instant = false) {
    if (!ctx || !windGain || !rainGain) return;
    const now = ctx.currentTime;
    const dur = instant ? 0.05 : 0.9;
    let wGain = 0.14, wFreq = 340, rGain = 0.0001, rFreq = 1400;
    if (weatherMode === 'rain') {
      wGain = 0.18; wFreq = 420; rGain = 0.24; rFreq = 1350;
    } else if (weatherMode === 'storm') {
      wGain = 0.42; wFreq = 560; rGain = 0.52; rFreq = 820;
    } else if (weatherMode === 'snow') {
      wGain = 0.22; wFreq = 260; rGain = 0.0001;
    } else if (weatherMode === 'sakura') {
      wGain = 0.19; wFreq = 390; rGain = 0.0001;
    }
    windGain.gain.cancelScheduledValues(now);
    windGain.gain.setTargetAtTime(wGain, now, dur * 0.35);
    windFilter.frequency.setTargetAtTime(wFreq, now, dur * 0.35);
    rainGain.gain.cancelScheduledValues(now);
    rainGain.gain.setTargetAtTime(rGain, now, dur * 0.35);
    rainFilter.frequency.setTargetAtTime(rFreq, now, dur * 0.35);
  }

  function triggerNatureSound() {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    // 下暴雨或下大雪时鸟鸣/虫鸣停止，改为呼啸阵风起伏
    if (weatherMode === 'storm' || weatherMode === 'rain') {
      if (weatherMode === 'storm' && windFilter) {
        const now = ctx.currentTime;
        const gustF = 440 + Math.random() * 480;
        windFilter.frequency.setTargetAtTime(gustF, now, 0.55);
      }
      return;
    }
    if (weatherMode === 'snow') return;

    const now = ctx.currentTime;
    if (isNight) {
      if (Math.random() > 0.55) return;
      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 4150 + Math.random() * 220;
        const t = now + i * 0.14;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.018, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
        osc.connect(g); g.connect(masterGain);
        osc.start(t); osc.stop(t + 0.1);
      }
    } else {
      if (Math.random() > 0.5) return;
      const baseF = 2200 + Math.random() * 1200;
      for (let i = 0; i < 2; i++) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        const t = now + i * 0.18;
        osc.frequency.setValueAtTime(baseF, t);
        osc.frequency.exponentialRampToValueAtTime(baseF * (1.2 + Math.random() * 0.2), t + 0.08);
        osc.frequency.exponentialRampToValueAtTime(baseF * 0.9, t + 0.15);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.028, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        osc.connect(g); g.connect(masterGain);
        osc.start(t); osc.stop(t + 0.17);
      }
    }
  }

  // 真实滚雷合成器（闪电后延迟 0.15s~0.55s 炸响并带多段低频回声）
  function playThunder(intensity = 1.0) {
    if (!enabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime + 0.12 + Math.random() * 0.35;
    const amp = Math.max(0.35, Math.min(1.2, intensity));

    // 主炸雷 + 滚雷回声
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220 + amp * 160, now);
    lp.frequency.exponentialRampToValueAtTime(58, now + 2.8);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.68 * amp, now + 0.07);
    g.gain.exponentialRampToValueAtTime(0.28 * amp, now + 0.48);
    g.gain.linearRampToValueAtTime(0.42 * amp, now + 0.85);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);

    src.connect(lp);
    lp.connect(g);
    g.connect(masterGain);
    src.start(now);
    src.stop(now + 3.3);
  }

  function playFootstep(isRunning) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const wet = (weatherMode === 'rain' || weatherMode === 'storm');
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isRunning ? 148 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.055);
    g.gain.setValueAtTime(isRunning ? 0.095 : 0.058, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(g); g.connect(masterGain);
    osc.start(now); osc.stop(now + 0.065);

    // 雨天踩水轻微水花声
    if (wet && noiseBuf) {
      const sp = ctx.createBufferSource();
      sp.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass'; hp.frequency.value = 2600; hp.Q.value = 1.2;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(isRunning ? 0.08 : 0.04, now);
      sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
      sp.connect(hp); hp.connect(sg); sg.connect(masterGain);
      sp.start(now, Math.random() * 1.5, 0.09);
    }
  }

  function playCheckInChime() {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.11, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(g); g.connect(masterGain);
      osc.start(t); osc.stop(t + 0.45);
    });
  }

  function toggle() {
    initAudio();
    if (!ctx) return false;
    enabled = !enabled;
    if (enabled && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.linearRampToValueAtTime(enabled ? 0.85 : 0.0, now + 0.25);
    return enabled;
  }

  function setNight(nightFlag) {
    isNight = !!nightFlag;
  }

  function setWeather(mode) {
    weatherMode = mode || 'clear';
    applyWeatherAudio(false);
  }

  // 原神风冲刺与 360° 翻滚破风音效
  function playDashWhoosh(isRoll = false) {
    if (!enabled || !ctx || ctx.state !== 'running' || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = isRoll ? 1.5 : 1.1;
    bp.frequency.setValueAtTime(isRoll ? 980 : 1420, now);
    bp.frequency.exponentialRampToValueAtTime(isRoll ? 260 : 380, now + (isRoll ? 0.42 : 0.28));

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(isRoll ? 0.28 : 0.22, now + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (isRoll ? 0.46 : 0.30));

    src.connect(bp); bp.connect(g); g.connect(masterGain);
    src.start(now, Math.random() * 1.2, isRoll ? 0.5 : 0.34);
  }

  window.ZPYG_AUDIO = {
    toggle,
    isEnabled: () => enabled,
    setNight,
    setWeather,
    playThunder,
    playFootstep,
    playDashWhoosh,
    playCheckInChime
  };
})();
