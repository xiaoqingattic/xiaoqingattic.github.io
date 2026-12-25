'use strict';

window.XiaoqingTheme = {
  mount({ key, fallback = 'attic', sheets = [], beforeChange } = {}) {
    document.body.insertAdjacentHTML('afterbegin', `<svg width="0" height="0" aria-hidden="true" class="pigment">
      <defs>
        <filter id="wet-edge" filterUnits="userSpaceOnUse" x="-120" y="-120" width="150%" height="150%">
          <feTurbulence type="fractalNoise" baseFrequency=".007 .009" numOctaves="3" seed="13" result="flow"/>
          <feDisplacementMap in="SourceGraphic" in2="flow" scale="154" xChannelSelector="R" yChannelSelector="G" result="bloom"/>
          <feTurbulence type="fractalNoise" baseFrequency=".076" numOctaves="1" seed="5" result="grain"/>
          <feDisplacementMap in="bloom" in2="grain" scale="19" xChannelSelector="R" yChannelSelector="G"/>
          <feGaussianBlur stdDeviation=".75" edgeMode="duplicate"/>
        </filter>
        <mask id="wash" maskUnits="userSpaceOnUse" x="-120" y="-120" width="150%" height="150%">
          <circle fill="white" class="center"/>
          <g fill="white" stroke="white" filter="url(#wet-edge)">
            <circle stroke-width="80" opacity=".13"/>
            <circle stroke-width="44" opacity=".29"/>
            <circle stroke-width="16" opacity=".54"/>
            <circle/>
          </g>
        </mask>
        <mask id="rim" maskUnits="userSpaceOnUse" x="-120" y="-120" width="150%" height="150%">
          <rect x="-120" y="-120" width="150%" height="150%" fill="white"/>
          <g filter="url(#wet-edge)">
            <circle stroke="black" stroke-width="67" opacity=".19"/>
            <circle stroke="black" stroke-width="43" opacity=".39"/>
          </g>
        </mask>
      </defs>
    </svg>`);
    const root = document.documentElement;
    const buttons = document.querySelectorAll('button[data-palette]');
    const meta = document.querySelector('meta[name="theme-color"]');
    let activePalette;
    let paletteTransition;

    function applyPalette(id) {
      const sheet = sheets.find(item => item.id === id);
      const known = sheet || id === 'blue' || id === 'attic';
      activePalette = known ? id : fallback;
      root.dataset.palette = activePalette;
      for (const button of buttons) {
        button.setAttribute('aria-pressed', button.dataset.palette === activePalette);
      }
      sheet?.colors.forEach(([, hex], index) => root.style.setProperty('--paint' + index, hex));
      if (meta) meta.content = getComputedStyle(document.body).backgroundColor;
    }

    let savedPalette;
    if (key) {
      try { savedPalette = localStorage.getItem(key); } catch { /* 本地存储不可用 */ }
    }
    applyPalette(savedPalette);

    function changePalette(event, id) {
      paletteTransition?.skipTransition();
      paletteTransition = null;
      if (id === activePalette) return;
      const rect = event.currentTarget.getBoundingClientRect();
      const x = event.detail ? event.clientX : rect.left + rect.width / 2;
      const y = event.detail ? event.clientY : rect.top + rect.height / 2;
      const update = () => {
        beforeChange?.();
        applyPalette(id);
        if (key) {
          try { localStorage.setItem(key, id); } catch { /* 临时浏览也可以换色 */ }
        }
      };
      if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        update();
        return;
      }
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      root.style.setProperty('--x', x + 'px');
      root.style.setProperty('--y', y + 'px');
      root.style.setProperty('--radius', Math.ceil(radius) + 'px');
      // 快速连点时，被跳过的动画也会执行回调，只应用最后一次选择。
      const transition = document.startViewTransition(() => {
        if (paletteTransition === transition) update();
      });
      paletteTransition = transition;
      transition.finished.finally(() => {
        if (paletteTransition === transition) paletteTransition = null;
      });
    }

    for (const button of buttons) {
      button.addEventListener('click', event => changePalette(event, button.dataset.palette));
    }
    return {
      get active() { return activePalette; },
      change: changePalette
    };
  }
};
