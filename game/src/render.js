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
    const pitch = state.pitch || 0;
    const roll = state.roll || 0;
    const speed = state.speedKmh || 180;
    const horizonY = h * 0.42;

    ctx.save();

    // 1. Sky gradient filling top 42% of canvas, sun/moon disc, soft layered clouds, distant birds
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
      // Sun glow halo and disc
      const sunX = w * 0.75;
      const sunY = horizonY * 0.45;
      ctx.fillStyle = isDusk ? 'rgba(255, 183, 3, 0.3)' : (isStorm ? 'rgba(203, 213, 225, 0.2)' : 'rgba(255, 243, 176, 0.4)');
      ctx.beginPath();
      ctx.arc(sunX, sunY, 60, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = isDusk ? '#ffb703' : (isStorm ? '#cbd5e1' : '#fff3b0');
      ctx.beginPath();
      ctx.arc(sunX, sunY, isDusk ? 32 : 26, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft layered clouds drifting slowly across sky
    ctx.save();
    const cloudColor = isNight ? 'rgba(30, 41, 59, 0.4)' : (isStorm ? 'rgba(100, 116, 139, 0.5)' : 'rgba(255, 255, 255, 0.55)');
    ctx.fillStyle = cloudColor;
    for (let c = 0; c < 5; c++) {
      let cX = ((c * w * 0.28 + time * (8 + c * 2) - head * 40) % (w * 1.5)) - w * 0.25;
      let cY = horizonY * (0.15 + (c % 3) * 0.22);
      let cWidth = w * (0.22 + (c % 2) * 0.12);
      let cHeight = horizonY * 0.12;
      ctx.beginPath();
      ctx.ellipse(cX, cY, cWidth * 0.5, cHeight * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Secondary puff
      ctx.beginPath();
      ctx.ellipse(cX + cWidth * 0.2, cY - cHeight * 0.2, cWidth * 0.35, cHeight * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Distant birds if cheap (gliding in V formation or small arcs)
    if (!isNight && !isStorm) {
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.6)';
      ctx.lineWidth = 1.5;
      let birdTime = time * 0.5;
      for (let b = 0; b < 3; b++) {
        let bX = ((w * 0.3 + b * 45 + birdTime * 20 - head * 80) % (w * 1.2));
        let bY = horizonY * (0.35 + b * 0.1);
        ctx.beginPath();
        ctx.moveTo(bX - 8, bY - 4 * Math.sin(birdTime * 4 + b));
        ctx.quadraticCurveTo(bX, bY + 4, bX + 8, bY - 4 * Math.sin(birdTime * 4 + b));
        ctx.stroke();
      }
    }

    // Layered distant island silhouettes in fog (multiple depth layers)
    for (let i = 0; i < 5; i++) {
      let baseWidth = w * 0.45;
      let peakHeight = horizonY * (0.18 + (i % 3) * 0.09);
      let offsetCycle = (w * 1.8);
      let mX = (w * 0.5 + (i - 2) * (w * 0.35) - (head * 140)) % offsetCycle;
      if (mX < -baseWidth) mX += offsetCycle;
      if (mX > w + baseWidth) mX -= offsetCycle;

      // Foggy distant silhouettes
      ctx.fillStyle = isStorm ? 'rgba(71, 85, 105, 0.8)' : (isNight ? 'rgba(30, 41, 59, 0.85)' : 'rgba(82, 110, 100, 0.75)');
      ctx.beginPath();
      ctx.moveTo(mX - baseWidth * 0.6, horizonY);
      ctx.lineTo(mX + (i % 2 === 0 ? 30 : -20), horizonY - peakHeight);
      ctx.lineTo(mX + baseWidth * 0.6, horizonY);
      ctx.closePath();
      ctx.fill();
    }

    // Volcanic cones with two-tone shaded faces, ridge lines, glowing crater with lava streaks, and layered translucent smoke puffs drifting sideways
    for (let i = 0; i < 3; i++) {
      let baseWidth = w * 0.34;
      let peakHeight = horizonY * (0.35 + i * 0.07);
      let offsetCycle = (w * 1.6);
      let mX = (w * 0.4 + (i - 1) * (w * 0.55) - (head * 200)) % offsetCycle;
      if (mX < -baseWidth) mX += offsetCycle;
      if (mX > w + baseWidth) mX -= offsetCycle;

      // Left shadow face of volcanic cone
      ctx.fillStyle = isStorm ? '#1e293b' : (isNight ? '#090d16' : '#143128');
      ctx.beginPath();
      ctx.moveTo(mX - baseWidth * 0.5, horizonY);
      ctx.lineTo(mX, horizonY - peakHeight);
      ctx.lineTo(mX, horizonY);
      ctx.closePath();
      ctx.fill();

      // Right lit face of volcanic cone
      ctx.fillStyle = isStorm ? '#334155' : (isNight ? '#111827' : '#234e40');
      ctx.beginPath();
      ctx.moveTo(mX, horizonY);
      ctx.lineTo(mX, horizonY - peakHeight);
      ctx.lineTo(mX + baseWidth * 0.5, horizonY);
      ctx.closePath();
      ctx.fill();

      // Ridge lines running down the cone slopes
      ctx.strokeStyle = isStorm ? '#0f172a' : (isNight ? '#030712' : '#0f2920');
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mX, horizonY - peakHeight);
      ctx.lineTo(mX - baseWidth * 0.25, horizonY);
      ctx.moveTo(mX, horizonY - peakHeight);
      ctx.lineTo(mX + baseWidth * 0.25, horizonY);
      ctx.stroke();

      // Glowing crater
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(mX, horizonY - peakHeight + 3, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.ellipse(mX, horizonY - peakHeight + 3, 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Lava streaks flowing down from crater
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mX - 4, horizonY - peakHeight + 5);
      ctx.quadraticCurveTo(mX - 8, horizonY - peakHeight * 0.5, mX - baseWidth * 0.1, horizonY);
      ctx.moveTo(mX + 4, horizonY - peakHeight + 5);
      ctx.quadraticCurveTo(mX + 10, horizonY - peakHeight * 0.6, mX + baseWidth * 0.15, horizonY);
      ctx.stroke();

      // Layered translucent smoke puffs drifting sideways
      ctx.save();
      let smokeTime = time * 0.7 + i * 2.5;
      for (let s = 0; s < 6; s++) {
        let syOffset = (smokeTime + s * 0.9) % 5.5;
        let sxOffset = Math.sin(smokeTime * 1.1 + s) * (15 + s * 8) + syOffset * 14;
        let sRadius = 12 + s * 5 + syOffset * 5;
        let alpha = Math.max(0, 0.65 - syOffset * 0.11);
        ctx.fillStyle = isStorm ? `rgba(100, 116, 139, ${alpha})` : (isNight ? `rgba(30, 41, 59, ${alpha})` : `rgba(226, 232, 240, ${alpha})`);
        ctx.beginPath();
        ctx.arc(mX + sxOffset, horizonY - peakHeight - syOffset * 18, sRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Sea / Ocean surface below horizon: vertical gradient, soft broken sun-glint path (no solid wedge), and subtle wave sparkle lines
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    groundGrad.addColorStop(0, isNight ? '#091026' : (isStorm ? '#15222e' : '#1d4ed8'));
    groundGrad.addColorStop(0.5, isNight ? '#060a17' : (isStorm ? '#0f172a' : '#1e40af'));
    groundGrad.addColorStop(1, isNight ? '#02040a' : (isStorm ? '#090d16' : '#172554'));
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Soft broken sun-glint path on water (no solid wedge)
    ctx.save();
    let glintTime = time * 2;
    for (let g = 0; g < 22; g++) {
      let gFactor = g / 22;
      let gY = horizonY + gFactor * (h - horizonY);
      let gSpread = (0.05 + gFactor * 0.35) * w;
      let gX = w * 0.75 + Math.sin(glintTime + g * 3.7) * (gSpread * 0.4);
      let gAlpha = (1 - gFactor) * (isDusk ? 0.4 : (isStorm ? 0.15 : 0.3));
      let gSize = (3 + gFactor * 8);

      ctx.fillStyle = isDusk ? `rgba(255, 215, 0, ${gAlpha})` : (isStorm ? `rgba(203, 213, 225, ${gAlpha})` : `rgba(254, 240, 138, ${gAlpha})`);
      ctx.beginPath();
      ctx.ellipse(gX, gY, gSize * 2.5, gSize * 0.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Soft wave bands rippling across water surface with subtle wave sparkle lines
    ctx.save();
    ctx.strokeStyle = isNight ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    let waveSpeedOffset = (time * (speed || 180) * 0.6) % 50;
    for (let y = horizonY + waveSpeedOffset; y < h; y += 35) {
      let tFactor = (y - horizonY) / (h - horizonY);
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 40) {
        let waveY = y + Math.sin(x * 0.02 + time * 3 + y * 0.05) * (4 * tFactor);
        ctx.lineTo(x, waveY);
      }
      ctx.stroke();

      // Subtle wave sparkle lines
      if (!isNight) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        for (let sx = 80; sx < w; sx += 160) {
          let spX = (sx + time * 20 + y) % w;
          let spY = y + Math.sin(spX * 0.02 + time * 3 + y * 0.05) * (4 * tFactor);
          ctx.fillRect(spX, spY - 1, 6, 2);
        }
      }
    }
    ctx.restore();

    // Island terrain patches, shaded relief with lighter meadow, darker forest patches, beach rim with surf foam edge, tiny village houses, lighthouse with light beam, and scattered trees as small dark cones
    ctx.save();
    let islandX = w * 0.22;
    let islandY = horizonY + (h - horizonY) * 0.35;

    // Beach rim
    ctx.fillStyle = '#d4a373';
    ctx.beginPath();
    ctx.ellipse(islandX, islandY, w * 0.28, (h - horizonY) * 0.22, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Surf foam edge around beach rim
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(islandX, islandY, w * 0.29, (h - horizonY) * 0.23, 0.2, 0, Math.PI * 2);
    ctx.stroke();

    // Lighter meadow base
    ctx.fillStyle = '#40916c';
    ctx.beginPath();
    ctx.ellipse(islandX, islandY - 8, w * 0.24, (h - horizonY) * 0.18, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Darker forest patches
    ctx.fillStyle = '#1b4332';
    ctx.beginPath();
    ctx.ellipse(islandX - w * 0.08, islandY - 4, w * 0.10, (h - horizonY) * 0.09, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(islandX + w * 0.06, islandY + 12, w * 0.08, (h - horizonY) * 0.07, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Scattered trees as small dark cones across the meadow/forest
    ctx.fillStyle = '#081c15';
    let treeOffsets = [
      { dx: -w * 0.14, dy: -horizonY * 0.04 },
      { dx: -w * 0.10, dy: horizonY * 0.02 },
      { dx: -w * 0.02, dy: -horizonY * 0.08 },
      { dx: w * 0.02, dy: horizonY * 0.05 },
      { dx: w * 0.12, dy: -horizonY * 0.02 },
      { dx: w * 0.15, dy: horizonY * 0.06 }
    ];
    for (let tr of treeOffsets) {
      let tx = islandX + tr.dx;
      let ty = islandY + tr.dy;
      ctx.beginPath();
      ctx.moveTo(tx, ty - 10);
      ctx.lineTo(tx - 5, ty + 2);
      ctx.lineTo(tx + 5, ty + 2);
      ctx.closePath();
      ctx.fill();
    }

    // Tiny village houses
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(islandX + w * 0.04, islandY - 22, 12, 8);
    ctx.fillStyle = '#991b1b'; // roof
    ctx.beginPath();
    ctx.moveTo(islandX + w * 0.04 - 2, islandY - 22);
    ctx.lineTo(islandX + w * 0.04 + 6, islandY - 29);
    ctx.lineTo(islandX + w * 0.04 + 14, islandY - 22);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(islandX + w * 0.08, islandY - 14, 10, 7);

    // Lighthouse tower
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(islandX - w * 0.08 - 5, islandY + 12);
    ctx.lineTo(islandX - w * 0.08 + 5, islandY + 12);
    ctx.lineTo(islandX - w * 0.08 + 2, islandY - 20);
    ctx.lineTo(islandX - w * 0.08 - 2, islandY - 20);
    ctx.closePath();
    ctx.fill();
    // Lighthouse red bands
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(islandX - w * 0.08 - 3.5, islandY - 4);
    ctx.lineTo(islandX - w * 0.08 + 3.5, islandY - 4);
    ctx.moveTo(islandX - w * 0.08 - 2.8, islandY - 12);
    ctx.lineTo(islandX - w * 0.08 + 2.8, islandY - 12);
    ctx.stroke();

    // Lighthouse beacon light & sweeping light beam
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(islandX - w * 0.08, islandY - 22, 5, 0, Math.PI * 2);
    ctx.fill();

    // Sweeping light beam from lighthouse
    ctx.save();
    let beamAngle = time * 2;
    let beamX = islandX - w * 0.08;
    let beamY = islandY - 22;
    let beamGrad = ctx.createRadialGradient(beamX, beamY, 5, beamX, beamY, 120);
    beamGrad.addColorStop(0, 'rgba(250, 204, 21, 0.65)');
    beamGrad.addColorStop(0.5, 'rgba(254, 240, 138, 0.25)');
    beamGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.moveTo(beamX, beamY);
    let bAng1 = beamAngle;
    let bAng2 = beamAngle + 0.6;
    ctx.arc(beamX, beamY, 130, bAng1, bAng2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();

    // 3. The current objective ahead (Runway or Rings/Targets)
    const sortieType = sortie.type || 'rings';
    const isLanding = sortieType === 'landing';
    const vpX = w * 0.5;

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

      // Target text / indicator beside the ring with a leader tick
      const labelX = ringCX + ringRadius + 26;
      const labelY = ringCY;

      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(ringCX + ringRadius, ringCY);
      ctx.lineTo(labelX - 4, ringCY);
      ctx.stroke();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(labelX - 4, ringCY - 16, 172, 32);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.strokeRect(labelX - 4, ringCY - 16, 172, 32);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('TARGET OBJECTIVE', labelX + 6, ringCY);

      ctx.restore();
    }

    // 4. Aircraft drawn from behind-above at lower center: detailed chase-view plane with gradient fuselage, canopy highlight, swept wings with thickness edge and aileron lines, aligned livery stripes, tail fin, stabilisers, radial cowling, propeller vertical ellipse, soft shadow ellipse, nav lights, and panel lines.
    const ax = w * 0.5;
    const ay = h * 0.76;
    const aScale = w * 0.135;

    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(roll);
    let p = pitch;
    if (Math.abs(p) > 3.14) p = p * Math.PI / 180;
    ctx.translate(0, -p * 30);
    ctx.scale(1, Math.max(0.2, Math.min(1.8, 1 - p * 0.25)));

    // Soft shadow ellipse on sea/ground below
    ctx.save();
    ctx.translate(0, aScale * 0.85);
    ctx.scale(1, 0.38);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, aScale * 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Shaded fuselage with gradient (tapered continuous nose)
    const fuselageGrad = ctx.createLinearGradient(-aScale * 0.12, 0, aScale * 0.12, 0);
    fuselageGrad.addColorStop(0, '#7f1d1d');
    fuselageGrad.addColorStop(0.3, '#dc2626');
    fuselageGrad.addColorStop(0.7, '#ef4444');
    fuselageGrad.addColorStop(1, '#991b1b');
    ctx.fillStyle = fuselageGrad;
    ctx.beginPath();
    ctx.moveTo(0, -aScale * 0.65);
    ctx.lineTo(aScale * 0.12, -aScale * 0.25);
    ctx.lineTo(aScale * 0.10, aScale * 0.5);
    ctx.lineTo(0, aScale * 0.68);
    ctx.lineTo(-aScale * 0.10, aScale * 0.5);
    ctx.lineTo(-aScale * 0.12, -aScale * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Panel lines on fuselage
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-aScale * 0.11, -aScale * 0.1);
    ctx.lineTo(aScale * 0.11, -aScale * 0.1);
    ctx.moveTo(-aScale * 0.10, aScale * 0.18);
    ctx.lineTo(aScale * 0.10, aScale * 0.18);
    ctx.moveTo(-aScale * 0.08, aScale * 0.38);
    ctx.lineTo(aScale * 0.08, aScale * 0.38);
    ctx.stroke();

    // Tapered radial cowling at nose continuous with fuselage (no floating ball)
    const cowlingGrad = ctx.createRadialGradient(0, -aScale * 0.65, 1, 0, -aScale * 0.65, aScale * 0.12);
    cowlingGrad.addColorStop(0, '#94a3b8');
    cowlingGrad.addColorStop(0.6, '#64748b');
    cowlingGrad.addColorStop(1, '#334155');
    ctx.fillStyle = cowlingGrad;
    ctx.beginPath();
    ctx.arc(0, -aScale * 0.65, aScale * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Left Wing thickness edge & main slab
    ctx.fillStyle = '#94a3b8';
    ctx.beginPath();
    ctx.moveTo(0, -aScale * 0.15);
    ctx.lineTo(-aScale * 0.84, aScale * 0.12);
    ctx.lineTo(-aScale * 0.74, aScale * 0.35);
    ctx.lineTo(0, aScale * 0.18);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(0, -aScale * 0.15);
    ctx.lineTo(-aScale * 0.82, aScale * 0.10);
    ctx.lineTo(-aScale * 0.72, aScale * 0.32);
    ctx.lineTo(0, aScale * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Right Wing thickness edge & main slab
    ctx.fillStyle = '#64748b';
    ctx.beginPath();
    ctx.moveTo(0, -aScale * 0.15);
    ctx.lineTo(aScale * 0.84, aScale * 0.12);
    ctx.lineTo(aScale * 0.74, aScale * 0.35);
    ctx.lineTo(0, aScale * 0.18);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(0, -aScale * 0.15);
    ctx.lineTo(aScale * 0.82, aScale * 0.10);
    ctx.lineTo(aScale * 0.72, aScale * 0.32);
    ctx.lineTo(0, aScale * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Aileron lines on wingtips
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-aScale * 0.65, aScale * 0.22);
    ctx.lineTo(-aScale * 0.50, aScale * 0.27);
    ctx.moveTo(aScale * 0.65, aScale * 0.22);
    ctx.lineTo(aScale * 0.50, aScale * 0.27);
    ctx.stroke();

    // Contrasting livery stripes on wings following wing angle
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.moveTo(-aScale * 0.28, -aScale * 0.02);
    ctx.lineTo(-aScale * 0.54, aScale * 0.12);
    ctx.lineTo(-aScale * 0.44, aScale * 0.19);
    ctx.lineTo(-aScale * 0.20, aScale * 0.05);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(aScale * 0.28, -aScale * 0.02);
    ctx.lineTo(aScale * 0.54, aScale * 0.12);
    ctx.lineTo(aScale * 0.44, aScale * 0.19);
    ctx.lineTo(aScale * 0.20, aScale * 0.05);
    ctx.closePath();
    ctx.fill();

    // Horizontal stabilisers
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(0, aScale * 0.42);
    ctx.lineTo(-aScale * 0.30, aScale * 0.60);
    ctx.lineTo(-aScale * 0.24, aScale * 0.65);
    ctx.lineTo(0, aScale * 0.52);
    ctx.lineTo(aScale * 0.24, aScale * 0.65);
    ctx.lineTo(aScale * 0.30, aScale * 0.60);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Vertical tail fin (fully inside frame)
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(0, aScale * 0.38);
    ctx.lineTo(0, aScale * 0.66);
    ctx.lineTo(-aScale * 0.15, aScale * 0.74);
    ctx.lineTo(-aScale * 0.09, aScale * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Canopy with sky reflection highlight
    const canopyGrad = ctx.createLinearGradient(0, -aScale * 0.32, 0, -aScale * 0.1);
    canopyGrad.addColorStop(0, '#bfdbfe');
    canopyGrad.addColorStop(0.4, '#3b82f6');
    canopyGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = canopyGrad;
    ctx.beginPath();
    ctx.ellipse(0, -aScale * 0.20, aScale * 0.085, aScale * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.ellipse(-aScale * 0.03, -aScale * 0.24, aScale * 0.025, aScale * 0.075, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Translucent propeller blur disc hugging the nose
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, -aScale * 0.68, aScale * 0.08, aScale * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    let propAngle = time * 65;
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    let pCos = Math.cos(propAngle) * 0.08;
    let pSin = Math.sin(propAngle) * 0.24;
    ctx.moveTo(-pCos, -aScale * 0.68 - pSin);
    ctx.lineTo(pCos, -aScale * 0.68 + pSin);
    ctx.moveTo(-pSin, -aScale * 0.68 + pCos);
    ctx.lineTo(pSin, -aScale * 0.68 - pCos);
    ctx.stroke();

    // Landing gear (if gear down)
    if (state.gearDown) {
      ctx.fillStyle = '#111827';
      ctx.fillRect(-aScale * 0.22, aScale * 0.08, 5, 15);
      ctx.fillRect(aScale * 0.22 - 5, aScale * 0.08, 5, 15);
      ctx.beginPath();
      ctx.arc(-aScale * 0.25, aScale * 0.24, 4, 0, Math.PI * 2);
      ctx.arc(aScale * 0.25, aScale * 0.24, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Navigation lights (red left, green right, blinking)
    let blink = Math.floor(time * 6) % 2 === 0;
    if (blink) {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(-aScale * 0.82, aScale * 0.10, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.arc(aScale * 0.82, aScale * 0.10, 3.5, 0, Math.PI * 2); ctx.fill();
    }

    // Damage smoke (compacted near aircraft)
    if (state.damage > 0) {
      ctx.fillStyle = 'rgba(50,50,50,0.7)';
      for (let i = 0; i < 3; i++) {
        let sx = (i === 0 ? -10 : (i === 1 ? 10 : 0));
        let sy = aScale * 0.5 + i * 10 + (time * 25) % 25;
        ctx.beginPath();
        ctx.arc(sx, sy, 6 + i * 3, 0, Math.PI * 2);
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
