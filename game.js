(() => {
  'use strict';

  /* -------------------------------------------------------------------------
   * Configuration
   * ---------------------------------------------------------------------- */
  const CONFIG = Object.freeze({
    LOGICAL_WIDTH: 1280,
    LOGICAL_HEIGHT: 720,
    MAX_DT: 0.05, // Clamp delta time (seconds) to handle tab switches safely
    SNOW_COUNT: 70,
    COLORS: {
      skyTop: '#060c14',
      skyMid: '#0c1d30',
      skyHorizon: '#16324a',
      mountainFar: '#0d1f30',
      mountainMid: '#12293e',
      mountainNear: '#19354d',
      glacierMist: 'rgba(125, 211, 252, 0.08)',
      iceHighlight: 'rgba(224, 242, 254, 0.18)',
      snow: 'rgba(224, 242, 254, 0.65)',
      hudText: 'rgba(224, 242, 254, 0.5)',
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
   * Ambient Scene Elements (visual backdrop only, no gameplay)
   * ---------------------------------------------------------------------- */
  function createSnowParticles(count) {
    return Array.from({ length: count }, () => ({
      x: Math.random() * CONFIG.LOGICAL_WIDTH,
      y: Math.random() * CONFIG.LOGICAL_HEIGHT,
      radius: 0.8 + Math.random() * 2.2,
      speedY: 18 + Math.random() * 38,
      driftX: -12 + Math.random() * 24,
      alpha: 0.2 + Math.random() * 0.55,
    }));
  }

  /* -------------------------------------------------------------------------
   * Renderer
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

    render(snowParticles, state) {
      const ctx = this.ctx;
      const w = CONFIG.LOGICAL_WIDTH;
      const h = CONFIG.LOGICAL_HEIGHT;

      ctx.save();
      ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);

      this.drawSky(ctx, w, h);
      this.drawAuroraHint(ctx, w, h);
      this.drawMountainLayer(ctx, w, h, 0.58, CONFIG.COLORS.mountainFar, [
        [0, 0.68], [0.12, 0.54], [0.24, 0.62], [0.38, 0.44],
        [0.52, 0.58], [0.66, 0.40], [0.80, 0.56], [0.92, 0.48], [1, 0.60],
      ]);
      this.drawMountainLayer(ctx, w, h, 0.68, CONFIG.COLORS.mountainMid, [
        [0, 0.78], [0.15, 0.63], [0.30, 0.72], [0.46, 0.52],
        [0.62, 0.68], [0.76, 0.55], [0.89, 0.69], [1, 0.73],
      ]);
      this.drawMountainLayer(ctx, w, h, 0.78, CONFIG.COLORS.mountainNear, [
        [0, 0.88], [0.18, 0.74], [0.36, 0.83], [0.54, 0.69],
        [0.72, 0.81], [0.86, 0.72], [1, 0.84],
      ]);
      this.drawMist(ctx, w, h);
      this.drawSnow(ctx, snowParticles);

      if (state === GameState.PLAYING) {
        this.drawPlayingPlaceholder(ctx, w, h);
      }

      ctx.restore();
    },

    drawSky(ctx, w, h) {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, CONFIG.COLORS.skyTop);
      grad.addColorStop(0.55, CONFIG.COLORS.skyMid);
      grad.addColorStop(1, CONFIG.COLORS.skyHorizon);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    },

    drawAuroraHint(ctx, w, h) {
      const glow = ctx.createRadialGradient(w * 0.55, h * 0.28, 20, w * 0.55, h * 0.28, w * 0.45);
      glow.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    },

    drawMountainLayer(ctx, w, h, _baseRatio, color, points) {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (const [px, py] of points) {
        ctx.lineTo(px * w, py * h);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      // Subtle icy ridge highlight
      ctx.beginPath();
      points.forEach(([px, py], i) => {
        if (i === 0) ctx.moveTo(px * w, py * h);
        else ctx.lineTo(px * w, py * h);
      });
      ctx.strokeStyle = CONFIG.COLORS.iceHighlight;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    },

    drawMist(ctx, w, h) {
      const mist = ctx.createLinearGradient(0, h * 0.65, 0, h);
      mist.addColorStop(0, 'rgba(125, 211, 252, 0)');
      mist.addColorStop(1, CONFIG.COLORS.glacierMist);
      ctx.fillStyle = mist;
      ctx.fillRect(0, h * 0.65, w, h * 0.35);
    },

    drawSnow(ctx, particles) {
      for (const p of particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224, 242, 254, ${p.alpha})`;
        ctx.fill();
      }
    },

    drawPlayingPlaceholder(ctx, w, h) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = CONFIG.COLORS.hudText;
      ctx.fillText('Active session ready — gameplay modules plug in here.', w / 2, h / 2);
      ctx.restore();
    },
  };

  /* -------------------------------------------------------------------------
   * Input & UI Bindings
   * ---------------------------------------------------------------------- */
  const Input = {
    init(actions) {
      document.getElementById('start-btn').addEventListener('click', actions.start);
      document.getElementById('pause-btn').addEventListener('click', actions.togglePause);
      document.getElementById('resume-btn').addEventListener('click', actions.togglePause);
      document.getElementById('menu-btn').addEventListener('click', actions.returnToMenu);

      window.addEventListener('keydown', (event) => {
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
    snowParticles: createSnowParticles(CONFIG.SNOW_COUNT),
    telemetry: {
      pressure: 101.3,
      altitude: 0,
      integrity: 100,
    },

    init() {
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
      Renderer.render(this.snowParticles, StateManager.current);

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
      // Keep ambient snow drifting on start/active screens, freeze while paused
      if (!StateManager.is(GameState.PAUSED)) {
        this.updateSnow(dt);
      }

      if (StateManager.is(GameState.PLAYING)) {
        // Gameplay update systems will be called here.
        HUD.updateTelemetry(this.telemetry);
      }
    },

    updateSnow(dt) {
      const w = CONFIG.LOGICAL_WIDTH;
      const h = CONFIG.LOGICAL_HEIGHT;

      for (const p of this.snowParticles) {
        p.x += p.driftX * dt;
        p.y += p.speedY * dt;

        if (p.y > h + p.radius) {
          p.y = -p.radius;
          p.x = Math.random() * w;
        }
        if (p.x < -p.radius) p.x = w + p.radius;
        if (p.x > w + p.radius) p.x = -p.radius;
      }
    },
  };

  Game.init();
})();
