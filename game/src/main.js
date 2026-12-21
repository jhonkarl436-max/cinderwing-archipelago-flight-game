/**
 * Flight Game - Main Controller
 * Wires FG.DATA, FG.World, FG.Flight, FG.Render to the DOM and manages game loop, UI, audio, and screenshot modes.
 */
(function() {
  'use strict';

  window.FG = window.FG || {};

  // DOM element references
  const cv = document.getElementById('cv');
  const hudSortie = document.getElementById('hudSortie');
  const hudAlt = document.getElementById('hudAlt');
  const hudSpd = document.getElementById('hudSpd');
  const hudHdg = document.getElementById('hudHdg');
  const hudFuel = document.getElementById('hudFuel');
  const hudScore = document.getElementById('hudScore');
  const hudClock = document.getElementById('hudClock');

  const missionTitle = document.getElementById('missionTitle');
  const missionBody = document.getElementById('missionBody');
  const missionFill = document.getElementById('missionFill');
  const missionObj = document.getElementById('missionObj');

  const dmgEngineFill = document.getElementById('dmgEngineFill');
  const dmgWingFill = document.getElementById('dmgWingFill');
  const dmgTailFill = document.getElementById('dmgTailFill');
  const dmgGearFill = document.getElementById('dmgGearFill');
  const dmgHullFill = document.getElementById('dmgHullFill');

  const gaugeAlt = document.getElementById('gaugeAlt');
  const gaugeSpd = document.getElementById('gaugeSpd');
  const gaugeHdg = document.getElementById('gaugeHdg');
  const gaugeVsi = document.getElementById('gaugeVsi');
  const gaugeFuel = document.getElementById('gaugeFuel');
  const gaugeThr = document.getElementById('gaugeThr');

  const compass = document.getElementById('compass');
  const centerMsg = document.getElementById('centerMsg');
  const overlay = document.getElementById('overlay');
  const missionCard = document.getElementById('missionCard');

  // Needle spans helper
  function getNeedle(el) {
    if (!el) return null;
    let n = el.querySelector('.needle');
    if (!n) {
      n = document.createElement('span');
      n.className = 'needle';
      el.appendChild(n);
    }
    return n;
  }
  const needleAlt = getNeedle(gaugeAlt);
  const needleSpd = getNeedle(gaugeSpd);
  const needleHdg = getNeedle(gaugeHdg);
  const needleVsi = getNeedle(gaugeVsi);
  const needleFuel = getNeedle(gaugeFuel);
  const needleThr = getNeedle(gaugeThr);

  // Profile management in localStorage
  const PROFILE_KEY = 'fg_profile_v1';
  function loadProfile() {
    try {
      const data = localStorage.getItem(PROFILE_KEY);
      if (data) return JSON.parse(data);
    } catch (e) {}
    return {
      credits: 2500,
      unlockedSortie: 0,
      ownedAircraft: [0],
      selectedAircraft: 0,
      ownedRefits: [],
      bestGrades: {}
    };
  }
  function saveProfile(p) {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(p));
    } catch (e) {}
  }
  let profile = loadProfile();

  // Audio system (Procedural WebAudio)
  let audioCtx = null;
  let audioMuted = false;
  let engineOsc = null;
  let engineGain = null;
  let windNode = null;
  let windGain = null;

  function initAudio() {
    if (audioCtx) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      audioCtx = new AudioContext();

      // Engine Hum
      engineOsc = audioCtx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.setValueAtTime(60, audioCtx.currentTime);
      engineGain = audioCtx.createGain();
      engineGain.gain.setValueAtTime(0.0, audioCtx.currentTime);
      engineOsc.connect(engineGain);
      engineGain.connect(audioCtx.destination);
      engineOsc.start();

      // Wind Noise (white noise)
      const bufferSize = audioCtx.sampleRate * 2;
      const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }
      windNode = audioCtx.createBufferSource();
      windNode.buffer = noiseBuffer;
      windNode.loop = true;
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(400, audioCtx.currentTime);
      filter.Q.setValueAtTime(1.0, audioCtx.currentTime);
      windGain = audioCtx.createGain();
      windGain.gain.setValueAtTime(0.0, audioCtx.currentTime);
      windNode.connect(filter);
      filter.connect(windGain);
      windGain.connect(audioCtx.destination);
      windNode.start();
    } catch (e) {
      console.warn('WebAudio init error', e);
    }
  }

  function playChime(freq = 880, type = 'sine', duration = 0.3) {
    if (audioMuted || !audioCtx) return;
    try {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (e) {}
  }

  function playBeep(freq = 440) {
    playChime(freq, 'square', 0.15);
  }

  function updateAudioState(throttle, speed, stalled, lowFuel) {
    if (!audioCtx || audioMuted) {
      if (engineGain) engineGain.gain.setValueAtTime(0, audioCtx.currentTime);
      if (windGain) windGain.gain.setValueAtTime(0, audioCtx.currentTime);
      return;
    }
    try {
      if (engineOsc && engineGain) {
        const freq = 40 + throttle * 160;
        engineOsc.frequency.setTargetAtTime(freq, audioCtx.currentTime, 0.1);
        engineGain.gain.setTargetAtTime(0.15 * throttle, audioCtx.currentTime, 0.1);
      }
      if (windGain) {
        const windVol = Math.min(0.3, (speed / 300) * 0.25);
        windGain.gain.setTargetAtTime(windVol, audioCtx.currentTime, 0.1);
      }
    } catch (e) {}
  }

  // Game state
  let gameState = 'board'; // 'board', 'flying', 'paused', 'debrief'
  let currentSortie = null;
  let sortieSeed = 12345;
  let flightTime = 0;
  let score = 0;
  let objectivesState = [];
  let cameraMode = 'chase'; // 'chase' or 'cockpit'
  let controls = {
    pitch: 0, bank: 0, throttle: 0.5, boost: false, airbrake: false,
    gear: true, flaps: 0, cargo: false, winch: false, action: false
  };
  let mouseSteer = { x: 0, y: 0, active: false };

  // Data helpers from FG.DATA if available
  const aircraftList = (window.FG.DATA && window.FG.DATA.aircraft) || [
    { id: 0, name: 'SkyScout Trainer', price: 0, topSpeed: 185, climb: 6.2, hull: 100 }
  ];

  const refitsList = (window.FG.DATA && window.FG.DATA.refits) || [
    { id: 0, name: 'High-Flow Carburetor', price: 800, effect: '+10% Fuel Efficiency' }
  ];

  const sortiesList = (window.FG.DATA && window.FG.DATA.sorties) || [];

  // Render Hangar / Mission Board Overlay
  function renderHangarBoard() {
    const rankTitle = profile.unlockedSortie >= 30 ? 'Ace Pilot' : profile.unlockedSortie >= 18 ? 'Veteran' : profile.unlockedSortie >= 6 ? 'Aviator' : 'Cadet';
    
    const chapterMap = new Map();
    const chapters = [];
    sortiesList.forEach(sortie => {
      const ch = sortie.chapter || 1;
      if (!chapterMap.has(ch)) {
        chapterMap.set(ch, {
          chapter: ch,
          chapterName: sortie.chapterName || ('Chapter ' + ch),
          sorties: []
        });
        chapters.push(ch);
      }
      chapterMap.get(ch).sorties.push(sortie);
    });
    chapters.sort((a, b) => a - b);

    let html = `
      <div class="hangar-container" style="padding:20px; color:#fff; font-family:sans-serif; max-width:900px; margin:0 auto; background:rgba(10,15,25,0.85); border-radius:8px; border:1px solid rgba(255,255,255,0.2); max-height:90vh; overflow-y:auto;">
        <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid rgba(255,255,255,0.2); padding-bottom:10px; margin-bottom:15px;">
          <h1 style="margin:0; font-size:24px; color:#4af;">FLIGHT GAME - HANGAR & MISSION BOARD</h1>
          <div style="font-size:16px;">
            Rank: <strong style="color:#fd4;">${rankTitle}</strong> | 
            Credits: <strong style="color:#4f4;">${profile.credits} cr</strong>
          </div>
        </div>

        <!-- Compact Summary Strip -->
        <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:12px; font-size:12px;">
          <span style="background:rgba(255,255,255,0.1); padding:3px 8px; border-radius:12px; border:1px solid rgba(255,255,255,0.2);">Sorties: <strong>${sortiesList.length}</strong></span>
          <span style="background:rgba(255,255,255,0.1); padding:3px 8px; border-radius:12px; border:1px solid rgba(255,255,255,0.2);">Chapters: <strong>${chapters.length}</strong></span>
          <span style="background:rgba(255,255,255,0.1); padding:3px 8px; border-radius:12px; border:1px solid rgba(255,255,255,0.2);">Aircraft: <strong>${aircraftList.length}</strong></span>
          <span style="background:rgba(255,255,255,0.1); padding:3px 8px; border-radius:12px; border:1px solid rgba(255,255,255,0.2);">Refits: <strong>${refitsList.length}</strong></span>
          ${(() => {
            const tc = {};
            sortiesList.forEach(s => { if (s.type) tc[s.type] = (tc[s.type] || 0) + 1; });
            return Object.keys(tc).map(t => `<span style="background:rgba(70,130,180,0.3); padding:3px 8px; border-radius:12px; border:1px solid #4af;">${t}: <strong>${tc[t]}</strong></span>`).join('');
          })()}
        </div>

        <!-- Chapter Progress Row -->
        <div style="display:flex; gap:6px; overflow-x:auto; margin-bottom:15px; padding-bottom:4px; font-size:12px;">
          <span style="color:#aaa; align-self:center; font-weight:bold; margin-right:4px;">Chapters:</span>
          ${chapters.map(ch => {
            const chObj = chapterMap.get(ch);
            return `<a href="#ch-${ch}" style="text-decoration:none; color:#fff; background:rgba(255,255,255,0.08); padding:4px 8px; border-radius:4px; border:1px solid rgba(255,255,255,0.2); white-space:nowrap; display:inline-block;">Ch ${ch}: <strong style="color:#4af;">${chObj.sorties.length}</strong></a>`;
          }).join('')}
        </div>

        <div style="display:flex; gap:15px; margin-bottom:20px;">
          <!-- Aircraft Selector -->
          <div style="flex:1; background:rgba(0,0,0,0.4); padding:12px; border-radius:6px; border:1px solid rgba(255,255,255,0.1); max-height:220px; overflow-y:auto;">
            <h3 style="margin-top:0; color:#4af;">Aircraft Fleet</h3>
            <div style="display:flex; flex-direction:column; gap:8px;">
    `;

    aircraftList.forEach((ac, idx) => {
      const owned = profile.ownedAircraft.includes(ac.id || idx);
      const selected = profile.selectedAircraft === (ac.id || idx);
      html += `
        <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.05); padding:6px 10px; border-radius:4px;">
          <div>
            <strong>${ac.name}</strong><br>
            <small style="color:#aaa;">topSpeed: ${ac.topSpeed} km/h | climb: ${ac.climb} m/s | hull: ${ac.hull}</small>
          </div>
          <div>
            ${selected ? '<span style="color:#4f4; font-weight:bold;">SELECTED</span>' :
              owned ? `<button onclick="window.FG.game.selectAircraft(${ac.id || idx})" style="background:#28a; color:#fff; border:none; padding:4px 8px; border-radius:3px; cursor:pointer;">Select</button>` :
              `<button onclick="window.FG.game.buyAircraft(${ac.id || idx}, ${ac.price})" style="background:#da2; color:#000; border:none; padding:4px 8px; border-radius:3px; cursor:pointer;">Buy (${ac.price}cr)</button>`
            }
          </div>
        </div>
      `;
    });

    html += `
            </div>
          </div>

          <!-- Refit Shop -->
          <div style="flex:1; background:rgba(0,0,0,0.4); padding:12px; border-radius:6px; border:1px solid rgba(255,255,255,0.1); max-height:220px; overflow-y:auto;">
            <h3 style="margin-top:0; color:#4af;">Refit Shop</h3>
            <div style="display:flex; flex-direction:column; gap:6px;">
    `;

    refitsList.forEach((rf) => {
      const owned = profile.ownedRefits.includes(rf.id);
      html += `
        <div style="display:flex; justify-content:space-between; align-items:center; background:rgba(255,255,255,0.05); padding:4px 8px; border-radius:4px; font-size:13px;">
          <div>
            <strong>${rf.name}</strong> <small style="color:#aaa;">(${rf.effect})</small>
          </div>
          <div>
            ${owned ? '<span style="color:#4f4;">INSTALLED</span>' :
              `<button onclick="window.FG.game.buyRefit('${rf.id}', ${rf.price})" style="background:#da2; color:#000; border:none; padding:3px 6px; border-radius:3px; cursor:pointer;">Buy (${rf.price}cr)</button>`
            }
          </div>
        </div>
      `;
    });

    html += `
            </div>
          </div>
        </div>

        <!-- Sortie Board (Grouped by Chapters) -->
        <div style="background:rgba(0,0,0,0.4); padding:12px; border-radius:6px; border:1px solid rgba(255,255,255,0.1);">
          <h3 style="margin-top:0; color:#4af;">Sortie Board (Select Mission to Fly)</h3>
    `;

    chapters.forEach(ch => {
      const chObj = chapterMap.get(ch);
      html += `<div id="ch-${ch}" style="margin-bottom:15px;"><strong style="color:#fd4;">Chapter ${chObj.chapter} — ${chObj.chapterName}</strong><div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:8px; margin-top:5px;">`;
      chObj.sorties.forEach((sortie) => {
        const sIdx = sortiesList.indexOf(sortie);
        const locked = sortie.id > profile.unlockedSortie && sortie.id !== undefined;
        const grade = profile.bestGrades[sortie.id] || '-';
        html += `
          <div onclick="${locked ? '' : `window.FG.game.startSortie(${sIdx})`}" style="background:${locked ? 'rgba(50,50,50,0.3)' : 'rgba(40,120,200,0.2)'}; border:1px solid ${locked ? '#444' : '#4af'}; padding:8px; border-radius:4px; cursor:${locked ? 'not-allowed' : 'pointer'}; opacity:${locked ? 0.5 : 1};">
            <div style="display:flex; justify-content:space-between; font-weight:bold;">
              <span>[${sortie.type}] ${sortie.name}</span>
              <span style="color:#ff4;">Grade: ${grade}</span>
            </div>
            <div style="font-size:12px; color:#aaa; margin-top:3px;">
              Weather: ${sortie.weather}<br>
              Reward: ${sortie.reward} cr
            </div>
          </div>
        `;
      });
      html += `</div></div>`;
    });

    html += `
        </div>
      </div>
    `;

    overlay.innerHTML = html;
    overlay.style.display = 'block';
  }

  // Hangar Actions exposed on window.FG.game
  window.FG.game = {
    selectAircraft(id) {
      profile.selectedAircraft = id;
      saveProfile(profile);
      renderHangarBoard();
    },
    buyAircraft(id, price) {
      if (profile.credits >= price) {
        profile.credits -= price;
        profile.ownedAircraft.push(id);
        profile.selectedAircraft = id;
        saveProfile(profile);
        playChime(1046, 'sine', 0.4);
        renderHangarBoard();
      } else {
        playBeep(200);
      }
    },
    buyRefit(id, price) {
      if (profile.credits >= price && !profile.ownedRefits.includes(id)) {
        profile.credits -= price;
        profile.ownedRefits.push(id);
        saveProfile(profile);
        playChime(880, 'sine', 0.3);
        renderHangarBoard();
      } else {
        playBeep(200);
      }
    },
    startSortie(index) {
      currentSortie = sortiesList[index] || sortiesList[0];
      window.FG.currentSortie = currentSortie;
      sortieSeed = 12345 + index * 97;
      gameState = 'flying';
      overlay.style.display = 'none';
      initFlightSession();
    },
    returnToBoard() {
      gameState = 'board';
      renderHangarBoard();
    },
    restartSortie() {
      if (currentSortie) {
        gameState = 'flying';
        overlay.style.display = 'none';
        initFlightSession();
      }
    },
    nextSortie() {
      const idx = sortiesList.indexOf(currentSortie);
      if (idx >= 0 && idx + 1 < sortiesList.length) {
        this.startSortie(idx + 1);
      } else {
        this.returnToBoard();
      }
    }
  };

  // Flight session initialization
  function initFlightSession() {
    flightTime = 0;
    score = 0;
    window.FG.currentSortie = currentSortie;
    if (window.FG.Flight && typeof window.FG.Flight.reset === 'function') {
      window.FG.Flight.reset(currentSortie, sortieSeed, profile.selectedAircraft);
    }
    if (window.FG.World && typeof window.FG.World.makeObjectives === 'function') {
      objectivesState = window.FG.World.makeObjectives(currentSortie, sortieSeed);
    } else {
      objectivesState = [{ text: 'Complete Sortie Objectives', done: false, progress: 0 }];
    }
    window.FG.objectivesState = objectivesState;
    if (window.FG.World && typeof window.FG.World.setupSortie === 'function') {
      window.FG.World.setupSortie(currentSortie, sortieSeed);
    }
    initAudio();
  }

  // Event Listeners for controls
  window.addEventListener('keydown', (e) => {
    initAudio();
    if (e.key === 'w' || e.key === 'ArrowUp') controls.pitch = -1;
    if (e.key === 's' || e.key === 'ArrowDown') controls.pitch = 1;
    if (e.key === 'a' || e.key === 'ArrowLeft') controls.bank = -1;
    if (e.key === 'd' || e.key === 'ArrowRight') controls.bank = 1;
    if (e.key === 'r') controls.throttle = Math.min(1, controls.throttle + 0.1);
    if (e.key === 'f') controls.throttle = Math.max(0, controls.throttle - 0.1);
    if (e.key === 'Shift') controls.boost = true;
    if (e.key === ' ') controls.airbrake = true;
    if (e.key === 'g' || e.key === 'G') controls.gear = !controls.gear;
    if (e.key === 't' || e.key === 'T') controls.flaps = (controls.flaps + 1) % 3;
    if (e.key === 'b' || e.key === 'B') controls.cargo = true;
    if (e.key === 'h' || e.key === 'H') controls.winch = true;
    if (e.key === 'c' || e.key === 'C') cameraMode = cameraMode === 'chase' ? 'cockpit' : 'chase';
    if (e.key === 'p' || e.key === 'P') {
      if (gameState === 'flying') { gameState = 'paused'; overlay.innerHTML = '<div style="text-align:center; color:#fff; font-size:32px;">PAUSED<br><button onclick="window.FG.game.returnToBoard()" style="margin-top:20px; padding:10px 20px; font-size:18px;">Mission Board</button></div>'; overlay.style.display = 'block'; }
      else if (gameState === 'paused') { gameState = 'flying'; overlay.style.display = 'none'; }
    }
    if (e.key === 'Escape') {
      if (gameState === 'flying' || gameState === 'paused') window.FG.game.returnToBoard();
    }
    if (e.key === 'm' || e.key === 'M') {
      audioMuted = !audioMuted;
    }
  });

  window.addEventListener('keyup', (e) => {
    if ((e.key === 'w' || e.key === 's' || e.key === 'ArrowUp' || e.key === 'ArrowDown') && controls.pitch !== 0) controls.pitch = 0;
    if ((e.key === 'a' || e.key === 'd' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') && controls.bank !== 0) controls.bank = 0;
    if (e.key === 'Shift') controls.boost = false;
    if (e.key === ' ') controls.airbrake = false;
    if (e.key === 'b' || e.key === 'B') controls.cargo = false;
    if (e.key === 'h' || e.key === 'H') controls.winch = false;
  });

  window.addEventListener('mousemove', (e) => {
    if (gameState === 'flying') {
      mouseSteer.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouseSteer.y = (e.clientY / window.innerHeight) * 2 - 1;
      mouseSteer.active = true;
    }
  });

  // Resize handling
  function resizeCanvas() {
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = window.innerWidth || 800;
    const height = window.innerHeight || 600;
    cv.width = width * dpr;
    cv.height = height * dpr;
    cv.style.width = width + 'px';
    cv.style.height = height + 'px';
    if (window.FG.Render && typeof window.FG.Render.resize === 'function') {
      window.FG.Render.resize(cv.width, cv.height);
    }
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // Screenshot mode handling via URL query ?shot=ring|runway|board|storm (&seed=)
  const urlParams = new URLSearchParams(window.location.search);
  const shotMode = urlParams.get('shot');
  const shotSeed = parseInt(urlParams.get('seed') || '12345', 10);

  if (shotMode) {
    sortieSeed = shotSeed;
    if (shotMode === 'board') {
      currentSortie = sortiesList[0];
      window.FG.currentSortie = currentSortie;
      gameState = 'board';
      renderHangarBoard();
    } else {
      gameState = 'flying';
      if (shotMode === 'ring') currentSortie = sortiesList[1];
      else if (shotMode === 'runway') currentSortie = sortiesList[3];
      else if (shotMode === 'storm') currentSortie = sortiesList[12];
      else currentSortie = sortiesList[0];

      window.FG.currentSortie = currentSortie;

      if (window.FG.World && typeof window.FG.World.setupSortie === 'function') {
        objectivesState = window.FG.World.setupSortie(currentSortie, sortieSeed);
      } else if (window.FG.World && typeof window.FG.World.makeObjectives === 'function') {
        objectivesState = window.FG.World.makeObjectives(currentSortie, sortieSeed);
      }
      window.FG.objectivesState = objectivesState;

      if (window.FG.Flight && typeof window.FG.Flight.setupShot === 'function') {
        window.FG.Flight.setupShot(shotMode, sortieSeed, currentSortie);
      }
      overlay.style.display = 'none';
    }
  } else {
    renderHangarBoard();
  }

  // Main Game Loop
  let lastTime = performance.now();
  function gameLoop(now) {
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    window.FG.currentSortie = currentSortie;
    window.FG.objectivesState = objectivesState;
    window.FG.getFlightTime = () => flightTime;

    if (gameState === 'flying') {
      flightTime += dt;

      let flightStateData = null;
      if (window.FG.Flight && typeof window.FG.Flight.update === 'function') {
        flightStateData = window.FG.Flight.update(dt, controls, mouseSteer);
      } else {
        flightStateData = {
          altitude: 500, speed: 200, heading: 45, fuel: 85,
          damage: { engine: 100, wing: 100, tail: 100, gear: 100, hull: 100 },
          stalled: false, lowFuel: false, landed: false
        };
      }

      if (window.FG.World && typeof window.FG.World.updateObjectives === 'function') {
        const res = window.FG.World.updateObjectives(dt, flightStateData);
        if (res && res.completed) {
          triggerDebrief(true, res.grade || 'A');
        } else if (flightStateData.crashed || flightStateData.fuelOut) {
          triggerDebrief(false, 'C');
        }
      }

      updateAudioState(controls.throttle, flightStateData.speed, flightStateData.stalled, flightStateData.lowFuel);

      if (hudSortie) hudSortie.textContent = currentSortie ? currentSortie.name : 'Flight';
      if (hudAlt) hudAlt.textContent = Math.round(flightStateData.altitude) + ' m';
      if (hudSpd) hudSpd.textContent = Math.round(flightStateData.speed) + ' km/h';
      if (hudHdg) hudHdg.textContent = String(Math.round(flightStateData.heading)).padStart(3, '0') + '°';
      if (hudFuel) hudFuel.textContent = Math.round(flightStateData.fuel) + ' L';
      if (hudScore) hudScore.textContent = score;
      if (hudClock) {
        const mins = Math.floor(flightTime / 60);
        const secs = Math.floor(flightTime % 60);
        hudClock.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      }

      if (missionTitle && currentSortie) missionTitle.textContent = currentSortie.name;
      if (missionBody && currentSortie) missionBody.textContent = currentSortie.typeName || currentSortie.brief || '';
      if (missionObj && objectivesState.length > 0) {
        missionObj.textContent = objectivesState[0].text || objectivesState[0].label || '';
        if (missionFill && objectivesState[0].progress !== undefined) {
          missionFill.style.width = (objectivesState[0].progress * 100) + '%';
        }
      }

      if (flightStateData.damage) {
        if (dmgEngineFill) dmgEngineFill.style.width = flightStateData.damage.engine + '%';
        if (dmgWingFill) dmgWingFill.style.width = flightStateData.damage.wing + '%';
        if (dmgTailFill) dmgTailFill.style.width = flightStateData.damage.tail + '%';
        if (dmgGearFill) dmgGearFill.style.width = flightStateData.damage.gear + '%';
        if (dmgHullFill) dmgHullFill.style.width = flightStateData.damage.hull + '%';
      }

      if (needleAlt) needleAlt.style.transform = `rotate(${(flightStateData.altitude / 3000) * 360}deg)`;
      if (needleSpd) needleSpd.style.transform = `rotate(${(flightStateData.speed / 400) * 360}deg)`;
      if (needleHdg) needleHdg.style.transform = `rotate(${flightStateData.heading}deg)`;
      if (needleVsi) needleVsi.style.transform = `rotate(0deg)`;
      if (needleFuel) needleFuel.style.transform = `rotate(${(flightStateData.fuel / 100) * 180 - 90}deg)`;
      if (needleThr) needleThr.style.transform = `rotate(${controls.throttle * 180 - 90}deg)`;

      if (centerMsg) {
        if (flightStateData.stalled) centerMsg.textContent = 'STALL WARNING!';
        else if (flightStateData.lowFuel) centerMsg.textContent = 'LOW FUEL!';
        else centerMsg.textContent = '';
      }
    } else {
      updateAudioState(0, 0, false, false);
      if (centerMsg) centerMsg.textContent = '';
    }

    if (window.FG.Render && typeof window.FG.Render.render === 'function') {
      window.FG.Render.render(dt, cameraMode, gameState);
    }

    requestAnimationFrame(gameLoop);
  }

  function triggerDebrief(success, grade) {
    gameState = 'debrief';
    playChime(success ? 1200 : 300, success ? 'sine' : 'sawtooth', 0.6);

    const earned = success && currentSortie ? currentSortie.reward : Math.floor((currentSortie ? currentSortie.reward : 300) * 0.3);
    profile.credits += earned;
    if (success && currentSortie) {
      if (currentSortie.id >= profile.unlockedSortie) {
        profile.unlockedSortie = currentSortie.id + 1;
      }
      profile.bestGrades[currentSortie.id] = grade;
    }
    saveProfile(profile);

    overlay.innerHTML = `
      <div style="text-align:center; color:#fff; font-family:sans-serif; background:rgba(10,15,25,0.9); padding:30px; border-radius:8px; border:1px solid rgba(255,255,255,0.3); max-width:500px; margin:50px auto;">
        <h2 style="color:${success ? '#4f4' : '#f44'}; margin-top:0;">${success ? 'MISSION SUCCESS' : 'SORTIE ENDED'}</h2>
        <p style="font-size:18px;">Grade: <strong style="color:#fd4; font-size:24px;">${grade}</strong></p>
        <p>Credits Earned: <strong style="color:#4f4;">+${earned} cr</strong></p>
        <div style="display:flex; justify-content:center; gap:10px; margin-top:20px;">
          <button onclick="window.FG.game.restartSortie()" style="background:#28a; color:#fff; border:none; padding:10px 15px; border-radius:4px; cursor:pointer;">Fly Again</button>
          <button onclick="window.FG.game.returnToBoard()" style="background:#444; color:#fff; border:none; padding:10px 15px; border-radius:4px; cursor:pointer;">Mission Board</button>
          ${success ? '<button onclick="window.FG.game.nextSortie()" style="background:#da2; color:#000; border:none; padding:10px 15px; border-radius:4px; cursor:pointer; font-weight:bold;">Next Sortie</button>' : ''}
        </div>
      </div>
    `;
    overlay.style.display = 'block';
  }

  requestAnimationFrame(gameLoop);

})();
