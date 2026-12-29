import * as THREE from 'three';

(() => {
  'use strict';

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let motionPaused = reducedMotionQuery.matches;

  const PROJECTS = {
    unseal: {
      title: 'UNSEAL',
      kind: 'Time-capsule web app',
      status: 'Live web app',
      caption: 'Procedural lantern wave',
      desc: 'A quiet time-capsule letter and memory-jar app. Write letters locked to a future date, attach resized client-side photos, drop everyday notes into a stirrable jar, and export your archive locally.',
      tags: ['Canvas 2D', 'Seasonal Themes', 'Local Storage', 'Time Lock'],
      links: [{ label: 'Open live app', href: 'https://remix-unseal.embarko.app/', primary: true }],
      orbit: { radius: 1.56, incl: 0.34, speed: 0.2, phase: 0.5 }
    },
    frostspire: {
      title: 'Frostspire Network',
      kind: 'Minecraft portal',
      status: 'Source on GitHub',
      caption: 'Rotating isometric voxel',
      desc: 'A community portal for a cross-platform Minecraft survival network (Java & Bedrock) with server status checks and clear connection instructions for players joining from any device.',
      tags: ['HTML5', 'CSS3', 'JavaScript', 'Java & Bedrock'],
      links: [{ label: 'View source', href: 'https://github.com/demon11king/frostspire-website', primary: true }],
      orbit: { radius: 1.72, incl: -0.44, speed: -0.15, phase: 2.2 }
    },
    dinchariya: {
      title: 'Dinchariya',
      kind: 'Habit & routine app',
      status: 'Source on GitHub',
      caption: 'Radial rhythm clock',
      desc: 'A daily routine and habit tracker built to structure student and developer days—keeping schedules legible and consistency easy to track without bloat.',
      tags: ['JavaScript', 'Web App', 'Productivity'],
      links: [{ label: 'View source', href: 'https://github.com/demon11king/Dinchariya', primary: true }],
      orbit: { radius: 1.44, incl: 0.68, speed: 0.24, phase: 4.0 }
    },
    yamazakibot: {
      title: 'Yamazakibot',
      kind: 'Discord automation',
      status: 'Source on GitHub',
      caption: 'Signal relay pulse',
      desc: 'A Discord clan management and utility bot that coordinates members, sends notifications, streamlines moderation, and runs custom interactive commands.',
      tags: ['Node.js', 'Discord API', 'Automation'],
      links: [{ label: 'View source', href: 'https://github.com/demon11king/Yamazakibot', primary: true }],
      orbit: { radius: 1.88, incl: -0.18, speed: 0.13, phase: 5.3 }
    }
  };

  // Real bright-star catalog (RA in hours, Dec in degrees, relative magnitude)
  const BRIGHT_STARS = [
    ['Sirius', 6.75, -16.72, -1.46],
    ['Canopus', 6.4, -52.7, -0.74],
    ['Arcturus', 14.26, 19.18, -0.05],
    ['Vega', 18.62, 38.78, 0.03],
    ['Capella', 5.28, 46.0, 0.08],
    ['Rigel', 5.24, -8.2, 0.13],
    ['Procyon', 7.66, 5.22, 0.34],
    ['Betelgeuse', 5.92, 7.41, 0.42],
    ['Altair', 19.85, 8.87, 0.76],
    ['Aldebaran', 4.6, 16.51, 0.86],
    ['Spica', 13.42, -11.16, 0.97],
    ['Antares', 16.49, -26.43, 0.96],
    ['Pollux', 7.76, 28.03, 1.14],
    ['Fomalhaut', 22.96, -29.62, 1.16],
    ['Deneb', 20.69, 45.28, 1.25],
    ['Regulus', 10.14, 11.97, 1.35],
    ['Polaris', 2.53, 89.26, 1.98],
    ['Alnilam', 5.6, -1.2, 1.69],
    ['Alnitak', 5.68, -1.94, 1.77],
    ['Mintaka', 5.53, -0.3, 2.23]
  ];

  // ── Live data state (honest labeling — no fake "live" data) ──
  const live = {
    iss: null,
    issLive: false,
    solar: null,
    solarLive: false,
    solarActivity: 0.25, // 0..1 normalized for shader uniform
    ghEvents: [],
    ghLive: false
  };

  // ── DOM Refs ──────────────────────────────────────────────
  const yearEl = document.getElementById('year');
  const clockEl = document.getElementById('utc-clock');
  const topbar = document.getElementById('topbar');
  const motionBtn = document.getElementById('motion-toggle');
  const telIss = document.getElementById('tel-iss');
  const telVel = document.getElementById('tel-vel');
  const telSolar = document.getElementById('tel-solar');
  const telAzEl = document.getElementById('tel-azel');
  const telBeacon = document.getElementById('tel-beacon');
  const tooltip = document.getElementById('beacon-tooltip');
  const tooltipName = document.getElementById('beacon-tooltip-name');
  const tooltipKind = document.getElementById('beacon-tooltip-kind');
  const consoleState = document.getElementById('console-state');

  if (yearEl) yearEl.textContent = new Date().getUTCFullYear();

  function tickClock() {
    if (!clockEl) return;
    const d = new Date();
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mm = String(d.getUTCMinutes()).padStart(2, '0');
    const ss = String(d.getUTCSeconds()).padStart(2, '0');
    clockEl.textContent = `UTC ${hh}:${mm}:${ss}`;
  }
  tickClock();
  setInterval(tickClock, 1000);

  function syncTopbar() {
    topbar?.classList.toggle('is-scrolled', window.scrollY > 24);
  }
  syncTopbar();
  window.addEventListener('scroll', syncTopbar, { passive: true });

  function syncMotionButton() {
    if (!motionBtn) return;
    motionBtn.setAttribute('aria-pressed', String(motionPaused));
    motionBtn.textContent = motionPaused ? 'Resume orbit' : 'Pause orbit';
  }
  syncMotionButton();

  motionBtn?.addEventListener('click', () => {
    motionPaused = !motionPaused;
    syncMotionButton();
  });

  reducedMotionQuery.addEventListener?.('change', (e) => {
    motionPaused = e.matches;
    syncMotionButton();
  });

  // ── Live API Fetchers (zero API keys, graceful fallback) ──
  function latLngToVec3(latDeg, lngDeg, radius) {
    const phi = THREE.MathUtils.degToRad(90 - latDeg);
    const theta = THREE.MathUtils.degToRad(lngDeg + 180);
    return new THREE.Vector3(
      -radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.cos(phi),
      radius * Math.sin(phi) * Math.sin(theta)
    );
  }

  function classifyFlare(flux) {
    if (!flux || flux <= 0) return { label: 'Quiet', norm: 0.2 };
    if (flux >= 1e-4) return { label: `X${(flux / 1e-4).toFixed(1)}`, norm: 1.0 };
    if (flux >= 1e-5) return { label: `M${(flux / 1e-5).toFixed(1)}`, norm: 0.82 };
    if (flux >= 1e-6) return { label: `C${(flux / 1e-6).toFixed(1)}`, norm: 0.56 };
    if (flux >= 1e-7) return { label: `B${(flux / 1e-7).toFixed(1)}`, norm: 0.34 };
    return { label: `A${(flux / 1e-8).toFixed(1)}`, norm: 0.18 };
  }

  async function fetchISS() {
    try {
      const res = await fetch('https://api.wheretheiss.at/v1/satellites/25544', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const d = await res.json();
      live.iss = {
        lat: d.latitude,
        lng: d.longitude,
        alt: d.altitude,
        vel: d.velocity,
        vis: d.visibility,
        ts: d.timestamp
      };
      live.issLive = true;
      if (telIss) {
        telIss.textContent = `${d.latitude.toFixed(1)}°, ${d.longitude.toFixed(1)}°`;
        telIss.classList.add('is-live');
      }
      if (telVel) {
        telVel.textContent = `${Math.round(d.velocity).toLocaleString()} km/h`;
      }
      updateConsoleState();
    } catch {
      live.issLive = false;
      if (telIss && !live.iss) telIss.textContent = 'Offline (sim)';
      if (telVel && !live.iss) telVel.textContent = '27,580 km/h';
      updateConsoleState();
    }
  }

  async function fetchSolar() {
    try {
      const res = await fetch('https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const arr = await res.json();
      const longBand = arr.filter((r) => r.energy === '0.1-0.8nm' && typeof r.flux === 'number');
      const latest = longBand[longBand.length - 1];
      if (!latest) throw new Error('No X-ray sample');
      const info = classifyFlare(latest.flux);
      live.solar = {
        flux: latest.flux,
        flareClass: info.label,
        timeTag: latest.time_tag
      };
      live.solarActivity = info.norm;
      live.solarLive = true;
      if (telSolar) {
        telSolar.textContent = `${info.label} · ${latest.flux.toExponential(1)}`;
        telSolar.classList.add('is-solar');
      }
      updateConsoleState();
    } catch {
      live.solarLive = false;
      if (telSolar && !live.solar) telSolar.textContent = 'Offline (calm)';
      updateConsoleState();
    }
  }

  async function fetchGitHub() {
    try {
      const res = await fetch('https://api.github.com/users/demon11king/events/public?per_page=6', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const events = await res.json();
      if (Array.isArray(events) && events.length > 0) {
        live.ghEvents = events.slice(0, 5).map((e) => {
          const when = e.created_at ? e.created_at.slice(0, 10) : 'recent';
          return `• [${when}] ${e.type.replace('Event', '')} → ${e.repo?.name || 'repo'}`;
        });
      } else {
        const repoRes = await fetch('https://api.github.com/users/demon11king/repos?sort=pushed&per_page=5', { cache: 'no-store' });
        if (!repoRes.ok) throw new Error(`HTTP ${repoRes.status}`);
        const repos = await repoRes.json();
        live.ghEvents = (Array.isArray(repos) ? repos : []).map((r) => {
          const when = r.pushed_at ? r.pushed_at.slice(0, 10) : 'repo';
          return `• [${when}] ${r.full_name} (${r.language || 'code'})`;
        });
      }
      live.ghLive = true;
      updateConsoleState();
    } catch {
      live.ghLive = false;
      updateConsoleState();
    }
  }

  function updateConsoleState() {
    if (!consoleState) return;
    const count = [live.issLive, live.solarLive, live.ghLive].filter(Boolean).length;
    consoleState.textContent = count > 0 ? `live (${count}/3 feeds)` : 'local mode';
  }

  fetchISS();
  fetchSolar();
  fetchGitHub();
  setInterval(fetchISS, 9000);
  setInterval(fetchSolar, 120000);

  // ── Selected Work Archive Switcher ────────────────────────
  const projectRows = Array.from(document.querySelectorAll('.project-row'));
  const stagePanel = document.getElementById('project-panel');
  const stageTitle = document.getElementById('stage-title');
  const stageStatus = document.getElementById('stage-status');
  const stageDesc = document.getElementById('stage-desc');
  const stageTags = document.getElementById('stage-tags');
  const stageLinks = document.getElementById('stage-links');
  const stageCaption = document.getElementById('stage-caption');

  let activeProjectKey = 'unseal';

  function selectProject(key, shouldScroll = false) {
    const data = PROJECTS[key];
    if (!data) return;
    activeProjectKey = key;

    projectRows.forEach((btn) => {
      const active = btn.dataset.project === key;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (stagePanel) {
      stagePanel.classList.add('is-switching');
      setTimeout(() => {
        if (stageTitle) stageTitle.textContent = data.title;
        if (stageStatus) stageStatus.textContent = data.status;
        if (stageDesc) stageDesc.textContent = data.desc;
        if (stageCaption) stageCaption.textContent = data.caption;

        if (stageTags) {
          stageTags.innerHTML = '';
          data.tags.forEach((t) => {
            const li = document.createElement('li');
            li.textContent = t;
            stageTags.appendChild(li);
          });
        }

        if (stageLinks) {
          stageLinks.innerHTML = '';
          data.links.forEach((lnk) => {
            const a = document.createElement('a');
            a.href = lnk.href;
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
            a.className = lnk.primary ? 'btn btn-gold' : 'btn btn-ghost';
            a.textContent = lnk.label;
            stageLinks.appendChild(a);
          });
        }

        stagePanel.classList.remove('is-switching');
      }, 110);
    }

    if (shouldScroll) {
      document.getElementById('work')?.scrollIntoView({ behavior: motionPaused ? 'auto' : 'smooth' });
    }
  }

  projectRows.forEach((btn) => {
    btn.addEventListener('click', () => selectProject(btn.dataset.project));
    btn.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' && btn.dataset.project !== activeProjectKey) {
        selectProject(btn.dataset.project);
      }
    });
  });

  // ── Procedural Project Canvas Visualizer ──────────────────
  const pCanvas = document.getElementById('project-canvas');
  const pCtx = pCanvas ? pCanvas.getContext('2d') : null;
  let pTime = 0;

  function resizeProjectCanvas() {
    if (!pCanvas) return;
    const rect = pCanvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(rect.width * dpr));
    const h = Math.max(1, Math.round(rect.height * dpr));
    if (pCanvas.width !== w || pCanvas.height !== h) {
      pCanvas.width = w;
      pCanvas.height = h;
    }
  }

  function drawProjectVisual(t) {
    if (!pCtx || !pCanvas) return;
    resizeProjectCanvas();
    const w = pCanvas.width;
    const h = pCanvas.height;
    const ctx = pCtx;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#05080f';
    ctx.fillRect(0, 0, w, h);

    if (activeProjectKey === 'unseal') {
      const horizon = h * 0.52;
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#070b14');
      grad.addColorStop(0.52, '#0d1524');
      grad.addColorStop(1, '#04060b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const mx = w * 0.72;
      const my = h * 0.25;
      const mg = ctx.createRadialGradient(mx, my, 2, mx, my, h * 0.3);
      mg.addColorStop(0, 'rgba(232,196,104,0.36)');
      mg.addColorStop(1, 'rgba(232,196,104,0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(mx, my, h * 0.3, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 12; i++) {
        const y = horizon + (i / 12) * (h - horizon);
        const alpha = 0.08 + (1 - i / 12) * 0.22;
        ctx.strokeStyle = i % 3 === 0 ? `rgba(232,196,104,${alpha})` : `rgba(90,169,230,${alpha * 0.8})`;
        ctx.lineWidth = Math.max(1, h * 0.003);
        ctx.beginPath();
        for (let x = 0; x <= w; x += w / 64) {
          const wy = y + Math.sin(x * 0.014 + t * (1.2 + i * 0.08) + i) * (h * 0.012);
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }

      for (let i = 0; i < 6; i++) {
        const lx = ((i * 0.19 + 0.08 + Math.sin(t * 0.22 + i) * 0.03) % 1) * w;
        const ly = horizon - h * 0.06 - ((i * 0.17 + t * 0.04) % 0.36) * h;
        const r = Math.max(3, h * 0.014);
        ctx.fillStyle = '#e8c468';
        ctx.shadowColor = '#e8c468';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(lx, ly, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
    } else if (activeProjectKey === 'frostspire') {
      const cx = w * 0.5;
      const cy = h * 0.48;
      const scale = Math.min(w, h) * 0.22;
      const ay = t * 0.6;
      const ax = 0.52 + Math.sin(t * 0.35) * 0.18;

      const verts = [];
      for (let x = -1; x <= 1; x += 2) {
        for (let y = -1; y <= 1; y += 2) {
          for (let z = -1; z <= 1; z += 2) verts.push([x, y, z]);
        }
      }
      const edges = [
        [0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3],
        [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]
      ];
      const project = (v) => {
        const cy1 = Math.cos(ay), sy1 = Math.sin(ay);
        const cx1 = Math.cos(ax), sx1 = Math.sin(ax);
        const x1 = v[0] * cy1 - v[2] * sy1;
        const z1 = v[0] * sy1 + v[2] * cy1;
        const y2 = v[1] * cx1 - z1 * sx1;
        const z2 = v[1] * sx1 + z1 * cx1;
        const d = 4.2 / (4.2 + z2);
        return [cx + x1 * scale * d, cy + y2 * scale * d];
      };
      const pVerts = verts.map(project);
      edges.forEach(([i, j]) => {
        ctx.strokeStyle = 'rgba(90,169,230,0.9)';
        ctx.lineWidth = Math.max(1.5, h * 0.006);
        ctx.beginPath();
        ctx.moveTo(pVerts[i][0], pVerts[i][1]);
        ctx.lineTo(pVerts[j][0], pVerts[j][1]);
        ctx.stroke();
      });
      pVerts.forEach((p) => {
        ctx.fillStyle = '#e8c468';
        ctx.beginPath();
        ctx.arc(p[0], p[1], Math.max(2.5, h * 0.01), 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (activeProjectKey === 'dinchariya') {
      const cx = w * 0.5;
      const cy = h * 0.5;
      const baseR = Math.min(w, h) * 0.16;
      for (let r = 0; r < 4; r++) {
        const radius = baseR + r * (Math.min(w, h) * 0.068);
        ctx.strokeStyle = 'rgba(232,236,242,0.1)';
        ctx.lineWidth = Math.max(1, h * 0.004);
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();

        const start = -Math.PI / 2 + t * (0.28 - r * 0.05) + r * 0.9;
        const span = Math.PI * (0.65 + (r % 2) * 0.55);
        ctx.strokeStyle = r % 2 === 0 ? '#e8c468' : '#5aa9e6';
        ctx.lineWidth = Math.max(2.5, h * 0.012);
        ctx.beginPath();
        ctx.arc(cx, cy, radius, start, start + span);
        ctx.stroke();
      }
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const r1 = baseR + 4 * (Math.min(w, h) * 0.068) + 8;
        const r2 = r1 + (i % 6 === 0 ? 12 : 5);
        ctx.strokeStyle = i % 6 === 0 ? 'rgba(232,196,104,0.65)' : 'rgba(232,236,242,0.22)';
        ctx.lineWidth = Math.max(1, h * 0.004);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
        ctx.stroke();
      }
    } else {
      const cy = h * 0.5;
      for (let l = 0; l < 3; l++) {
        ctx.strokeStyle = l === 1 ? '#e8c468' : 'rgba(90,169,230,0.45)';
        ctx.lineWidth = Math.max(1.5, h * (l === 1 ? 0.007 : 0.004));
        ctx.beginPath();
        for (let x = 0; x <= w; x += w / 120) {
          const norm = x / w;
          const env = Math.sin(norm * Math.PI);
          const wave =
            Math.sin(norm * 26 - t * (3.2 + l * 0.4) + l) *
            Math.cos(norm * 6 + t * 0.8) *
            env *
            h *
            (0.22 - l * 0.04);
          if (x === 0) ctx.moveTo(x, cy + wave);
          else ctx.lineTo(x, cy + wave);
        }
        ctx.stroke();
      }
      for (let n = 0; n < 5; n++) {
        const nx = w * (0.14 + n * 0.18);
        const ny = cy + Math.sin(t * 2 + n * 1.3) * h * 0.12;
        ctx.fillStyle = n % 2 === 0 ? '#e8c468' : '#5aa9e6';
        ctx.beginPath();
        ctx.arc(nx, ny, Math.max(3, h * 0.015), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ── THREE.JS WEBGL GLOBE + GLSL SHADERS ───────────────────
  const orreryCanvas = document.getElementById('orrery');
  let triggerSolarPulse = () => {};
  let focusISS = () => {};

  if (orreryCanvas) {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: orreryCanvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
    } catch (err) {
      console.warn('WebGL unavailable:', err);
    }

    if (renderer) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      camera.position.set(0, 0.35, 5.4);

      const worldGroup = new THREE.Group();
      scene.add(worldGroup);

      // Compute real subsolar vector from current UTC time
      function getSunDirection() {
        const now = new Date();
        const hours = now.getUTCHours() + now.getUTCMinutes() / 60;
        const subsolarLng = (12 - hours) * 15;
        // Approximate solar declination by day of year
        const start = new Date(Date.UTC(now.getUTCFullYear(), 0, 0));
        const day = (now - start) / 86400000;
        const decl = -23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365);
        return latLngToVec3(decl, subsolarLng, 1).normalize();
      }

      const sunDir = getSunDirection();

      // Custom GLSL Earth Shader (procedural FBM continents + lat/lng grid + real UTC terminator)
      const earthUniforms = {
        uTime: { value: 0 },
        uSolar: { value: live.solarActivity },
        uPulse: { value: 0 },
        uSunDir: { value: sunDir.clone() },
        uOcean: { value: new THREE.Color(0x06101f) },
        uLand: { value: new THREE.Color(0x162940) },
        uGold: { value: new THREE.Color(0xe8c468) },
        uCyan: { value: new THREE.Color(0x5aa9e6) }
      };

      const earthMat = new THREE.ShaderMaterial({
        uniforms: earthUniforms,
        vertexShader: /* glsl */ `
          varying vec3 vNormalWorld;
          varying vec3 vPosLocal;
          varying vec3 vViewDir;

          void main() {
            vPosLocal = position;
            vec4 worldPos = modelMatrix * vec4(position, 1.0);
            vNormalWorld = normalize(mat3(modelMatrix) * normal);
            vViewDir = normalize(cameraPosition - worldPos.xyz);
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uSolar;
          uniform float uPulse;
          uniform vec3 uSunDir;
          uniform vec3 uOcean;
          uniform vec3 uLand;
          uniform vec3 uGold;
          uniform vec3 uCyan;

          varying vec3 vNormalWorld;
          varying vec3 vPosLocal;
          varying vec3 vViewDir;

          float hash3(vec3 p) {
            p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
            p *= 17.0;
            return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
          }

          float noise3(vec3 x) {
            vec3 i = floor(x);
            vec3 f = fract(x);
            f = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
                  mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
              mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
                  mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
              f.z
            );
          }

          float fbm(vec3 p) {
            float v = 0.0;
            float a = 0.5;
            for (int i = 0; i < 4; i++) {
              v += a * noise3(p);
              p = p * 2.05 + vec3(1.7, 9.2, 4.1);
              a *= 0.5;
            }
            return v;
          }

          void main() {
            vec3 n = normalize(vPosLocal);
            float elev = fbm(n * 3.1);
            float landMask = smoothstep(0.49, 0.54, elev);
            float coast = smoothstep(0.47, 0.505, elev) * (1.0 - smoothstep(0.505, 0.54, elev));

            // Latitude / longitude instrument graticule
            float lat = asin(clamp(n.y, -1.0, 1.0));
            float lng = atan(n.z, n.x);
            float latLine = smoothstep(0.985, 1.0, cos(lat * 12.0));
            float lngLine = smoothstep(0.992, 1.0, cos(lng * 12.0));
            float grid = max(latLine, lngLine) * 0.22;

            // Real UTC sun lighting
            float ndl = dot(normalize(vNormalWorld), normalize(uSunDir));
            float dayFactor = smoothstep(-0.18, 0.35, ndl);
            float terminator = exp(-pow(ndl * 4.5, 2.0));

            vec3 base = mix(uOcean, uLand, landMask);
            base += uCyan * coast * (0.28 + 0.35 * dayFactor);
            base += uCyan * grid * (0.35 + 0.5 * dayFactor);

            // Night-side city-like ember clusters driven by land FBM
            float night = 1.0 - dayFactor;
            float lights = smoothstep(0.62, 0.78, fbm(n * 14.0)) * landMask * night;
            base += uGold * lights * (0.75 + 0.25 * sin(uTime * 1.4 + elev * 18.0));

            // Terminator glow + solar pulse wave
            float pulseBand = exp(-pow((n.y - sin(uTime * 1.6)) * 6.0, 2.0)) * uPulse;
            base += mix(uCyan, uGold, uSolar) * (terminator * 0.24 + pulseBand * 0.9);

            // Crisp Fresnel rim
            float fresnel = pow(1.0 - max(dot(normalize(vNormalWorld), normalize(vViewDir)), 0.0), 3.0);
            base += mix(uCyan, uGold, uSolar * 0.65) * fresnel * (0.55 + uSolar * 0.45 + uPulse * 0.5);

            // Subtle shade on dark side so silhouette stays readable
            vec3 color = base * (0.32 + 0.88 * dayFactor) + base * fresnel * 0.4;

            gl_FragColor = vec4(color, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `
      });

      const earthMesh = new THREE.Mesh(new THREE.SphereGeometry(1.05, 72, 72), earthMat);
      worldGroup.add(earthMesh);

      // Outer Fresnel Atmosphere Halo Shader (reacts to live NOAA solar flux)
      const atmoUniforms = {
        uSolar: { value: live.solarActivity },
        uPulse: { value: 0 },
        uCyan: { value: new THREE.Color(0x5aa9e6) },
        uGold: { value: new THREE.Color(0xe8c468) }
      };

      const atmoMat = new THREE.ShaderMaterial({
        uniforms: atmoUniforms,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vNormal = normalize(mat3(modelMatrix) * normal);
            vViewDir = normalize(cameraPosition - wp.xyz);
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uSolar;
          uniform float uPulse;
          uniform vec3 uCyan;
          uniform vec3 uGold;
          varying vec3 vNormal;
          varying vec3 vViewDir;
          void main() {
            float intensity = pow(max(0.0, 0.64 - dot(vNormal, -vViewDir)), 3.2);
            vec3 col = mix(uCyan, uGold, uSolar * 0.72 + uPulse * 0.5);
            gl_FragColor = vec4(col, intensity * (0.62 + uSolar * 0.38 + uPulse * 0.6));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `
      });

      const atmoMesh = new THREE.Mesh(new THREE.SphereGeometry(1.24, 48, 48), atmoMat);
      worldGroup.add(atmoMesh);

      // Deep-field GPU starfield + Real Bright Star Catalog
      const starPositions = [];
      const starSizes = [];
      const starPhases = [];

      // Add real catalog stars at celestial radius 16
      BRIGHT_STARS.forEach(([, raH, decD, mag]) => {
        const raRad = (raH / 24) * Math.PI * 2;
        const decRad = THREE.MathUtils.degToRad(decD);
        const r = 15;
        starPositions.push(
          r * Math.cos(decRad) * Math.cos(raRad),
          r * Math.sin(decRad),
          r * Math.cos(decRad) * Math.sin(raRad)
        );
        starSizes.push(Math.max(2.2, 5.2 - mag * 1.1));
        starPhases.push(raRad + decRad);
      });

      // Add 750 subtle deep-space background stars
      for (let i = 0; i < 750; i++) {
        const u = Math.random();
        const v = Math.random();
        const theta = 2 * Math.PI * u;
        const phi = Math.acos(2 * v - 1);
        const r = 10 + Math.random() * 14;
        starPositions.push(
          r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi),
          r * Math.sin(phi) * Math.sin(theta)
        );
        starSizes.push(0.7 + Math.random() * 1.6);
        starPhases.push(Math.random() * Math.PI * 2);
      }

      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
      starGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(starSizes, 1));
      starGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(starPhases, 1));

      const starUniforms = {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      };

      const starMat = new THREE.ShaderMaterial({
        uniforms: starUniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute float aSize;
          attribute float aPhase;
          uniform float uTime;
          uniform float uPixelRatio;
          varying float vAlpha;
          void main() {
            vAlpha = 0.45 + 0.45 * sin(uTime * 1.1 + aPhase);
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = aSize * uPixelRatio * (18.0 / -mvPosition.z);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */ `
          varying float vAlpha;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            if (d > 0.5) discard;
            float glow = smoothstep(0.5, 0.05, d);
            gl_FragColor = vec4(0.91, 0.93, 0.96, glow * vAlpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `
      });

      const stars = new THREE.Points(starGeo, starMat);
      scene.add(stars);

      // Orbit rings & interactive project beacons
      const interactables = [];
      const beaconData = [];

      Object.entries(PROJECTS).forEach(([key, proj]) => {
        const { radius, incl, speed, phase } = proj.orbit;
        const ringGeo = new THREE.TorusGeometry(radius, 0.004, 8, 96);
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xe8c468,
          transparent: true,
          opacity: 0.16
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2 + incl;
        worldGroup.add(ring);

        const beaconGroup = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.055, 16, 16),
          new THREE.MeshBasicMaterial({ color: 0xe8c468 })
        );
        core.userData = { type: 'project', key, label: proj.title, kind: proj.kind };
        const halo = new THREE.Mesh(
          new THREE.RingGeometry(0.085, 0.108, 24),
          new THREE.MeshBasicMaterial({
            color: 0xe8c468,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.55
          })
        );
        beaconGroup.add(core);
        beaconGroup.add(halo);
        worldGroup.add(beaconGroup);

        interactables.push(core);
        beaconData.push({ key, radius, incl, speed, phase, group: beaconGroup, halo, core });
      });

      // Live ISS Beacon (emerald-cyan) + ground-track orbital ring
      const issOrbitRadius = 1.27;
      const issRing = new THREE.Mesh(
        new THREE.TorusGeometry(issOrbitRadius, 0.0055, 8, 96),
        new THREE.MeshBasicMaterial({ color: 0x8ee5a1, transparent: true, opacity: 0.24 })
      );
      issRing.rotation.x = Math.PI / 2 + THREE.MathUtils.degToRad(51.6);
      worldGroup.add(issRing);

      const issGroup = new THREE.Group();
      const issCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.068, 0),
        new THREE.MeshBasicMaterial({ color: 0x8ee5a1 })
      );
      issCore.userData = { type: 'iss', label: 'ISS (Zarya)', kind: 'Live spacecraft' };
      const issHalo = new THREE.Mesh(
        new THREE.RingGeometry(0.1, 0.125, 28),
        new THREE.MeshBasicMaterial({
          color: 0x8ee5a1,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72
        })
      );
      issGroup.add(issCore);
      issGroup.add(issHalo);
      worldGroup.add(issGroup);
      interactables.push(issCore);

      // State for smooth drag rotation + inertia + focus
      let rotY = 0.45;
      let rotX = 0.28;
      let velY = 0;
      let velX = 0;
      let targetRotY = null;
      let targetRotX = null;
      let pulse = 0;
      let dragging = false;
      let dragMoved = false;
      let lastX = 0;
      let lastY = 0;
      let simTime = 0;

      const raycaster = new THREE.Raycaster();
      const pointerNDC = new THREE.Vector2(-9, -9);
      let pointerPx = { x: -999, y: -999 };
      let hoveredObj = null;

      function resizeOrrery() {
        const w = orreryCanvas.clientWidth || window.innerWidth;
        const h = orreryCanvas.clientHeight || window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        // Shift globe gently to the right on desktop so hero headline stays unobstructed
        const isWide = w >= 900;
        if (isWide) {
          camera.setViewOffset(w, h, -w * 0.16, 0, w, h);
        } else {
          camera.setViewOffset(w, h, 0, h * 0.17, w, h);
        }
        camera.updateProjectionMatrix();
        starUniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
      }
      resizeOrrery();
      window.addEventListener('resize', resizeOrrery);

      triggerSolarPulse = () => {
        pulse = 1.0;
        velY += 0.032;
      };

      focusISS = () => {
        const p = issGroup.position.clone().normalize();
        targetRotY = Math.atan2(-p.x, p.z);
        targetRotX = Math.asin(THREE.MathUtils.clamp(p.y, -0.95, 0.95));
        pulse = Math.max(pulse, 0.5);
      };

      document.getElementById('warp-btn')?.addEventListener('click', triggerSolarPulse);
      document.getElementById('iss-btn')?.addEventListener('click', focusISS);

      orreryCanvas.addEventListener('pointerdown', (e) => {
        dragging = true;
        dragMoved = false;
        targetRotY = null;
        targetRotX = null;
        lastX = e.clientX;
        lastY = e.clientY;
        orreryCanvas.classList.add('is-dragging');
        orreryCanvas.setPointerCapture?.(e.pointerId);
      });

      orreryCanvas.addEventListener('pointermove', (e) => {
        const rect = orreryCanvas.getBoundingClientRect();
        pointerPx.x = e.clientX - rect.left;
        pointerPx.y = e.clientY - rect.top;
        pointerNDC.x = (pointerPx.x / rect.width) * 2 - 1;
        pointerNDC.y = -(pointerPx.y / rect.height) * 2 + 1;

        if (dragging) {
          const dx = e.clientX - lastX;
          const dy = e.clientY - lastY;
          if (Math.hypot(dx, dy) > 3) dragMoved = true;
          rotY += dx * 0.0065;
          rotX = Math.max(-1.15, Math.min(1.15, rotX + dy * 0.0055));
          velY = dx * 0.0007;
          velX = dy * 0.0004;
          lastX = e.clientX;
          lastY = e.clientY;
        }
      });

      function endDrag(e) {
        if (!dragging) return;
        dragging = false;
        orreryCanvas.classList.remove('is-dragging');
        if (!dragMoved && hoveredObj) {
          const meta = hoveredObj.userData;
          if (meta.type === 'project') selectProject(meta.key, true);
          if (meta.type === 'iss') focusISS();
        }
        try {
          orreryCanvas.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }
      orreryCanvas.addEventListener('pointerup', endDrag);
      orreryCanvas.addEventListener('pointercancel', endDrag);
      orreryCanvas.addEventListener('pointerleave', () => {
        pointerNDC.set(-9, -9);
      });

      const issSimTarget = new THREE.Vector3();
      let lastTime = performance.now();

      function animate(now) {
        requestAnimationFrame(animate);
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        if (!motionPaused) {
          simTime += dt;
          if (!dragging) {
            if (targetRotY !== null && targetRotX !== null) {
              rotY += (targetRotY - rotY) * 0.08;
              rotX += (targetRotX - rotX) * 0.08;
              if (Math.abs(targetRotY - rotY) < 0.005 && Math.abs(targetRotX - rotX) < 0.005) {
                targetRotY = null;
                targetRotX = null;
              }
            } else {
              rotY += velY + 0.0014;
              rotX = Math.max(-1.15, Math.min(1.15, rotX + velX));
              velY *= 0.94;
              velX *= 0.94;
            }
          }
          stars.rotation.y += dt * 0.012;
        }

        pulse *= 0.93;
        earthUniforms.uTime.value = simTime;
        earthUniforms.uSolar.value += (live.solarActivity - earthUniforms.uSolar.value) * 0.05;
        earthUniforms.uPulse.value = pulse;
        atmoUniforms.uSolar.value = earthUniforms.uSolar.value;
        atmoUniforms.uPulse.value = pulse;
        starUniforms.uTime.value = simTime;

        worldGroup.rotation.y = rotY;
        worldGroup.rotation.x = rotX;

        // Orbit project beacons
        beaconData.forEach((b) => {
          const ang = b.phase + simTime * b.speed;
          const x = Math.cos(ang) * b.radius;
          const z0 = Math.sin(ang) * b.radius;
          const y = -z0 * Math.sin(b.incl);
          const z = z0 * Math.cos(b.incl);
          b.group.position.set(x, y, z);
          b.halo.lookAt(camera.position);
        });

        // Position ISS beacon from real lat/lng (or smooth fallback orbit)
        if (live.iss) {
          issSimTarget.copy(latLngToVec3(live.iss.lat, live.iss.lng, issOrbitRadius));
        } else {
          const a = simTime * 0.35;
          issSimTarget.set(
            Math.cos(a) * issOrbitRadius,
            Math.sin(a) * issOrbitRadius * Math.sin(0.9),
            Math.sin(a) * issOrbitRadius * Math.cos(0.9)
          );
        }
        issGroup.position.lerp(issSimTarget, 0.06);
        issCore.rotation.y += dt * 1.4;
        issHalo.lookAt(camera.position);
        const pulseScale = 1 + 0.18 * Math.sin(simTime * 3.2);
        issHalo.scale.set(pulseScale, pulseScale, 1);

        // Raycast hover detection
        raycaster.setFromCamera(pointerNDC, camera);
        const hits = raycaster.intersectObjects(interactables, false);
        hoveredObj = hits.length > 0 ? hits[0].object : null;
        orreryCanvas.classList.toggle('is-hovering', Boolean(hoveredObj) && !dragging);

        if (tooltip && hoveredObj) {
          const meta = hoveredObj.userData;
          tooltip.hidden = false;
          tooltip.style.left = `${pointerPx.x}px`;
          tooltip.style.top = `${pointerPx.y}px`;
          tooltipName.textContent = meta.label;
          tooltipKind.textContent = meta.type === 'iss'
            ? (live.issLive ? `${live.iss.lat.toFixed(1)}°, ${live.iss.lng.toFixed(1)}° · ${live.iss.vis}` : 'Click to focus ISS')
            : `${meta.kind} · Click to inspect`;
        } else if (tooltip) {
          tooltip.hidden = true;
        }

        // Update telemetry HUD
        if (telAzEl) {
          const az = (((rotY * 180) / Math.PI) % 360 + 360) % 360;
          const el = (rotX * 180) / Math.PI;
          telAzEl.textContent = `${az.toFixed(1).padStart(5, '0')}° / ${el >= 0 ? '+' : ''}${el.toFixed(1)}°`;
        }
        if (telBeacon) {
          telBeacon.textContent = hoveredObj ? hoveredObj.userData.label : 'Free orbit';
        }

        renderer.render(scene, camera);

        if (!motionPaused) pTime += dt;
        drawProjectVisual(pTime);
      }

      requestAnimationFrame(animate);
    }
  }

  // ── Interactive Command Console (wired to real APIs) ──────
  const logEl = document.getElementById('console-log');
  const formEl = document.getElementById('console-form');
  const inputEl = document.getElementById('console-input');

  function appendLog(text, cls = 'is-out') {
    if (!logEl) return;
    const div = document.createElement('div');
    div.className = `log-line ${cls}`;
    div.textContent = text;
    logEl.appendChild(div);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function runCommand(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return;
    appendLog(`guest@demon11king:~$ ${trimmed}`, 'is-cmd');

    const [cmd, ...rest] = trimmed.toLowerCase().split(/\s+/);
    const arg = rest.join(' ');

    switch (cmd) {
      case 'help':
        appendLog('commands: iss, solar, github, projects, whoami, unseal, warp, date, contact, echo, clear');
        break;
      case 'iss':
        if (live.iss) {
          appendLog(
            `ISS (${live.issLive ? 'LIVE' : 'cached'})\n` +
            `  lat: ${live.iss.lat.toFixed(3)}°   lng: ${live.iss.lng.toFixed(3)}°\n` +
            `  alt: ${live.iss.alt.toFixed(1)} km   vel: ${Math.round(live.iss.vel).toLocaleString()} km/h\n` +
            `  visibility: ${live.iss.vis}`
          );
          focusISS();
        } else {
          appendLog('ISS feed unavailable right now (wheretheiss.at unreachable). Showing simulated orbit.', 'is-muted');
        }
        break;
      case 'solar':
        if (live.solar) {
          appendLog(
            `NOAA GOES X-ray (${live.solarLive ? 'LIVE' : 'cached'})\n` +
            `  class: ${live.solar.flareClass}\n` +
            `  flux:  ${live.solar.flux.toExponential(2)} W/m²\n` +
            `  time:  ${live.solar.timeTag}`
          );
        } else {
          appendLog('NOAA SWPC solar feed unavailable right now. Atmosphere shader running calm baseline.', 'is-muted');
        }
        break;
      case 'github':
        if (live.ghEvents.length > 0) {
          appendLog(`Live GitHub feed (demon11king):\n${live.ghEvents.join('\n')}`);
        } else {
          appendLog('No public GitHub activity loaded (rate limit or offline). Visit github.com/demon11king.', 'is-muted');
        }
        break;
      case 'whoami':
        appendLog('Abhay Singh Negi (@demon11king) — BCA student building web apps, Discord bots, and Minecraft networks from scratch.');
        break;
      case 'projects':
        appendLog('• UNSEAL — time-capsule web app (remix-unseal.embarko.app)\n• Frostspire Network — Java/Bedrock Minecraft portal\n• Dinchariya — daily habit & routine tracker\n• Yamazakibot — Discord clan automation bot');
        break;
      case 'unseal':
        selectProject('unseal', true);
        appendLog('Locked reticle onto UNSEAL.');
        break;
      case 'warp':
        triggerSolarPulse();
        appendLog('Solar pulse injected into WebGL atmosphere shader.');
        window.scrollTo({ top: 0, behavior: motionPaused ? 'auto' : 'smooth' });
        break;
      case 'date':
        appendLog(new Date().toUTCString());
        break;
      case 'contact':
        appendLog('email: 101522183+demon11king@users.noreply.github.com\ngithub: https://github.com/demon11king');
        break;
      case 'echo':
        appendLog(arg || '');
        break;
      case 'clear':
        if (logEl) logEl.innerHTML = '';
        break;
      default:
        appendLog(`unknown command "${cmd}". Type help to list commands.`, 'is-muted');
    }
  }

  appendLog('Signal deck ready. Try: iss, solar, github, projects, warp.', 'is-muted');

  formEl?.addEventListener('submit', (e) => {
    e.preventDefault();
    runCommand(inputEl.value);
    inputEl.value = '';
  });

  document.querySelectorAll('.cmd-chip').forEach((chip) => {
    chip.addEventListener('click', () => runCommand(chip.dataset.cmd));
  });

  // ── One-click copy email ──────────────────────────────────
  const copyBtn = document.getElementById('copy-email');
  const EMAIL = '101522183+demon11king@users.noreply.github.com';
  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(EMAIL);
      copyBtn.textContent = 'Copied';
      setTimeout(() => {
        copyBtn.textContent = 'Copy address';
      }, 1800);
    } catch {
      copyBtn.textContent = EMAIL;
    }
  });
})();
