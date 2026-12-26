'use strict';

(() => {
  // 相对入口脚本定位，同一份组件用于根站、子路径与样张。
  if (document.getElementById('companion') || location.protocol === 'file:') return;
  const script = document.currentScript;
  const folder = new URL('live2d/', script.src);
  const version = new URL(script.src).search;
  const modelUrl = (base, path) => new URL(path, base).href + version;
  const SCRIPTS = ['core.js', 'framework.js'].map(name => modelUrl(folder, name));
  const costumes = {
    attic: { dir: 'model', label: '电燕机甲' },
    blue: { dir: 'blue', label: '晴蓝典藏 · 纸船竞速' },
    island: { dir: 'island', label: '晴岛小邮差' }
  };
  // 阁楼手帐的取色也归入最接近的衣橱。
  const journals = {
    'cloud-laundry': 'blue', 'snow-ears': 'blue', ants: 'blue',
    bookbinder: 'island', mushroom: 'island', lotus: 'island'
  };
  function currentLook() {
    const { scene, palette } = document.documentElement.dataset;
    const id = scene || palette;
    return Object.hasOwn(costumes, id) ? id : journals[id] || 'attic';
  }
  let activeLook;
  document.body.insertAdjacentHTML('beforeend', `
  <div role="complementary" id="companion" class="companion" aria-label="小晴 Live2D 互动挂件" hidden>
    <div class="companion-stage">
      <output class="companion-bubble" aria-live="polite" hidden></output>
      <div class="companion-bar" role="toolbar" aria-label="小晴互动控制">
        <button type="button" data-act="mood" data-tip="酷酷表情" aria-pressed="false" aria-label="切换酷酷表情">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2 5 14h6l-1 8 9-12h-6z"/></svg>
        </button>
        <button type="button" data-act="wave" data-tip="打个招呼" aria-label="做个互动动作">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 11V6a1.5 1.5 0 0 0-3 0v3M15 9V4.5a1.5 1.5 0 0 0-3 0V9M12 9V5.5a1.5 1.5 0 0 0-3 0V12l-1.6-1.6a1.6 1.6 0 0 0-2.3 2.2l4.4 5.2A6 6 0 0 0 14 20h1a5 5 0 0 0 5-5v-4a1.5 1.5 0 0 0-2 0"/></svg>
        </button>
        <button type="button" data-act="zoom" data-tip="切换近景" aria-pressed="false" aria-label="切换近景与全身">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M11 8.5v5M8.5 11h5"/></svg>
        </button>
        <button type="button" data-act="pause" data-tip="暂停动画" aria-pressed="false" aria-label="暂停或继续动画">
          <svg class="icon-pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>
          <svg class="icon-play" viewBox="0 0 24 24" aria-hidden="true"><path d="m8 6 10 6-10 6z"/></svg>
        </button>
        <button type="button" data-act="hide" data-tip="收起小晴" class="companion-hide" aria-label="收起小晴挂件">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6 18 18M18 6 6 18"/></svg>
        </button>
      </div>
      <canvas class="companion-canvas" aria-label="小晴 Live2D 形象，可跟随光标、悬停、点击或拖动互动"></canvas>
      <button type="button" class="companion-status" hidden></button>
    </div>
    <button type="button" class="companion-fab" aria-expanded="true" aria-label="展开或收起小晴互动形象">
      <svg width="22" height="22" aria-hidden="true" viewBox="0 0 60 60" fill="none" stroke-linecap="round" stroke-linejoin="round">
<path fill="#efad46" d="M48 29C52 43 37 51 25 48S7 31 16 20 41 9 48 29Z"/>
<path stroke="#a6572e" stroke-width="2.6" d="M44 23C53 40 33 51 21 44 9 38 10 21 22 16c9-5 18 0 21 5M29 3l1 6M15 7l3 5M6 16l5 3M3 31l5-1M7 44l5-3M17 53l3-5M30 51l1 6M42 48l4 5M49 40l5 3M51 29h6M49 18l5-3M41 11l3-6"/>
<path stroke="#533325" stroke-width="2.4" d="M23 29l.2 2m12-3v1.9M27 35q3 3 6-1"/>
</svg>

      <span>展开小晴</span>
    </button>
  </div>
`);
  const root = document.getElementById('companion');
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isNarrow = () => matchMedia("(max-width: 960px)").matches;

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
    '找到喜欢的东西了吗？',
    '双击我可以切换酷酷表情哦。',
    '鼠标动一动，我的目光会跟着你走。'
  ];
  const HEAD_ACTIONS = [
    { id: 'Shy', hold: 2.6, line: '哎呀，被摸头了……' },
    { id: 'Wink', hold: 0, line: '呆毛要翘起来啦！' },
    { id: 'Surprise', hold: 2.1, line: '嗯？发现什么好玩的了？' }
  ];
  const BODY_ACTIONS = [
    { id: 'Wave', line: '你好呀，我是小晴！' },
    { id: 'Hello', line: '今天也挑一页喜欢的收藏吧。' },
    { id: 'Laugh', line: '嘿嘿，今天阳光正好呢。' },
    { id: 'Look', line: '我看看……那边有什么？' }
  ];
  const FOOT_ACTIONS = [
    { id: 'Wink', line: '跟上我的脚步啦！' },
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

  async function readModel(base, r) {
    const [mocBytes, meta, images, physicsBytes] = await Promise.all([
      get(modelUrl(base, r.Moc)).then(x => x.arrayBuffer()),
      json(modelUrl(base, r.DisplayInfo)),
      Promise.all(r.Textures.map(async path => {
        const img = new Image();
        img.src = modelUrl(base, path);
        await img.decode();
        return img;
      })),
      get(modelUrl(base, r.Physics)).then(x => x.arrayBuffer())
    ]);
    return { mocBytes, meta, images, physicsBytes };
  }

  function openModel({ mocBytes, meta, images, physicsBytes }, targetCanvas) {
    const C = window.Live2DCubismCore;
    const SDK = window.QingSDK;
    if (!C || !SDK) throw new Error('Live2D 运行库未就绪');
    const moc = C.Moc.fromArrayBuffer(mocBytes);
    if (!moc) throw new Error('MOC3 无法载入');

    const model = C.Model.fromMoc(moc);
    const p = model.parameters;
    const d = model.drawables;
    const wrapper = new SDK.CubismModel(model);
    wrapper.initialize();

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
      gl.deleteShader(shader);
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
      gl.useProgram(prog);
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

    function dispose() {
      for (const buffers of geometry) {
        for (const buffer of Object.values(buffers)) gl.deleteBuffer(buffer);
      }
      for (const atlas of atlases) gl.deleteTexture(atlas);
      gl.deleteProgram(prog);
      physics.release();
      wrapper.release();
      moc._release();
    }
    return { update, paint, dispose, spec };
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
    return open && loaded && !document.hidden && !(dialogEl && dialogEl.open);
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
    if (activeLook === 'island') {
      // 待机才眨单眼。招手、表情和酷酷模式各自接回完整的双眼控制。
      const smile = idleWeight * (1 - weight);
      const wink = { ...faces.Wink, ParamMouthOpenY: 0.75, ParamBlush: 0.32 };
      for (const [param, value] of Object.entries(wink)) {
        state[param] += (value - state[param]) * smile;
      }
    }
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

  // 只加载可见造型。相同请求合并，旧请求晚返回时不覆盖新主题。
  const pending = new Map();
  let sdkReady;
  function loadSDK() {
    if (!sdkReady) sdkReady = (async () => {
      if (!window.Live2DCubismCore) await loadScript(SCRIPTS[0]);
      if (!window.QingSDK) await loadScript(SCRIPTS[1]);
      const sdk = window.QingSDK.CubismFramework;
      sdk.startUp();
      sdk.initialize();
    })().catch(error => { sdkReady = null; throw error; });
    return sdkReady;
  }

  async function loadLook(look) {
    const base = new URL(costumes[look].dir + '/', folder);
    const read = path => json(modelUrl(base, path));
    const { FileReferences: r } = await read('Qing.model3.json');
    const [data, motions, expressions] = await Promise.all([
      readModel(base, r),
      Promise.all(Object.entries(r.Motions).map(async ([id, [file]]) => [id, await read(file.File)])),
      Promise.all(r.Expressions.map(async ({ Name, File }) => {
        const { Parameters } = await read(File);
        return [Name, Object.fromEntries(Parameters.map(({ Id, Value }) => [Id, Value]))];
      })),
      loadSDK()
    ]);
    return { data, clips: Object.fromEntries(motions), faces: Object.fromEntries(expressions) };
  }

  async function initModel() {
    const look = currentLook();
    setStatus('');
    if (!open || activeLook === look) return;
    if (!loaded) setStatus('正在唤醒小晴…');
    if (pending.has(look)) return;
    const request = loadLook(look);
    pending.set(look, request);
    try {
      const next = await request;
      if (!open || look !== currentLook()) return;
      if (!next.faces.Cool || !next.faces.Daily || !next.faces.Wink || !next.clips.Idle) {
        throw new Error('缺少待机或表情');
      }
      const nextRig = openModel(next.data, canvas);
      const first = !loaded;
      rig?.dispose();
      rig = nextRig;
      clips = next.clips;
      faces = next.faces;
      activeLook = look;
      loaded = true;
      root.dataset.look = look;
      root.classList.add('is-ready');
      canvas.setAttribute('aria-label', '小晴 · ' + costumes[look].label + '，点击或拖动互动');
      bubble.hidden = true;
      setStatus('');
      from = {};
      values = {};
      idleWeight = 1;
      key = 'Idle';
      t = 0;
      lead = 0;
      holdUntil = 0;
      fromIdle = 1;
      phase = look === 'blue' ? 1 : 0;
      if (first && reducedMotion()) setPaused(true);
      setMood(look === 'blue');
      if (first && !paused && look === 'attic') selectMotion('Wave');
      renderSingleFrame();
      ensureLoop();
    } catch (err) {
      if (open && look === currentLook()) {
        setStatus('造型加载失败，点此重试');
        console.warn('[companion]', err);
      }
    } finally {
      pending.delete(look);
    }
  }
  statusEl.addEventListener('click', initModel);
  new MutationObserver(initModel).observe(document.documentElement, {
    attributeFilter: ['data-palette', 'data-scene']
  });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', e => {
    if (e.matches) setPaused(true);
  });

  function setOpen(nextOpen, deferLoad = false) {
    open = nextOpen;
    root.classList.toggle('is-collapsed', !open);
    toggleBtn.setAttribute('aria-expanded', String(open));
    stageEl.hidden = !open;
    if (open) {
      if (!loaded || currentLook() !== activeLook) {
        if (!deferLoad) initModel();
        if (loaded) ensureLoop();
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
      { id: 'Look', line: '让我四处看看。' }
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

  window.addEventListener('pageshow', ensureLoop);
  window.addEventListener('pagehide', event => {
    stopLoop();
    if (event.persisted || !loaded) return;
    rig.dispose();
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
