window.FG = window.FG || {};

FG.Flight = (function() {
  let currentState = null;

  function create(aircraftIndex, sortie) {
    const aircrafts = (FG.DATA && (FG.DATA.aircrafts || FG.DATA.aircraft)) || [];
    const ac = aircrafts[aircraftIndex] || aircrafts[0] || {
      name: "Trainer",
      topSpeed: 185,
      stallSpeed: 65,
      cruiseSpeed: 140,
      turnRate: 8.5,
      climbRate: 6.2,
      fuelTank: 180,
      gearType: "fixed"
    };

    let rw = null;
    if (FG.World && typeof FG.World.runwayOf === 'function') {
      try { rw = FG.World.runwayOf(sortie); } catch(e) {}
    }
    
    let rwX = rw && typeof rw.x === 'number' ? rw.x : 0;
    let rwZ = rw && typeof rw.z === 'number' ? rw.z : -5000;
    let rwH = rw && typeof rw.heading === 'number' ? rw.heading : 0;

    let hRad = rwH * Math.PI / 180;
    let x = rwX - Math.sin(hRad) * 900;
    let z = rwZ - Math.cos(hRad) * 900;
    let terrainH = 0;
    if (FG.World && typeof FG.World.heightAt === 'function') {
      try { terrainH = FG.World.heightAt(x, z); } catch(e) {}
    }
    let y = terrainH + 260;

    let gearDown = (sortie && sortie.type === 'landing') || (ac.gearType === 'fixed');
    let cruise = Math.min(ac.topSpeed || 185, ac.cruiseSpeed || 140);

    return {
      x: x,
      y: y,
      z: z,
      heading: rwH,
      pitch: 0,
      roll: 0,
      speedKmh: cruise,
      throttle: 0.75,
      fuel: ac.fuelTank || 180,
      gearDown: gearDown,
      flaps: false,
      vspeed: 0,
      damage: {
        engine: 100,
        wing: 100,
        tail: 100,
        gear: 100,
        hull: 100
      },
      onGround: false,
      crashed: false,
      stall: false,
      windDir: 45,
      windKmh: 15,
      gustPhase: 0,
      distanceKm: 0,
      airTime: 0,
      aircraftIndex: aircraftIndex || 0
    };
  }

  function step(state, input, dt, sortie, refitBonuses) {
    if (!state) return [];
    if (state.crashed) return [];

    dt = Math.min(Math.max(dt || 0.016, 0.001), 0.1);
    input = input || {};

    const events = [];
    const aircrafts = (FG.DATA && (FG.DATA.aircrafts || FG.DATA.aircraft)) || [];
    const ac = aircrafts[state.aircraftIndex || 0] || aircrafts[0] || {
      topSpeed: 185,
      stallSpeed: 65,
      cruiseSpeed: 140,
      turnRate: 8.5,
      climbRate: 6.2
    };

    let topSpeed = (ac.topSpeed || 185) * (refitBonuses && refitBonuses.speed ? refitBonuses.speed : 1.0);
    let stallSpeed = ac.stallSpeed || 65;
    let turnRate = ac.turnRate || 8.5;

    state.airTime += dt;
    state.gustPhase += dt * 1.5;

    let pitchInput = typeof input.pitch === 'number' ? input.pitch : 0;
    let rollInput = typeof input.roll === 'number' ? input.roll : 0;
    let throttleDelta = typeof input.throttleDelta === 'number' ? input.throttleDelta : 0;
    let boost = !!input.boost;
    let brake = !!input.brake;

    if (input.gearToggle && !state.onGround) {
      state.gearDown = !state.gearDown;
    }
    if (input.flapToggle) {
      state.flaps = !state.flaps;
    }

    if (throttleDelta !== 0) {
      state.throttle = Math.min(1, Math.max(0, state.throttle + throttleDelta * dt * 2));
    }
    if (boost) {
      state.throttle = Math.min(1.2, state.throttle + dt * 0.5);
    }
    if (brake && state.onGround) {
      state.throttle = Math.max(0, state.throttle - dt * 2);
    }

    let engineHealth = (state.damage.engine / 100);
    if (state.fuel > 0 && engineHealth > 0) {
      let burnRate = 0.0005 * state.throttle * dt;
      state.fuel = Math.max(0, state.fuel - burnRate * 100);
      if (state.fuel <= 0) {
        events.push('engine-out');
      }
    } else {
      state.throttle = 0;
    }

    let tailAuth = (state.damage.tail / 100);
    let speedRatio = Math.max(0.2, state.speedKmh / topSpeed);
    let targetPitchRate = pitchInput * 30 * speedRatio * tailAuth;
    let targetRollRate = rollInput * 60 * speedRatio;

    if (state.damage.wing < 100) {
      targetRollRate += (100 - state.damage.wing) * 0.1;
    }

    state.pitch += targetPitchRate * dt;
    state.roll += targetRollRate * dt;

    if (Math.abs(rollInput) < 0.05 && !state.onGround) {
      state.roll *= Math.max(0, 1 - dt * 3);
    }

    state.pitch = Math.min(32, Math.max(-38, state.pitch));
    while (state.roll > 180) state.roll -= 360;
    while (state.roll < -180) state.roll += 360;

    let rollRad = state.roll * Math.PI / 180;
    let headingRate = Math.sin(rollRad) * (turnRate * 20) / Math.max(0.5, speedRatio);
    state.heading = (state.heading + headingRate * dt + 360) % 360;

    let effectiveStall = stallSpeed * (state.flaps ? 0.85 : 1.0);
    state.stall = (state.speedKmh < effectiveStall && !state.onGround);
    if (state.stall) {
      state.pitch -= dt * 15;
      if (!state._wasStalled) {
        events.push('stall');
        state._wasStalled = true;
      }
    } else {
      state._wasStalled = false;
    }

    let effectiveThrust = (state.fuel > 0 ? state.throttle : 0) * topSpeed * engineHealth;
    if (state.gearDown) effectiveThrust *= 0.9;
    if (state.flaps) effectiveThrust *= 0.95;

    let pitchRad = state.pitch * Math.PI / 180;
    let gravityEffect = -Math.sin(pitchRad) * 400;
    let drag = (state.speedKmh * state.speedKmh) / (topSpeed * topSpeed) * topSpeed * 0.6;
    if (state.gearDown) drag *= 1.3;
    if (state.flaps) drag *= 1.2;

    let accel = (effectiveThrust - drag + gravityEffect) * dt;
    state.speedKmh = Math.min(topSpeed * 1.15, Math.max(20, state.speedKmh + accel));

    let forwardSpeedMs = (state.speedKmh / 3.6);
    let targetVspeed = Math.sin(pitchRad) * forwardSpeedMs;
    if (state.stall) targetVspeed -= 8;
    state.vspeed += (targetVspeed - state.vspeed) * dt * 5;

    let headRad = state.heading * Math.PI / 180;
    let distStep = forwardSpeedMs * dt;
    state.distanceKm += distStep / 1000;

    let dx = Math.sin(headRad) * distStep;
    let dz = Math.cos(headRad) * distStep;

    let windKmh = state.windKmh || 15;
    let windDir = state.windDir || 0;
    let gust = Math.sin(state.airTime * 2) * 5;
    let effectiveWindKmh = windKmh + gust;
    let windMs = (effectiveWindKmh / 3.6) * dt;
    let windRad = (windDir + 180) * Math.PI / 180;
    dx += Math.sin(windRad) * windMs;
    dz += Math.cos(windRad) * windMs;

    state.x += dx;
    state.z += dz;
    state.y += state.vspeed * dt;

    let terrainH = 0;
    if (FG.World && typeof FG.World.heightAt === 'function') {
      try { terrainH = FG.World.heightAt(state.x, state.z); } catch(e) {}
    }

    let isWater = false;
    if (FG.World && typeof FG.World.isWater === 'function') {
      try { isWater = FG.World.isWater(state.x, state.z); } catch(e) {}
    } else {
      isWater = (terrainH <= 0);
    }

    let groundLevel = terrainH;

    if (state.y <= groundLevel + 1.5) {
      let rw = null;
      if (FG.World && typeof FG.World.runwayOf === 'function') {
        try { rw = FG.World.runwayOf(sortie); } catch(e) {}
      }

      let onRunway = false;
      let headingDiff = 0;
      if (rw) {
        let dxRw = state.x - rw.x;
        let dzRw = state.z - rw.z;
        let distRw = Math.sqrt(dxRw * dxRw + dzRw * dzRw);
        let rwLen = rw.length || 2000;
        let rwH = rw.heading || 0;
        
        headingDiff = Math.abs((state.heading - rwH + 540) % 360 - 180);
        if (distRw < rwLen * 0.6 && headingDiff < 25) {
          onRunway = true;
        }
      }

      if (isWater && !onRunway) {
        if (state.vspeed > -4 && state.speedKmh < 120 && Math.abs(state.pitch) < 10 && Math.abs(state.roll) < 15) {
          if (!state.onGround) {
            events.push('splashdown');
            state.onGround = true;
          }
          state.y = groundLevel;
          state.vspeed = 0;
          state.speedKmh = Math.max(0, state.speedKmh - dt * 40);
        } else {
          state.crashed = true;
          events.push('crash');
        }
      } else if (onRunway && state.gearDown && headingDiff <= 18 && state.vspeed > -6 && state.speedKmh < 190) {
        if (!state.onGround) {
          state.onGround = true;
          state.y = groundLevel;
          state.vspeed = 0;
          events.push('touchdown');
        }
        state.y = groundLevel;
        state.vspeed = 0;
        let brakeFactor = brake ? 40 : 10;
        state.speedKmh = Math.max(0, state.speedKmh - dt * brakeFactor);

        if (state.speedKmh > effectiveStall && state.pitch > 5 && input.pitch > 0) {
          state.onGround = false;
          events.push('takeoff');
        }
      } else {
        if (!state.gearDown && !isWater) {
          events.push('crash');
          state.damage.hull = Math.max(0, state.damage.hull - 60);
          state.damage.engine = Math.max(0, state.damage.engine - 50);
          state.crashed = true;
        } else if (state.vspeed < -8 || headingDiff > 18) {
          events.push('hard-landing');
          state.damage.gear = Math.max(0, state.damage.gear - 50);
          state.damage.hull = Math.max(0, state.damage.hull - 30);
          if (state.damage.gear <= 10) {
            events.push('gear-collapse');
          }
          if (state.damage.hull <= 0 || state.damage.gear <= 0) {
            events.push('crash');
            state.crashed = true;
          }
          state.onGround = true;
          state.y = groundLevel;
          state.vspeed = 0;
          state.speedKmh = Math.max(0, state.speedKmh - dt * 30);
        } else {
          events.push('hard-landing');
          state.damage.wing = Math.max(0, state.damage.wing - 15);
          state.damage.hull = Math.max(0, state.damage.hull - 15);
          state.onGround = true;
          state.y = groundLevel;
          state.vspeed = 0;
          state.speedKmh = Math.max(0, state.speedKmh - dt * 20);
        }
      }
    } else {
      if (state.onGround && state.speedKmh < 20) {
        state.y = groundLevel;
      } else {
        state.onGround = false;
      }
    }

    return events;
  }

  function gradeLanding(state) {
    let vs = Math.abs(state.vspeed || 0);
    let spd = state.speedKmh || 0;
    let roll = Math.abs(state.roll || 0);
    let pitch = Math.abs(state.pitch || 0);

    let score = 100;
    if (vs > 1.5) score -= (vs - 1.5) * 10;
    if (spd > 160) score -= (spd - 160) * 0.5;
    score -= roll * 1.5;
    score -= pitch * 1.0;
    if (!state.gearDown) score = 0;

    score = Math.max(0, Math.min(100, Math.round(score)));

    let label = "Perfect";
    if (score < 50) label = "Disaster";
    else if (score < 70) label = "Hard Landing";
    else if (score < 85) label = "Rough";
    else if (score < 95) label = "Good";
    else label = "Perfect";

    return { score: score, label: label };
  }

  function getState() {
    return currentState;
  }

  function reset(sortie, seed, aircraftIndex) {
    currentState = create(aircraftIndex || 0, sortie);
    return currentState;
  }

  function setupShot(shotMode, seed, sortie) {
    currentState = create(0, sortie);
    let objs = [];
    if (FG.World && typeof FG.World.makeObjectives === 'function') {
      try { objs = FG.World.makeObjectives(sortie, seed); } catch(e) {}
    }
    let rw = null;
    if (FG.World && typeof FG.World.runwayOf === 'function') {
      let islandIdx = sortie && sortie.island !== undefined ? sortie.island : 0;
      try { rw = FG.World.runwayOf(islandIdx); } catch(e) {}
    }

    if (shotMode === 'runway' && rw) {
      let rwHRad = (rw.heading || 0) * Math.PI / 180;
      currentState.x = rw.x - Math.sin(rwHRad) * 500;
      currentState.z = rw.z - Math.cos(rwHRad) * 500;
      let terrainH = FG.World && FG.World.heightAt ? FG.World.heightAt(currentState.x, currentState.z) : 0;
      currentState.y = Math.max(terrainH + 120, rw.elev + 120);
      currentState.heading = rw.heading || 0;
      currentState.pitch = -2;
      currentState.roll = 0;
      currentState.speedKmh = 140;
      currentState.throttle = 0.6;
      currentState.gearDown = true;
    } else if ((shotMode === 'ring' || shotMode === 'storm') && objs.length > 0) {
      let obj = objs.find(o => o.kind === 'ring' || o.kind === 'survey' || o.kind === 'photo') || objs[0];
      if (obj) {
        let hRad = obj.heading || 0;
        currentState.x = obj.x - Math.sin(hRad) * 250;
        currentState.z = obj.z - Math.cos(hRad) * 250;
        let terrainH = FG.World && FG.World.heightAt ? FG.World.heightAt(currentState.x, currentState.z) : 0;
        currentState.y = Math.max(terrainH + 180, (obj.y || 180));
        currentState.heading = (hRad * 180 / Math.PI + 360) % 360;
        currentState.pitch = 0;
        currentState.roll = 0;
        currentState.speedKmh = 160;
        currentState.throttle = 0.75;
        currentState.gearDown = false;
      }
    } else {
      currentState.x = 0;
      currentState.z = -500;
      currentState.y = 300;
      currentState.heading = 45;
      currentState.pitch = 0;
      currentState.roll = 0;
      currentState.speedKmh = 150;
      currentState.gearDown = false;
    }
    return currentState;
  }

  function update(dt, controls, mouseSteer) {
    if (!currentState) {
      currentState = create(0, null);
    }
    let input = {
      pitch: (controls.pitch || 0) + (mouseSteer && mouseSteer.active ? mouseSteer.y * 0.5 : 0),
      roll: (controls.bank || 0) + (mouseSteer && mouseSteer.active ? mouseSteer.x * 0.5 : 0),
      throttleDelta: 0,
      boost: !!controls.boost,
      brake: !!controls.airbrake,
      gearToggle: !!controls.gear,
      flapToggle: false
    };
    if (controls.throttle !== undefined) {
      currentState.throttle = controls.throttle;
    }
    step(currentState, input, dt, null, {});
    let fuel = currentState.fuel;
    return {
      altitude: currentState.y,
      speed: currentState.speedKmh,
      heading: currentState.heading,
      fuel: fuel,
      damage: {
        engine: currentState.damage.engine,
        wing: currentState.damage.wing,
        tail: currentState.damage.tail,
        gear: currentState.damage.gear,
        hull: currentState.damage.hull
      },
      stalled: currentState.stall,
      lowFuel: fuel < 20,
      landed: currentState.onGround,
      crashed: currentState.crashed,
      fuelOut: fuel <= 0
    };
  }

  return {
    create: create,
    step: step,
    gradeLanding: gradeLanding,
    reset: reset,
    update: update,
    setupShot: setupShot,
    getState: getState
  };
})();
