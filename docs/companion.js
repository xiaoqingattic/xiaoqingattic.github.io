'use strict';

(() => {
  const root = document.getElementById('companion');
  if (!root) return;

  const MODEL_BASE = 'live2d/model/';
  const modelUrl = (base, path) => base + path + '?v=q10-web1';
  const SCRIPTS = ['live2d/core.js', 'live2d/framework.js'];
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isNarrow = () => matchMedia('(max-width: 760px)').matches;

  const canvas = root.querySelector('.companion-canvas');
  const bubble = root.querySelector('.companion-bubble');
  const toggleBtn = root.querySelector('.companion-fab');
  const closeBtn = root.querySelector('[data-act="hide"]');
  const moodBtn = root.querySelector('[data-act="mood"]');
  const waveBtn = root.querySelector('[data-act="wave"]');
  const zoomBtn = root.querySelector('[data-act="zoom"]');
  const pauseBtn = root.querySelector('[data-act="pause"]');
  const stageEl = root.querySelector('.companion-stage');
  const barEl = root.querySelector('.companion-bar');
  const statusEl = root.querySelector('.companion-status');
  const dialogEl = document.getElementById('viewer');

  let open = !isNarrow();
  let loaded = false;
  let loading = false;
  let failed = false;
  let raf = 0;
  let bubbleTimer = 0;
  let haloTimer = 0;
  let lastHoverSay = 0;

  let rig = null;
  let clips = null;
  let faces = null;

  let key = 'Idle';
  let holdUntil = 0;
  let t = 0;
  let lead = 0;
  let paused = false;
  let near = false;
  let coolMode = false;
  let from = {};
  let values = {};
  let idleWeight = 1;
  let fromIdle = 1;
  let phase = 0;
  let targetCool = 0;

  let pointerX = 0;
  let pointerY = 0;
  let pointerActive = false;
  let pointerIdleTimer = 0;
  let dragging = false;
  let dragStart = null;
  let dragMoved = false;
  let hovering = false;
  let hoverHead = false;
  let hoverBlend = 0;
  let headBlend = 0;
  let dx = 0;
  let dy = 0;
  let lastTime = 0;

  let headClicks = 0;
  let bodyClicks = 0;
  let footClicks = 0;
  let waveCycle = 0;

  const HOVER_LINES = [
    '窗边风挺舒服的，点我打个招呼呀。',
    '在逛阁楼吗？手帐和短篇都在这边。',
    '双击我可以切换酷酷表情哦。',
    '鼠标动一动，我的目光会跟着你走。'
  ];
  const HEAD_ACTIONS = [
    { id: 'Shy', hold: 2.6, line: '哎呀，被摸头了……' },
    { id: 'Wink', hold: 0, line: '呆毛要翘起来啦！' },
    { id: 'Surprise', hold: 2.1, line: '嗯？发现什么好玩的了？' }
  ];
  const BODY_ACTIONS = [
    { id: 'Wave', line: '你好呀，欢迎来小晴的阁楼！' },
    { id: 'Hello', line: '今天也挑一页喜欢的手帐吧。' },
    { id: 'Laugh', line: '嘿嘿，阁楼里光线正好呢。' },
    { id: 'Look', line: '我看看……橘猫还在椅子上睡着呢。' }
  ];
  const FOOT_ACTIONS = [
    { id: 'Wink', line: '机甲高帮靴踩得可稳啦！' },
    { id: 'Laugh', line: '别戳鞋尖，会痒的～' }
  ];

  function say(text, duration = 2900) {
    if (!bubble || !open) return;
    clearTimeout(bubbleTimer);
    bubble.textContent = text;
    bubble.hidden = false;
    bubble.classList.add('show');
    bubbleTimer = setTimeout(() => {
      bubble.classList.remove('show');
      bubbleTimer = setTimeout(() => {
        if (!bubble.classList.contains('show')) {
          bubble.hidden = true;
          bubble.textContent = '';
        }
      }, 240);
    }, duration);
  }

  function setStatus(text) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.hidden = !text;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('脚本加载失败'));
      document.head.append(s);
    });
  }

  async function get(path) {
    const res = await fetch(path);
    if (!res.ok) throw new Error('读不到 ' + path);
    return res;
  }

  async function json(path) {
    return (await get(path)).json();
  }

  const glSource = {
    vertex: `
      attribute vec2 point, tex;
      uniform vec4 view;
      varying vec2 uv;
      void main(){
        uv=vec2(tex.x,1.-tex.y);
        gl_Position=vec4(point*view.xy+view.zw,0.,1.);
      }`,
    fragment: `
      precision highp float;
      varying vec2 uv;
      uniform sampler2D atlas;
      uniform float opacity, marking;
      void main(){
        vec4 c=texture2D(atlas,uv);
        if(marking>0. && c.a*opacity<.45)discard;
        gl_FragColor=c*opacity;
      }`
  };

  async function openModel(base, targetCanvas) {
    const { FileReferences: r } = await json(modelUrl(base, 'Qing.model3.json'));
    const [mocBytes, meta, images] = await Promise.all([
      get(modelUrl(base, r.Moc)).then(x => x.arrayBuffer()),
      json(modelUrl(base, r.DisplayInfo)),
      Promise.all(r.Textures.map(async path => {
        const img = new Image();
        img.src = modelUrl(base, path);
        await img.decode();
        return img;
      }))
    ]);

    const C = window.Live2DCubismCore;
    const SDK = window.QingSDK;
    if (!C || !SDK) throw new Error('Live2D 运行库未就绪');
    const moc = C.Moc.fromArrayBuffer(mocBytes);
    if (!moc) throw new Error('MOC3 无法载入');
    SDK.CubismFramework.startUp();
    SDK.CubismFramework.initialize();

    const model = C.Model.fromMoc(moc);
    const p = model.parameters;
    const d = model.drawables;
    const wrapper = new SDK.CubismModel(model);
    wrapper.initialize();

    const physicsBytes = await (await get(base + r.Physics)).arrayBuffer();
    const physics = SDK.CubismPhysics.create(physicsBytes, physicsBytes.byteLength);
    physics.stabilization(wrapper);

    const spec = Object.fromEntries(p.ids.map((id, i) => [id, {
      name: meta.Parameters.find(x => x.Id === id)?.Name || id,
      i,
      min: p.minimumValues[i],
      max: p.maximumValues[i],
      base: p.defaultValues[i]
    }]));

    const gl = targetCanvas.getContext('webgl', { alpha: true, stencil: true, antialias: true });
    if (!gl || !gl.getContextAttributes()?.stencil) {
      throw new Error('当前浏览器不支持 WebGL 模板缓冲');
    }

    const prog = gl.createProgram();
    for (const type of ['vertex', 'fragment']) {
      const shader = gl.createShader(type === 'vertex' ? gl.VERTEX_SHADER : gl.FRAGMENT_SHADER);
      gl.shaderSource(shader, glSource[type]);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) || '着色器编译失败');
      }
      gl.attachShader(prog, shader);
    }
    gl.linkProgram(prog);
    gl.useProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) || '着色器链接失败');
    }

    const uniform = name => gl.getUniformLocation(prog, name);
    const viewport = uniform('view');
    const opacity = uniform('opacity');
    const marking = uniform('marking');
    const point = gl.getAttribLocation(prog, 'point');
    const tex = gl.getAttribLocation(prog, 'tex');
    gl.enableVertexAttribArray(point);
    gl.enableVertexAttribArray(tex);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    function createTexture(img) {
      const id = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, id);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      return id;
    }
    const atlases = images.map(createTexture);

    function createBuffer(data, target = gl.ARRAY_BUFFER) {
      const b = gl.createBuffer();
      gl.bindBuffer(target, b);
      if (data) gl.bufferData(target, data, gl.STATIC_DRAW);
      return b;
    }

    const indices = d.ids.map((_, i) => i);
    const geometry = indices.map(i => ({
      xy: createBuffer(),
      uv: createBuffer(d.vertexUvs[i]),
      ix: createBuffer(d.indices[i], gl.ELEMENT_ARRAY_BUFFER)
    }));

    function draw(i, mask = false) {
      const { xy, uv, ix } = geometry[i];
      gl.bindTexture(gl.TEXTURE_2D, atlases[d.textureIndices[i]]);
      gl.bindBuffer(gl.ARRAY_BUFFER, xy);
      gl.bufferData(gl.ARRAY_BUFFER, d.vertexPositions[i], gl.DYNAMIC_DRAW);
      gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, uv);
      gl.vertexAttribPointer(tex, 2, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ix);
      gl.uniform1f(marking, mask ? 1 : 0);
      gl.uniform1f(opacity, d.opacities[i]);
      gl.drawElements(gl.TRIANGLES, d.indices[i].length, gl.UNSIGNED_SHORT, 0);
    }

    function update(params, dt) {
      for (const id of Object.keys(params)) {
        const item = spec[id];
        if (!item) continue;
        const val = Number.isFinite(params[id]) ? clamp(params[id], item.min, item.max) : item.base;
        p.values[item.i] = val;
      }
      if (dt > 0) physics.evaluate(wrapper, dt);
      model.update();
      indices.sort((a, b) => d.renderOrders[a] - d.renderOrders[b]);
    }

    function paint({ w, h, s, x, y, dir }) {
      gl.viewport(0, 0, targetCanvas.width, targetCanvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
      gl.uniform4f(viewport, 1376 * s * dir / w, 1376 * s / h, 2 * x / w - 1, 1 - 2 * y / h);
      let stamp = 0;
      for (const i of indices) {
        if (d.opacities[i] < 0.001) continue;
        if (d.masks[i]?.length) {
          gl.enable(gl.STENCIL_TEST);
          gl.colorMask(false, false, false, false);
          gl.stencilFunc(gl.ALWAYS, ++stamp, 255);
          gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
          for (const m of d.masks[i]) draw(m, true);
          gl.colorMask(true, true, true, true);
          gl.stencilFunc(gl.EQUAL, stamp, 255);
          gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP);
        }
        draw(i);
        gl.disable(gl.STENCIL_TEST);
      }
      d.resetDynamicFlags();
    }

    return { update, paint, r, spec };
  }

  function setMood(cool, announce = false) {
    coolMode = cool;
    targetCool = cool ? 1 : 0;
    moodBtn.setAttribute('aria-pressed', String(cool));
    moodBtn.dataset.tip = cool ? '切回日常' : '酷酷表情';
    moodBtn.setAttribute('aria-label', cool ? '切回日常表情' : '切换酷酷表情');
    if (announce) {
      say(cool ? '酷酷模式上线，小虎牙藏不住啦。' : '换回日常表情啦～');
    }
    if (paused) {
      phase = targetCool;
      renderSingleFrame();
    }
  }

  function setPaused(on) {
    paused = on;
    pauseBtn.setAttribute('aria-pressed', String(on));
    pauseBtn.dataset.tip = on ? '继续动画' : '暂停动画';
    pauseBtn.setAttribute('aria-label', on ? '继续动画' : '暂停动画');
    if (on) stopLoop();
    else ensureLoop();
  }

  function setZoom(isNear) {
    near = isNear;
    zoomBtn.setAttribute('aria-pressed', String(isNear));
    zoomBtn.dataset.tip = isNear ? '切换全身' : '切换近景';
    zoomBtn.setAttribute('aria-label', isNear ? '切换全身视角' : '切换近景视角');
    if (paused) renderSingleFrame();
  }

  function showHalo() {
    clearTimeout(haloTimer);
    if (open) root.classList.add('is-halo');
  }

  function hideHaloSoon(delay = 320) {
    clearTimeout(haloTimer);
    haloTimer = setTimeout(() => {
      if (!hovering && !barEl.querySelector(':hover') && !stageEl.matches(':focus-within')) {
        root.classList.remove('is-halo');
      }
    }, delay);
  }

  function selectMotion(id, hold = 0) {
    if (!rig) return;
    lead = id === 'Vowels' && (values.ParamMouthOpenY > 0 || phase * idleWeight > 0) ? 0.30 : 0;
    from = { ...values };
    fromIdle = idleWeight;
    t = 0;
    key = id;
    holdUntil = hold > 0 ? hold : 0;
    if (paused && id !== 'Idle') setPaused(false);
    ensureLoop();
  }

  function shouldRun() {
    return open && loaded && !failed && !document.hidden && !(dialogEl && dialogEl.open);
  }

  // Q10 挂件以视线为主。动作和跟随共用角度上限，斜向拖动也只占一次幅度。
  function followGaze(state) {
    const length = Math.max(1, Math.hypot(dx, dy));
    const x = dx / length;
    const y = dy / length;
    state.ParamAngleX = clamp(state.ParamAngleX * 0.36 + 6 * x, -10, 10);
    state.ParamAngleY = clamp(state.ParamAngleY * 0.4 + 4 * y, -6, 6);
    state.ParamAngleZ = clamp(state.ParamAngleZ * 0.65, -6, 6);
    state.ParamBodyAngleX = clamp(state.ParamBodyAngleX * 0.5 + x, -3, 3);
    state.ParamEyeBallX = clamp(state.ParamEyeBallX * 0.75 + 0.78 * x, -0.9, 0.9);
    state.ParamEyeBallY = clamp(state.ParamEyeBallY * 0.75 + 0.65 * y, -0.8, 0.8);
  }

  function stepFrame(dt) {
    if (!rig || !clips || !faces) return;
    if (!paused) t += dt;

    if (clips[key] && key !== 'Idle' && t >= lead + clips[key].Meta.Duration) {
      selectMotion('Idle');
    } else if (!clips[key] && holdUntil > 0 && t >= holdUntil) {
      selectMotion('Idle');
    }

    const clip = clips[key] || clips.Idle;
    const { Meta: m, Curves: curves } = clip;
    const f = (Math.max(0, t - lead) % m.Duration) * m.Fps;
    const idx = Math.floor(f);
    const mix = f - idx;
    values = {};
    for (const { Id, Segments: s } of curves) {
      const baseIndex = 3 * idx;
      const v0 = s[baseIndex + 1];
      const v1 = s[baseIndex + 4] ?? v0;
      values[Id] = v0 * (1 - mix) + v1 * mix;
    }
    if (!clips[key] && faces[key]) {
      Object.assign(values, faces[key]);
    }

    const blend = Math.min(1, t / 0.22);
    for (const [id, p] of Object.entries(rig.spec)) {
      values[id] = (from[id] ?? p.base) * (1 - blend) + (values[id] ?? p.base) * blend;
    }

    idleWeight = fromIdle * (1 - blend) + (key === 'Idle' ? blend : 0);
    phase = clamp(phase + (targetCool ? 1 : -1) * dt / 0.18, 0, 1);
    const weight = phase * phase * (3 - 2 * phase);
    const pose = idleWeight * weight;

    const face = {
      ParamCool: faces.Daily.ParamCool * (1 - weight) + faces.Cool.ParamCool * weight,
      ParamAngleZ: values.ParamAngleZ + faces.Cool.ParamAngleZ * pose,
      ParamMouthOpenY: values.ParamMouthOpenY * (1 - pose) + faces.Cool.ParamMouthOpenY * pose,
      ParamMouthForm: values.ParamMouthForm * (1 - pose) + faces.Cool.ParamMouthForm * pose
    };

    const follow = paused ? 0 : 1 - Math.exp(-dt * (dragMoved && dragging ? 15 : 8.5));
    const tx = pointerActive ? pointerX : 0;
    const ty = pointerActive ? pointerY : 0;
    dx += (tx - dx) * follow;
    dy += (ty - dy) * follow;

    const hoverFollow = paused ? 0 : 1 - Math.exp(-dt * 9);
    hoverBlend += ((hovering ? 1 : 0) - hoverBlend) * hoverFollow;
    headBlend += ((hovering && hoverHead ? 1 : 0) - headBlend) * hoverFollow;

    const state = { ...values, ...face };
    if (hoverBlend > 0.005 && key === 'Idle') {
      state.ParamAngleZ += hoverBlend * (coolMode ? -2.2 : 3.2);
      if ('ParamWing' in state) state.ParamWing += hoverBlend * 0.32;
      if (!coolMode) {
        if ('ParamMouthForm' in state) state.ParamMouthForm = Math.max(state.ParamMouthForm, 0.42 * hoverBlend);
        if ('ParamBlush' in state) state.ParamBlush = Math.max(state.ParamBlush, 0.24 * hoverBlend + 0.22 * headBlend);
      }
      if (headBlend > 0.01 && 'ParamTuft' in state) {
        state.ParamTuft += Math.sin(t * 7) * 0.28 * headBlend;
      }
    }
    followGaze(state);
    rig.update(state, paused ? 0 : dt);

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const s = near ? Math.min(w / 540, h / 572) : Math.min(w / 660, h / 1024);
    const x = w / 2 + ((near ? 18 * pose : 0) - 9) * s;
    const y = h / 2 + (near ? 202 * s : 0);
    rig.paint({ w, h, s, x, y, dir: 1 });
  }

  function renderSingleFrame() {
    if (!rig || !open) return;
    stepFrame(1 / 60);
  }

  function tick(now) {
    raf = 0;
    if (!shouldRun()) return;
    const dt = clamp((now - lastTime) / 1000, 0, 0.08);
    lastTime = now;
    stepFrame(dt);
    if (!paused) raf = requestAnimationFrame(tick);
  }

  function ensureLoop() {
    if (paused || !shouldRun() || raf) return;
    lastTime = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  async function initModel() {
    if (loaded || loading || failed) return;
    loading = true;
    setStatus('正在唤醒小晴…');
    try {
      for (const src of SCRIPTS) {
        await loadScript(src);
      }
      rig = await openModel(MODEL_BASE, canvas);
      clips = {};
      faces = {};
      await Promise.all(Object.entries(rig.r.Motions).map(async ([id, [f]]) => {
        clips[id] = await json(MODEL_BASE + f.File);
      }));
      await Promise.all(rig.r.Expressions.map(async ({ Name, File }) => {
        const { Parameters } = await json(MODEL_BASE + File);
        faces[Name] = Object.fromEntries(Parameters.map(({ Id, Value }) => [Id, Value]));
      }));
      if (!rig.spec.ParamCool || !faces.Cool || !faces.Daily) {
        throw new Error('模型表情配置不完整');
      }
      loaded = true;
      loading = false;
      setStatus('');
      root.classList.add('is-ready');
      if (reducedMotion()) {
        setPaused(true);
        renderSingleFrame();
      } else {
        selectMotion('Wave');
        setTimeout(() => {
          if (open && !failed) say('你好呀，我就在阁楼窗边陪你逛。', 3200);
        }, 450);
      }
    } catch (err) {
      loading = false;
      failed = true;
      setStatus('互动形象暂时打不开');
      console.warn('[companion]', err);
    }
  }

  function setOpen(nextOpen, deferLoad = false) {
    open = nextOpen;
    root.classList.toggle('is-collapsed', !open);
    toggleBtn.setAttribute('aria-expanded', String(open));
    stageEl.hidden = !open;
    if (open) {
      if (!loaded && !loading && !failed) {
        if (!deferLoad) initModel();
      } else {
        renderSingleFrame();
        ensureLoop();
      }
    } else {
      stopLoop();
      clearTimeout(haloTimer);
      root.classList.remove('is-halo');
      hovering = false;
      hoverHead = false;
      dragging = false;
      pointerActive = false;
      if (bubble) {
        bubble.classList.remove('show');
        bubble.hidden = true;
      }
    }
  }

  function updateLookFromPointer(clientX, clientY, direct = false) {
    if (paused || !open || !loaded) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (direct) {
      pointerX = clamp((clientX - rect.left) / rect.width * 2 - 1, -1, 1);
      pointerY = clamp(1 - 2 * (clientY - rect.top) / rect.height, -1, 1);
    } else {
      const headX = rect.left + rect.width * 0.5;
      const headY = rect.top + rect.height * (near ? 0.42 : 0.28);
      const scaleX = Math.max(window.innerWidth * 0.36, 260);
      const scaleY = Math.max(window.innerHeight * 0.36, 220);
      pointerX = Math.tanh((clientX - headX) / scaleX);
      pointerY = Math.tanh((headY - clientY) / scaleY);
    }
    pointerActive = true;
    clearTimeout(pointerIdleTimer);
    if (!direct) {
      pointerIdleTimer = setTimeout(() => {
        if (!hovering && !dragging) pointerActive = false;
      }, 2800);
    }
    ensureLoop();
  }

  window.addEventListener('pointermove', e => {
    if (!open || !loaded || dragging || e.pointerType === 'touch') return;
    updateLookFromPointer(e.clientX, e.clientY, false);
  }, { passive: true });

  document.documentElement.addEventListener('pointerleave', () => {
    if (!dragging) {
      pointerActive = false;
      hovering = false;
      hoverHead = false;
    }
  });

  window.addEventListener('blur', () => {
    pointerActive = false;
    hovering = false;
    hoverHead = false;
    dragging = false;
  });

  canvas.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'mouse') return;
    hovering = true;
    showHalo();
    if (!loaded) return;
    ensureLoop();
    const now = performance.now();
    if (now - lastHoverSay > 7500 && key === 'Idle') {
      lastHoverSay = now;
      say(HOVER_LINES[Math.floor(Math.random() * HOVER_LINES.length)], 2600);
    }
  });

  canvas.addEventListener('pointerleave', () => {
    hovering = false;
    hoverHead = false;
    hideHaloSoon();
  });

  barEl.addEventListener('pointerover', e => {
    if (e.pointerType === 'mouse') showHalo();
  });
  barEl.addEventListener('pointerout', () => hideHaloSoon(220));
  stageEl.addEventListener('focusin', showHalo);
  stageEl.addEventListener('focusout', () => hideHaloSoon(120));

  canvas.addEventListener('pointerdown', e => {
    if (!loaded || e.button > 0) return;
    dragging = true;
    dragMoved = false;
    dragStart = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', e => {
    if (!loaded) return;
    const rect = canvas.getBoundingClientRect();
    const relY = rect.height ? (e.clientY - rect.top) / rect.height : 0.5;
    hoverHead = relY < (near ? 0.52 : 0.36);
    if (!dragging) return;
    if (dragStart && Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) > 8) {
      dragMoved = true;
    }
    if (dragMoved) updateLookFromPointer(e.clientX, e.clientY, true);
  });

  function finishPointer(e) {
    if (!dragging) return;
    const wasClick = !dragMoved;
    dragging = false;
    dragStart = null;
    if (e && canvas.hasPointerCapture?.(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
    if (dragMoved || !hovering) pointerActive = false;
    if (wasClick && e && !paused) handleTap(e.clientY);
  }

  canvas.addEventListener('pointerup', finishPointer);
  canvas.addEventListener('pointercancel', () => {
    dragging = false;
    dragStart = null;
    pointerActive = false;
  });

  function handleTap(clientY) {
    const rect = canvas.getBoundingClientRect();
    const relY = rect.height ? (clientY - rect.top) / rect.height : 0.5;
    const headLimit = near ? 0.54 : 0.36;
    const bodyLimit = near ? 0.96 : 0.72;
    if (relY < headLimit) {
      const act = HEAD_ACTIONS[headClicks++ % HEAD_ACTIONS.length];
      selectMotion(act.id, act.hold);
      say(act.line);
    } else if (relY < bodyLimit) {
      const act = BODY_ACTIONS[bodyClicks++ % BODY_ACTIONS.length];
      selectMotion(act.id);
      say(act.line);
    } else {
      const act = FOOT_ACTIONS[footClicks++ % FOOT_ACTIONS.length];
      selectMotion(act.id);
      say(act.line);
    }
  }

  canvas.addEventListener('dblclick', e => {
    e.preventDefault();
    if (!loaded) return;
    setMood(!coolMode, true);
  });

  toggleBtn.addEventListener('click', () => setOpen(!open));
  closeBtn.addEventListener('click', () => setOpen(false));
  moodBtn.addEventListener('click', () => setMood(!coolMode, true));
  waveBtn.addEventListener('click', () => {
    if (!loaded) return;
    const list = [
      { id: 'Wave', line: '右手打个招呼～' },
      { id: 'Wink', line: '眨个眼，祝你今天好心情！' },
      { id: 'Hello', line: '左手也挥一挥～' },
      { id: 'Laugh', line: '哈哈，留下来多坐会儿吧。' },
      { id: 'Look', line: '四处张望一下阁楼。' }
    ];
    const item = list[waveCycle++ % list.length];
    selectMotion(item.id);
    say(item.line);
  });
  zoomBtn.addEventListener('click', () => setZoom(!near));
  pauseBtn.addEventListener('click', () => setPaused(!paused));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else ensureLoop();
  });

  if (dialogEl) {
    const watchDialog = new MutationObserver(() => {
      if (dialogEl.open) stopLoop();
      else ensureLoop();
    });
    watchDialog.observe(dialogEl, { attributes: true, attributeFilter: ['open'] });
  }

  // Gentle cross-reactions to existing attic interactions
  const catBtn = document.getElementById('cat');
  if (catBtn) {
    catBtn.addEventListener('click', () => {
      if (!open || !loaded || paused) return;
      selectMotion('Laugh');
      say('橘猫又霸占了绿椅子啦～');
    });
  }
  const randomBtn = document.getElementById('random');
  if (randomBtn) {
    randomBtn.addEventListener('click', () => {
      if (!open || !loaded || paused) return;
      selectMotion('Wink');
    });
  }

  window.addEventListener('pagehide', () => {
    stopLoop();
    canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
  });

  // Initial state: expanded on desktop (lazy-loaded after first paint), collapsed on narrow screens
  root.hidden = false;
  setOpen(open, true);
  if (open) {
    const startLazy = () => {
      if ('requestIdleCallback' in window) {
        requestIdleCallback(() => { if (open) initModel(); }, { timeout: 1200 });
      } else {
        setTimeout(() => { if (open) initModel(); }, 200);
      }
    };
    if (document.readyState === 'complete') startLazy();
    else window.addEventListener('load', startLazy, { once: true });
  }
})();
