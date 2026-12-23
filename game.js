(() => {
  'use strict';

  /* -------------------------------------------------------------------------
   * Configuration
   * ---------------------------------------------------------------------- */
  const CONFIG = Object.freeze({
    LOGICAL_WIDTH: 1280,
    LOGICAL_HEIGHT: 720,
    MAX_DT: 0.05, // Clamp delta time (seconds) to handle tab switches safely
    SNOW_COUNT: 110,
    PARALLAX_DRIFT_SPEED: 22, // Subtle automatic camera pan speed (px/s)
    COLORS: {
      skyTop: '#040911',
      skyUpper: '#081626',
      skyMid: '#0e2842',
      skyHorizon: '#1d4969',
      auroraA: 'rgba(56, 189, 248, 0.16)',
      auroraB: 'rgba(125, 211, 252, 0.09)',
      star: '#e0f2fe',
      mountainFarShadow: '#0b1e33',
      mountainFarLight: '#173859',
      mountainMidShadow: '#0e2740',
      mountainMidLight: '#1f4b70',
      snowCapFar: '#93c5fd',
      snowCapMid: '#cfe8ff',
      snowCapBright: '#f0f9ff',
      glacierDark: '#0a2238',
      glacierMid: '#154366',
      glacierBright: '#38bdf8',
      glacierEdge: '#bae6fd',
      crevasseTop: '#082036',
      crevasseMid: '#041221',
      crevasseAbyss: '#02070d',
      crevasseGlow: 'rgba(56, 189, 248, 0.28)',
      iceSurfaceTop: '#e0f2fe',
      iceSurfaceSide: '#38bdf8',
      iceSurfaceDeep: '#0c4a6e',
      bridgeTop: '#dbeafe',
      bridgeSide: '#7dd3fc',
      bridgeShadow: '#0c3554',
      rockDark: '#0f172a',
      rockMid: '#1e293b',
      rockLight: '#334155',
      rockFrost: '#cbd5e1',
      mist: 'rgba(186, 230, 253, 0.08)',
      hudText: 'rgba(224, 242, 254, 0.6)',
    },
  });

  /* -------------------------------------------------------------------------
   * Game States
   * ---------------------------------------------------------------------- */
  const GameState = Object.freeze({
    START: 'START',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    GAME_OVER: 'GAME_OVER',
  });

  /* -------------------------------------------------------------------------
   * State Manager
   * ---------------------------------------------------------------------- */
  const StateManager = {
    current: GameState.START,
    listeners: new Set(),

    set(nextState) {
      if (!Object.values(GameState).includes(nextState) || this.current === nextState) {
        return;
      }
      const prevState = this.current;
      this.current = nextState;
      this.listeners.forEach((fn) => fn(nextState, prevState));
    },

    onChange(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    },

    is(state) {
      return this.current === state;
    },
  };

  /* -------------------------------------------------------------------------
   * HUD Controller
   * ---------------------------------------------------------------------- */
  const HUD = {
    elements: {
      root: document.getElementById('hud'),
      pressure: document.getElementById('hud-pressure'),
      altitude: document.getElementById('hud-altitude'),
      integrity: document.getElementById('hud-integrity'),
      state: document.getElementById('hud-state'),
      fps: document.getElementById('hud-fps'),
      pauseBtn: document.getElementById('pause-btn'),
      startScreen: document.getElementById('start-screen'),
      pauseScreen: document.getElementById('pause-screen'),
    },

    syncVisibility(state) {
      const { root, startScreen, pauseScreen, state: stateLabel, pauseBtn } = this.elements;

      startScreen.classList.toggle('hidden', state !== GameState.START);
      pauseScreen.classList.toggle('hidden', state !== GameState.PAUSED);
      root.classList.toggle('hidden', state === GameState.START);

      stateLabel.textContent = state;
      pauseBtn.textContent = state === GameState.PAUSED ? 'Resume' : 'Pause';
    },

    updateTelemetry({ pressure, altitude, integrity, fps }) {
      if (pressure !== undefined) {
        this.elements.pressure.textContent = `${pressure.toFixed(1)} kPa`;
      }
      if (altitude !== undefined) {
        this.elements.altitude.textContent = `${Math.round(altitude)} m`;
      }
      if (integrity !== undefined) {
        this.elements.integrity.textContent = `${Math.round(integrity)}%`;
      }
      if (fps !== undefined) {
        this.elements.fps.textContent = String(Math.round(fps));
      }
    },
  };

  /* -------------------------------------------------------------------------
   * Helpers
   * ---------------------------------------------------------------------- */
  function createRng(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function wrapX(x, span) {
    return ((x % span) + span) % span;
  }

  /* -------------------------------------------------------------------------
   * Environment (Procedural Alpine Icefield Data & Update)
   * ---------------------------------------------------------------------- */
  const Environment = {
    cameraX: 0,
    time: 0,
    stars: [],
    snowParticles: [],
    spindrift: [],
    farMountains: [],
    midMountains: [],
    glacierFormations: [],
    rocks: [],

    init() {
      const rand = createRng(40921);

      // Distant crisp alpine stars
      this.stars = Array.from({ length: 65 }, () => ({
        x: rand() * CONFIG.LOGICAL_WIDTH,
        y: rand() * (CONFIG.LOGICAL_HEIGHT * 0.48),
        r: 0.6 + rand() * 1.4,
        phase: rand() * Math.PI * 2,
        speed: 0.8 + rand() * 1.8,
      }));

      // Snow-covered far mountain range (tileable across 1280px)
      this.farMountains = [
        { x: 0, w: 280, peakY: 225, ridgeOffset: -20 },
        { x: 185, w: 340, peakY: 165, ridgeOffset: 30 },
        { x: 430, w: 300, peakY: 210, ridgeOffset: -15 },
        { x: 650, w: 370, peakY: 145, ridgeOffset: -35 },
        { x: 920, w: 310, peakY: 198, ridgeOffset: 25 },
        { x: 1120, w: 260, peakY: 235, ridgeOffset: -10 },
      ];

      // Midground steeper snow peaks
      this.midMountains = [
        { x: -40, w: 290, peakY: 290, ridgeOffset: 18 },
        { x: 190, w: 320, peakY: 250, ridgeOffset: -28 },
        { x: 460, w: 280, peakY: 305, ridgeOffset: 22 },
        { x: 690, w: 350, peakY: 235, ridgeOffset: -22 },
        { x: 980, w: 330, peakY: 278, ridgeOffset: 15 },
      ];

      // Large crystalline glacier serac formations
      this.glacierFormations = [
        { x: 60, w: 170, h: 195, skew: 22 },
        { x: 340, w: 210, h: 240, skew: -18 },
        { x: 740, w: 240, h: 260, skew: 26 },
        { x: 1060, w: 190, h: 210, skew: -20 },
      ];

      // Frozen rock formations anchored on the ice shelves
      this.rocks = [
        { x: 130, y: 558, scale: 1.0 },
        { x: 525, y: 542, scale: 0.78 },
        { x: 905, y: 552, scale: 1.12 },
        { x: 1145, y: 562, scale: 0.85 },
      ];

      // Layered atmospheric snow particles (depth 0.35 = far, 1.0 = near)
      this.snowParticles = Array.from({ length: CONFIG.SNOW_COUNT }, () => {
        const depth = 0.35 + rand() * 0.65;
        return {
          x: rand() * CONFIG.LOGICAL_WIDTH,
          y: rand() * CONFIG.LOGICAL_HEIGHT,
          radius: 0.7 + depth * 2.2,
          speedY: 16 + depth * 46,
          driftX: -28 - depth * 32,
          alpha: 0.18 + depth * 0.52,
          depth,
          swayPhase: rand() * Math.PI * 2,
        };
      });

      // Low blowing spindrift streaks across the glacier floor
      this.spindrift = Array.from({ length: 14 }, () => ({
        x: rand() * CONFIG.LOGICAL_WIDTH,
        y: 480 + rand() * 210,
        w: 120 + rand() * 220,
        h: 8 + rand() * 16,
        speed: 40 + rand() * 65,
        alpha: 0.04 + rand() * 0.06,
      }));
    },

    update(dt, panInput) {
      this.time += dt;
      // Subtle continuous drift + optional manual A/D or Arrow panning
      const drift = CONFIG.PARALLAX_DRIFT_SPEED + panInput * 160;
      this.cameraX += drift * dt;

      const w = CONFIG.LOGICAL_WIDTH;
      const h = CONFIG.LOGICAL_HEIGHT;

      for (const p of this.snowParticles) {
        const sway = Math.sin(this.time * 1.4 + p.swayPhase) * 14 * p.depth;
        p.x += (p.driftX + sway) * dt;
        p.y += p.speedY * dt;

        if (p.y > h + p.radius) {
          p.y = -p.radius;
          p.x = Math.random() * w;
        }
        if (p.x < -p.radius * 4) p.x = w + p.radius * 2;
        if (p.x > w + p.radius * 4) p.x = -p.radius * 2;
      }

      for (const s of this.spindrift) {
        s.x -= s.speed * dt;
        if (s.x + s.w < 0) {
          s.x = w + 20;
        }
      }
    },
  };

  /* -------------------------------------------------------------------------
   * Renderer (Custom Canvas Drawing & Gradients)
   * ---------------------------------------------------------------------- */
  const Renderer = {
    canvas: document.getElementById('game-canvas'),
    ctx: null,
    scale: 1,

    init() {
      this.ctx = this.canvas.getContext('2d');
      this.resize();
      window.addEventListener('resize', () => this.resize());
    },

    resize() {
      const rect = this.canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
      this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
      this.scale = this.canvas.width / CONFIG.LOGICAL_WIDTH;
    },

    render(env, state) {
      const ctx = this.ctx;
      const w = CONFIG.LOGICAL_WIDTH;
      const h = CONFIG.LOGICAL_HEIGHT;

      ctx.save();
      ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);

      // 1. Sky, stars & subtle glacial aurora
      this.drawSky(ctx, w, h);
      this.drawStars(ctx, env);
      this.drawAurora(ctx, w, h, env.time);

      // 2. Parallax far & mid snow-covered mountain ranges
      this.drawMountainRange(
        ctx,
        w,
        h,
        env.farMountains,
        env.cameraX * 0.08,
        520,
        CONFIG.COLORS.mountainFarShadow,
        CONFIG.COLORS.mountainFarLight,
        CONFIG.COLORS.snowCapFar
      );

      this.drawAtmosphereBand(ctx, w, 300, 500, 'rgba(29, 73, 105, 0.28)');

      this.drawMountainRange(
        ctx,
        w,
        h,
        env.midMountains,
        env.cameraX * 0.18,
        560,
        CONFIG.COLORS.mountainMidShadow,
        CONFIG.COLORS.mountainMidLight,
        CONFIG.COLORS.snowCapMid
      );

      // 3. Large crystalline glacier formations (parallax layer 3)
      this.drawGlacierFormations(ctx, w, env.glacierFormations, env.cameraX * 0.34);

      this.drawAtmosphereBand(ctx, w, 400, 580, 'rgba(125, 211, 252, 0.09)');

      // 4. Mid-foreground icefield shelves & deep blue crevasses
      this.drawIcefieldWithCrevasses(ctx, w, h);

      // 5. Frozen rock formations on the shelves
      this.drawFrozenRocks(ctx, env.rocks);

      // 6. Elevated ice platforms & suspended ice bridges
      this.drawIceBridge(ctx, 292, 540, 212, 22);
      this.drawIceBridge(ctx, 682, 528, 226, 22);
      this.drawIcePlatform(ctx, 412, 430, 175, 28);
      this.drawIcePlatform(ctx, 948, 418, 160, 26);

      // 7. Spindrift mist & multi-depth atmospheric snow particles
      this.drawSpindrift(ctx, env.spindrift);
      this.drawSnow(ctx, env.snowParticles);

      if (state === GameState.PLAYING) {
        this.drawPlayingHint(ctx, w, h);
      }

      ctx.restore();
    },

    drawSky(ctx, w, h) {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, CONFIG.COLORS.skyTop);
      grad.addColorStop(0.28, CONFIG.COLORS.skyUpper);
      grad.addColorStop(0.62, CONFIG.COLORS.skyMid);
      grad.addColorStop(1, CONFIG.COLORS.skyHorizon);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle cold moon halo
      const moonX = w * 0.78;
      const moonY = h * 0.19;
      const halo = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 170);
      halo.addColorStop(0, 'rgba(224, 242, 254, 0.28)');
      halo.addColorStop(0.35, 'rgba(125, 211, 252, 0.1)');
      halo.addColorStop(1, 'rgba(125, 211, 252, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);

      ctx.beginPath();
      ctx.arc(moonX, moonY, 22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.fill();
    },

    drawStars(ctx, env) {
      for (const s of env.stars) {
        const twinkle = 0.45 + 0.55 * Math.sin(env.time * s.speed + s.phase);
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 242, 254, ${0.2 + twinkle * 0.55})`;
        ctx.fill();
      }
    },

    drawAurora(ctx, w, h, time) {
      ctx.save();
      for (let i = 0; i < 2; i += 1) {
        const baseY = h * (0.2 + i * 0.08);
        const grad = ctx.createLinearGradient(0, baseY - 60, 0, baseY + 70);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
        grad.addColorStop(0.5, i === 0 ? CONFIG.COLORS.auroraA : CONFIG.COLORS.auroraB);
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, baseY + 60);
        for (let x = 0; x <= w; x += 64) {
          const wave = Math.sin(x * 0.005 + time * 0.35 + i * 1.9) * 28;
          ctx.lineTo(x, baseY + wave);
        }
        ctx.lineTo(w, baseY + 120);
        ctx.lineTo(0, baseY + 120);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    },

    drawMountainRange(ctx, w, h, peaks, offsetX, baseY, shadowColor, lightColor, snowColor) {
      const span = w;
      for (const m of peaks) {
        const drawAt = (baseX) => {
          const leftX = baseX;
          const rightX = baseX + m.w;
          const peakX = baseX + m.w * 0.5 + m.ridgeOffset;
          const peakY = m.peakY;

          // Shadowed left face
          const shadowGrad = ctx.createLinearGradient(leftX, peakY, peakX, baseY);
          shadowGrad.addColorStop(0, shadowColor);
          shadowGrad.addColorStop(1, '#081524');
          ctx.fillStyle = shadowGrad;
          ctx.beginPath();
          ctx.moveTo(leftX, baseY);
          ctx.lineTo(peakX, peakY);
          ctx.lineTo(peakX - m.w * 0.06, baseY);
          ctx.closePath();
          ctx.fill();

          // Moonlit right face
          const lightGrad = ctx.createLinearGradient(peakX, peakY, rightX, baseY);
          lightGrad.addColorStop(0, lightColor);
          lightGrad.addColorStop(1, shadowColor);
          ctx.fillStyle = lightGrad;
          ctx.beginPath();
          ctx.moveTo(peakX, peakY);
          ctx.lineTo(rightX, baseY);
          ctx.lineTo(peakX - m.w * 0.06, baseY);
          ctx.closePath();
          ctx.fill();

          // Snow cap on right lit slope
          const capDepth = (baseY - peakY) * 0.36;
          ctx.fillStyle = snowColor;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.moveTo(peakX, peakY);
          ctx.lineTo(peakX + m.w * 0.19, peakY + capDepth);
          ctx.lineTo(peakX + m.w * 0.09, peakY + capDepth * 0.78);
          ctx.lineTo(peakX - m.w * 0.02, peakY + capDepth * 1.02);
          ctx.lineTo(peakX - m.w * 0.08, peakY + capDepth * 0.68);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
        };

        const x = wrapX(m.x - offsetX, span);
        drawAt(x);
        if (x + m.w > w) drawAt(x - span);
        if (x < 0) drawAt(x + span);
      }

      // Fill beneath range base
      ctx.fillStyle = shadowColor;
      ctx.fillRect(0, baseY - 1, w, h - baseY + 1);
    },

    drawGlacierFormations(ctx, w, formations, offsetX) {
      const groundY = 560;
      const span = w + 160;

      for (const g of formations) {
        const x = wrapX(g.x - offsetX, span) - 80;
        const topY = groundY - g.h;
        const midX = x + g.w * 0.48 + g.skew;

        // Main dark glacier facet
        const mainGrad = ctx.createLinearGradient(x, topY, x + g.w, groundY);
        mainGrad.addColorStop(0, CONFIG.COLORS.glacierMid);
        mainGrad.addColorStop(0.65, CONFIG.COLORS.glacierDark);
        mainGrad.addColorStop(1, '#051322');
        ctx.fillStyle = mainGrad;
        ctx.beginPath();
        ctx.moveTo(x, groundY);
        ctx.lineTo(x + g.w * 0.18, topY + g.h * 0.28);
        ctx.lineTo(midX, topY);
        ctx.lineTo(x + g.w * 0.84, topY + g.h * 0.22);
        ctx.lineTo(x + g.w, groundY);
        ctx.closePath();
        ctx.fill();

        // Lit icy facet
        const facetGrad = ctx.createLinearGradient(midX, topY, x + g.w * 0.9, groundY);
        facetGrad.addColorStop(0, 'rgba(186, 230, 253, 0.34)');
        facetGrad.addColorStop(0.5, 'rgba(56, 189, 248, 0.18)');
        facetGrad.addColorStop(1, 'rgba(12, 74, 110, 0.08)');
        ctx.fillStyle = facetGrad;
        ctx.beginPath();
        ctx.moveTo(midX, topY);
        ctx.lineTo(x + g.w * 0.84, topY + g.h * 0.22);
        ctx.lineTo(x + g.w, groundY);
        ctx.lineTo(midX + g.w * 0.04, groundY);
        ctx.closePath();
        ctx.fill();

        // Sharp crystalline rim highlight
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + g.w * 0.18, topY + g.h * 0.28);
        ctx.lineTo(midX, topY);
        ctx.lineTo(x + g.w * 0.84, topY + g.h * 0.22);
        ctx.stroke();
      }
    },

    drawAtmosphereBand(ctx, w, yTop, yBottom, color) {
      const grad = ctx.createLinearGradient(0, yTop, 0, yBottom);
      grad.addColorStop(0, 'rgba(186, 230, 253, 0)');
      grad.addColorStop(0.5, color);
      grad.addColorStop(1, 'rgba(186, 230, 253, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, yTop, w, yBottom - yTop);
    },

    drawIcefieldWithCrevasses(ctx, w, h) {
      // Deep blue crevasse backdrop beneath the shelves
      const crevasseGrad = ctx.createLinearGradient(0, 520, 0, h);
      crevasseGrad.addColorStop(0, CONFIG.COLORS.crevasseTop);
      crevasseGrad.addColorStop(0.45, CONFIG.COLORS.crevasseMid);
      crevasseGrad.addColorStop(1, CONFIG.COLORS.crevasseAbyss);
      ctx.fillStyle = crevasseGrad;
      ctx.fillRect(0, 520, w, h - 520);

      // Subtle glowing rift light inside both crevasses
      const drawRiftGlow = (cx, width) => {
        const glow = ctx.createRadialGradient(cx, 660, 10, cx, 660, width);
        glow.addColorStop(0, CONFIG.COLORS.crevasseGlow);
        glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(cx - width, 530, width * 2, h - 530);
      };
      drawRiftGlow(398, 170);
      drawRiftGlow(795, 180);

      // Three main glacier ice shelves separated by deep crevasses
      this.drawIceShelf(ctx, [
        [0, 560], [180, 554], [308, 540], [286, 610], [262, h], [0, h],
      ], 0, 308, 540);

      this.drawIceShelf(ctx, [
        [490, 542], [585, 536], [696, 528], [716, 608], [734, h], [462, h], [478, 610],
      ], 490, 696, 528);

      this.drawIceShelf(ctx, [
        [892, 532], [1040, 545], [w, 556], [w, h], [860, h], [876, 605],
      ], 892, w, 532);
    },

    drawIceShelf(ctx, points, leftX, rightX, topY) {
      const grad = ctx.createLinearGradient(0, topY, 0, CONFIG.LOGICAL_HEIGHT);
      grad.addColorStop(0, '#1e5b82');
      grad.addColorStop(0.22, '#0f3654');
      grad.addColorStop(0.65, '#071d32');
      grad.addColorStop(1, '#030d18');

      ctx.fillStyle = grad;
      ctx.beginPath();
      points.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fill();

      // Top snow crust highlight
      ctx.strokeStyle = CONFIG.COLORS.snowCapBright;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const topPoints = points.slice(0, 3);
      topPoints.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();

      // Subtle vertical ice fracture lines on cliff face
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
      ctx.lineWidth = 1.2;
      const steps = 4;
      for (let i = 1; i < steps; i += 1) {
        const fx = leftX + ((rightX - leftX) / steps) * i;
        ctx.beginPath();
        ctx.moveTo(fx, topY + 18);
        ctx.lineTo(fx + (i % 2 === 0 ? -8 : 10), topY + 85);
        ctx.lineTo(fx + (i % 2 === 0 ? 4 : -6), topY + 145);
        ctx.stroke();
      }
    },

    drawIcePlatform(ctx, x, y, w, h) {
      ctx.save();

      // Underside icicles
      ctx.fillStyle = '#7dd3fc';
      const icicleCount = Math.floor(w / 24);
      for (let i = 0; i < icicleCount; i += 1) {
        const ix = x + 12 + i * 24;
        const len = 10 + ((i * 13) % 18);
        ctx.beginPath();
        ctx.moveTo(ix - 4, y + h - 2);
        ctx.lineTo(ix + 4, y + h - 2);
        ctx.lineTo(ix, y + h + len);
        ctx.closePath();
        ctx.fill();
      }

      // Platform body gradient
      const bodyGrad = ctx.createLinearGradient(x, y, x, y + h);
      bodyGrad.addColorStop(0, CONFIG.COLORS.iceSurfaceSide);
      bodyGrad.addColorStop(1, CONFIG.COLORS.iceSurfaceDeep);
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(x, y + 6);
      ctx.lineTo(x + w, y + 6);
      ctx.lineTo(x + w - 12, y + h);
      ctx.lineTo(x + 12, y + h);
      ctx.closePath();
      ctx.fill();

      // Snow top surface
      ctx.fillStyle = CONFIG.COLORS.iceSurfaceTop;
      ctx.beginPath();
      ctx.roundRect(x - 2, y, w + 4, 8, 4);
      ctx.fill();

      ctx.restore();
    },

    drawIceBridge(ctx, x, y, w, h) {
      ctx.save();

      // Slight downward arch of a frozen ice bridge
      const midX = x + w * 0.5;
      const sag = 10;

      // Shadowed underside
      const underGrad = ctx.createLinearGradient(0, y, 0, y + h + sag);
      underGrad.addColorStop(0, CONFIG.COLORS.bridgeSide);
      underGrad.addColorStop(1, CONFIG.COLORS.bridgeShadow);
      ctx.fillStyle = underGrad;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(midX, y + sag, x + w, y);
      ctx.lineTo(x + w, y + h * 0.7);
      ctx.quadraticCurveTo(midX, y + h + sag + 8, x, y + h * 0.7);
      ctx.closePath();
      ctx.fill();

      // Frosted top rim
      ctx.strokeStyle = CONFIG.COLORS.snowCapBright;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x, y + 1);
      ctx.quadraticCurveTo(midX, y + sag + 1, x + w, y + 1);
      ctx.stroke();

      // Small hanging icicles under bridge
      ctx.fillStyle = 'rgba(186, 230, 253, 0.7)';
      for (let i = 1; i < 6; i += 1) {
        const t = i / 6;
        const ix = x + w * t;
        const iy = y + h * 0.7 + 4 * t * (1 - t) * (sag + 10);
        ctx.beginPath();
        ctx.moveTo(ix - 3, iy);
        ctx.lineTo(ix + 3, iy);
        ctx.lineTo(ix, iy + 8 + (i % 2) * 7);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    },

    drawFrozenRocks(ctx, rocks) {
      for (const r of rocks) {
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.scale(r.scale, r.scale);

        // Dark alpine rock body
        ctx.fillStyle = CONFIG.COLORS.rockDark;
        ctx.beginPath();
        ctx.moveTo(-42, 4);
        ctx.lineTo(-26, -34);
        ctx.lineTo(4, -46);
        ctx.lineTo(32, -22);
        ctx.lineTo(46, 4);
        ctx.closePath();
        ctx.fill();

        // Lit slate facet
        ctx.fillStyle = CONFIG.COLORS.rockLight;
        ctx.beginPath();
        ctx.moveTo(4, -46);
        ctx.lineTo(32, -22);
        ctx.lineTo(46, 4);
        ctx.lineTo(8, 4);
        ctx.closePath();
        ctx.fill();

        // Snow & frost cap on top edges
        ctx.fillStyle = CONFIG.COLORS.rockFrost;
        ctx.beginPath();
        ctx.moveTo(-26, -34);
        ctx.lineTo(4, -46);
        ctx.lineTo(32, -22);
        ctx.lineTo(14, -24);
        ctx.lineTo(-2, -32);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
    },

    drawSpindrift(ctx, streaks) {
      for (const s of streaks) {
        const grad = ctx.createLinearGradient(s.x, 0, s.x + s.w, 0);
        grad.addColorStop(0, 'rgba(224, 242, 254, 0)');
        grad.addColorStop(0.5, `rgba(224, 242, 254, ${s.alpha})`);
        grad.addColorStop(1, 'rgba(224, 242, 254, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(s.x, s.y, s.w, s.h);
      }
    },

    drawSnow(ctx, particles) {
      for (const p of particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 242, 254, ${p.alpha})`;
        ctx.fill();
      }
    },

    drawPlayingHint(ctx, w, h) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = CONFIG.COLORS.hudText;
      ctx.fillText('Use A / D or ← / → to pan parallax layers', w / 2, h - 24);
      ctx.restore();
    },
  };

  /* -------------------------------------------------------------------------
   * Input & UI Bindings
   * ---------------------------------------------------------------------- */
  const Input = {
    keys: new Set(),

    init(actions) {
      document.getElementById('start-btn').addEventListener('click', actions.start);
      document.getElementById('pause-btn').addEventListener('click', actions.togglePause);
      document.getElementById('resume-btn').addEventListener('click', actions.togglePause);
      document.getElementById('menu-btn').addEventListener('click', actions.returnToMenu);

      window.addEventListener('keydown', (event) => {
        this.keys.add(event.key.toLowerCase());

        if (StateManager.is(GameState.START)) {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            actions.start();
          }
          return;
        }

        if (event.key === 'Escape' || event.key.toLowerCase() === 'p') {
          if (StateManager.is(GameState.PLAYING) || StateManager.is(GameState.PAUSED)) {
            event.preventDefault();
            actions.togglePause();
          }
        }
      });

      window.addEventListener('keyup', (event) => {
        this.keys.delete(event.key.toLowerCase());
      });
    },

    getHorizontalPan() {
      let axis = 0;
      if (this.keys.has('arrowleft') || this.keys.has('a')) axis -= 1;
      if (this.keys.has('arrowright') || this.keys.has('d')) axis += 1;
      return axis;
    },
  };

  /* -------------------------------------------------------------------------
   * Core Game Controller
   * ---------------------------------------------------------------------- */
  const Game = {
    rafId: null,
    lastTime: 0,
    fpsAccumulator: 0,
    fpsFrames: 0,
    currentFps: 60,
    telemetry: {
      pressure: 101.3,
      altitude: 0,
      integrity: 100,
    },

    init() {
      Environment.init();
      Renderer.init();

      StateManager.onChange((nextState) => {
        HUD.syncVisibility(nextState);
      });
      HUD.syncVisibility(StateManager.current);

      Input.init({
        start: () => StateManager.set(GameState.PLAYING),
        togglePause: () => {
          if (StateManager.is(GameState.PLAYING)) {
            StateManager.set(GameState.PAUSED);
          } else if (StateManager.is(GameState.PAUSED)) {
            StateManager.set(GameState.PLAYING);
          }
        },
        returnToMenu: () => StateManager.set(GameState.START),
      });

      this.lastTime = performance.now();
      this.rafId = requestAnimationFrame((now) => this.loop(now));
    },

    loop(now) {
      const rawDt = (now - this.lastTime) / 1000;
      const dt = Math.min(Math.max(rawDt, 0), CONFIG.MAX_DT);
      this.lastTime = now;

      this.updateFps(rawDt);
      this.update(dt);
      Renderer.render(Environment, StateManager.current);

      this.rafId = requestAnimationFrame((nextNow) => this.loop(nextNow));
    },

    updateFps(rawDt) {
      if (rawDt <= 0) return;
      this.fpsAccumulator += rawDt;
      this.fpsFrames += 1;

      if (this.fpsAccumulator >= 0.5) {
        this.currentFps = this.fpsFrames / this.fpsAccumulator;
        this.fpsAccumulator = 0;
        this.fpsFrames = 0;
        HUD.updateTelemetry({ fps: this.currentFps });
      }
    },

    update(dt) {
      if (!StateManager.is(GameState.PAUSED)) {
        const pan = StateManager.is(GameState.PLAYING) ? Input.getHorizontalPan() : 0;
        Environment.update(dt, pan);
      }

      if (StateManager.is(GameState.PLAYING)) {
        // Gameplay update systems will plug in here.
        HUD.updateTelemetry(this.telemetry);
      }
    },
  };

  Game.init();
})();
