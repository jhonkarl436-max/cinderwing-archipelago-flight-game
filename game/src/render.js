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

    // Volcanic cones with light and shadow faces, crater glow, and drifting smoke plumes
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

      // Crater glow (orange/red lava rim)
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(mX, horizonY - peakHeight + 3, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.ellipse(mX, horizonY - peakHeight + 3, 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Drifting smoke plume from volcano
      ctx.save();
      ctx.fillStyle = isStorm ? 'rgba(100, 116, 139, 0.7)' : (isNight ? 'rgba(30, 41, 59, 0.65)' : 'rgba(226, 232, 240, 0.75)');
      let smokeTime = time * 0.7 + i * 2.5;
      for (let s = 0; s < 5; s++) {
        let syOffset = (smokeTime + s * 1.1) % 5.0;
        let sxOffset = Math.sin(smokeTime * 1.3 + s) * (12 + s * 9) + syOffset * 8;
        let sRadius = 10 + s * 6 + syOffset * 6;
        ctx.beginPath();
        ctx.arc(mX + sxOffset, horizonY - peakHeight - syOffset * 16, sRadius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Sea / Ocean surface below horizon: vertical gradient with sun glint path, soft wave bands, foam near shores, and no harsh debug wireframe grid
    const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    groundGrad.addColorStop(0, isNight ? '#091026' : (isStorm ? '#15222e' : '#1d4ed8'));
    groundGrad.addColorStop(0.5, isNight ? '#060a17' : (isStorm ? '#0f172a' : '#1e40af'));
    groundGrad.addColorStop(1, isNight ? '#02040a' : (isStorm ? '#090d16' : '#172554'));
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Sun glint path on water (subtle specular golden/bright shimmer under the sun)
    ctx.save();
    const glintGrad = ctx.createLinearGradient(w * 0.75, horizonY, w * 0.5, h);
    glintGrad.addColorStop(0, isDusk ? 'rgba(255, 215, 0, 0.25)' : (isStorm ? 'rgba(203, 213, 225, 0.12)' : 'rgba(254, 240, 138, 0.22)'));
    glintGrad.addColorStop(0.4, 'rgba(255, 255, 255, 0.08)');
    glintGrad.addColorStop(1, 'rgba(255, 255, 255, 0.0)');
    ctx.fillStyle = glintGrad;
    ctx.beginPath();
    ctx.moveTo(w * 0.73, horizonY);
    ctx.lineTo(w * 0.77, horizonY);
    ctx.lineTo(w * 0.75 + w * 0.15, h);
    ctx.lineTo(w * 0.75 - w * 0.15, h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Soft wave bands rippling across the water surface (gentle horizontal wave curves moving with speed)
    ctx.save();
    ctx.strokeStyle = isNight ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.5;
    let waveSpeedOffset = (time * (speed || 180) * 0.6) % 50;
    for (let y = horizonY + waveSpeedOffset; y < h; y += 35) {
      let tFactor = (y - horizonY) / (h - horizonY);
      ctx.beginPath();
      ctx.moveTo(0, y);
      // Gentle sine wave undulation across width
      for (let x = 0; x <= w; x += 40) {
        let waveY = y + Math.sin(x * 0.02 + time * 3 + y * 0.05) * (4 * tFactor);
        ctx.lineTo(x, waveY);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Island terrain patches, green slopes with darker forest patches, sandy shore ring, and tiny buildings/lighthouse
    ctx.save();
    // Coastal island base land
    let islandX = w * 0.22;
    let islandY = horizonY + (h - horizonY) * 0.35;

    // Sandy shore ring
    ctx.fillStyle = '#d4a373';
    ctx.beginPath();
    ctx.ellipse(islandX, islandY, w * 0.28, (h - horizonY) * 0.22, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Foam near shores (white frothing ring around island coast)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(islandX, islandY, w * 0.29, (h - horizonY) * 0.23, 0.2, 0, Math.PI * 2);
    ctx.stroke();

    // Green slopes with darker forest patches
    ctx.fillStyle = '#2d6a4f';
    ctx.beginPath();
    ctx.ellipse(islandX, islandY - 10, w * 0.23, (h - horizonY) * 0.17, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Darker forest patch on slope
    ctx.fillStyle = '#1b4332';
    ctx.beginPath();
    ctx.ellipse(islandX - w * 0.06, islandY - 5, w * 0.09, (h - horizonY) * 0.08, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // A few tiny buildings and a lighthouse on the island
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(islandX + w * 0.05, islandY - 20, 10, 8);
    ctx.fillRect(islandX + w * 0.08, islandY - 15, 8, 7);

    // Lighthouse tower
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(islandX - w * 0.08 - 4, islandY + 10);
    ctx.lineTo(islandX - w * 0.08 + 4, islandY + 10);
    ctx.lineTo(islandX - w * 0.08 + 2, islandY - 18);
    ctx.lineTo(islandX - w * 0.08 - 2, islandY - 18);
    ctx.closePath();
    ctx.fill();
    // Lighthouse beacon light
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(islandX - w * 0.08, islandY - 20, 5, 0, Math.PI * 2);
    ctx.fill();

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

      // Target text / indicator
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TARGET OBJECTIVE', ringCX, ringCY - ringRadius - 20);

      ctx.restore();
    }

    // 4. Aircraft drawn from behind-above at lower center: detailed chase-view plane with gradient fuselage, canopy highlight, swept wings with dihedral and aligned livery stripes, tail fin, stabilisers, radial cowling, propeller vertical ellipse, nav lights, and panel lines.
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

    // Shaded fuselage with gradient (tapered continuous nose)
    const fuselageGrad = ctx.createLinearGradient(-aScale * 0.12, 0, aScale * 0.12, 0);
    fuselageGrad.addColorStop(0, '#991b1b');
    fuselageGrad.addColorStop(0.5, '#ef4444');
    fuselageGrad.addColorStop(1, '#7f1d1d');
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
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-aScale * 0.11, -aScale * 0.1);
    ctx.lineTo(aScale * 0.11, -aScale * 0.1);
    ctx.moveTo(-aScale * 0.10, aScale * 0.2);
    ctx.lineTo(aScale * 0.10, aScale * 0.2);
    ctx.stroke();

    // Tapered radial cowling at nose continuous with fuselage (no floating ball)
    const cowlingGrad = ctx.createRadialGradient(0, -aScale * 0.65, 1, 0, -aScale * 0.65, aScale * 0.12);
    cowlingGrad.addColorStop(0, '#64748b');
    cowlingGrad.addColorStop(1, '#334155');
    ctx.fillStyle = cowlingGrad;
    ctx.beginPath();
    ctx.arc(0, -aScale * 0.65, aScale * 0.10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Swept wings back with dihedral and shading
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(0, -aScale * 0.15);
    ctx.lineTo(-aScale * 0.82, aScale * 0.10);
    ctx.lineTo(-aScale * 0.72, aScale * 0.32);
    ctx.lineTo(0, aScale * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.stroke();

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

    // Contrasting livery stripes on wings aligned with wing angle
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.moveTo(-aScale * 0.28, aScale * -0.02);
    ctx.lineTo(-aScale * 0.54, aScale * 0.12);
    ctx.lineTo(-aScale * 0.44, aScale * 0.19);
    ctx.lineTo(-aScale * 0.20, aScale * 0.05);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(aScale * 0.28, aScale * -0.02);
    ctx.lineTo(aScale * 0.54, aScale * 0.12);
    ctx.lineTo(aScale * 0.44, aScale * 0.19);
    ctx.lineTo(aScale * 0.20, aScale * 0.05);
    ctx.closePath();
    ctx.fill();

    // Horizontal stabilisers
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(0, aScale * 0.42);
    ctx.lineTo(-aScale * 0.32, aScale * 0.62);
    ctx.lineTo(-aScale * 0.25, aScale * 0.68);
    ctx.lineTo(0, aScale * 0.55);
    ctx.lineTo(aScale * 0.25, aScale * 0.68);
    ctx.lineTo(aScale * 0.32, aScale * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Vertical tail fin (fully inside frame)
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(0, aScale * 0.38);
    ctx.lineTo(0, aScale * 0.70);
    ctx.lineTo(-aScale * 0.16, aScale * 0.78);
    ctx.lineTo(-aScale * 0.10, aScale * 0.42);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#991b1b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Canopy highlight
    const canopyGrad = ctx.createLinearGradient(0, -aScale * 0.32, 0, -aScale * 0.1);
    canopyGrad.addColorStop(0, '#93c5fd');
    canopyGrad.addColorStop(0.5, '#3b82f6');
    canopyGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = canopyGrad;
    ctx.beginPath();
    ctx.ellipse(0, -aScale * 0.20, aScale * 0.08, aScale * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.ellipse(-aScale * 0.025, -aScale * 0.23, aScale * 0.025, aScale * 0.07, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Propeller disc vertical ellipse hugging the nose (no horizontal line across the ring)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, -aScale * 0.68, aScale * 0.07, aScale * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    let propAngle = time * 60;
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    let pCos = Math.cos(propAngle) * 0.07;
    let pSin = Math.sin(propAngle) * 0.22;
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
      ctx.beginPath(); ctx.arc(-aScale * 0.82, aScale * 0.10, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath(); ctx.arc(aScale * 0.82, aScale * 0.10, 3, 0, Math.PI * 2); ctx.fill();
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
