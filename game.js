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
    PARALLAX_DRIFT_SPEED: 8, // Subtle automatic background drift (px/s)
    PHYSICS: {
      GRAVITY: 1550,
      MAX_FALL_SPEED: 880,
      WALK_SPEED: 205,
      RUN_SPEED: 330,
      GROUND_ACCEL: 2200,
      GROUND_DECEL: 2600,
      ICE_ACCEL: 680,
      ICE_DECEL: 420,
      AIR_ACCEL: 1500,
      AIR_DECEL: 600,
      JUMP_VELOCITY: -585,
      COYOTE_TIME: 0.12,
      JUMP_BUFFER: 0.12,
    },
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
    VICTORY: 'VICTORY',
  });

  function triggerGameOver(reason) {
    if (!StateManager.is(GameState.PLAYING)) return;
    const reasonEl = document.getElementById('gameover-reason');
    if (reasonEl) reasonEl.textContent = reason;
    StateManager.set(GameState.GAME_OVER);
  }

  function triggerVictory(levelLabel, heading, reason, hasNext) {
    if (!StateManager.is(GameState.PLAYING)) return;
    const lvlEl = document.getElementById('victory-level');
    const headEl = document.getElementById('victory-heading');
    const reasonEl = document.getElementById('victory-reason');
    const nextBtn = document.getElementById('next-level-btn');
    if (lvlEl) lvlEl.textContent = levelLabel;
    if (headEl) headEl.textContent = heading;
    if (reasonEl) reasonEl.textContent = reason;
    if (nextBtn) nextBtn.classList.toggle('hidden', !hasNext);
    StateManager.set(GameState.VICTORY);
  }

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
      level: document.getElementById('hud-level'),
      safety: document.getElementById('hud-safety'),
      pressureA: document.getElementById('hud-pressure-a'),
      pressureB: document.getElementById('hud-pressure-b'),
      balance: document.getElementById('hud-balance'),
      objective: document.getElementById('hud-objective'),
      hazard: document.getElementById('hud-hazard'),
      pauseBtn: document.getElementById('pause-btn'),
      startScreen: document.getElementById('start-screen'),
      pauseScreen: document.getElementById('pause-screen'),
      gameOverScreen: document.getElementById('gameover-screen'),
      victoryScreen: document.getElementById('victory-screen'),
    },

    syncVisibility(state) {
      const { root, startScreen, pauseScreen, gameOverScreen, victoryScreen, pauseBtn } = this.elements;

      startScreen.classList.toggle('hidden', state !== GameState.START);
      pauseScreen.classList.toggle('hidden', state !== GameState.PAUSED);
      if (gameOverScreen) gameOverScreen.classList.toggle('hidden', state !== GameState.GAME_OVER);
      if (victoryScreen) victoryScreen.classList.toggle('hidden', state !== GameState.VICTORY);
      root.classList.toggle('hidden', state === GameState.START);

      pauseBtn.textContent = state === GameState.PAUSED ? 'Resume' : 'Pause';
    },

    updateTelemetry({ pressureA, pressureB, balanced, stability, objective, fps }) {
      if (pressureA !== undefined && this.elements.pressureA) {
        this.elements.pressureA.textContent = `${pressureA.toFixed(1)} kPa`;
      }
      if (pressureB !== undefined && this.elements.pressureB) {
        this.elements.pressureB.textContent = `${pressureB.toFixed(1)} kPa`;
      }
      if (balanced !== undefined && this.elements.balance) {
        this.elements.balance.textContent = balanced ? 'BALANCED' : 'UNBALANCED';
        this.elements.balance.style.color = balanced ? '#38bdf8' : '#fbbf24';
      }
      if (stability !== undefined && this.elements.stability) {
        this.elements.stability.textContent = `${Math.round(stability)}%`;
      }
      if (objective !== undefined && this.elements.objective) {
        this.elements.objective.textContent = objective;
      }
      if (fps !== undefined && this.elements.fps) {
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
   * World Collision Surfaces & Dynamic Platforms
   * ---------------------------------------------------------------------- */
  const World = {
    time: 0,
    surfaces: [],

    init() {
      this.surfaces = [
        // Main glacier shelves
        { x1: 0, x2: 308, y1: 560, y2: 540, type: 'shelf', slippery: false },
        { x1: 490, x2: 696, y1: 542, y2: 528, type: 'shelf', slippery: true },
        { x1: 892, x2: 1280, y1: 532, y2: 556, type: 'shelf', slippery: false },

        // Narrow crevasse bridges
        { x1: 292, x2: 504, y1: 540, y2: 540, type: 'bridge', sag: 10, slippery: false },
        { x1: 682, x2: 908, y1: 528, y2: 528, type: 'bridge', sag: 10, slippery: true },

        // Static ice platforms
        { x1: 110, x2: 245, y1: 432, y2: 432, type: 'static', h: 24, slippery: false },
        { x1: 948, x2: 1108, y1: 418, y2: 418, type: 'static', h: 26, slippery: false },

        // Floating ice platform (oscillates smoothly)
        {
          x1: 355, x2: 495, y1: 365, y2: 365,
          baseX1: 355, baseY1: 365, w: 140, h: 22,
          type: 'floating', ampX: 48, ampY: 16, speed: 1.35, phase: 0,
          dx: 0, dy: 0, slippery: false,
        },

        // Falling ice platform (shakes when stepped on, drops, then respawns)
        {
          x1: 610, x2: 755, y1: 382, y2: 382,
          baseY1: 382, w: 145, h: 22,
          type: 'falling', state: 'idle', timer: 0, vy: 0, shakeX: 0,
          dx: 0, dy: 0, slippery: false,
        },

        // Slippery elevated ice ledge
        { x1: 775, x2: 920, y1: 315, y2: 315, type: 'static', h: 22, slippery: true },
      ];
    },

    initLevel2() {
      this.surfaces = [
        // Lower lane shelves with wider crevasses & narrow bridges
        { x1: 0, x2: 240, y1: 565, y2: 552, type: 'shelf', slippery: false },
        { x1: 235, x2: 430, y1: 552, y2: 552, type: 'bridge', sag: 12, slippery: true },
        { x1: 420, x2: 545, y1: 552, y2: 544, type: 'shelf', slippery: true },
        { x1: 540, x2: 745, y1: 544, y2: 544, type: 'bridge', sag: 14, slippery: false },
        { x1: 735, x2: 880, y1: 544, y2: 540, type: 'shelf', slippery: true },
        { x1: 875, x2: 1055, y1: 540, y2: 540, type: 'bridge', sag: 10, slippery: true },
        { x1: 1045, x2: 1280, y1: 540, y2: 558, type: 'shelf', slippery: false },

        // Upper ridge lane (dangerous narrow ice platforms)
        { x1: 120, x2: 210, y1: 428, y2: 428, type: 'static', h: 20, slippery: true },
        {
          x1: 270, x2: 365, y1: 362, y2: 362,
          baseX1: 270, baseY1: 362, w: 95, h: 20,
          type: 'floating', ampX: 38, ampY: 14, speed: 1.75, phase: 0.4,
          dx: 0, dy: 0, slippery: true,
        },
        {
          x1: 445, x2: 535, y1: 328, y2: 328,
          baseY1: 328, w: 90, h: 20,
          type: 'falling', state: 'idle', timer: 0, vy: 0, shakeX: 0,
          dx: 0, dy: 0, slippery: false,
        },
        { x1: 615, x2: 710, y1: 300, y2: 300, type: 'static', h: 20, slippery: true },
        { x1: 785, x2: 890, y1: 365, y2: 365, type: 'static', h: 20, slippery: false },
      ];
    },

    update(dt) {
      this.time += dt;

      for (const s of this.surfaces) {
        if (s.type === 'floating') {
          const prevX = s.x1;
          const prevY = s.y1;
          const nextX = s.baseX1 + Math.sin(this.time * s.speed + s.phase) * s.ampX;
          const nextY = s.baseY1 + Math.cos(this.time * s.speed * 0.9 + s.phase) * s.ampY;
          s.x1 = nextX;
          s.x2 = nextX + s.w;
          s.y1 = nextY;
          s.y2 = nextY;
          s.dx = nextX - prevX;
          s.dy = nextY - prevY;
        } else if (s.type === 'falling') {
          const prevY = s.y1;
          s.dx = 0;

          if (s.state === 'shaking') {
            s.timer -= dt;
            s.shakeX = Math.sin(this.time * 58) * 3;
            if (s.timer <= 0) {
              s.state = 'falling';
              s.vy = 40;
              s.shakeX = 0;
            }
          } else if (s.state === 'falling') {
            s.vy += CONFIG.PHYSICS.GRAVITY * 0.85 * dt;
            s.y1 += s.vy * dt;
            s.y2 = s.y1;
            if (s.y1 > CONFIG.LOGICAL_HEIGHT + 120) {
              s.state = 'respawning';
              s.timer = 2.6;
              s.vy = 0;
            }
          } else if (s.state === 'respawning') {
            s.timer -= dt;
            if (s.timer <= 0) {
              s.state = 'idle';
              s.y1 = s.baseY1;
              s.y2 = s.baseY1;
              s.shakeX = 0;
            }
          } else {
            s.shakeX = 0;
          }
          s.dy = s.y1 - prevY;
        }
      }
    },

    resetDynamic() {
      for (const s of this.surfaces) {
        if (s.type === 'falling') {
          s.state = 'idle';
          s.y1 = s.baseY1;
          s.y2 = s.baseY1;
          s.vy = 0;
          s.timer = 0;
          s.shakeX = 0;
          s.dx = 0;
          s.dy = 0;
        }
      }
    },

    isSolid(surface) {
      return !(surface.type === 'falling' && (surface.state === 'respawning' || surface.state === 'falling' && surface.vy > 280));
    },

    getSurfaceY(surface, x) {
      const span = Math.max(1, surface.x2 - surface.x1);
      const t = Math.max(0, Math.min(1, (x - surface.x1) / span));
      if (surface.type === 'bridge') {
        const sag = surface.sag || 0;
        return surface.y1 + 4 * t * (1 - t) * sag;
      }
      return surface.y1 + (surface.y2 - surface.y1) * t;
    },
  };

  /* -------------------------------------------------------------------------
   * Playable Alpine Explorer Character
   * ---------------------------------------------------------------------- */
  const Player = {
    x: 165,
    y: 554,
    vx: 0,
    vy: 0,
    width: 26,
    height: 52,
    facing: 1, // 1 = right, -1 = left
    grounded: false,
    standingSurface: null,
    spawnX: 165,
    spawnY: 554,
    onSlipperyIce: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    landTimer: 0,
    animState: 'idle', // idle | walk | run | jump | fall | land
    animTime: 0,
    scarfWave: 0,
    puffs: [],

    reset() {
      this.x = this.spawnX;
      this.y = this.spawnY;
      this.vx = 0;
      this.vy = 0;
      this.facing = 1;
      this.grounded = true;
      this.standingSurface = null;
      this.onSlipperyIce = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.landTimer = 0;
      this.animState = 'idle';
      this.animTime = 0;
      this.puffs = [];
    },

    update(dt, input) {
      const p = CONFIG.PHYSICS;
      const moveAxis = input.getHorizontalAxis();
      const sprinting = input.isSprinting();
      const targetSpeed = moveAxis * (sprinting ? p.RUN_SPEED : p.WALK_SPEED);

      // Carry player smoothly with moving / falling platform
      if (this.grounded && this.standingSurface) {
        if (this.standingSurface.dx) this.x += this.standingSurface.dx;
        if (this.standingSurface.dy) this.y += this.standingSurface.dy;
      }

      // Smooth horizontal acceleration & deceleration (reduced grip on slippery ice)
      let accel;
      if (this.grounded) {
        if (this.onSlipperyIce) {
          accel = moveAxis !== 0 ? p.ICE_ACCEL : p.ICE_DECEL;
        } else {
          accel = moveAxis !== 0 ? p.GROUND_ACCEL : p.GROUND_DECEL;
        }
      } else {
        accel = moveAxis !== 0 ? p.AIR_ACCEL : p.AIR_DECEL;
      }

      if (this.vx < targetSpeed) {
        this.vx = Math.min(targetSpeed, this.vx + accel * dt);
      } else if (this.vx > targetSpeed) {
        this.vx = Math.max(targetSpeed, this.vx - accel * dt);
      }

      if (moveAxis !== 0) {
        this.facing = moveAxis;
      }

      // Coyote time & jump buffering for responsive jumping
      if (this.grounded) {
        this.coyoteTimer = p.COYOTE_TIME;
      } else {
        this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
      }

      if (input.consumeJumpPressed()) {
        this.jumpBufferTimer = p.JUMP_BUFFER;
      } else {
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      }

      if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
        this.vy = p.JUMP_VELOCITY;
        this.grounded = false;
        this.standingSurface = null;
        this.onSlipperyIce = false;
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.landTimer = 0;
        this.spawnPuffs(4, 1.0);
        Sound.playJump();
      }

      // Gravity
      const prevY = this.y;
      const wasGrounded = this.grounded;
      this.vy = Math.min(p.MAX_FALL_SPEED, this.vy + p.GRAVITY * dt);

      // Integrate position
      this.x += this.vx * dt;
      this.y += this.vy * dt;

      // Keep player inside horizontal world bounds
      const halfW = this.width / 2;
      if (this.x < halfW) {
        this.x = halfW;
        if (this.vx < 0) this.vx = 0;
      } else if (this.x > CONFIG.LOGICAL_WIDTH - halfW) {
        this.x = CONFIG.LOGICAL_WIDTH - halfW;
        if (this.vx > 0) this.vx = 0;
      }

      // Accurate swept top-surface collision detection
      this.grounded = false;
      this.standingSurface = null;
      this.onSlipperyIce = false;

      if (this.vy >= 0) {
        let bestY = Infinity;
        let bestSurface = null;
        for (const surface of World.surfaces) {
          if (!World.isSolid(surface)) continue;
          if (this.x + halfW * 0.65 >= surface.x1 && this.x - halfW * 0.65 <= surface.x2) {
            const surfY = World.getSurfaceY(surface, this.x);
            const snapTolerance = wasGrounded ? 18 : Math.max(8, this.vy * dt + 4);
            if (prevY <= surfY + snapTolerance && this.y >= surfY - 2 && surfY < bestY) {
              bestY = surfY;
              bestSurface = surface;
            }
          }
        }
        if (bestSurface) {
          const impactSpeed = this.vy;
          this.y = bestY;
          this.vy = 0;
          this.grounded = true;
          this.standingSurface = bestSurface;
          this.onSlipperyIce = Boolean(bestSurface.slippery);

          // Update safe checkpoint when standing on a stable glacier shelf
          if (bestSurface.type === 'shelf') {
            this.spawnX = Math.max(halfW + 10, Math.min(CONFIG.LOGICAL_WIDTH - halfW - 10, this.x));
            this.spawnY = bestY;
          }

          // Trigger falling platform shake
          if (bestSurface.type === 'falling' && bestSurface.state === 'idle') {
            bestSurface.state = 'shaking';
            bestSurface.timer = 0.65;
          }

          if (!wasGrounded && impactSpeed > 180) {
            this.landTimer = 0.16;
            this.spawnPuffs(6, Math.min(1.5, impactSpeed / 400));
          }
        }
      }

      // Falling into a deep crevasse triggers Game Over
      if (this.y > CONFIG.LOGICAL_HEIGHT + 80) {
        Sound.playBlowout();
        triggerGameOver('The explorer fell into a deep glacier crevasse.');
      }

      // Animation state machine
      this.landTimer = Math.max(0, this.landTimer - dt);
      const absSpeed = Math.abs(this.vx);

      if (!this.grounded) {
        this.animState = this.vy < -20 ? 'jump' : 'fall';
      } else if (this.landTimer > 0) {
        this.animState = 'land';
      } else if (absSpeed > 240) {
        this.animState = 'run';
      } else if (absSpeed > 18) {
        this.animState = 'walk';
      } else {
        this.animState = 'idle';
      }

      const animSpeed = this.animState === 'run' ? 12 : this.animState === 'walk' ? 7.5 : 3.2;
      this.animTime += dt * animSpeed;
      this.scarfWave += dt * (4 + absSpeed * 0.03);

      // Update landing/jump snow puffs
      for (let i = this.puffs.length - 1; i >= 0; i -= 1) {
        const pf = this.puffs[i];
        pf.x += pf.vx * dt;
        pf.y += pf.vy * dt;
        pf.vy += 120 * dt;
        pf.life -= dt;
        if (pf.life <= 0) this.puffs.splice(i, 1);
      }
    },

    spawnPuffs(count, intensity) {
      for (let i = 0; i < count; i += 1) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        if (this.puffs.length >= 48) this.puffs.shift();
        this.puffs.push({
          x: this.x + (Math.random() - 0.5) * 14,
          y: this.y - 2,
          vx: dir * (25 + Math.random() * 55) * intensity,
          vy: -(30 + Math.random() * 55) * intensity,
          r: 2 + Math.random() * 3,
          life: 0.25 + Math.random() * 0.22,
          maxLife: 0.47,
        });
      }
    },
  };

  /* -------------------------------------------------------------------------
   * Level Manager (Level 1 intact, Level 2: Split Icefield Complex)
   * ---------------------------------------------------------------------- */
  const Level2 = {
    name: 'SPLIT ICEFIELD COMPLEX',
    active: false,
    cornicesEnabled: true,
    complete: false,
    stableHold: 0,
    // Second compact manometer assembly (System B)
    sysB: {
      panel: { x: 24, y: 108, w: 224, h: 112 },
      eqBtn: { x: 38, y: 180, w: 116, h: 28 },
      driftBtn: { x: 162, y: 180, w: 72, h: 28 },
      leftPressure: 86.2,
      rightPressure: 113.5,
      targetTolerance: 0.4, // Tighter tolerance than System A (0.6 kPa)
      safeLimit: 112.0,     // Lower safe pressure limit than System A (114.0 kPa)
      stabilized: false,
      equalizing: false,
      fluxTime: 0,
    },

    reset() {
      this.complete = false;
      this.stableHold = 0;
      this.sysB.leftPressure = 86.2;
      this.sysB.rightPressure = 113.5;
      this.sysB.stabilized = false;
      this.sysB.equalizing = false;
      this.sysB.fluxTime = 0;
    },

    getDeltaB() {
      return Math.abs(this.sysB.leftPressure - this.sysB.rightPressure);
    },

    handlePointerDown(x, y) {
      if (!this.active || this.complete) return false;
      const b = this.sysB;
      if (Manometer.hitTest(b.eqBtn, x, y)) {
        b.equalizing = !b.equalizing;
        return true;
      }
      if (Manometer.hitTest(b.driftBtn, x, y)) {
        b.leftPressure = 84 + Math.random() * 14;
        b.rightPressure = 108 + Math.random() * 10;
        b.equalizing = false;
        b.stabilized = false;
        return true;
      }
      return false;
    },

    update(dt, manometerA) {
      if (!this.active || this.complete) return;
      const b = this.sysB;
      b.fluxTime += dt;

      if (b.equalizing) {
        const avg = (b.leftPressure + b.rightPressure) * 0.5;
        const rate = 2.4 * dt;
        b.leftPressure += (avg - b.leftPressure) * Math.min(1, rate);
        b.rightPressure += (avg - b.rightPressure) * Math.min(1, rate);
        if (this.getDeltaB() < 0.15) {
          b.leftPressure = avg;
          b.rightPressure = avg;
          b.equalizing = false;
        }
      } else if (this.getDeltaB() > b.targetTolerance) {
        // Faster opposing pressure drift in Level 2 (fair but demanding)
        const drift = 0.72 + Math.sin(b.fluxTime * 1.25) * 0.3;
        if (b.rightPressure > b.leftPressure) {
          b.rightPressure = Math.min(125, b.rightPressure + drift * dt);
          b.leftPressure = Math.max(80, b.leftPressure - drift * 0.5 * dt);
        } else {
          b.leftPressure = Math.min(125, b.leftPressure + drift * dt);
          b.rightPressure = Math.max(80, b.rightPressure - drift * 0.5 * dt);
        }
      }

      const bSafe = Math.max(b.leftPressure, b.rightPressure) < b.safeLimit;
      b.stabilized = this.getDeltaB() <= b.targetTolerance && bSafe;

      if (manometerA.stabilized && b.stabilized) {
        this.stableHold += dt;
          if (this.stableHold >= 1.8) {
            this.complete = true;
            Level1.spawnCelebration(manometerA);
            Sound.playLevelComplete();
            triggerVictory(
              Level2.name,
              'LEVEL 2 COMPLETE',
              'Both manometer systems are stabilized and all objectives are complete.',
              false
            );
          }
        } else {
          this.stableHold = 0;
        }
      },
    };

    function loadLevel(num) {
      Manometer.reset();
  Tanks.reset();
  Cornices.reset();
  Spotlight.reset();
  Player.reset();
  Level1.reset();
  Level2.reset();

  if (num === 2) {
    Level1.active = false;
    Level1.cornicesEnabled = true;
    Level2.active = true;
    // Tougher, fair Level 2 tuning
    Tanks.BLOWOUT_DURATION = 4.2;
    Spotlight.sweepSpeed = 0.92;
    Level2.sysB.targetTolerance = 0.35;
    Level2.sysB.safeLimit = 110.5;
    for (const c of Cornices.items) {
      c.cycle = Math.max(6.8, c.cycle - 2.0);
      c.warningDuration = 1.8;
    }
    World.initLevel2();
  } else {
    Level1.active = true;
    Level1.cornicesEnabled = false;
    Level2.active = false;
    Tanks.BLOWOUT_DURATION = 6.0;
    Spotlight.sweepSpeed = 0.58;
    World.init();
  }
}

  /* -------------------------------------------------------------------------
   * Level 1: Glacier Training Chamber (Guided Tutorial)
   * ---------------------------------------------------------------------- */
  const Level1 = {
  name: 'GLACIER TRAINING CHAMBER',
  active: true,
  cornicesEnabled: false,
  step: 0, // 0: move, 1: jump, 2: approach/adjust, 3: equalize, 4: stabilize, 5: complete
  movedDist: 0,
  lastPlayerX: 165,
  jumped: false,
  stableHold: 0,
  complete: false,
  celebrationParticles: [],

  messages: [
    'Move with A / D or ← / → to explore the ice shelf.',
    'Press SPACE to jump onto a platform or bridge.',
    'Approach TANK L / R or click the U-tube manometer to inspect pressure.',
    'Click EQUALIZE (or press F near a tank) to balance both columns.',
    'Keep ΔP ≤ 0.6 kPa to stabilize both linked tanks!',
    'LEVEL 1 COMPLETE — Both tanks are balanced and stabilized.',
  ],

  reset() {
    this.step = 0;
    this.movedDist = 0;
    this.lastPlayerX = Player.x;
    this.jumped = false;
    this.stableHold = 0;
    this.complete = false;
    this.celebrationParticles = [];
  },

  spawnCelebration(manometer) {
    const cx = manometer.panel.x + manometer.panel.w * 0.5;
    const cy = manometer.panel.y + manometer.panel.h * 0.5;
    for (let i = 0; i < 36; i += 1) {
      const ang = (Math.PI * 2 * i) / 36 + (Math.random() - 0.5) * 0.2;
      const speed = 90 + Math.random() * 190;
      this.celebrationParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - 40,
        r: 2 + Math.random() * 3.5,
        life: 1.1 + Math.random() * 0.7,
        maxLife: 1.8,
      });
    }
  },

  update(dt, player, manometer) {
    if (!this.active) return;

    // Update celebration sparks
    for (let i = this.celebrationParticles.length - 1; i >= 0; i -= 1) {
      const sp = this.celebrationParticles[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 180 * dt;
      sp.life -= dt;
      if (sp.life <= 0) this.celebrationParticles.splice(i, 1);
    }

    if (this.complete) return;

    // Track horizontal movement distance
    this.movedDist += Math.abs(player.x - this.lastPlayerX);
    this.lastPlayerX = player.x;

    if (!player.grounded && player.vy < -100) {
      this.jumped = true;
    }

    if (this.step === 0 && this.movedDist > 90) {
      this.step = 1;
    } else if (this.step === 1 && this.jumped) {
      this.step = 2;
    } else if (this.step === 2 && (manometer.nearbyMachine || manometer.draggingSide || manometer.feedbackTimer > 0)) {
      this.step = 3;
    } else if (this.step === 3 && (manometer.equalizing || manometer.stabilized)) {
      this.step = 4;
    } else if (this.step === 4) {
      if (manometer.stabilized) {
        this.stableHold += dt;
        if (this.stableHold >= 1.5) {
          this.step = 5;
          this.complete = true;
          this.spawnCelebration(manometer);
          Sound.playLevelComplete();
          triggerVictory(
            Level1.name,
            'LEVEL 1 COMPLETE',
            'Both linked pressure tanks are equalized and stabilized.',
            true
          );
        }
      } else {
        this.stableHold = 0;
      }
    }
  },
};

/* -------------------------------------------------------------------------
 * Procedural Web Audio System (Original Synthesized Audio, Zero External Files)
 * ---------------------------------------------------------------------- */
const Sound = {
  ctx: null,
  masterGain: null,
  volume: 0.6,
  muted: false,
  ambienceStarted: false,
  alarmTimer: 0,
  footstepTimer: 0,

  ensureContext() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.ambienceStarted) {
      this.startAmbience();
    }
  },

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
  },

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain) {
      this.masterGain.gain.value = this.muted ? 0 : this.volume;
    }
    const btn = document.getElementById('mute-btn');
    if (btn) btn.textContent = this.muted ? 'Unmute' : 'Mute';
  },

  startAmbience() {
    if (!this.ctx || !this.masterGain) return;
    this.ambienceStarted = true;

    // Snow wind ambience (filtered looping white noise)
    const bufSize = this.ctx.sampleRate * 2;
    const buf = this.ctx.createBuffer(1, bufSize, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i += 1) data[i] = Math.random() * 2 - 1;

    const wind = this.ctx.createBufferSource();
    wind.buffer = buf;
    wind.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 1.6;

    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.045;

    wind.connect(filter);
    filter.connect(windGain);
    windGain.connect(this.masterGain);
    wind.start();

    // Atmospheric alpine music pad (cool A-minor drone chord)
    [110, 164.81, 220, 261.63].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.value = idx === 0 ? 0.032 : 0.014;
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start();
    });
  },

  playTone(freqStart, freqEnd, duration, type = 'triangle', peak = 0.08) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  },

  playFootstep() {
    this.playTone(140 + Math.random() * 40, 75, 0.06, 'triangle', 0.03);
  },

  playJump() {
    this.playTone(210, 420, 0.14, 'sine', 0.07);
  },

  playValve() {
    this.playTone(320, 240, 0.09, 'sine', 0.045);
  },

  playAlarm() {
    this.playTone(660, 520, 0.12, 'square', 0.035);
  },

  playBlowout() {
    this.playTone(130, 32, 0.6, 'sawtooth', 0.16);
  },

  playLevelComplete() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    [440, 554.37, 659.25, 880].forEach((freq, i) => {
      setTimeout(() => this.playTone(freq, freq, 0.35, 'triangle', 0.08), i * 95);
    });
  },

  playCrackWarning() {
    this.ensureContext();
    this.playTone(520, 180, 0.16, 'triangle', 0.08);
  },

  playCollapse() {
    this.ensureContext();
    this.playTone(120, 42, 0.35, 'sawtooth', 0.09);
  },

  update(dt, player, tanks) {
    if (!this.ctx) return;
    if (player && player.grounded && Math.abs(player.vx) > 35) {
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.playFootstep();
        this.footstepTimer = Math.abs(player.vx) > 240 ? 0.24 : 0.36;
      }
    } else {
      this.footstepTimer = 0.05;
    }
    if (tanks && tanks.blowoutActive) {
      this.alarmTimer -= dt;
      if (this.alarmTimer <= 0) {
        this.playAlarm();
        this.alarmTimer = 0.7;
      }
    } else {
      this.alarmTimer = 0;
    }
  },
};

/* -------------------------------------------------------------------------
 * Dynamic Shearing Snow Cornice Hazards
 * ---------------------------------------------------------------------- */
const Cornices = {
  items: [],
  debris: [],
  hitFlash: 0,

  init() {
    // Staggered, predictable overhanging cornices (fair warning before every drop)
    this.items = [
      { x: 355, y: 122, w: 96, cycle: 9.0, timer: 2.0, state: 'accumulating', warningDuration: 2.2, crackPlayed: false, shakeX: 0 },
      { x: 575, y: 108, w: 108, cycle: 10.5, timer: 5.5, state: 'accumulating', warningDuration: 2.2, crackPlayed: false, shakeX: 0 },
      { x: 785, y: 118, w: 98, cycle: 9.5, timer: 8.0, state: 'accumulating', warningDuration: 2.2, crackPlayed: false, shakeX: 0 },
    ];
    this.debris = [];
    this.hitFlash = 0;
  },

  reset() {
    this.init();
  },

  update(dt, player) {
    this.hitFlash = Math.max(0, this.hitFlash - dt);

    for (const c of this.items) {
      c.timer += dt;

      if (c.state === 'accumulating') {
        c.shakeX = 0;
        if (c.timer >= c.cycle - c.warningDuration) {
          c.state = 'cracking';
          c.crackPlayed = false;
        }
      } else if (c.state === 'cracking') {
        if (!c.crackPlayed) {
          Sound.playCrackWarning();
          c.crackPlayed = true;
        }
        c.shakeX = Math.sin(c.timer * 48) * 3.5;

        // Trickle warning snow dust
        if (Math.random() < 0.35 && this.debris.length < 90) {
          this.debris.push({
            x: c.x + Math.random() * c.w,
            y: c.y + 18,
            vx: (Math.random() - 0.5) * 18,
            vy: 40 + Math.random() * 40,
            r: 2 + Math.random() * 2.5,
            rot: 0,
            vrot: 0,
            dangerous: false,
          });
        }

        if (c.timer >= c.cycle) {
          c.state = 'cooldown';
          c.timer = 0;
          c.shakeX = 0;
          Sound.playCollapse();
          this.spawnCollapseDebris(c);
        }
      } else if (c.state === 'cooldown') {
        if (c.timer >= 2.2) {
          c.state = 'accumulating';
          c.timer = 0;
        }
      }
    }

    // Update falling snow & ice chunks + check collision with player
    for (let i = this.debris.length - 1; i >= 0; i -= 1) {
      const d = this.debris[i];
      d.vy += (d.dangerous ? 680 : 180) * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.rot += d.vrot * dt;

      if (d.dangerous && player) {
        const hitX = Math.abs(d.x - player.x) < d.r + player.width * 0.45;
        const hitY = d.y + d.r > player.y - player.height && d.y - d.r < player.y;
        if (hitX && hitY) {
          this.debris.splice(i, 1);
          this.hitFlash = 0.45;
          player.spawnPuffs(8, 1.3);
          Sound.playBlowout();
          triggerGameOver('Struck by falling ice debris from a shearing snow cornice.');
          continue;
        }
      }

      if (d.y > CONFIG.LOGICAL_HEIGHT + 40) {
        this.debris.splice(i, 1);
      }
    }
  },

  spawnCollapseDebris(c) {
    const count = 7;
    for (let i = 0; i < count; i += 1) {
      this.debris.push({
        x: c.x + (c.w / count) * (i + 0.5),
        y: c.y + 12,
        vx: (Math.random() - 0.5) * 45,
        vy: 40 + Math.random() * 75,
        r: 8 + Math.random() * 8,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 5,
        dangerous: true,
      });
    }
  },
};

/* -------------------------------------------------------------------------
 * Rotating Spotlight Visibility System
 * ---------------------------------------------------------------------- */
const Spotlight = {
  originX: CONFIG.LOGICAL_WIDTH * 0.5,
  originY: -35,
  angle: Math.PI * 0.5, // Downward center
  halfAngle: 0.24,      // ~27° cone width
  radius: 940,
  sweepTime: 0,
  sweepSpeed: 0.58,     // Smooth continuous sweep speed
  maxSweep: 0.62,       // Sweep range left/right from vertical
  playerVisible: true,
  manometerVisible: true,

  reset() {
    this.sweepTime = 0;
    this.angle = Math.PI * 0.5;
    this.playerVisible = true;
    this.manometerVisible = true;
  },

  update(dt, player, manometer) {
    this.sweepTime += dt * this.sweepSpeed;
    this.angle = Math.PI * 0.5 + Math.sin(this.sweepTime) * this.maxSweep;

    // Player visibility detection
    this.playerVisible = this.isPointVisible(player.x, player.y - player.height * 0.5);

    // Manometer visibility detection
    const mcx = manometer.panel.x + manometer.panel.w * 0.5;
    const mcy = manometer.panel.y + manometer.panel.h * 0.5;
    this.manometerVisible = this.isPointVisible(mcx, mcy);
  },

  isPointVisible(px, py) {
    const dx = px - this.originX;
    const dy = py - this.originY;
    const dist = Math.hypot(dx, dy);
    if (dist > this.radius) return false;

    let diff = Math.atan2(dy, dx) - this.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return Math.abs(diff) <= this.halfAngle * 1.05;
  },

  getConePoints() {
    const a1 = this.angle - this.halfAngle;
    const a2 = this.angle + this.halfAngle;
    return {
      x1: this.originX + Math.cos(a1) * this.radius,
      y1: this.originY + Math.sin(a1) * this.radius,
      x2: this.originX + Math.cos(a2) * this.radius,
      y2: this.originY + Math.sin(a2) * this.radius,
    };
  },
};

/* -------------------------------------------------------------------------
 * Linked Pressure Tanks System (synced with Manometer)
 * ---------------------------------------------------------------------- */
const Tanks = {
  WARNING_THRESHOLD: 108,
  SAFE_THRESHOLD: 114,
  MAX_PRESSURE: 125,
  MIN_PRESSURE: 80,
  BLOWOUT_DURATION: 6.0,

  left: { x: 205, y: 546, w: 54, h: 92, label: 'TANK L' },
  right: { x: 1015, y: 540, w: 54, h: 92, label: 'TANK R' },

  blowoutTimer: 0,
  blowoutActive: false,
  flowPhase: 0,
  fluxTime: 0,

  reset() {
    this.blowoutTimer = 0;
    this.blowoutActive = false;
    this.flowPhase = 0;
    this.fluxTime = 0;
  },

  getStatus(pressure) {
    if (pressure >= this.SAFE_THRESHOLD) return 'critical';
    if (pressure >= this.WARNING_THRESHOLD) return 'warning';
    return 'safe';
  },

  update(dt, manometer) {
    this.fluxTime += dt;

    // Natural slow pressure buildup on the higher tank so player manages balance
    if (!manometer.equalizing && !manometer.draggingSide) {
      const diff = manometer.leftPressure - manometer.rightPressure;
      if (Math.abs(diff) > 0.6) {
        const drift = Math.sin(this.fluxTime * 0.8) * 0.6 + 0.55;
        if (diff > 0) {
          manometer.leftPressure = manometer.clampPressure(manometer.leftPressure + drift * dt);
          manometer.rightPressure = manometer.clampPressure(manometer.rightPressure - drift * 0.5 * dt);
        } else {
          manometer.rightPressure = manometer.clampPressure(manometer.rightPressure + drift * dt);
          manometer.leftPressure = manometer.clampPressure(manometer.leftPressure - drift * 0.5 * dt);
        }
      }
    }

    // Animate pressure transfer pulses through the connecting pipeline
    const transferRate = manometer.equalizing ? 6.5 : Math.abs(manometer.leftPressure - manometer.rightPressure) * 0.12;
    const dir = manometer.leftPressure >= manometer.rightPressure ? 1 : -1;
    this.flowPhase += dt * transferRate * dir;

    // Check safe threshold for blowout countdown
    const peakPressure = Math.max(manometer.leftPressure, manometer.rightPressure);
    if (peakPressure >= this.SAFE_THRESHOLD) {
      if (!this.blowoutActive) {
        this.blowoutActive = true;
        this.blowoutTimer = this.BLOWOUT_DURATION;
      } else {
        this.blowoutTimer = Math.max(0, this.blowoutTimer - dt);
        if (this.blowoutTimer <= 0) {
          Sound.playBlowout();
          triggerGameOver('Pressure exceeded the safe limit and triggered a tank blowout.');
        }
      }
    } else {
      this.blowoutActive = false;
      this.blowoutTimer = 0;
    }
  },
};

/* -------------------------------------------------------------------------
 * Interactive U-Tube Glacier Manometer Module
 * ---------------------------------------------------------------------- */
const Manometer = {
  // Logical canvas panel bounds (top-right area, leaving platforming clear)
  panel: { x: 936, y: 66, w: 320, h: 344 },
  leftCol: { x: 998, y: 122, w: 42, h: 152 },
  rightCol: { x: 1152, y: 122, w: 42, h: 152 },
  leftMinusBtn: { x: 984, y: 286, w: 32, h: 24 },
  leftPlusBtn: { x: 1022, y: 286, w: 32, h: 24 },
  rightMinusBtn: { x: 1138, y: 286, w: 32, h: 24 },
  rightPlusBtn: { x: 1176, y: 286, w: 32, h: 24 },
  valveBtn: { x: 1030, y: 362, w: 124, h: 32 },
  driftBtn: { x: 1168, y: 362, w: 72, h: 32 },
  leverRect: { x: 954, y: 324, w: 58, h: 72 },

  leftPressure: 112.4, // kPa
  rightPressure: 91.8, // kPa
  visualDelta: 20.6,   // Animated P_left - P_right
  visualVel: 0,
  stabilized: false,
  stabilizeFlash: 0,
  equalizing: false,
  draggingSide: null,  // 'left' | 'right' | null
  hoveredControl: null,
  wavePhase: 0,
  leverAngle: -0.45,   // -0.45 = open/up, +0.45 = pulled/equalizing
  leftValveAngle: 0,
  rightValveAngle: 0,
  feedbackText: '',
  feedbackTimer: 0,
  nearbyMachine: null, // 'left' | 'right' | null

  reset() {
    this.leftPressure = 112.4;
    this.rightPressure = 91.8;
    this.visualDelta = this.leftPressure - this.rightPressure;
    this.visualVel = 0;
    this.stabilized = false;
    this.stabilizeFlash = 0;
    this.equalizing = false;
    this.draggingSide = null;
    this.leverAngle = -0.45;
    this.leftValveAngle = 0;
    this.rightValveAngle = 0;
    this.feedbackText = '';
    this.feedbackTimer = 0;
  },

  showFeedback(text) {
    this.feedbackText = text;
    this.feedbackTimer = 1.1;
  },

  adjustPressure(side, delta) {
    this.equalizing = false;
    if (side === 'left') {
      this.leftPressure = this.clampPressure(this.leftPressure + delta);
      this.leftValveAngle += delta * 0.25;
      this.showFeedback(`TANK L ${delta > 0 ? '+' : ''}${delta.toFixed(1)} kPa`);
    } else {
      this.rightPressure = this.clampPressure(this.rightPressure + delta);
      this.rightValveAngle += delta * 0.25;
      this.showFeedback(`TANK R ${delta > 0 ? '+' : ''}${delta.toFixed(1)} kPa`);
    }
  },

  toggleEqualize() {
    this.equalizing = !this.equalizing;
    this.showFeedback(this.equalizing ? 'EQUALIZING...' : 'VALVE CLOSED');
  },

  triggerDrift() {
    const sign = Math.random() < 0.5 ? -1 : 1;
    const diff = 12 + Math.random() * 14;
    const base = 101.3;
    this.leftPressure = this.clampPressure(base + sign * diff * 0.5);
    this.rightPressure = this.clampPressure(base - sign * diff * 0.5);
    this.stabilized = false;
    this.equalizing = false;
  },

  clampPressure(v) {
    return Math.max(80, Math.min(125, v));
  },

  getDelta() {
    return Math.abs(this.leftPressure - this.rightPressure);
  },

  getAveragePressure() {
    return (this.leftPressure + this.rightPressure) * 0.5;
  },

  update(dt, player) {
    this.wavePhase += dt * 4.2;
    this.feedbackTimer = Math.max(0, this.feedbackTimer - dt);

    // Determine if the explorer is near an interactive tank machine
    if (player) {
      const lcx = Tanks.left.x + Tanks.left.w * 0.5;
      const rcx = Tanks.right.x + Tanks.right.w * 0.5;
      if (Math.abs(player.x - lcx) < 85 && Math.abs(player.y - Tanks.left.y) < 70) {
        this.nearbyMachine = 'left';
      } else if (Math.abs(player.x - rcx) < 85 && Math.abs(player.y - Tanks.right.y) < 70) {
        this.nearbyMachine = 'right';
      } else {
        this.nearbyMachine = null;
      }
    }

    // Smoothly animate equalization lever angle
    const targetLever = this.equalizing ? 0.48 : -0.45;
    this.leverAngle += (targetLever - this.leverAngle) * Math.min(1, dt * 10);

    // Smooth equalization when valve/lever is engaged
    if (this.equalizing) {
      const avg = this.getAveragePressure();
      const rate = 2.8 * dt;
      this.leftPressure += (avg - this.leftPressure) * Math.min(1, rate);
      this.rightPressure += (avg - this.rightPressure) * Math.min(1, rate);
      this.leftValveAngle += dt * 4.5;
      this.rightValveAngle -= dt * 4.5;
      if (this.getDelta() < 0.15) {
        this.leftPressure = avg;
        this.rightPressure = avg;
        this.equalizing = false;
        this.showFeedback('TANKS BALANCED');
      }
    }

    // Spring-damped liquid column animation (creates natural sloshing)
    const targetDelta = this.leftPressure - this.rightPressure;
    const stiffness = 28;
    const damping = 5.4;
    const force = (targetDelta - this.visualDelta) * stiffness;
    this.visualVel += force * dt;
    this.visualVel *= Math.exp(-damping * dt);
    this.visualDelta += this.visualVel * dt;

    // Stabilization check
    const nowStable = this.getDelta() <= 0.6;
    if (nowStable && !this.stabilized) {
      this.stabilizeFlash = 1.2;
    }
    this.stabilized = nowStable;
    this.stabilizeFlash = Math.max(0, this.stabilizeFlash - dt);
  },

  hitTest(rect, x, y) {
    return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
  },

  handlePointerDown(x, y) {
    if (this.hitTest(this.valveBtn, x, y) || this.hitTest(this.leverRect, x, y)) {
      this.toggleEqualize();
      return true;
    }
    if (this.hitTest(this.leftMinusBtn, x, y)) {
      this.adjustPressure('left', -2.5);
      return true;
    }
    if (this.hitTest(this.leftPlusBtn, x, y)) {
      this.adjustPressure('left', 2.5);
      return true;
    }
    if (this.hitTest(this.rightMinusBtn, x, y)) {
      this.adjustPressure('right', -2.5);
      return true;
    }
    if (this.hitTest(this.rightPlusBtn, x, y)) {
      this.adjustPressure('right', 2.5);
      return true;
    }
    if (this.hitTest(this.driftBtn, x, y)) {
      this.triggerDrift();
      this.showFeedback('PRESSURE DRIFT');
      return true;
    }
    if (this.hitTest(this.leftCol, x, y)) {
      this.draggingSide = 'left';
      this.equalizing = false;
      this.setPressureFromPointer('left', y);
      return true;
    }
    if (this.hitTest(this.rightCol, x, y)) {
      this.draggingSide = 'right';
      this.equalizing = false;
      this.setPressureFromPointer('right', y);
      return true;
    }
    return false;
  },

  handlePointerMove(x, y) {
    if (this.draggingSide) {
      this.setPressureFromPointer(this.draggingSide, y);
      return;
    }
    if (this.hitTest(this.valveBtn, x, y)) this.hoveredControl = 'valve';
    else if (this.hitTest(this.leverRect, x, y)) this.hoveredControl = 'lever';
    else if (this.hitTest(this.leftMinusBtn, x, y)) this.hoveredControl = 'leftMinus';
    else if (this.hitTest(this.leftPlusBtn, x, y)) this.hoveredControl = 'leftPlus';
    else if (this.hitTest(this.rightMinusBtn, x, y)) this.hoveredControl = 'rightMinus';
    else if (this.hitTest(this.rightPlusBtn, x, y)) this.hoveredControl = 'rightPlus';
    else if (this.hitTest(this.driftBtn, x, y)) this.hoveredControl = 'drift';
    else if (this.hitTest(this.leftCol, x, y)) this.hoveredControl = 'left';
    else if (this.hitTest(this.rightCol, x, y)) this.hoveredControl = 'right';
    else this.hoveredControl = null;

    if (Renderer.canvas) {
      Renderer.canvas.style.cursor = this.hoveredControl ? 'pointer' : 'default';
    }
  },

  handlePointerUp() {
    this.draggingSide = null;
  },

  setPressureFromPointer(side, py) {
    const col = side === 'left' ? this.leftCol : this.rightCol;
    const ratio = 1 - Math.max(0, Math.min(1, (py - col.y) / col.h));
    const pressure = 80 + ratio * 45;
    if (side === 'left') this.leftPressure = this.clampPressure(pressure);
    else this.rightPressure = this.clampPressure(pressure);
  },
};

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
    const pixelWidth = Math.max(1, Math.round(rect.width * dpr));
    const pixelHeight = Math.max(1, Math.round(rect.height * dpr));
    if (this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
      this.canvas.width = pixelWidth;
      this.canvas.height = pixelHeight;
    }
    // Uniform scaling preserves the original artwork aspect ratio.
    this.scale = Math.min(pixelWidth / CONFIG.LOGICAL_WIDTH, pixelHeight / CONFIG.LOGICAL_HEIGHT);
    this.offsetX = (pixelWidth - CONFIG.LOGICAL_WIDTH * this.scale) * 0.5;
    this.offsetY = (pixelHeight - CONFIG.LOGICAL_HEIGHT * this.scale) * 0.5;
  },

  render(env, state) {
    const ctx = this.ctx;
    const w = CONFIG.LOGICAL_WIDTH;
    const h = CONFIG.LOGICAL_HEIGHT;

    ctx.save();
    ctx.setTransform(this.scale, 0, 0, this.scale, this.offsetX || 0, this.offsetY || 0);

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

    // 5b. Linked cryo-pressure tanks & connecting transfer pipeline
    if (state !== GameState.START) {
      this.drawLinkedTanks(ctx, Tanks, Manometer);
    }

    // 6. Dynamic & static ice platforms and narrow crevasse bridges
    this.drawDynamicPlatforms(ctx);

    // 6b. Dynamic shearing snow cornices (disabled during Level 1 tutorial)
    if (state !== GameState.START && Level1.cornicesEnabled) {
      this.drawCornices(ctx, Cornices);
    }

    // 7. Playable alpine explorer character
    if (state !== GameState.START) {
      this.drawPlayer(ctx, Player);
    }

    // 8. Interactive U-Tube Manometer Assembly (+ System B in Level 2)
    if (state === GameState.PLAYING) {
      this.drawManometer(ctx, Manometer);
      if (Level2.active) {
        this.drawManometerB(ctx, Level2.sysB);
      }
    }

    // 9. Spindrift mist & multi-depth atmospheric snow particles
    this.drawSpindrift(ctx, env.spindrift);
    this.drawSnow(ctx, env.snowParticles);

    // 10. Rotating spotlight darkness overlay & illuminated cone (PLAYING state)
    if (state === GameState.PLAYING) {
      this.drawSpotlightOverlay(ctx, w, h, Spotlight, env.snowParticles);
      this.drawVisibilityStatus(ctx, Spotlight);
    }

    if (state === GameState.PLAYING) {
      this.drawPlayingHint(ctx, w, h);
      if (Level1.active) {
        this.drawTutorialBanner(ctx, w, Level1);
      }
      if (Tanks.blowoutActive && !Level1.complete && !Level2.complete) {
        this.drawBlowoutBanner(ctx, w, Tanks.blowoutTimer);
      }
      if (Level1.complete) {
        this.drawLevelCompleteBanner(ctx, w, h);
      }
      if (Level2.active && Level2.complete) {
        this.drawLevel2CompleteBanner(ctx, w, h);
      }
    }

    // Subtle red hit vignette when struck by falling ice debris
    if (Cornices.hitFlash > 0) {
      ctx.fillStyle = `rgba(239, 68, 68, ${Cornices.hitFlash * 0.45})`;
      ctx.fillRect(0, 0, w, h);
    }

    if (state === GameState.GAME_OVER) {
      this.drawGameOverBanner(ctx, w, h);
    }

    ctx.restore();
  },

  drawLinkedTanks(ctx, tanks, m) {
    const { left, right } = tanks;
    const pipeY = 626;
    const lcx = left.x + left.w * 0.5;
    const rcx = right.x + right.w * 0.5;

    ctx.save();

    // Connecting pressurized transfer pipeline across the glacier
    ctx.strokeStyle = '#0f2942';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lcx, left.y - 16);
    ctx.lineTo(lcx, pipeY);
    ctx.lineTo(rcx, pipeY);
    ctx.lineTo(rcx, right.y - 16);
    ctx.stroke();

    // Animated pressure transfer flow inside pipe
    const flowColor = m.equalizing ? '#7dd3fc' : 'rgba(56, 189, 248, 0.5)';
    ctx.strokeStyle = flowColor;
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 16]);
    ctx.lineDashOffset = -tanks.flowPhase * 28;
    ctx.beginPath();
    ctx.moveTo(lcx, left.y - 16);
    ctx.lineTo(lcx, pipeY);
    ctx.lineTo(rcx, pipeY);
    ctx.lineTo(rcx, right.y - 16);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw each tank
    const drawTank = (tank, pressure) => {
      const status = tanks.getStatus(pressure);
      const ratio = Math.max(0, Math.min(1, (pressure - tanks.MIN_PRESSURE) / (tanks.MAX_PRESSURE - tanks.MIN_PRESSURE)));
      const topY = tank.y - tank.h;
      const innerH = tank.h - 14;
      const fillH = innerH * ratio;

      const accent = status === 'critical'
        ? '#ef4444'
        : status === 'warning'
          ? '#f59e0b'
          : '#38bdf8';

      // Tank base plate
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(tank.x - 6, tank.y - 4, tank.w + 12, 8);

      // Tank cylinder body
      ctx.fillStyle = 'rgba(7, 17, 29, 0.88)';
      ctx.strokeStyle = status === 'critical' && Math.floor(tanks.fluxTime * 6) % 2 === 0
        ? '#f87171'
        : accent;
      ctx.lineWidth = status === 'critical' ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.roundRect(tank.x, topY, tank.w, tank.h, 10);
      ctx.fill();
      ctx.stroke();

      // Real-time internal pressure fill
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(tank.x + 4, topY + 6, tank.w - 8, innerH, 6);
      ctx.clip();

      const fillGrad = ctx.createLinearGradient(0, tank.y - fillH, 0, tank.y);
      if (status === 'critical') {
        fillGrad.addColorStop(0, '#f87171');
        fillGrad.addColorStop(1, '#991b1b');
      } else if (status === 'warning') {
        fillGrad.addColorStop(0, '#fcd34d');
        fillGrad.addColorStop(1, '#b45309');
      } else {
        fillGrad.addColorStop(0, '#7dd3fc');
        fillGrad.addColorStop(1, '#0369a1');
      }
      ctx.fillStyle = fillGrad;
      ctx.fillRect(tank.x + 4, topY + 6 + (innerH - fillH), tank.w - 8, fillH);
      ctx.restore();

      // Safe threshold marker line on tank wall
      const safeRatio = (tanks.SAFE_THRESHOLD - tanks.MIN_PRESSURE) / (tanks.MAX_PRESSURE - tanks.MIN_PRESSURE);
      const safeY = topY + 6 + innerH * (1 - safeRatio);
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tank.x + 2, safeY);
      ctx.lineTo(tank.x + tank.w - 2, safeY);
      ctx.stroke();

      // Label & live pressure readout
      ctx.textAlign = 'center';
      ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(tank.label, tank.x + tank.w * 0.5, topY - 22);
      ctx.font = '700 12px ui-monospace, Menlo, monospace';
      ctx.fillStyle = accent;
      ctx.fillText(`${pressure.toFixed(1)}`, tank.x + tank.w * 0.5, topY - 8);

      // Warning / Critical indicator badge
      if (status !== 'safe') {
        ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = status === 'critical' ? '#fca5a5' : '#fde68a';
        ctx.fillText(status === 'critical' ? '▲ CRITICAL' : '▲ WARNING', tank.x + tank.w * 0.5, topY - 36);
      }

      // Rotating interactive valve wheel on front of tank
      const isLeft = tank.label === 'TANK L';
      const wheelAngle = isLeft ? m.leftValveAngle : m.rightValveAngle;
      const wx = tank.x + tank.w * 0.5;
      const wy = tank.y - 26;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(wheelAngle);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(9, 0);
      ctx.moveTo(0, -9);
      ctx.lineTo(0, 9);
      ctx.stroke();
      ctx.restore();
    };

    drawTank(left, m.leftPressure);
    drawTank(right, m.rightPressure);

    // Contextual proximity prompt (prevents accidental interaction)
    if (m.nearbyMachine) {
      const target = m.nearbyMachine === 'left' ? left : right;
      const label = m.nearbyMachine === 'left' ? 'TANK L' : 'TANK R';
      const px = target.x + target.w * 0.5;
      const py = target.y - target.h - 58;
      ctx.fillStyle = 'rgba(7, 17, 29, 0.88)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(px - 104, py - 14, 208, 28, 6);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(`[Q / E] Adjust ${label}  ·  [F] Equalize`, px, py);
    }

    ctx.restore();
  },

  drawBlowoutBanner(ctx, w, timer) {
    const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.012);
    ctx.save();
    ctx.fillStyle = `rgba(127, 29, 29, ${0.78 * pulse})`;
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 170, 56, 340, 38, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 14px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#fef2f2';
    ctx.fillText(`⚠ BLOWOUT IN ${timer.toFixed(1)}s — EQUALIZE!`, w * 0.5, 75);
    ctx.restore();
  },

  drawSpotlightOverlay(ctx, w, h, spot, snowParticles) {
    const { x1, y1, x2, y2 } = spot.getConePoints();

    // 1. Dark ambient shadow outside the spotlight cone (using evenodd clip)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.moveTo(spot.originX, spot.originY);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.closePath();
    ctx.fillStyle = 'rgba(2, 7, 15, 0.72)';
    ctx.fill('evenodd');
    ctx.restore();

    // 2. Clipped volumetric beam & glowing illuminated snow particles
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(spot.originX, spot.originY);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.closePath();
    ctx.clip();

    const beamGrad = ctx.createRadialGradient(
      spot.originX,
      spot.originY,
      20,
      spot.originX,
      spot.originY,
      spot.radius
    );
    beamGrad.addColorStop(0, 'rgba(224, 242, 254, 0.34)');
    beamGrad.addColorStop(0.45, 'rgba(125, 211, 252, 0.14)');
    beamGrad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');
    ctx.fillStyle = beamGrad;
    ctx.fillRect(0, 0, w, h);

    // Glowing snow particles caught inside the beam
    for (const p of snowParticles) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 1.45, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(240, 249, 255, ${Math.min(1, p.alpha + 0.35)})`;
      ctx.fill();
    }
    ctx.restore();

    // Soft feathered cone edge highlight
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.18)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(spot.originX, spot.originY);
    ctx.lineTo(x1, y1);
    ctx.moveTo(spot.originX, spot.originY);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  },

  drawVisibilityStatus(ctx, spot) {
    ctx.save();
    ctx.fillStyle = 'rgba(7, 17, 29, 0.72)';
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(18, 66, 238, 30, 6);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 10px ui-monospace, Menlo, monospace';
    ctx.fillStyle = spot.playerVisible ? '#7dd3fc' : '#64748b';
    ctx.fillText(`PLAYER ${spot.playerVisible ? '● LIT' : '○ DIM'}`, 30, 81);
    ctx.fillStyle = spot.manometerVisible ? '#7dd3fc' : '#64748b';
    ctx.fillText(`GAUGE ${spot.manometerVisible ? '● LIT' : '○ DIM'}`, 134, 81);
    ctx.restore();
  },

  drawCornices(ctx, cornices) {
    ctx.save();

    for (const c of cornices.items) {
      const progress = c.state === 'accumulating'
        ? Math.max(0, Math.min(1, c.timer / Math.max(0.1, c.cycle - c.warningDuration)))
        : c.state === 'cracking'
          ? 1
          : 0;
      const x = c.x + c.shakeX;
      const y = c.y;

      // Overhead snow cornice shelf silhouette
      ctx.fillStyle = c.state === 'cracking' ? '#bae6fd' : '#64748b';
      ctx.beginPath();
      ctx.moveTo(x - 10, y);
      ctx.lineTo(x + c.w + 10, y);
      ctx.lineTo(x + c.w, y + 18);
      ctx.lineTo(x + c.w * 0.65, y + 26);
      ctx.lineTo(x + c.w * 0.25, y + 22);
      ctx.lineTo(x, y + 16);
      ctx.closePath();
      ctx.fill();

      // Snow accumulation bar
      ctx.fillStyle = 'rgba(7, 17, 29, 0.75)';
      ctx.fillRect(x, y - 10, c.w, 5);
      ctx.fillStyle = c.state === 'cracking' ? '#fbbf24' : '#38bdf8';
      ctx.fillRect(x, y - 10, c.w * progress, 5);

      // Cracking ice warning lines & indicator triangle
      if (c.state === 'cracking') {
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + c.w * 0.3, y);
        ctx.lineTo(x + c.w * 0.36, y + 12);
        ctx.lineTo(x + c.w * 0.28, y + 22);
        ctx.moveTo(x + c.w * 0.72, y);
        ctx.lineTo(x + c.w * 0.66, y + 14);
        ctx.lineTo(x + c.w * 0.74, y + 24);
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
        ctx.fillStyle = '#fde68a';
        ctx.fillText('▲ FALLING ICE', x + c.w * 0.5, y - 18);

        // Faint vertical drop zone guide so player can react fairly
        ctx.fillStyle = 'rgba(251, 191, 36, 0.08)';
        ctx.fillRect(x, y + 24, c.w, CONFIG.LOGICAL_HEIGHT - y - 24);
      }
    }

    // Draw falling snow dust and dangerous jagged ice chunks
    for (const d of cornices.debris) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      if (d.dangerous) {
        ctx.fillStyle = '#7dd3fc';
        ctx.strokeStyle = '#e0f2fe';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(-d.r, -d.r * 0.4);
        ctx.lineTo(0, -d.r);
        ctx.lineTo(d.r, -d.r * 0.2);
        ctx.lineTo(d.r * 0.6, d.r);
        ctx.lineTo(-d.r * 0.7, d.r * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(224, 242, 254, 0.7)';
        ctx.beginPath();
        ctx.arc(0, 0, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore();
  },

  drawTutorialBanner(ctx, w, lvl) {
    if (lvl.complete) return;
    const msg = lvl.messages[lvl.step] || '';
    ctx.save();
    ctx.fillStyle = 'rgba(7, 17, 29, 0.84)';
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 245, 58, 490, 52, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(`LEVEL 1: ${lvl.name}  ·  STEP ${lvl.step + 1} / 5`, w * 0.5, 74);

    ctx.font = '600 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#f0f9ff';
    ctx.fillText(msg, w * 0.5, 95);
    ctx.restore();
  },

  drawLevelCompleteBanner(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 12, 22, 0.7)';
    ctx.fillRect(0, 0, w, h);

    // Satisfying celebration spark burst
    for (const sp of Level1.celebrationParticles) {
      const alpha = Math.max(0, sp.life / sp.maxLife);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(125, 211, 252, ${alpha})`;
      ctx.fill();
    }

    ctx.shadowColor = 'rgba(56, 189, 248, 0.5)';
    ctx.shadowBlur = 24;
    ctx.fillStyle = 'rgba(7, 17, 29, 0.94)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 230, h * 0.5 - 82, 460, 164, 12);
    ctx.fill();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(Level1.name, w * 0.5, h * 0.5 - 46);

    ctx.font = '800 32px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#f0f9ff';
    ctx.fillText('LEVEL 1 COMPLETE', w * 0.5, h * 0.5 - 8);

    ctx.font = '500 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText('Both pressure tanks are equalized and stabilized.', w * 0.5, h * 0.5 + 26);

    ctx.font = '600 12px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Press Enter or Space for Level 2: Split Icefield Complex', w * 0.5, h * 0.5 + 56);
    ctx.restore();
  },

  drawManometerB(ctx, b) {
    const diff = Math.abs(b.leftPressure - b.rightPressure);
    ctx.save();
    ctx.fillStyle = 'rgba(7, 17, 29, 0.86)';
    ctx.strokeStyle = b.stabilized ? 'rgba(56, 189, 248, 0.72)' : 'rgba(251, 191, 36, 0.45)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(b.panel.x, b.panel.y, b.panel.w, b.panel.h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('MANOMETER B · SYSTEM 2', b.panel.x + 14, b.panel.y + 18);

    ctx.font = '700 12px ui-monospace, Menlo, monospace';
    ctx.fillStyle = b.stabilized ? '#38bdf8' : '#fbbf24';
    ctx.fillText(`B1: ${b.leftPressure.toFixed(1)}  B2: ${b.rightPressure.toFixed(1)}`, b.panel.x + 14, b.panel.y + 42);
    ctx.font = '600 10px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(`ΔP: ${diff.toFixed(1)} / ≤${b.targetTolerance} · LIM ${b.safeLimit}`, b.panel.x + 14, b.panel.y + 60);

    // Dual stability indicators (A & B)
    const aOk = Manometer.stabilized;
    ctx.font = '700 9px ui-monospace, Menlo, monospace';
    ctx.fillStyle = aOk ? '#38bdf8' : '#fbbf24';
    ctx.fillText(`SYS A: ${aOk ? 'STABLE' : 'DRIFT'}`, b.panel.x + 14, b.panel.y + 74);
    ctx.fillStyle = b.stabilized ? '#38bdf8' : '#fbbf24';
    ctx.fillText(`SYS B: ${b.stabilized ? 'STABLE' : 'DRIFT'}`, b.panel.x + 122, b.panel.y + 74);

    // Equalize button
    ctx.fillStyle = b.equalizing ? '#7dd3fc' : 'rgba(14, 165, 233, 0.25)';
    ctx.strokeStyle = '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(b.eqBtn.x, b.eqBtn.y, b.eqBtn.w, b.eqBtn.h, 5);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = b.equalizing ? '#04101c' : '#e0f2fe';
    ctx.fillText(b.equalizing ? 'EQUALIZING' : 'EQUALIZE B', b.eqBtn.x + b.eqBtn.w * 0.5, b.eqBtn.y + b.eqBtn.h * 0.5 + 0.5);

    // Drift button
    ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.32)';
    ctx.beginPath();
    ctx.roundRect(b.driftBtn.x, b.driftBtn.y, b.driftBtn.w, b.driftBtn.h, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('DRIFT', b.driftBtn.x + b.driftBtn.w * 0.5, b.driftBtn.y + b.driftBtn.h * 0.5 + 0.5);
    ctx.restore();
  },

  drawLevel2CompleteBanner(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(4, 12, 22, 0.72)';
    ctx.fillRect(0, 0, w, h);
    for (const sp of Level1.celebrationParticles) {
      const alpha = Math.max(0, sp.life / sp.maxLife);
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(125, 211, 252, ${alpha})`;
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(7, 17, 29, 0.94)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(w * 0.5 - 240, h * 0.5 - 82, 480, 164, 12);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText(Level2.name, w * 0.5, h * 0.5 - 46);
    ctx.font = '800 32px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#f0f9ff';
    ctx.fillText('LEVEL 2 COMPLETE', w * 0.5, h * 0.5 - 8);
    ctx.font = '500 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText('Both manometer systems are balanced and stabilized.', w * 0.5, h * 0.5 + 26);
    ctx.font = '600 12px ui-monospace, Menlo, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Press Enter to replay Level 2  ·  Press 1 for Level 1', w * 0.5, h * 0.5 + 56);
    ctx.restore();
  },

  drawGameOverBanner(ctx, w, h) {
    ctx.save();
    ctx.fillStyle = 'rgba(5, 10, 16, 0.72)';
    ctx.fillRect(0, 0, w, h);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 36px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#f87171';
    ctx.fillText('PRESSURE BLOWOUT', w * 0.5, h * 0.5 - 24);

    ctx.font = '500 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText('Press Enter or Space to reset tanks and retry', w * 0.5, h * 0.5 + 18);
    ctx.restore();
  },

  drawManometer(ctx, m) {
    const { panel, leftCol, rightCol, valveBtn, driftBtn } = m;
    const delta = m.getDelta();
    const midY = leftCol.y + leftCol.h * 0.56;
    const maxShift = leftCol.h * 0.34;
    // Higher pressure on left pushes liquid DOWN on left and UP on right
    const shift = Math.max(-maxShift, Math.min(maxShift, (m.visualDelta / 25) * maxShift));
    const leftLevel = midY + shift;
    const rightLevel = midY - shift;

    ctx.save();

    // Frosted dark glass housing
    ctx.fillStyle = 'rgba(7, 17, 29, 0.84)';
    ctx.strokeStyle = m.stabilized
      ? 'rgba(56, 189, 248, 0.72)'
      : 'rgba(125, 211, 252, 0.28)';
    ctx.lineWidth = m.stabilized ? 2 : 1.25;
    ctx.beginPath();
    ctx.roundRect(panel.x, panel.y, panel.w, panel.h, 12);
    ctx.fill();
    ctx.stroke();

    // Subtle stabilize glow pulse
    if (m.stabilizeFlash > 0) {
      ctx.strokeStyle = `rgba(125, 211, 252, ${m.stabilizeFlash * 0.55})`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(panel.x - 2, panel.y - 2, panel.w + 4, panel.h + 4, 14);
      ctx.stroke();
    }

    // Header
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#7dd3fc';
    ctx.fillText('GLACIER MANOMETER', panel.x + 16, panel.y + 20);

    // Glowing status pill
    ctx.save();
    ctx.textAlign = 'right';
    ctx.font = '700 10px ui-monospace, Menlo, monospace';
    ctx.shadowColor = m.stabilized ? '#38bdf8' : '#fbbf24';
    ctx.shadowBlur = 10;
    ctx.fillStyle = m.stabilized ? '#38bdf8' : '#fbbf24';
    ctx.fillText(m.stabilized ? '● STABILIZED' : '● UNBALANCED', panel.x + panel.w - 16, panel.y + 20);
    ctx.restore();

    // Divider
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(panel.x + 14, panel.y + 34);
    ctx.lineTo(panel.x + panel.w - 14, panel.y + 34);
    ctx.stroke();

    // Pressure Difference (ΔP) readout centered above U-tube
    ctx.textAlign = 'center';
    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('PRESSURE DIFF (ΔP)', panel.x + panel.w * 0.5, panel.y + 52);
    ctx.font = '700 18px ui-monospace, Menlo, monospace';
    ctx.fillStyle = m.stabilized ? '#7dd3fc' : '#f8fafc';
    ctx.fillText(`${delta.toFixed(1)} kPa`, panel.x + panel.w * 0.5, panel.y + 72);

    // U-tube geometry parameters
    const leftCx = leftCol.x + leftCol.w * 0.5;
    const rightCx = rightCol.x + rightCol.w * 0.5;
    const uBottomY = leftCol.y + leftCol.h;
    const tubeRadius = (rightCx - leftCx) * 0.5;
    const centerX = (leftCx + rightCx) * 0.5;

    // Glass tube outer track (back fill)
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.12)';
    ctx.lineWidth = leftCol.w;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(leftCx, leftCol.y);
    ctx.lineTo(leftCx, uBottomY - tubeRadius + 18);
    ctx.arc(centerX, uBottomY - tubeRadius + 18, tubeRadius, Math.PI, 0, true);
    ctx.lineTo(rightCx, leftCol.y);
    ctx.stroke();

    // Blue pressure liquid fill (left column, U-bend, right column)
    const liqGrad = ctx.createLinearGradient(0, leftCol.y, 0, uBottomY + 26);
    liqGrad.addColorStop(0, '#7dd3fc');
    liqGrad.addColorStop(0.5, '#0284c7');
    liqGrad.addColorStop(1, '#075985');

    ctx.save();
    // Clip to inside of tube path
    ctx.beginPath();
    ctx.rect(leftCol.x + 2, leftLevel, leftCol.w - 4, uBottomY - leftLevel + 2);
    ctx.rect(rightCol.x + 2, rightLevel, rightCol.w - 4, uBottomY - rightLevel + 2);
    ctx.arc(centerX, uBottomY - tubeRadius + 18, tubeRadius + leftCol.w * 0.5 - 2, Math.PI, 0, true);
    ctx.fillStyle = liqGrad;
    ctx.fill();

    // Animated curved meniscus on left & right liquid tops
    const drawMeniscus = (col, level, phaseOffset) => {
      const wave = Math.sin(m.wavePhase + phaseOffset) * 2.2;
      ctx.fillStyle = 'rgba(224, 242, 254, 0.85)';
      ctx.beginPath();
      ctx.ellipse(col.x + col.w * 0.5, level + wave * 0.3, col.w * 0.44, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    };
    drawMeniscus(leftCol, leftLevel, 0);
    drawMeniscus(rightCol, rightLevel, 1.8);

    // Subtle rising pressure micro-bubbles inside columns
    ctx.fillStyle = 'rgba(240, 249, 255, 0.45)';
    for (let i = 0; i < 4; i += 1) {
      const bxL = leftCol.x + 10 + ((i * 9) % (leftCol.w - 16));
      const byL = uBottomY - ((m.wavePhase * 12 + i * 38) % Math.max(20, uBottomY - leftLevel));
      if (byL > leftLevel + 4) {
        ctx.beginPath();
        ctx.arc(bxL, byL, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      const bxR = rightCol.x + 10 + ((i * 11) % (rightCol.w - 16));
      const byR = uBottomY - ((m.wavePhase * 14 + i * 44) % Math.max(20, uBottomY - rightLevel));
      if (byR > rightLevel + 4) {
        ctx.beginPath();
        ctx.arc(bxR, byR, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Target balance dashed line
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftCol.x - 10, midY);
    ctx.lineTo(rightCol.x + rightCol.w + 10, midY);
    ctx.stroke();
    ctx.restore();

    // Glass tube specular rim & tick marks
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(leftCol.x, leftCol.y);
    ctx.lineTo(leftCol.x, uBottomY - tubeRadius + 18);
    ctx.arc(centerX, uBottomY - tubeRadius + 18, tubeRadius + leftCol.w * 0.5, Math.PI, 0, true);
    ctx.lineTo(rightCol.x + rightCol.w, leftCol.y);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(leftCol.x + leftCol.w, leftCol.y);
    ctx.lineTo(leftCol.x + leftCol.w, uBottomY - tubeRadius + 18);
    ctx.arc(centerX, uBottomY - tubeRadius + 18, tubeRadius - leftCol.w * 0.5, Math.PI, 0, true);
    ctx.lineTo(rightCol.x, leftCol.y);
    ctx.stroke();

    // Graduation tick marks
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const ty = leftCol.y + (leftCol.h / 6) * i;
      ctx.beginPath();
      ctx.moveTo(leftCol.x + 2, ty);
      ctx.lineTo(leftCol.x + 10, ty);
      ctx.moveTo(rightCol.x + rightCol.w - 10, ty);
      ctx.lineTo(rightCol.x + rightCol.w - 2, ty);
      ctx.stroke();
    }

    // Hover highlight on draggable columns
    if (m.hoveredControl === 'left' || m.draggingSide === 'left') {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(leftCol.x - 3, leftCol.y - 3, leftCol.w + 6, leftCol.h + 6);
    }
    if (m.hoveredControl === 'right' || m.draggingSide === 'right') {
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rightCol.x - 3, rightCol.y - 3, rightCol.w + 6, rightCol.h + 6);
    }

    // Left & right pressure readouts (P₁ & P₂)
    ctx.textAlign = 'center';
    ctx.font = '700 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('TANK L', leftCx, leftCol.y - 20);
    ctx.fillText('TANK R', rightCx, rightCol.y - 20);
    ctx.font = '700 13px ui-monospace, Menlo, monospace';
    ctx.fillStyle = m.stabilized ? '#7dd3fc' : '#e0f2fe';
    ctx.fillText(`${m.leftPressure.toFixed(1)}`, leftCx, leftCol.y - 7);
    ctx.fillText(`${m.rightPressure.toFixed(1)}`, rightCx, rightCol.y - 7);

    // Pressure adjustment buttons (- / +) below each column
    const drawAdjustBtn = (rect, symbol, hoverKey) => {
      const hovered = m.hoveredControl === hoverKey;
      ctx.fillStyle = hovered ? '#38bdf8' : 'rgba(15, 29, 46, 0.9)';
      ctx.strokeStyle = hovered ? '#e0f2fe' : 'rgba(125, 211, 252, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.font = '700 14px ui-monospace, Menlo, monospace';
      ctx.fillStyle = hovered ? '#04101c' : '#e0f2fe';
      ctx.fillText(symbol, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5 + 0.5);
    };
    drawAdjustBtn(m.leftMinusBtn, '−', 'leftMinus');
    drawAdjustBtn(m.leftPlusBtn, '+', 'leftPlus');
    drawAdjustBtn(m.rightMinusBtn, '−', 'rightMinus');
    drawAdjustBtn(m.rightPlusBtn, '+', 'rightPlus');

    // Animated Equalization Lever on left side of control deck
    const lPivotX = m.leverRect.x + 28;
    const lPivotY = m.leverRect.y + 48;
    ctx.save();
    ctx.fillStyle = '#0f2942';
    ctx.strokeStyle = m.hoveredControl === 'lever' ? '#7dd3fc' : 'rgba(125, 211, 252, 0.35)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(lPivotX - 18, lPivotY - 6, 36, 16, 4);
    ctx.fill();
    ctx.stroke();

    ctx.translate(lPivotX, lPivotY);
    ctx.rotate(m.leverAngle);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -34);
    ctx.stroke();
    ctx.fillStyle = m.equalizing ? '#38bdf8' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(0, -36, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Equalize Valve Button
    ctx.fillStyle = m.equalizing
      ? '#7dd3fc'
      : m.hoveredControl === 'valve'
        ? '#38bdf8'
        : 'rgba(14, 165, 233, 0.25)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.roundRect(valveBtn.x, valveBtn.y, valveBtn.w, valveBtn.h, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = m.equalizing || m.hoveredControl === 'valve' ? '#04101c' : '#e0f2fe';
    ctx.fillText(m.equalizing ? 'EQUALIZING' : 'EQUALIZE', valveBtn.x + valveBtn.w * 0.5, valveBtn.y + valveBtn.h * 0.5 + 0.5);

    // Visual feedback toast inside manometer panel
    if (m.feedbackTimer > 0 && m.feedbackText) {
      ctx.font = '700 10px ui-monospace, Menlo, monospace';
      ctx.fillStyle = `rgba(125, 211, 252, ${Math.min(1, m.feedbackTimer)})`;
      ctx.fillText(m.feedbackText, panel.x + panel.w * 0.5 + 24, valveBtn.y - 16);
    }

    // Drift / Test Button
    ctx.fillStyle = m.hoveredControl === 'drift'
      ? 'rgba(125, 211, 252, 0.22)'
      : 'rgba(15, 23, 42, 0.7)';
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.32)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(driftBtn.x, driftBtn.y, driftBtn.w, driftBtn.h, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = '600 10px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('DRIFT', driftBtn.x + driftBtn.w * 0.5, driftBtn.y + driftBtn.h * 0.5 + 0.5);

    ctx.restore();
  },

  drawPlayer(ctx, player) {
    // Draw snow puffs behind feet
    for (const pf of player.puffs) {
      const alpha = Math.max(0, pf.life / pf.maxLife) * 0.7;
      ctx.beginPath();
      ctx.arc(pf.x, pf.y, pf.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(224, 242, 254, ${alpha})`;
      ctx.fill();
    }

    ctx.save();
    ctx.translate(player.x, player.y);

    // Subtle grounded shadow
    if (player.grounded) {
      ctx.fillStyle = 'rgba(2, 7, 13, 0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 1, 14, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.scale(player.facing, 1);

    // Pose parameters per animation state
    const t = player.animTime;
    let bob = 0;
    let lean = 0;
    let legA = 0;
    let legB = 0;
    let armA = 0;
    let armB = 0;
    let squashX = 1;
    let squashY = 1;

    switch (player.animState) {
      case 'idle':
        bob = Math.sin(t) * 1.4;
        armA = Math.sin(t * 0.8) * 0.06;
        armB = -armA;
        break;
      case 'walk':
        bob = Math.abs(Math.sin(t)) * -3.5;
        lean = 0.08;
        legA = Math.sin(t) * 0.45;
        legB = -legA;
        armA = -Math.sin(t) * 0.38;
        armB = -armA;
        break;
      case 'run':
        bob = Math.abs(Math.sin(t)) * -5.5;
        lean = 0.22;
        legA = Math.sin(t) * 0.72;
        legB = -legA;
        armA = -Math.sin(t) * 0.68;
        armB = -armA;
        break;
      case 'jump':
        lean = 0.14;
        legA = -0.45;
        legB = 0.25;
        armA = -0.85;
        armB = -0.35;
        squashX = 0.92;
        squashY = 1.08;
        break;
      case 'fall':
        lean = -0.06;
        legA = 0.25;
        legB = -0.35;
        armA = -1.1;
        armB = 0.45;
        squashX = 0.95;
        squashY = 1.05;
        break;
      case 'land':
        bob = 5;
        lean = 0.16;
        legA = -0.25;
        legB = 0.25;
        armA = 0.35;
        armB = -0.25;
        squashX = 1.12;
        squashY = 0.88;
        break;
      default:
        break;
    }

    ctx.scale(squashX, squashY);
    ctx.translate(0, bob);
    ctx.rotate(lean);

    // Flowing icy-cyan scarf (trails behind)
    const wave = Math.sin(player.scarfWave) * 5;
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -33);
    ctx.quadraticCurveTo(-14, -30 + wave * 0.5, -24 - Math.abs(player.vx) * 0.03, -24 + wave);
    ctx.stroke();

    // Back leg
    this.drawLimb(ctx, -2, -18, legB, 16, '#0f172a', '#1e293b');
    // Back arm
    this.drawLimb(ctx, -1, -30, armB, 14, '#0c4a6e', '#e0f2fe');

    // Expedition backpack
    ctx.fillStyle = '#0f2942';
    ctx.strokeStyle = '#7dd3fc';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-14, -33, 10, 18, 3);
    ctx.fill();
    ctx.stroke();

    // Parka torso
    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.roundRect(-7, -34, 15, 20, 5);
    ctx.fill();

    // Parka ice trim stripe
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(-7, -19, 15, 3);

    // Front leg
    this.drawLimb(ctx, 2, -18, legA, 16, '#1e293b', '#334155');
    // Front arm
    this.drawLimb(ctx, 2, -30, armA, 14, '#38bdf8', '#e0f2fe');

    // Head & insulated hood
    ctx.fillStyle = '#0c4a6e';
    ctx.beginPath();
    ctx.arc(1, -41, 8.5, 0, Math.PI * 2);
    ctx.fill();

    // Glowing alpine visor goggles
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.roundRect(1, -44, 9, 5, 2);
    ctx.fill();

    ctx.restore();
  },

  drawLimb(ctx, x, y, angle, length, limbColor, bootColor) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.strokeStyle = limbColor;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, length);
    ctx.stroke();

    ctx.fillStyle = bootColor;
    ctx.beginPath();
    ctx.arc(1, length + 1, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },

  drawSky(ctx, w, h) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (Level2.active) {
      // Visually distinct colder twilight-indigo alpine palette for Level 2
      grad.addColorStop(0, '#070614');
      grad.addColorStop(0.32, '#0e1633');
      grad.addColorStop(0.66, '#142c4c');
      grad.addColorStop(1, '#1e4e6e');
    } else {
      grad.addColorStop(0, CONFIG.COLORS.skyTop);
      grad.addColorStop(0.28, CONFIG.COLORS.skyUpper);
      grad.addColorStop(0.62, CONFIG.COLORS.skyMid);
      grad.addColorStop(1, CONFIG.COLORS.skyHorizon);
    }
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

  drawDynamicPlatforms(ctx) {
    for (const s of World.surfaces) {
      if (s.type === 'bridge') {
        this.drawIceBridge(ctx, s.x1, s.y1, s.x2 - s.x1, 20, s.slippery);
      } else if (s.type === 'static') {
        this.drawIcePlatform(ctx, s.x1, s.y1, s.x2 - s.x1, s.h || 24, s.slippery, 'static');
      } else if (s.type === 'floating') {
        this.drawIcePlatform(ctx, s.x1, s.y1, s.w, s.h, s.slippery, 'floating');
      } else if (s.type === 'falling' && s.state !== 'respawning') {
        this.drawIcePlatform(ctx, s.x1 + s.shakeX, s.y1, s.w, s.h, false, 'falling', s.state);
      }
    }
  },

  drawIcePlatform(ctx, x, y, w, h, slippery = false, kind = 'static', fallState = 'idle') {
    ctx.save();

    // Underside icicles
    ctx.fillStyle = kind === 'falling' ? '#93c5fd' : '#7dd3fc';
    const icicleCount = Math.floor(w / 24);
    for (let i = 0; i < icicleCount; i += 1) {
      const ix = x + 12 + i * 24;
      const len = 10 + ((i * 13) % 16);
      ctx.beginPath();
      ctx.moveTo(ix - 4, y + h - 2);
      ctx.lineTo(ix + 4, y + h - 2);
      ctx.lineTo(ix, y + h + len);
      ctx.closePath();
      ctx.fill();
    }

    // Platform body gradient
    const bodyGrad = ctx.createLinearGradient(x, y, x, y + h);
    if (kind === 'falling') {
      bodyGrad.addColorStop(0, fallState === 'shaking' ? '#fbbf24' : '#38bdf8');
      bodyGrad.addColorStop(1, '#1e3a5f');
    } else if (kind === 'floating') {
      bodyGrad.addColorStop(0, '#67e8f9');
      bodyGrad.addColorStop(1, '#0e4f6e');
    } else {
      bodyGrad.addColorStop(0, CONFIG.COLORS.iceSurfaceSide);
      bodyGrad.addColorStop(1, CONFIG.COLORS.iceSurfaceDeep);
    }

    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(x, y + 6);
    ctx.lineTo(x + w, y + 6);
    ctx.lineTo(x + w - 12, y + h);
    ctx.lineTo(x + 12, y + h);
    ctx.closePath();
    ctx.fill();

    // Crack lines on falling platform
    if (kind === 'falling') {
      ctx.strokeStyle = fallState === 'shaking' ? '#fef3c7' : 'rgba(224, 242, 254, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.32, y + 6);
      ctx.lineTo(x + w * 0.38, y + h * 0.65);
      ctx.lineTo(x + w * 0.28, y + h);
      ctx.moveTo(x + w * 0.68, y + 6);
      ctx.lineTo(x + w * 0.62, y + h * 0.55);
      ctx.lineTo(x + w * 0.72, y + h);
      ctx.stroke();
    }

    // Top surface (glossy cyan for slippery ice, crisp snow otherwise)
    ctx.fillStyle = slippery ? '#7dd3fc' : CONFIG.COLORS.iceSurfaceTop;
    ctx.beginPath();
    ctx.roundRect(x - 2, y, w + 4, 8, 4);
    ctx.fill();

    if (slippery) {
      ctx.fillStyle = 'rgba(240, 249, 255, 0.7)';
      ctx.fillRect(x + 10, y + 1, w - 20, 2.5);
    }

    ctx.restore();
  },

  drawIceBridge(ctx, x, y, w, h, slippery = false) {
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

    // Frosted or glossy slippery top rim
    ctx.strokeStyle = slippery ? '#7dd3fc' : CONFIG.COLORS.snowCapBright;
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
    // Batch particles by a small alpha palette to reduce per-particle state changes.
    const buckets = [[], [], [], []];
    for (const p of particles) {
      const bucket = Math.min(3, Math.max(0, Math.round(p.alpha * 3)));
      buckets[bucket].push(p);
    }
    for (let i = 0; i < buckets.length; i += 1) {
      const batch = buckets[i];
      if (!batch.length) continue;
      ctx.beginPath();
      for (const p of batch) {
        ctx.moveTo(p.x + p.radius, p.y);
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      }
      ctx.fillStyle = `rgba(224, 242, 254, ${i / 3})`;
      ctx.fill();
    }
  },

  drawPlayingHint(ctx, w, h) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '500 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = CONFIG.COLORS.hudText;
    ctx.fillText('A / D / ← → Move · Shift Run · Space Jump · Drag tubes or click EQUALIZE', w / 2, h - 24);
    ctx.restore();
  },
};

/* -------------------------------------------------------------------------
 * Input & UI Bindings
 * ---------------------------------------------------------------------- */
const Input = {
  keys: new Set(),
  jumpQueued: false,
  touchPointers: new Map(),

  init(actions) {
    document.getElementById('start-btn').addEventListener('click', () => {
      Sound.ensureContext();
      actions.start();
    });
    document.getElementById('pause-btn').addEventListener('click', actions.togglePause);
    document.getElementById('resume-btn').addEventListener('click', actions.togglePause);
    document.getElementById('menu-btn').addEventListener('click', actions.returnToMenu);
    const muteBtn = document.getElementById('mute-btn');
    if (muteBtn) muteBtn.addEventListener('click', () => {
      Sound.ensureContext();
      Sound.toggleMute();
    });
    const restartBtn = document.getElementById('restart-btn');
    if (restartBtn) restartBtn.addEventListener('click', () => {
      Sound.ensureContext();
      loadLevel(Level2.active ? 2 : 1);
      StateManager.set(GameState.PLAYING);
    });
    const goRestart = document.getElementById('gameover-restart-btn');
    if (goRestart) goRestart.addEventListener('click', () => {
      Sound.ensureContext();
      loadLevel(Level2.active ? 2 : 1);
      StateManager.set(GameState.PLAYING);
    });
    const goMenu = document.getElementById('gameover-menu-btn');
    if (goMenu) goMenu.addEventListener('click', actions.returnToMenu);
    const nextBtn = document.getElementById('next-level-btn');
    if (nextBtn) nextBtn.addEventListener('click', () => {
      Sound.ensureContext();
      loadLevel(2);
      StateManager.set(GameState.PLAYING);
    });
    const vicRestart = document.getElementById('victory-restart-btn');
    if (vicRestart) vicRestart.addEventListener('click', () => {
      Sound.ensureContext();
      loadLevel(Level2.active ? 2 : 1);
      StateManager.set(GameState.PLAYING);
    });
    const vicMenu = document.getElementById('victory-menu-btn');
    if (vicMenu) vicMenu.addEventListener('click', actions.returnToMenu);
    const volSlider = document.getElementById('volume-slider');
    if (volSlider) volSlider.addEventListener('input', (e) => {
      Sound.ensureContext();
      Sound.setVolume(parseFloat(e.target.value));
    });

    // Pointer-based controls work with touch, pen and mouse without scrolling the page.
    document.querySelectorAll('[data-valve-system]').forEach((button) => {
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        if (!StateManager.is(GameState.PLAYING)) return;
        Sound.ensureContext();
        if (button.dataset.valveSystem === 'a') {
          Manometer.toggleEqualize();
        } else if (button.dataset.valveSystem === 'b' && Level2.active && !Level2.complete) {
          Level2.sysB.equalizing = !Level2.sysB.equalizing;
          Level2.sysB.stabilized = false;
          Sound.playValve();
        }
      });
    });

    document.querySelectorAll('[data-game-key]').forEach((button) => {
      const key = button.dataset.gameKey;
      const press = (event) => {
        event.preventDefault();
        if (button.setPointerCapture) button.setPointerCapture(event.pointerId);
        this.keys.add(key);
        this.touchPointers.set(event.pointerId, key);
      };
      const release = (event) => {
        event.preventDefault();
        const heldKey = this.touchPointers.get(event.pointerId);
        if (heldKey) {
          this.keys.delete(heldKey);
          this.touchPointers.delete(event.pointerId);
        }
      };
      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointercancel', release);
      button.addEventListener('lostpointercapture', release);
    });
    const jumpButton = document.getElementById('touch-jump');
    if (jumpButton) {
      jumpButton.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        this.jumpQueued = true;
      });
    }

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      const isRepeat = event.repeat;
      if (StateManager.is(GameState.PLAYING) && ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(key)) {
        event.preventDefault();
      }
      this.keys.add(key);

      if (StateManager.is(GameState.START) || StateManager.is(GameState.GAME_OVER)) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          actions.start();
        }
        return;
      }

      if (event.key === ' ' && StateManager.is(GameState.PLAYING)) {
        event.preventDefault();
        if (!isRepeat) this.jumpQueued = true;
        return;
      }

      if (StateManager.is(GameState.PLAYING) && Level1.complete) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          loadLevel(2);
        }
        return;
      }

      if (StateManager.is(GameState.PLAYING) && Level2.active && Level2.complete) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          loadLevel(2);
        }
        return;
      }

      if (StateManager.is(GameState.PLAYING) && (key === '1' || key === '2')) {
        loadLevel(key === '2' ? 2 : 1);
        return;
      }

      if (event.key === 'Escape' || key === 'p') {
        if (StateManager.is(GameState.PLAYING) || StateManager.is(GameState.PAUSED)) {
          event.preventDefault();
          actions.togglePause();
        }
        return;
      }

      // Proximity-gated keyboard controls (prevents accidental interactions)
      if (StateManager.is(GameState.PLAYING) && Manometer.nearbyMachine) {
        if (key === 'q') {
          Manometer.adjustPressure(Manometer.nearbyMachine, -2.5);
        } else if (key === 'e') {
          Manometer.adjustPressure(Manometer.nearbyMachine, 2.5);
        } else if (key === 'f' && !isRepeat) {
          Manometer.toggleEqualize();
        }
      }
    });

    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
    });

    const canvas = Renderer.canvas;
    const toLogical = (event) => {
      const rect = canvas.getBoundingClientRect();
      const pixelX = (event.clientX - rect.left) * (canvas.width / rect.width);
      const pixelY = (event.clientY - rect.top) * (canvas.height / rect.height);
      return {
        x: (pixelX - (Renderer.offsetX || 0)) / Renderer.scale,
        y: (pixelY - (Renderer.offsetY || 0)) / Renderer.scale,
      };
    };

    canvas.addEventListener('pointerdown', (event) => {
      if (!StateManager.is(GameState.PLAYING)) return;
      event.preventDefault();
      if (canvas.setPointerCapture) canvas.setPointerCapture(event.pointerId);
      const pt = toLogical(event);
      if (Level2.handlePointerDown(pt.x, pt.y)) return;
      Manometer.handlePointerDown(pt.x, pt.y);
    });

    window.addEventListener('pointermove', (event) => {
      if (!StateManager.is(GameState.PLAYING)) return;
      const pt = toLogical(event);
      Manometer.handlePointerMove(pt.x, pt.y);
    });

    window.addEventListener('pointerup', () => Manometer.handlePointerUp());
    window.addEventListener('pointercancel', () => Manometer.handlePointerUp());
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touchPointers.clear();
      Manometer.handlePointerUp();
    });
  },

  getHorizontalAxis() {
    let axis = 0;
    if (this.keys.has('arrowleft') || this.keys.has('a')) axis -= 1;
    if (this.keys.has('arrowright') || this.keys.has('d')) axis += 1;
    return axis;
  },

  isSprinting() {
    return this.keys.has('shift');
  },

  consumeJumpPressed() {
    if (this.jumpQueued) {
      this.jumpQueued = false;
      return true;
    }
    return false;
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
    World.init();
    Cornices.init();
    Environment.init();
    Renderer.init();

    StateManager.onChange((nextState) => {
      HUD.syncVisibility(nextState);
    });
    HUD.syncVisibility(StateManager.current);

    Input.init({
      start: () => {
        // Every fresh start returns to a clean Level 1 state; keyboard restart
        // after a loss restarts the level that was being played.
        loadLevel(StateManager.is(GameState.GAME_OVER) && Level2.active ? 2 : 1);
        StateManager.set(GameState.PLAYING);
      },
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
      const pan = StateManager.is(GameState.PLAYING) ? Player.vx / 260 : 0;
      Environment.update(dt, pan);
    }

    if (StateManager.is(GameState.PLAYING)) {
      World.update(dt);
      if (Level1.cornicesEnabled) {
        Cornices.update(dt, Player);
      }
      Player.update(dt, Input);
      Manometer.update(dt, Player);
      Tanks.update(dt, Manometer);
      Spotlight.update(dt, Player, Manometer);
      Level1.update(dt, Player, Manometer);
      Level2.update(dt, Manometer);
      Sound.update(dt, Player, Tanks);
      HUD.updateTelemetry({
        pressureA: Manometer.leftPressure,
        pressureB: Manometer.rightPressure,
        balanced: Level2.active ? (Manometer.stabilized && Level2.sysB.stabilized) : Manometer.stabilized,
        objective: Level2.active
          ? (Level2.complete ? 'L2 DONE' : `L2 · ${((Manometer.stabilized ? 1 : 0) + (Level2.sysB.stabilized ? 1 : 0))}/2`)
          : (Level1.complete ? 'COMPLETE' : `${Level1.step + 1} / 5`),
      });
      if (HUD.elements.level) HUD.elements.level.textContent = Level2.active ? 'L2' : 'L1';
      if (HUD.elements.safety) {
        const s = Tanks.blowoutActive ? 'CRITICAL' : Math.max(Manometer.leftPressure, Manometer.rightPressure) >= Tanks.WARNING_THRESHOLD ? 'CAUTION' : 'SAFE';
        HUD.elements.safety.textContent = s;
        HUD.elements.safety.style.color = s === 'CRITICAL' ? '#f87171' : s === 'CAUTION' ? '#fbbf24' : '#38bdf8';
      }
      if (HUD.elements.hazard) {
        HUD.elements.hazard.textContent = Tanks.blowoutActive ? `${Tanks.blowoutTimer.toFixed(1)}s` : 'CLEAR';
        HUD.elements.hazard.style.color = Tanks.blowoutActive ? '#f87171' : '#94a3b8';
      }
    }
  },
};

Game.init();
}) ();
