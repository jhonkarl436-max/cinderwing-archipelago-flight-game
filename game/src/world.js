window.FG = window.FG || {};

(function() {
  // Deterministic PRNG (mulberry32)
  FG.rand = function(seed) {
    let s = Math.floor(seed || 12345);
    return function() {
      s |= 0; s = s + 0x6D2B79F5 | 0;
      let t = Math.imul(s ^ s >>> 15, s | 1);
      t = t + Math.imul(t ^ t >>> 7, t | 61) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  };

  let cachedIslands = null;
  let cachedRunways = [];
  let cachedLandmarks = [];

  function initCache() {
    if (cachedIslands) return;
    const data = FG.DATA || {};
    const islands = data.islands || [];
    cachedIslands = islands.map((island, idx) => {
      const h = island.runway ? island.runway.heading : 0;
      const len = island.runway ? island.runway.length : 120;
      const rDist = 0.45 * island.r;
      // Runway center offset perpendicular-ish toward coast/port
      const rx = island.x + Math.cos(h + 1.5708) * rDist;
      const rz = island.z + Math.sin(h + 1.5708) * rDist;
      
      const baseH = computeBaseHeight(rx, rz, islands);
      const elev = Math.max(2, baseH);

      const runwayObj = {
        islandIndex: idx,
        x: rx,
        z: rz,
        heading: h,
        length: len,
        width: 46,
        elev: elev
      };
      cachedRunways[idx] = runwayObj;
      return {
        ...island,
        runwayObj
      };
    });
  }

  function computeBaseHeight(x, z, islands) {
    let maxH = -18; // sea floor
    const list = islands || (FG.DATA && FG.DATA.islands) || [];
    for (let i = 0; i < list.length; i++) {
      const isl = list[i];
      const dx = x - isl.x;
      const dz = z - isl.z;
      const d = Math.hypot(dx, dz);
      const r = isl.r;
      if (d <= r) {
        const u = d / r;
        const peak = isl.peak;
        let h = peak * Math.max(0, 1 - u);
        // Crater dip near summit
        if (u < 0.3) {
          const craterFactor = Math.cos((u / 0.3) * Math.PI * 0.5);
          h -= peak * 0.2 * craterFactor * (1 - u);
        }
        // Low-frequency noise ridges (sin/cos hash based)
        const angle = Math.atan2(dz, dx);
        const noise = Math.sin(angle * 6 + d * 0.03 + isl.x) * Math.cos(d * 0.02 + isl.z) * (peak * 0.12 * (1 - u));
        h += noise;
        if (h > maxH) maxH = h;
      }
    }
    return maxH;
  }

  FG.World = {
    setupSortie(sortie, seed) {
      return this.makeObjectives(sortie, seed);
    },
    heightAt(x, z) {
      initCache();
      const islands = FG.DATA && FG.DATA.islands ? FG.DATA.islands : [];
      let maxH = -18; // Sea floor

      for (let i = 0; i < islands.length; i++) {
        const isl = islands[i];
        const dx = x - isl.x;
        const dz = z - isl.z;
        const d = Math.hypot(dx, dz);
        const r = isl.r;

        if (d <= r * 1.2) {
          const base = computeBaseHeight(x, z, islands);
          if (base > maxH) maxH = base;

          // Check runway flattening
          const rw = cachedRunways[i];
          if (rw) {
            const rdx = x - rw.x;
            const rdz = z - rw.z;
            const cosH = Math.cos(-rw.heading);
            const sinH = Math.sin(-rw.heading);
            const lx = rdx * cosH - rdz * sinH;
            const lz = rdx * sinH + rdz * cosH;

            const halfL = rw.length * 0.5 + 12;
            const halfW = rw.width * 0.5 + 12;

            if (Math.abs(lx) <= halfL && Math.abs(lz) <= halfW) {
              const innerL = rw.length * 0.5;
              const innerW = rw.width * 0.5;
              const distL = Math.max(0, Math.abs(lx) - innerL);
              const distW = Math.max(0, Math.abs(lz) - innerW);
              const marginDist = Math.max(distL / 12, distW / 12);
              const factor = Math.min(1, marginDist);

              const smoothFactor = factor * factor * (3 - 2 * factor);
              maxH = maxH * smoothFactor + rw.elev * (1 - smoothFactor);
            }
          }
        }
      }

      return Math.max(-18, maxH);
    },

    runwayOf(islandIndex) {
      initCache();
      return cachedRunways[islandIndex] || { x: 0, z: 0, heading: 0, length: 120, width: 46, elev: 5 };
    },

    nearestIsland(x, z) {
      initCache();
      const islands = FG.DATA && FG.DATA.islands ? FG.DATA.islands : [];
      let nearestIdx = 0;
      let minDist = Infinity;
      for (let i = 0; i < islands.length; i++) {
        const isl = islands[i];
        const dist = Math.hypot(x - isl.x, z - isl.z);
        if (dist < minDist) {
          minDist = dist;
          nearestIdx = i;
        }
      }
      return nearestIdx;
    },

    isWater(x, z) {
      return this.heightAt(x, z) < 0.5;
    },

    landmarks() {
      initCache();
      if (cachedLandmarks.length > 0) return cachedLandmarks;

      const islands = FG.DATA && FG.DATA.islands ? FG.DATA.islands : [];
      const kinds = ['volcano', 'lighthouse', 'port', 'village', 'falls', 'ruin'];

      cachedLandmarks = islands.map((isl, idx) => {
        const kind = kinds[idx % kinds.length];
        const name = `${isl.name || ('Isle ' + (idx + 1))} ${kind.charAt(0).toUpperCase() + kind.slice(1)}`;
        return {
          name: name,
          x: isl.x,
          z: isl.z,
          y: this.heightAt(isl.x, isl.z),
          kind: kind
        };
      });

      islands.forEach((isl, idx) => {
        if (isl.port) {
          cachedLandmarks.push({
            name: `Port ${isl.name || (idx + 1)}`,
            x: isl.port.x || (isl.x + isl.r * 0.4),
            z: isl.port.z || (isl.z + isl.r * 0.4),
            y: 0,
            kind: 'port'
          });
        }
      });

      return cachedLandmarks;
    },

    makeObjectives(sortie, seed) {
      initCache();
      const rng = FG.rand(seed);
      const islands = FG.DATA && FG.DATA.islands ? FG.DATA.islands : [];
      
      const sortieObj = (typeof sortie === 'object' && sortie !== null) ? sortie : { type: sortie, rings: 5, island: Math.floor(rng() * islands.length) };
      const type = sortieObj.type || 'rings';
      const numRings = typeof sortieObj.rings === 'number' ? sortieObj.rings : 5;
      const islandIdx = (typeof sortieObj.island === 'number' && sortieObj.island >= 0 && sortieObj.island < islands.length) ? sortieObj.island : Math.floor(rng() * islands.length);
      const island = islands[islandIdx] || islands[0] || { x: 0, z: 0, r: 500, peak: 100 };
      const rw = this.runwayOf(islandIdx);
      const objectives = [];

      switch (type) {
        case 'rings': {
          const count = numRings > 0 ? numRings : 6;
          let cx = island.x;
          let cz = island.z;
          for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            const dist = island.r * (0.3 + 0.5 * (i % 2));
            const x = cx + Math.cos(angle) * dist;
            const z = cz + Math.sin(angle) * dist;
            const terrainH = this.heightAt(x, z);
            const y = terrainH + 120 + rng() * 200;
            const heading = angle + Math.PI * 0.5;
            objectives.push({
              kind: 'ring',
              x: x,
              y: y,
              z: z,
              heading: heading,
              radius: 34,
              done: false,
              label: `Ring Gate ${i + 1}`
            });
          }
          break;
        }
        case 'race': {
          const count = numRings > 0 ? numRings : 6;
          for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            const dist = island.r * (0.4 + 0.3 * Math.sin(i * 1.5));
            const x = island.x + Math.cos(angle) * dist;
            const z = island.z + Math.sin(angle) * dist;
            const terrainH = this.heightAt(x, z);
            const y = terrainH + 120 + rng() * 200;
            objectives.push({
              kind: 'ring',
              x: x,
              y: y,
              z: z,
              heading: angle + 1.57,
              radius: 26,
              done: false,
              label: `Race Gate ${i + 1}`
            });
          }
          break;
        }
        case 'post': {
          const px = island.port ? island.port.x : (island.x + island.r * 0.4);
          const pz = island.port ? island.port.z : (island.z + island.r * 0.4);
          
          const startX = island.x + Math.cos(rw.heading + Math.PI) * (island.r * 1.0);
          const startZ = island.z + Math.sin(rw.heading + Math.PI) * (island.r * 1.0);

          for (let i = 0; i < 3; i++) {
            const t = (i + 1) / 4;
            const rx = startX + (px - startX) * t;
            const rz = startZ + (pz - startZ) * t;
            const terrainH = this.heightAt(rx, rz);
            const y = terrainH + 120 + rng() * 200;
            objectives.push({
              kind: 'ring',
              x: rx,
              y: y,
              z: rz,
              heading: Math.atan2(pz - startZ, px - startX),
              radius: 34,
              done: false,
              label: `Lead-in Ring ${i + 1}`
            });
          }

          const dropTerrain = this.heightAt(px, pz);
          objectives.push({
            kind: 'drop',
            x: px,
            y: dropTerrain,
            z: pz,
            heading: 0,
            radius: 90,
            done: false,
            label: 'Cargo Drop Zone'
          });
          break;
        }
        case 'rescue': {
          const angle = rng() * Math.PI * 2;
          const dist = island.r * 0.9;
          const bx = island.x + Math.cos(angle) * dist;
          const bz = island.z + Math.sin(angle) * dist;

          for (let i = 0; i < 2; i++) {
            const t = (i + 1) / 3;
            const rx = rw.x + (bx - rw.x) * t;
            const rz = rw.z + (bz - rw.z) * t;
            const terrainH = this.heightAt(rx, rz);
            const y = terrainH + 120 + rng() * 200;
            objectives.push({
              kind: 'ring',
              x: rx,
              y: y,
              z: rz,
              heading: Math.atan2(bz - rw.z, bx - rw.x),
              radius: 34,
              done: false,
              label: `Search Ring ${i + 1}`
            });
          }

          objectives.push({
            kind: 'rescue',
            x: bx,
            y: 0,
            z: bz,
            heading: angle,
            radius: 70,
            done: false,
            label: 'Stranded Boat Rescue'
          });
          break;
        }
        case 'landing': {
          for (let i = 0; i < 3; i++) {
            const distAhead = (3 - i) * 180;
            const rx = rw.x - Math.cos(rw.heading) * distAhead;
            const rz = rw.z - Math.sin(rw.heading) * distAhead;
            const terrainH = this.heightAt(rx, rz);
            const y = terrainH + 120 + rng() * 200;
            objectives.push({
              kind: 'ring',
              x: rx,
              y: y,
              z: rz,
              heading: rw.heading,
              radius: 34,
              done: false,
              label: `Landing Approach ${i + 1}`
            });
          }

          objectives.push({
            kind: 'runway',
            island: sortieObj.island !== undefined ? sortieObj.island : islandIdx,
            islandIndex: islandIdx,
            x: rw.x,
            y: rw.elev,
            z: rw.z,
            heading: rw.heading,
            length: rw.length,
            width: rw.width,
            radius: rw.length * 0.5,
            done: false,
            label: `Runway Landing (${island.name || 'Island'})`
          });
          break;
        }
        case 'photo': {
          for (let i = 0; i < 3; i++) {
            let x, z, name, y;
            if (i === 0) {
              x = island.x; z = island.z;
              y = this.heightAt(x, z);
              name = `${island.name || 'Island'} Peak`;
            } else if (i === 1) {
              x = rw.x; z = rw.z;
              y = rw.elev;
              name = `${island.name || 'Island'} Airfield`;
            } else {
              const angle = rng() * Math.PI * 2;
              const dist = island.r * 0.5;
              x = island.x + Math.cos(angle) * dist;
              z = island.z + Math.sin(angle) * dist;
              y = this.heightAt(x, z);
              name = `${island.name || 'Island'} Caldera Rim`;
            }
            objectives.push({
              kind: 'photo',
              x: x,
              y: Math.max(y + 40, 50),
              z: z,
              heading: 0,
              radius: 100,
              done: false,
              name: name,
              label: `Photograph: ${name}`
            });
          }
          break;
        }
        case 'survey': {
          for (let i = 0; i < 5; i++) {
            const angle = (i / 5) * Math.PI * 2 + rng() * 0.5;
            const dist = island.r * (0.2 + 0.6 * rng());
            const x = island.x + Math.cos(angle) * dist;
            const z = island.z + Math.sin(angle) * dist;
            const terrainH = this.heightAt(x, z);
            const y = terrainH + 120 + rng() * 200;
            objectives.push({
              kind: 'survey',
              x: x,
              y: y,
              z: z,
              heading: 0,
              radius: 120,
              done: false,
              label: `Survey Point ${i + 1}`
            });
          }
          break;
        }
        case 'storm': {
          for (let i = 0; i < 6; i++) {
            const angle = (i / 6) * Math.PI * 2 + rng() * 0.2;
            const dist = island.r * (0.1 + 0.3 * rng());
            const x = island.x + Math.cos(angle) * dist;
            const z = island.z + Math.sin(angle) * dist;
            const terrainH = this.heightAt(x, z);
            const y = terrainH + 120 + rng() * 200;
            objectives.push({
              kind: 'ring',
              x: x,
              y: y,
              z: z,
              heading: angle,
              radius: 34,
              done: false,
              label: `Ash Ring ${i + 1}`
            });
          }
          objectives.push({
            kind: 'runway',
            island: sortieObj.island !== undefined ? sortieObj.island : islandIdx,
            islandIndex: islandIdx,
            x: rw.x,
            y: rw.elev,
            z: rw.z,
            heading: rw.heading,
            length: rw.length,
            width: rw.width,
            radius: rw.length * 0.5,
            done: false,
            label: `Storm Escape Runway (${island.name || 'Island'})`
          });
          break;
        }
        default: {
          const count = numRings > 0 ? numRings : 5;
          for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            const x = island.x + Math.cos(angle) * island.r * 0.5;
            const z = island.z + Math.sin(angle) * island.r * 0.5;
            const terrainH = this.heightAt(x, z);
            const y = terrainH + 120 + rng() * 200;
            objectives.push({
              kind: 'ring',
              x: x,
              y: y,
              z: z,
              heading: angle,
              radius: 34,
              done: false,
              label: `Gate ${i + 1}`
            });
          }
          break;
        }
      }

      return objectives;
    }
  };
})();
