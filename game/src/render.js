window.FG = window.FG || {};

FG.Render = (function() {
  let cachedCtx = null;

  function getRand() {
    return (window.FG && FG.rand && typeof FG.rand.random === 'function') ? FG.rand.random() : Math.random();
  }

  function draw(ctx, game, w, h) {
    if (!ctx) return;
    cachedCtx = ctx;
    
    const state = game && game.state ? game.state : {
      x: 0, y: 500, z: 0,
      heading: 0, pitch: 0, roll: 0,
      speedKmh: 180, throttle: 0.8, fuel: 100,
      gearDown: false, damage: 0, onGround: false, stall: false
    };
    const time = game && typeof game.time === 'number' ? game.time : 0;
    const weatherKey = game && game.weather ? game.weather : 'clear';
    const message = game && game.message ? game.message : null;
    const flash = game && typeof game.flash === 'number' ? game.flash : 0;
    const sortie = game && game.sortie ? game.sortie : {};

    let skyTop = '#1a5fb4', skyBottom = '#6198d7', horizonColor = '#9bc5ed';
    let isNight = false, isStorm = false, isDusk = false;

    if (window.FG && FG.DATA && FG.DATA.weathers && FG.DATA.weathers[weatherKey]) {
      const wDef = FG.DATA.weathers[weatherKey];
      if (wDef.skyTop) skyTop = wDef.skyTop;
      if (wDef.skyBottom) skyBottom = wDef.skyBottom;
      if (wDef.horizon) horizonColor = wDef.horizon;
    }

    if (weatherKey === 'night' || (time % 120 > 90)) {
      skyTop = '#050814'; skyBottom = '#121c38'; horizonColor = '#1f2d5a';
      isNight = true;
    } else if (weatherKey === 'dusk' || weatherKey === 'dawn' || (time % 120 > 75)) {
      skyTop = '#2c163a'; skyBottom = '#b84a39'; horizonColor = '#e07a5f';
      isDusk = true;
    } else if (weatherKey === 'storm' || weatherKey === 'rain' || weatherKey === 'ash') {
      skyTop = '#1a202c'; skyBottom = '#2d3748'; horizonColor = '#4a5568';
      isStorm = true;
    }

    const head = state.heading || 0;
    const roll = state.roll || 0;
    const speed = state.speedKmh || 180;
    const horizonY = h * 0.42;

    ctx.save();

    // 1. Sky gradient filling top 42% of canvas, sun/moon disc, distant volcanic island silhouettes
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
    skyGrad.addColorStop(0, skyTop);
    skyGrad.addColorStop(1, horizonColor);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizonY);

    if (isNight) {
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < 40; i++) {
        let sx = (Math.sin(i * 99 + time * 0.01) * 0.5 + 0.5) * w;
        let sy = (Math.cos(i * 33) * 0.5 + 0.5) * (horizonY * 0.8);
        ctx.fillRect(sx, sy, 1.5, 1.5);
      }
      ctx.fillStyle = '#f6f1d3';
      ctx.beginPath();
      ctx.arc(w * 0.8, horizonY * 0.4, 28, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = isDusk ? '#ffb703' : (isStorm ? '#cbd5e1' : '#fff3b0');
      ctx.beginPath();
      ctx.arc(w * 0.75, horizonY * 0.45, isDusk ? 35 : 30, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant volcanic island silhouettes layered by fog and prominent volcano smoke plume
    const mountainCount = 6;
    for (let i = 0; i < mountainCount; i++) {
      let baseWidth = w * 0.4;
      let peakHeight = horizonY * (0.22 + (i % 3) * 0.1);
      let offsetCycle = (w * 1.6);
      let mX = (w * 0.5 + (i - 2.5) * (w * 0.28) - (head * 180)) % offsetCycle;
      if (mX < -baseWidth) mX += offsetCycle;
      if (mX > w + baseWidth) mX -= offsetCycle;

      // Distant foggy mountain silhouette
      ctx.fillStyle = isStorm ? '#475569' : (isNight ? '#1e293b' : '#365349');
      ctx.beginPath();
      ctx.moveTo(mX - baseWidth * 0.6, horizonY);
      ctx.lineTo(mX + (i % 2 === 0 ? 20 : -15), horizonY - peakHeight);
      ctx.lineTo(mX + baseWidth * 0.6, horizonY);
      ctx.closePath();
      ctx.fill();
    }

    for (let i = 0; i < 3; i++) {
      let baseWidth = w * 0.32;
      let peakHeight = horizonY * (0.38 + i * 0.08);
      let offsetCycle = (w * 1.5);
      let mX = (w * 0.5 + (i - 1) * (w * 0.5) - (head * 220)) % offsetCycle;
      if (mX < -baseWidth) mX += offsetCycle;
      if (mX > w + baseWidth) mX -= offsetCycle;

      // Volcanic cone silhouette
      ctx.fillStyle = isStorm ? '#334155' : (isNight ? '#0f172a' : '#1b3b32');
      ctx.beginPath();
      ctx.moveTo(mX - baseWidth * 0.5, horizonY);
      ctx.lineTo(mX, horizonY - peakHeight);
      ctx.lineTo(mX + baseWidth * 0.5, horizonY);
      ctx.closePath();
      ctx.fill();

      // Lava glow at peak / crater
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(mX, horizonY - peakHeight + 4, 14, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Volcano smoke plume more visible
      ctx.save();
      ctx.fillStyle = isStorm ? 'rgba(100, 116, 139, 0.65)' : (isNight ? 'rgba(30, 41, 59, 0.6)' : 'rgba(203, 213, 225, 0.7)');
      let smokeTime = time * 0.8 + i * 2;
      for (let s = 0; s < 4; s++) {
        let syOffset = (smokeTime + s * 1.2) % 4.5;
        let sxOffset = Math.sin(smokeTime * 1.5 + s) * (10 + s * 8);
        let sRadius = 12 + s * 7 + syOffset * 5;
        ctx.beginPath();
        ctx.arc(mX + sxOffset, horizonY - peakHeight - syOffset * 18, sRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Sea/land ground plane below horizon with perspective lines converging to vanishing point at center horizon, moving with speed
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    groundGrad.addColorStop(0, isNight ? '#0b1329' : (isStorm ? '#1a2530' : '#1e40af'));
    groundGrad.addColorStop(1, isNight ? '#030712' : (isStorm ? '#0f172a' : '#172554'));
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Perspective converging lines moving with speed
    ctx.strokeStyle = isNight ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    let vpX = w * 0.5;
    let vpY = horizonY;

    // Radial perspective lines from vanishing point
    for (let i = -8; i <= 8; i++) {
      let bottomX = vpX + i * (w * 0.2);
      ctx.beginPath();
      ctx.moveTo(vpX, vpY);
      ctx.lineTo(bottomX, h);
      ctx.stroke();
    }

    // Horizontal grid perspective bands moving with speed
    let speedOffset = (time * (speed || 180) * 0.8) % 60;
    for (let y = horizonY + speedOffset; y < h; y += 40) {
      let alpha = Math.min(0.35, (y - horizonY) / (h - horizonY) * 0.35);
      ctx.strokeStyle = isNight ? `rgba(255,255,255,${alpha})` : `rgba(255,255,255,${alpha * 1.5})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Island terrain patches and coast shapes on ground plane with darker sea near shore contrast
    ctx.fillStyle = isNight ? '#06101e' : (isStorm ? '#121d26' : '#113066');
    ctx.beginPath();
    ctx.moveTo(w * 0.12, horizonY + (h - horizonY) * 0.45);
    ctx.lineTo(w * 0.35, horizonY + (h - horizonY) * 0.3);
    ctx.lineTo(w * 0.28, horizonY + (h - horizonY) * 0.62);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2d6a4f';
    ctx.beginPath();
    ctx.moveTo(w * 0.15, horizonY + (h - horizonY) * 0.3);
    ctx.lineTo(w * 0.35, horizonY + (h - horizonY) * 0.15);
    ctx.lineTo(w * 0.55, horizonY + (h - horizonY) * 0.4);
    ctx.lineTo(w * 0.25, horizonY + (h - horizonY) * 0.6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#d4a373'; // Beach sand coast
    ctx.beginPath();
    ctx.moveTo(w * 0.1, horizonY + (h - horizonY) * 0.5);
    ctx.lineTo(w * 0.3, horizonY + (h - horizonY) * 0.35);
    ctx.lineTo(w * 0.25, horizonY + (h - horizonY) * 0.65);
    ctx.closePath();
    ctx.fill();

    // 3. The current objective ahead
    const sortieType = sortie.type || 'rings';
    const isLanding = sortieType === 'landing';

    if (isLanding) {
      // Runway trapezoid from bottom-center widening toward horizon with white threshold piano keys, centerline dashes and edge lights
      ctx.save();
      const topWidth = w * 0.08;
      const bottomWidth = w * 0.55;
      const topY = horizonY + (h - horizonY) * 0.15;
      const bottomY = h;

      // Runway asphalt body
      ctx.fillStyle = '#1f2937';
      ctx.beginPath();
      ctx.moveTo(vpX - topWidth * 0.5, topY);
      ctx.lineTo(vpX + topWidth * 0.5, topY);
      ctx.lineTo(vpX + bottomWidth * 0.5, bottomY);
      ctx.lineTo(vpX - bottomWidth * 0.5, bottomY);
      ctx.closePath();
      ctx.fill();

      // White threshold piano keys at top (far end)
      ctx.fillStyle = '#ffffff';
      let keys = 8;
      for (let k = 0; k < keys; k++) {
        let kw = topWidth / keys;
        let kx = vpX - topWidth * 0.5 + k * kw;
        ctx.fillRect(kx + 1, topY, kw - 2, 8);
      }

      // Centerline dashes
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.setLineDash([20, 20]);
      ctx.beginPath();
      ctx.moveTo(vpX, topY + 15);
      ctx.lineTo(vpX, bottomY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Edge lights (brighter with glowing halo and high-intensity core)
      let edgeSteps = 10;
      for (let i = 0; i <= edgeSteps; i++) {
        let t = i / edgeSteps;
        let curY = topY + t * (bottomY - topY);
        let curW = topWidth + t * (bottomWidth - topWidth);

        // Glow halo
        ctx.fillStyle = 'rgba(251, 191, 36, 0.6)';
        ctx.fillRect(vpX - curW * 0.5 - 8, curY - 5, 10, 10);
        ctx.fillRect(vpX + curW * 0.5 - 2, curY - 5, 10, 10);

        // Bright core
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(vpX - curW * 0.5 - 5, curY - 3, 6, 6);
        ctx.fillRect(vpX + curW * 0.5, curY - 3, 6, 6);
      }

      ctx.restore();
    } else {
      // For ring/photo/survey/race/post/rescue/storm objectives: draw a thick glowing amber ring with bright rim, subtle pulse, and small direction chevron when off-centre
      ctx.save();
      const ringCX = w * 0.5;
      const ringCY = horizonY - h * 0.05;
      const ringDiam = Math.min(w, h) * 0.36;
      const ringRadius = ringDiam * 0.5;
      const pulse = Math.sin(time * 6) * 0.08;
      const innerRadius = ringRadius * (0.78 + pulse);

      // Outer wide glow
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
      ctx.lineWidth = ringRadius * 0.32;
      ctx.beginPath();
      ctx.arc(ringCX, ringCY, ringRadius * 0.95, 0, Math.PI * 2);
      ctx.stroke();

      // Bright outer rim
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.arc(ringCX, ringCY, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Main thick amber ring
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(ringCX, ringCY, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Pulsing inner ring with bright rim
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ringCX, ringCY, innerRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Semi-transparent core fill
      ctx.fillStyle = 'rgba(245, 158, 11, 0.28)';
      ctx.beginPath();
      ctx.arc(ringCX, ringCY, ringRadius, 0, Math.PI * 2);
      ctx.fill();

      // Check if next objective is off-centre and draw a small direction chevron if so
      let isOffCentre = false;
      let chevronAngle = -Math.PI * 0.25;
      if (sortie) {
        if (typeof sortie.angle === 'number') {
          chevronAngle = sortie.angle;
          isOffCentre = Math.abs(chevronAngle) > 0.05;
        } else if (typeof sortie.dx === 'number' && typeof sortie.dz === 'number') {
          chevronAngle = Math.atan2(sortie.dx, sortie.dz);
          isOffCentre = Math.hypot(sortie.dx, sortie.dz) > 40;
        } else {
          isOffCentre = true;
        }
      }

      if (isOffCentre) {
        ctx.save();
        let chevDist = ringRadius + 28;
        let chevX = ringCX + Math.cos(chevronAngle) * chevDist;
        let chevY = ringCY + Math.sin(chevronAngle) * chevDist;
        ctx.translate(chevX, chevY);
        ctx.rotate(chevronAngle + Math.PI * 0.5);

        // Small direction chevron triangle
        ctx.fillStyle = '#fef08a';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(0, -12);
        ctx.lineTo(10, 10);
        ctx.lineTo(-10, 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Target text / indicator
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TARGET OBJECTIVE', ringCX, ringCY - ringRadius - 20);

      ctx.restore();
    }

    // 4. Aircraft drawn from behind-above at lower center, width about 26% of canvas: larger, more detailed silhouette, contrasting wing/fuselage colours, tail markings, visible propeller blur disc
    const ax = w * 0.5;
    const ay = h * 0.76;
    const aScale = w * 0.26; // ~26% of canvas width

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(roll);

    // Ground shadow if low altitude
    let groundZ = 0; // sea level
    let acAlt = state.y || 200;
    let heightAboveGround = acAlt - groundZ;
    if (heightAboveGround < 300) {
      let shadowAlpha = Math.max(0, 1 - heightAboveGround / 300);
      let shadowScale = Math.max(0.3, 1 - heightAboveGround / 300);
      ctx.save();
      ctx.fillStyle = `rgba(0, 0, 0, ${shadowAlpha * 0.5})`;
      ctx.beginPath();
      ctx.ellipse(0, (heightAboveGround + 80) * 0.4, aScale * 0.4 * shadowScale, aScale * 0.2 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Fuselage (contrasting crimson/red colour with metallic outline)
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(0, -aScale * 0.6);
    ctx.lineTo(aScale * 0.16, -aScale * 0.22);
    ctx.lineTo(aScale * 0.15, aScale * 0.48);
    ctx.lineTo(0, aScale * 0.65);
    ctx.lineTo(-aScale * 0.15, aScale * 0.48);
    ctx.lineTo(-aScale * 0.16, -aScale * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Wings with dihedral (contrasting bright silver/white colour for maximum thumbnail contrast)
    ctx.fillStyle = '#f1f5f9';
    ctx.beginPath();
    ctx.moveTo(-aScale * 0.95, -aScale * 0.05);
    ctx.lineTo(aScale * 0.95, -aScale * 0.05);
    ctx.lineTo(aScale * 0.75, aScale * 0.3);
    ctx.lineTo(-aScale * 0.75, aScale * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Wing accent stripes
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-aScale * 0.6, -aScale * 0.02, aScale * 0.3, aScale * 0.12);
    ctx.fillRect(aScale * 0.3, -aScale * 0.02, aScale * 0.3, aScale * 0.12);

    // Tail (horizontal stabilizers)
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(-aScale * 0.38, aScale * 0.48);
    ctx.lineTo(aScale * 0.38, aScale * 0.48);
    ctx.lineTo(aScale * 0.28, aScale * 0.65);
    ctx.lineTo(-aScale * 0.28, aScale * 0.65);
    ctx.closePath();
    ctx.fill();

    // Vertical tail fin with tail markings (emblem)
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.moveTo(0, aScale * 0.42);
    ctx.lineTo(0, aScale * 0.72);
    ctx.lineTo(-aScale * 0.2, aScale * 0.82);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8fafc'; // Tail marking emblem
    ctx.beginPath();
    ctx.arc(-aScale * 0.08, aScale * 0.62, aScale * 0.05, 0, Math.PI * 2);
    ctx.fill();

    // Canopy glint (glass reflecting sky)
    ctx.fillStyle = 'rgba(147, 197, 253, 0.9)';
    ctx.beginPath();
    ctx.ellipse(0, -aScale * 0.14, aScale * 0.11, aScale * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#bfdbfe';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Visible propeller blur disc at nose
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.ellipse(0, -aScale * 0.62, aScale * 0.35, aScale * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
    let propAngle = time * 50;
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.95)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-aScale * 0.35 * Math.cos(propAngle), -aScale * 0.62);
    ctx.lineTo(aScale * 0.35 * Math.cos(propAngle), -aScale * 0.62);
    ctx.moveTo(-aScale * 0.35 * Math.sin(propAngle), -aScale * 0.62);
    ctx.lineTo(aScale * 0.35 * Math.sin(propAngle), -aScale * 0.62);
    ctx.stroke();

    // Landing gear (if gear down)
    if (state.gearDown) {
      ctx.fillStyle = '#111827';
      ctx.fillRect(-aScale * 0.25, aScale * 0.1, 8, 22);
      ctx.fillRect(aScale * 0.25 - 8, aScale * 0.1, 8, 22);
      ctx.beginPath();
      ctx.arc(-aScale * 0.28, aScale * 0.32, 6, 0, Math.PI * 2);
      ctx.arc(aScale * 0.28, aScale * 0.32, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nav lights (red left, green right, blinking)
    let blink = Math.floor(time * 6) % 2 === 0;
    if (blink) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(-aScale * 0.9, -aScale * 0.05, 5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.arc(aScale * 0.9, -aScale * 0.05, 5, 0, Math.PI * 2); ctx.fill();
    }

    // Damage smoke
    if (state.damage > 0) {
      ctx.fillStyle = 'rgba(50,50,50,0.7)';
      for (let i = 0; i < 3; i++) {
        let sx = (getRand() - 0.5) * 20;
        let sy = aScale * 0.5 + i * 15 + (time * 30) % 35;
        ctx.beginPath();
        ctx.arc(sx, sy, 8 + i * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();

    // Speed vignette / flash / message overlays
    if (speed > 240) {
      ctx.save();
      let vigGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.4, w * 0.5, h * 0.5, Math.min(w, h) * 0.8);
      vigGrad.addColorStop(0, 'rgba(0,0,0,0)');
      vigGrad.addColorStop(1, 'rgba(0,0,0,0.5)');
      ctx.fillStyle = vigGrad;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    if (flash > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, flash)})`;
      ctx.fillRect(0, 0, w, h);
    }

    if (message) {
      ctx.save();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
      ctx.fillRect(w * 0.25, h * 0.35, w * 0.5, 70);
      ctx.strokeStyle = '#fee2e2';
      ctx.lineWidth = 3;
      ctx.strokeRect(w * 0.25, h * 0.35, w * 0.5, 70);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(message, w * 0.5, h * 0.35 + 35);
      ctx.restore();
    }

    ctx.restore();
  }

  function render(dt, cameraMode, gameState) {
    if (!cachedCtx) {
      const cv = document.getElementById('cv');
      if (cv) cachedCtx = cv.getContext('2d');
    }
    if (!cachedCtx) return;
    const cv = cachedCtx.canvas;
    const w = cv.width;
    const h = cv.height;

    const flightState = (window.FG && FG.Flight && typeof FG.Flight.getState === 'function') ? FG.Flight.getState() : { x: 0, y: 500, z: 0, heading: 45, pitch: 0, roll: 0, speedKmh: 180, throttle: 0.75, fuel: 100, gearDown: false, damage: 0 };
    const sortie = (window.FG && window.FG.currentSortie) ? window.FG.currentSortie : {};
    const time = (window.FG && typeof window.FG.getFlightTime === 'function') ? window.FG.getFlightTime() : performance.now() * 0.001;

    const gameObj = {
      state: flightState,
      time: time,
      weather: sortie.weather || 'clear',
      sortie: sortie
    };

    draw(cachedCtx, gameObj, w, h);
  }

  function resize(w, h) {
    // resize stub
  }

  return { draw, render, resize };
})();
