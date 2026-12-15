// sim.js
// - Simulation tick wrapper (movement/attack/collision orchestration)
// - Tick functions are injected via refs to avoid DOM dependencies.

(function (global) {
  "use strict";

  const OUSim = global.OUSim || (global.OUSim = {});

  OUSim.create = function create(refs) {
    const r = refs || {};

    const buildings = r.buildings || [];
    const units = r.units || [];
    const bullets = r.bullets || [];
    const flashes = r.flashes || [];
    const impacts = r.impacts || [];
    const explored = r.explored || [];
    const visible = r.visible || [];
    const fires = r.fires || [];
    const healMarks = r.healMarks || [];
    const casings = r.casings || [];
    const traces = r.traces || [];
    const missileTrailFades = r.missileTrailFades || [];

    const TEAM = r.TEAM || {};
    const POWER = r.POWER || {};
    const DEFENSE = r.DEFENSE || {};
    const BUILD = r.BUILD || {};
    const UNIT = r.UNIT || {};
    const occAll = r.occAll || null;
    const occInf = r.occInf || null;
    const occVeh = r.occVeh || null;
    const occAnyId = r.occAnyId || null;
    const occId = occAnyId;
    const occTeam = r.occTeam || null;
    const occResId = r.occResId || null;
    const infSlotNext0 = r.infSlotNext0 || null;
    const infSlotNext1 = r.infSlotNext1 || null;
    const infSlotMask0 = r.infSlotMask0 || null;
    const infSlotMask1 = r.infSlotMask1 || null;
    const INF_SLOT_MAX = r.INF_SLOT_MAX || 4;
    const terrain = r.terrain || [];
    const treeHp = r.treeHp || null;
    const TILE = r.TILE || 48;
    const WORLD_W = r.WORLD_W || 0;
    const WORLD_H = r.WORLD_H || 0;
    const MAP_W = r.MAP_W || 0;
    const MAP_H = r.MAP_H || 0;
    const state = r.state || {};
    const ore = r.ore || [];
    const isGem = r.isGem || null;

    const clamp = r.clamp;
    const rnd = r.rnd;
    const getFogEnabled = r.getFogEnabled;
    const getPowerFactor = r.getPowerFactor;
    const isUnderPower = r.isUnderPower;
    const getEntityById = r.getEntityById;
    const dist2 = r.dist2;
    const worldVecToDir8 = r.worldVecToDir8;
    const worldToIso = r.worldToIso;
    const isoToWorld = r.isoToWorld;
    const tileOfX = r.tileOfX;
    const tileOfY = r.tileOfY;
    const tileToWorldCenter = r.tileToWorldCenter;
    const inMap = r.inMap;
    const idx = r.idx;

    let _aliveCache = [];
    const UNIT_GRID_CELL = 128;
    let _unitGridW = 0, _unitGridH = 0;
    const _unitGrid = [[], []]; // [team][cellIdx] -> unit[]

    const UNIT_GRID_MIN_UNITS = 10; // 그리드 활성화 최소 유닛 수 (대규모 교전 시 findNearest 비용 절감)
    function buildUnitSpatialGrid(){
      if (WORLD_W<=0 || WORLD_H<=0 || units.length < UNIT_GRID_MIN_UNITS) return;
      const gW = Math.ceil(WORLD_W / UNIT_GRID_CELL) || 1;
      const gH = Math.ceil(WORLD_H / UNIT_GRID_CELL) || 1;
      if (gW !== _unitGridW || gH !== _unitGridH){
        _unitGridW = gW; _unitGridH = gH;
        const n = gW * gH;
        for (let t=0; t<2; t++){
          _unitGrid[t].length = n;
          for (let i=0; i<n; i++) _unitGrid[t][i] = [];
        }
      } else {
        for (let t=0; t<2; t++) for (let i=0; i<gW*gH; i++) _unitGrid[t][i].length = 0;
      }
      for (const u of units){
        if (!u.alive || u.inTransport) continue;
        const t = (u.team===TEAM.PLAYER) ? TEAM.PLAYER : TEAM.ENEMY;
        if (t!==0 && t!==1) continue;
        const cx = Math.max(0, Math.min(gW-1, (u.x / UNIT_GRID_CELL)|0));
        const cy = Math.max(0, Math.min(gH-1, (u.y / UNIT_GRID_CELL)|0));
        const ci = cy * gW + cx;
        _unitGrid[t][ci].push(u);
      }
    }
    const spawnTrailPuff = r.spawnTrailPuff;
    const spawnDmgSmokePuff = r.spawnDmgSmokePuff;
    const crushIndex = global.OUCrushIndex.create({units,UNIT,TEAM,TILE,state,tileOfX,tileOfY,dist2});
    const crushInfantry = crushIndex.crush;
    const captureBuilding = r.captureBuilding;
    const buildOcc = r.buildOcc;
    const tileToWorldSubslot = r.tileToWorldSubslot;
    const snapWorldToTileCenter = r.snapWorldToTileCenter;
    const getMoveSpeed = r.getMoveSpeed || (u => u.speed || 80);

    const isBlockedWorldPoint = r.isBlockedWorldPointEx;
    const _advanceTurnState = r._advanceTurnState;
    const _turnStepTowardTurret = r._turnStepTowardTurret;
    const _turretTurnFrameNum = r._turretTurnFrameNum;
    const boardUnitIntoIFV = r.boardUnitIntoIFV;
    const applyDamage = r.applyDamage;
    const _v = (typeof window !== "undefined" && window.__ou_veterancy) || null;
    const getVeteranCombat = r.getVeteranCombat || (_v && _v.getVeteranCombat) || (() => 1);
    const getVeteranROF = r.getVeteranROF || (_v && _v.getVeteranROF) || (() => 1);
    const applyEliteHeal = r.applyEliteHeal || (_v && _v.applyEliteHeal) || (() => {});
    const isWalkableTile = r.isWalkableTile;
    const updateExplosions = r.updateExplosions;
    const OUFlowField = (typeof window !== "undefined" && window.OUFlowField) || null;
    const updateDebris = r.updateDebris;

    function recordKill(team, opts) {
      if (team != null && state.stats) {
        state.stats.kills[team] = (state.stats.kills[team] || 0) + 1;
        const m = state.stats.mvp;
        if (m && opts) {
          const isVeh = opts.targetKind && ["tank", "ifv", "launcher", "harvester", "mcv"].includes(opts.targetKind);
          const isInf = opts.targetCls === "inf" || (opts.targetKind && ["infantry", "engineer", "sniper"].includes(opts.targetKind));
          if (isVeh) m.vehicleKills[team] = (m.vehicleKills[team] || 0) + 1;
          if (isInf && opts.sniperKill) m.sniperInfantryKills[team] = (m.sniperInfantryKills[team] || 0) + 1;
        }
      }
    }
    function recordLoss(team) {
      if (team != null && state.stats) state.stats.losses[team] = (state.stats.losses[team] || 0) + 1;
    }
    function recordConstruction(team, kind) {
      if (team != null && state.stats) {
        state.stats.construction[team] = (state.stats.construction[team] || 0) + 1;
        if (kind === "turret" && state.stats.mvp) state.stats.mvp.turretBuilt[team] = (state.stats.mvp.turretBuilt[team] || 0) + 1;
      }
    }
    function recordCapture(team) {
      if (team != null && state.stats && state.stats.mvp) state.stats.mvp.engineerCaptures[team] = (state.stats.mvp.engineerCaptures[team] || 0) + 1;
    }
    function recordProduction(team, kind) {
      if (team != null && state.stats && state.stats.mvp) {
        const m = state.stats.mvp;
        if (["infantry", "engineer", "sniper"].includes(kind)) m.infantryProduced[team] = (m.infantryProduced[team] || 0) + 1;
        if (["tank", "ifv", "launcher"].includes(kind)) m.armorProduced[team] = (m.armorProduced[team] || 0) + 1;
      }
    }

    function segIntersectsCircle(ax,ay,bx,by, cx,cy, r){
      // segment AB to circle C
      const vx = bx-ax, vy = by-ay;
      const wx = cx-ax, wy = cy-ay;
      const c1 = vx*wx + vy*wy;
      if (c1 <= 0){
        const d2 = (cx-ax)*(cx-ax) + (cy-ay)*(cy-ay);
        return d2 <= r*r;
      }
      const c2 = vx*vx + vy*vy;
      if (c2 <= c1){
        const d2 = (cx-bx)*(cx-bx) + (cy-by)*(cy-by);
        return d2 <= r*r;
      }
      const b = c1 / c2;
      const px = ax + b*vx, py = ay + b*vy;
      const d2 = (cx-px)*(cx-px) + (cy-py)*(cy-py);
      return d2 <= r*r;
    }

    function segIntersectsAABB(ax,ay,bx,by, x0,y0,x1,y1){
      // Liang-Barsky
      const dx = bx-ax, dy = by-ay;
      let t0 = 0, t1 = 1;
      const p = [-dx, dx, -dy, dy];
      const q = [ax-x0, x1-ax, ay-y0, y1-ay];
      for (let i=0;i<4;i++){
        const pi = p[i], qi = q[i];
        if (pi === 0){
          if (qi < 0) return false;
        } else {
          const r = qi / pi;
          if (pi < 0){
            if (r > t1) return false;
            if (r > t0) t0 = r;
          } else {
            if (r < t0) return false;
            if (r < t1) t1 = r;
          }
        }
      }
      return true;
    }

    function applyTreeDamageInRadius(x, y, radius) {
      if (!treeHp || !MAP_W || !MAP_H || !TILE) return;
      const r2 = radius * radius;
      const half = TILE / 2;
      for (let ty = Math.max(0,Math.floor((y-radius)/TILE)); ty <= Math.min(MAP_H-1,Math.floor((y+radius)/TILE)); ty++) {
        for (let tx = Math.max(0,Math.floor((x-radius)/TILE)); tx <= Math.min(MAP_W-1,Math.floor((x+radius)/TILE)); tx++) {
          const cx = tx * TILE + half, cy = ty * TILE + half;
          if (dist2(x, y, cx, cy) > r2) continue;
          const i = idx(tx, ty);
          if (treeHp[i] > 0) treeHp[i] -= 1;
        }
      }
    }

    function applyAreaDamageAt(x,y, radius, dmg, srcId=null, srcTeam=null, isExplosive=false, quietHit=false, direct=null){
      const r2 = radius*radius;
      const iterUnitsInRadius = (list)=>{
        for (const u of list){
          if (!u.alive || u.inTransport || u.hidden) continue;
          if (dist2(x,y,u.x,u.y) <= r2) applyDamage(u, dmg, srcId, srcTeam, quietHit);
        }
      };
      if (_unitGridW>0 && _unitGridH>0){
        const gW=_unitGridW, gH=_unitGridH;
        const cx0=(x/UNIT_GRID_CELL)|0, cy0=(y/UNIT_GRID_CELL)|0;
        const cr=Math.ceil(radius/UNIT_GRID_CELL)||1;
        for (let t=0; t<2; t++){
          for (let dy=-cr; dy<=cr; dy++){
            for (let dx=-cr; dx<=cr; dx++){
              const cx=cx0+dx, cy=cy0+dy;
              if (cx<0||cx>=gW||cy<0||cy>=gH) continue;
              iterUnitsInRadius(_unitGrid[t][cy*gW+cx]||[]);
            }
          }
        }
      } else {
        for (const u of units) iterUnitsInRadius([u]);
      }
      for (const b of buildings){
        if (!b.alive || b.civ) continue;
        if (dist2(x,y,b.x,b.y) <= r2 && !(b.kind==='wall' && direct===b)){
          applyDamage(b,dmg,srcId,srcTeam,quietHit,isExplosive);
        }
      }
      if (isExplosive) applyTreeDamageInRadius(x, y, radius);
    }

    // Ore/gem can be damaged by explosives; damage = weapon damage (1:1), splash falls off linearly.
    function applyOreDamageInRadius(xWorld, yWorld, radiusWorld, dmg){
      if (!ore || radiusWorld <= 0) return;
      const r2 = radiusWorld * radiusWorld;
      const half = (TILE || 48) / 2;
      const PERCENT_AT_MAX = 0.02;
      for (let ty = Math.max(0,Math.floor((yWorld-radiusWorld)/TILE)); ty <= Math.min(MAP_H-1,Math.floor((yWorld+radiusWorld)/TILE)); ty++){
        for (let tx = Math.max(0,Math.floor((xWorld-radiusWorld)/TILE)); tx <= Math.min(MAP_W-1,Math.floor((xWorld+radiusWorld)/TILE)); tx++){
          if (!inMap(tx, ty) || ore[idx(tx,ty)] <= 0) continue;
          const cx = tx * TILE + half, cy = ty * TILE + half;
          const d2 = dist2(xWorld, yWorld, cx, cy);
          if (d2 > r2) continue;
          const dist = Math.sqrt(d2);
          const factor = dist <= 0 ? 1 : Math.max(PERCENT_AT_MAX, 1 - (dist / radiusWorld) * (1 - PERCENT_AT_MAX));
          const dig = dmg * factor;
          const ii = idx(tx,ty);
          ore[ii] = Math.max(0, ore[ii] - dig);
          if (ore[ii] <= 0 && terrain) terrain[ii] = 0;
        }
      }
    }

    function applyOreDamageSingleCell(tx, ty, dmg){
      if (!ore || !inMap(tx, ty) || ore[idx(tx,ty)] <= 0) return;
      const ii = idx(tx,ty);
      ore[ii] = Math.max(0, ore[ii] - (dmg || 0));
      if (ore[ii] <= 0 && terrain) terrain[ii] = 0;
    }

    function aggroDelay(u, base){
      if (!u) return base;
      return (u.team===TEAM.ENEMY) ? Math.max(0.08, base*0.5) : base;
    }

    function canCrushInf(u){
      return !!u && (u.kind==="tank" || u.kind==="harvester" || u.kind==="mcv");
    }

    function isEnemyInf(e){
      if (!e || !e.alive) return false;
      if (BUILD[e.kind]) return false;
      return (UNIT[e.kind]?.cls==="inf");
    }

    function spawnTurretMGTracers(shooter, target){
      const queued = global.OUFieldAudio?.at('turret', shooter, TILE);
      const fx = (DEFENSE.turret && DEFENSE.turret.fx) ? DEFENSE.turret.fx : null;

      const dx = target.x - shooter.x;
      const dy = target.y - shooter.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx/d, ny = dy/d;

      const muzzle=globalThis.OUSentry.muzzle(shooter);
      const blips = fx ? fx.blips : 4;
      const gap = fx ? fx.blipGap : 0.06;

      const tracerLife = 0.055;
      const muzzleLife = 0.060;

      for (let i=0;i<blips;i++){
        const delay = i*gap;

        // turret: straight line (no shotgun spread)
        const mx = muzzle.x;
        const my = muzzle.y;

        spawnTrace(mx, my, target.x, target.y, shooter.team, {
          kind:"tmg",
          z0:muzzle.z,
          life:tracerLife,
          delay,
          fx
        });

        // strong muzzle flash (radial gradient in draw)
        flashes.push({
          sound:"turret", silent:!!queued || i!==0,
          x: muzzle.x,
          y: muzzle.y,
          z:muzzle.z,
          r: (fx ? fx.muzzleR : 42) * (0.92 + Math.random()*0.18),
          a: fx ? fx.muzzleA : 0.45,
          life: muzzleLife,
          delay
        });

        // impact sparks (small, quick)
        const sparks = 4;
        for (let k=0;k<sparks;k++){
          const ang = Math.random()*Math.PI*2;
          const spd = 120 + Math.random()*220;
          impacts.push({
            x: target.x + (Math.random()*2-1)*10,
            y: target.y + (Math.random()*2-1)*10,
            vx: Math.cos(ang)*spd,
            vy: Math.sin(ang)*spd,
            a: fx ? fx.impactA : 0.55,
            life: 0.10 + Math.random()*0.06,
            delay
          });
        }
      }
    }

    function buildingAnyExplored(viewerTeam, b){
      // Consider a building "known/visible" if any tile in its footprint is explored.
      // Using only (b.tx,b.ty) breaks for large buildings partially in fog.
      const ex = explored[viewerTeam];
      for (let ty=b.ty; ty<b.ty+b.th; ty++){
        for (let tx=b.tx; tx<b.tx+b.tw; tx++){
          if (!inMap(tx,ty)) continue;
          if (ex[idx(tx,ty)]) return true;
        }
      }
      return false;
    }

    function clearOcc(dt){
      if (!occAll || !occInf || !occVeh || !occAnyId || !occTeam || !occResId ||
          !infSlotNext0 || !infSlotNext1 || !infSlotMask0 || !infSlotMask1) return;

      occAll.fill(0);
      occInf.fill(0);
      occVeh.fill(0);
      occAnyId.fill(0);
      occTeam.fill(0);
      occResId.fill(0);
      infSlotNext0.fill(0);
      infSlotNext1.fill(0);
      infSlotMask0.fill(0);
      infSlotMask1.fill(0);
      // Rebuild reservations from units (kept in u.resTx/u.resTy)
      for (const u of units){
        if (!u.alive || u.inTransport) continue;
        if (u.resTx!=null && u.resTy!=null && inMap(u.resTx,u.resTy)){
          const ri = idx(u.resTx,u.resTy);
          if ((occResId[ri]|0)===0) occResId[ri]=u.id;
        }
      }
      for (const u of units){
        if (!u.alive || u.inTransport) continue;
        if (u.sepCd && u.sepCd>0){ u.sepCd -= dt; if (u.sepCd<=0){ u.sepCd=0; u.sepOx=0; u.sepOy=0; } }
        const tx=tileOfX(u.x), ty=tileOfY(u.y);
        if (!inMap(tx,ty)) continue;
        const i=idx(tx,ty);
        if (occAnyId[i]===0){ occAnyId[i]=u.id; occTeam[i]=u.team; }
        const cls = (UNIT[u.kind] && UNIT[u.kind].cls) ? UNIT[u.kind].cls : "";
        if (cls==="inf") {
          // Allow up to 4 infantry per tile (same-team only via canEnterTile rules)
          occInf[i] = Math.min(255, occInf[i]+1);

          // Stable per-unit sub-slot: keep the same slot while staying in the same tile.
          let mask = (u.team===0) ? infSlotMask0[i] : infSlotMask1[i];

          let slot = -1;
          if (u.subSlot!=null && u.subSlotTx===tx && u.subSlotTy===ty) slot = (u.subSlot & 3);

          // keep existing slot if free this frame, else pick first free slot.
          if (slot>=0 && ((mask >> slot) & 1)===0){
            // ok
          } else {
            slot = -1;
            for (let s=0; s<INF_SLOT_MAX; s++){
              if (((mask >> s) & 1)===0){ slot=s; break; }
            }
            if (slot<0) slot = 0;
          }

          u.subSlot = slot;
          u.subSlotTx = tx; u.subSlotTy = ty;
          mask = (mask | (1<<slot)) & 0x0F;

          if (u.team===0) infSlotMask0[i] = mask;
          else infSlotMask1[i] = mask;
        }
        else if (cls==="veh") occVeh[i] = Math.min(255, occVeh[i]+1);
        occAll[i] = Math.min(255, occAll[i]+1);
      }
    }

    function updateOccForUnitMove(u, oldTx, oldTy, newTx, newTy){
      if (!occAll || !occInf || !occVeh || !occAnyId || !occTeam || !infSlotMask0 || !infSlotMask1) return;
      if (!u.alive || u.inTransport) return;
      const cls = (UNIT[u.kind] && UNIT[u.kind].cls) ? UNIT[u.kind].cls : "";
      const oi = idx(oldTx, oldTy);
      const ni = idx(newTx, newTy);
      if (inMap(oldTx, oldTy)){
        occAll[oi] = Math.max(0, (occAll[oi]||0) - 1);
        if (cls==="inf"){
          occInf[oi] = Math.max(0, (occInf[oi]||0) - 1);
          const mask = (u.team===0) ? infSlotMask0[oi] : infSlotMask1[oi];
          const slot = (u.subSlot!=null && u.subSlotTx===oldTx && u.subSlotTy===oldTy) ? (u.subSlot & 3) : 0;
          const cleared = (mask & ~(1<<slot)) & 0x0F;
          if (u.team===0) infSlotMask0[oi] = cleared; else infSlotMask1[oi] = cleared;
        } else if (cls==="veh") occVeh[oi] = Math.max(0, (occVeh[oi]||0) - 1);
        if ((occAll[oi]||0)<=0){ occAnyId[oi]=0; occTeam[oi]=0; }
      }
      if (inMap(newTx, newTy)){
        if ((occAnyId[ni]||0)===0){ occAnyId[ni]=u.id; occTeam[ni]=u.team; }
        if (cls==="inf"){
          occInf[ni] = Math.min(255, (occInf[ni]||0) + 1);
          let mask = (u.team===0) ? infSlotMask0[ni] : infSlotMask1[ni];
          let slot = -1;
          if (u.navSlot!=null && u.navSlotTx===newTx && u.navSlotTy===newTy && !(mask & (1<<u.navSlot))) slot=u.navSlot;
          else if (u.subSlot!=null && u.subSlotTx===newTx && u.subSlotTy===newTy && ((mask>>(u.subSlot&3))&1)===0) slot = (u.subSlot&3);
          if (slot<0){ for (let s=0;s<4;s++){ if (((mask>>s)&1)===0){ slot=s; break; } } if (slot<0) slot=0; }
          u.subSlot=slot; u.subSlotTx=newTx; u.subSlotTy=newTy;
          mask=(mask|(1<<slot))&0x0F;
          if (u.team===0) infSlotMask0[ni]=mask; else infSlotMask1[ni]=mask;
        } else if (cls==="veh") occVeh[ni] = Math.min(255, (occVeh[ni]||0) + 1);
        occAll[ni] = Math.min(255, (occAll[ni]||0) + 1);
      }
    }

    function tickTurrets(dt){
      const C=globalThis.OUSentry,spec=DEFENSE.turret;
      for(const b of buildings){
        if(!b.alive||b.civ||b.kind!=='turret')continue;
        b.shootCd=Math.max(0,(b.shootCd||0)-dt);
        if(!C.complete(b,state.t))continue;
        if(POWER.turretUse>0&&isUnderPower?.(b.team))continue;
        let target=null,ground=false;
        if(b.forceFire?.mode==='pos'){target=b.forceFire;ground=true;}
        else if(b.forceFire?.mode==='id'){
          target=getEntityById(b.forceFire.id);
          if(!target?.alive||target.attackable===false){b.forceFire=null;target=null;}
        }else{
          const valid=t=>{
            if(!t?.alive||t.team!==(b.team===TEAM.PLAYER?TEAM.ENEMY:TEAM.PLAYER)||t.civ||t.attackable===false||t.inTransport||t.hidden||t.cloaked)return false;
            const tx=tileOfX(t.x),ty=tileOfY(t.y);
            return dist2(b.x,b.y,t.x,t.y)<=spec.range*spec.range&&inMap(tx,ty)&&visible[b.team][idx(tx,ty)];
          };
          target=getEntityById(b.sentryTarget);
          if(!valid(target))target=null;
          b._scanCd=(b._scanCd||0)-dt;
          if(b._scanCd<=0){
            b._scanCd=.15;let best=target?dist2(b.x,b.y,target.x,target.y):Infinity;
            for(const t of units){if(!valid(t))continue;const d=dist2(b.x,b.y,t.x,t.y);if(d<best){best=d;target=t;}}
            b.sentryTarget=target?.id??null;
          }
        }
        if(!target||dist2(b.x,b.y,target.x,target.y)>spec.range*spec.range)continue;
        if(!C.aim(b,target.x,target.y,dt)||b.shootCd>0)continue;
        b.shootCd=spec.rofBase;
        b.lastShotAt=state.t;b.shotSerial=(b.shotSerial||0)+1;
        const cover=global.OUWall.intercept(buildings,b,target,TILE);
        spawnTurretMGTracers(b,cover||target);
        if(cover)continue;
        if(ground)applyAreaDamageAt?.(target.x,target.y,18,Math.max(1,spec.dmg*.35),b.id,b.team);
        else applyDamage?.(target,UNIT[target.kind]?.cls==='inf'?(spec.dmgInf??spec.dmg):spec.dmg,b.id,b.team);
      }
    }

    // Bullet-unit collision using spatial grid when available (O(cells) vs O(units))
    function findUnitHitForBullet(bx, by, checkRadius, enemyTeam, hitTest){
      const iter = (list)=>{
        for (const u of list){
          if (!u.alive || u.team!==enemyTeam || u.inTransport || u.hidden) continue;
          const tx=tileOfX(u.x), ty=tileOfY(u.y);
          if (enemyTeam===TEAM.ENEMY && inMap(tx,ty) && !explored[TEAM.PLAYER][idx(tx,ty)]) continue;
          if (hitTest(u)) return u;
        }
        return null;
      };
      if (_unitGridW>0 && _unitGridH>0 && enemyTeam>=0 && enemyTeam<=1){
        const gW=_unitGridW, gH=_unitGridH;
        const cx0=(bx/UNIT_GRID_CELL)|0, cy0=(by/UNIT_GRID_CELL)|0;
        const cr=Math.ceil(checkRadius/UNIT_GRID_CELL)||1;
        for (let dy=-cr; dy<=cr; dy++){
          for (let dx=-cr; dx<=cr; dx++){
            const cx=cx0+dx, cy=cy0+dy;
            if (cx<0||cx>=gW||cy<0||cy>=gH) continue;
            const hit=iter(_unitGrid[enemyTeam][cy*gW+cx]||[]);
            if (hit) return hit;
          }
        }
        return null;
      }
      for (const u of units){
        const h=iter([u]);
        if (h) return h;
      }
      return null;
    }

    const rocket=global.OURocket;
    function launch(u,x,y,targetId,dt){
      u.path=null;u.pathI=0;u.flowGoal=null;u.vx=u.vy=0;
      u.holdAttack=true;u.stuckTime=0;
      const b=rocket.prepare(u,x,y,targetId,dt,worldVecToDir8);
      if(!b)return;
      u.shootCd=u.rof*getVeteranROF(u);
      bullets.push(b);
      const tail=rocket.tail(b);
      const silent=!!global.OUFieldAudio?.at('ifv',tail);
      flashes.push({...tail,fx:'ifv',team:u.team,silent,r:41,life:.19,maxLife:.19,delay:0});
    }
    function land(b){
      const {x,y,dmg,ownerId,team}=b;
      missileTrailFades.push({rocket:true,trail:b.trail,ownerId,age:b.age,life:rocket.smokeLife});
      const silent=!!global.OUFieldAudio?.at('missileHit',b);
      flashes.push({fx:'impact',sound:'missileHit',silent,team,x,y,r:108,life:.24,maxLife:.24,delay:0});
      if(global.FX?.explosions){
        const blast=global.OUStructureFX.createVehicle({x,y,id:ownerId,r:66});
        blast.silent=true;global.FX.explosions.push(blast);
      }
      applyAreaDamageAt(x,y,rocket.splash,dmg,ownerId,team,true,false);
      applyOreDamageInRadius(x,y,rocket.splash,dmg);
    }

    function tickBullets(dt){
      // Fade out persisted missile trails
      for (let i = missileTrailFades.length - 1; i >= 0; i--){
        const m = missileTrailFades[i];
        m.life -= dt;
        if (m.life <= 0) missileTrailFades.splice(i, 1);
      }

      // bullets + shells

      function explodeMissile(bl, ix, iy){
        // Persist trail for fade-out (잔상이 뿅 사라지는 버그 수정)
        if (bl._trail && bl._trail.length >= 2){
          missileTrailFades.push({ trail: bl._trail.slice(), team: bl.team, life: 0.35 });
        }
        // impact FX (missile)
        const queued = global.OUFieldAudio?.at('missileHit', {x:ix,y:iy});
        flashes.push({fx:'impact', sound:'missileHit', silent:!!queued, team:bl.team, missile:true, maxLife:.10, x: ix, y: iy, r: 44 + Math.random()*10, life: 0.10, delay: 0});
        for (let k=0;k<6;k++){
          const ang = Math.random()*Math.PI*2;
          const spd = 70 + Math.random()*160;
          impacts.push({x:ix,y:iy,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd,life:0.20,delay:0});
        }

        let direct=null;
        // direct hit + splash
        const t = (bl.tid!=null) ? getEntityById(bl.tid) : null;
        if (t && t.alive && t.attackable!==false && t.team!==bl.team){
          // If we have an explicit hit target, always apply direct damage.
          direct=t;applyDamage?.(t,bl.dmg||0,bl.ownerId,bl.team,false,true);
        } else {
          // Fallback: if no explicit target id, still allow edge/side hits on buildings
          const enemyTeam = bl.team===TEAM.PLAYER ? TEAM.ENEMY : TEAM.PLAYER;
          for (const b of buildings){
            if (!b.alive || b.team!==enemyTeam) continue;
            if (b.attackable===false) continue;
            const x0=b.x-b.w/2-2, y0=b.y-b.h/2-2;
            const x1=x0+b.w+4, y1=y0+b.h+4;
            if (ix>=x0 && ix<=x1 && iy>=y0 && iy<=y1){
              direct=b;applyDamage?.(b,bl.dmg||0,bl.ownerId,bl.team,false,true);
              break;
            }
          }
        }

        // splash (units/buildings); 폭발형이라 나무도 피격
        if (applyAreaDamageAt) applyAreaDamageAt(ix, iy, 38, (bl.dmg||0)*0.45, bl.ownerId, bl.team, true,false,direct);
        // Missile damages ore/gem in radius, linear falloff.
        applyOreDamageInRadius(ix, iy, 38, bl.dmg||0);
      }


      for (let i=bullets.length-1;i>=0;i--){
        const bl = bullets[i];
        if(bl.kind==='rocketFlight'){
          if(rocket.advance(bl,dt)){bullets.splice(i,1);land(bl);}
          continue;
        }
        if (bl.kind==="shell"){
          // track moving target so shells can actually hit infantry
          if (bl.tid){
            const tEnt = getEntityById(bl.tid);
            if (tEnt && tEnt.alive){ bl.x1 = tEnt.x; bl.y1 = tEnt.y; }
          }
          bl.t += dt / (bl.dur||0.25);
          const t = Math.min(1, bl.t);
          bl.x = bl.x0 + (bl.x1 - bl.x0)*t;
          bl.y = bl.y0 + (bl.y1 - bl.y0)*t;

          if (t >= 1){
            // impact at destination
            let hit=null;

            // Friendly-fire support (CTRL force-attack testing)
            if (bl.tid && (bl.allowFriendly||getEntityById(bl.tid)?.kind==='wall')){
              const tEnt = getEntityById(bl.tid);
              if (tEnt && tEnt.alive && !tEnt.inTransport && !tEnt.hidden){
                hit = tEnt;
              }
            }

            const enemyTeam = bl.team===TEAM.PLAYER ? TEAM.ENEMY : TEAM.PLAYER;

            if (!hit){
              hit = findUnitHitForBullet(bl.x, bl.y, 40, enemyTeam, (u)=>
                dist2(bl.x, bl.y, u.x, u.y) <= (u.r+10)*(u.r+10));
              // buildings
              if (!hit){
                for (const b of buildings){
                  if (!b.alive || b.team!==enemyTeam) continue;
                  if (b.attackable===false) continue;
                  if (enemyTeam===TEAM.ENEMY){
                    if (!buildingAnyExplored(TEAM.PLAYER,b)) continue;
                  }
                  const x0=b.x-b.w/2, y0=b.y-b.h/2;
                  if (bl.x>=x0-8 && bl.x<=x0+b.w+8 && bl.y>=y0-8 && bl.y<=y0+b.h+8){ hit=b; break; }
                }
              }
            }

            // dmg bonus: tank
            let dmg = bl.dmg;
            const owner = getEntityById(bl.ownerId);
            if (owner && owner.kind==="tank"){
              // slightly reduced vs infantry
              if (hit && hit.cls==="inf") dmg *= 0.70;
              // modest bonus vs vehicles/buildings
              if (hit && (BUILD[hit.kind] || hit.kind==="tank")) dmg *= 1.15;
            }

            if (hit) applyDamage(hit,dmg,bl.ownerId,bl.team,false,true);
            if (bl.groundSplashDmg) applyAreaDamageAt(bl.x,bl.y,22,bl.groundSplashDmg,bl.ownerId,bl.team,false);

            // impact FX (reduced when FX count high)
            const fxHeavy = (flashes.length + impacts.length) > 80;
            const queued = global.OUFieldAudio?.at('shellHit', bl);
            flashes.push({fx:'impact', sound:'shellHit', silent:!!queued, maxLife:.10, x: bl.x, y: bl.y, r: 48 + Math.random()*10, life: 0.10, delay: 0});
            for (let k=0;k<(fxHeavy?2:6);k++){
              const ang = Math.random()*Math.PI*2;
              const spd = 60 + Math.random()*140;
              impacts.push({x:bl.x,y:bl.y,vx:Math.cos(ang)*spd,vy:Math.sin(ang)*spd,life:0.22,delay:0});
            }

            // 경전차 포탄: 폭발 반경 내 나무 1회 피격 (RA2 스타일)
            if (applyTreeDamageInRadius) applyTreeDamageInRadius(bl.x, bl.y, 22);
            // Tank shell damages ore/gem at impact cell (weapon damage = ore credit loss 1:1)
            try{
              const owner2 = getEntityById(bl.ownerId);
              if (owner2 && owner2.kind==="tank"){
                const txi=(bl.x/TILE)|0, tyi=(bl.y/TILE)|0;
                applyOreDamageSingleCell(txi, tyi, dmg||0);
              }
            }catch(_e){}

            bullets.splice(i,1);
          }
          continue;
        }

        // normal bullet (linear)
        bl.life -= dt;
        const px = bl.x, py = bl.y;

        if (bl.kind==="missile"){
          if (bl.tid){
            const tgt = getEntityById(bl.tid);
            if (tgt && tgt.alive){
              const dx = tgt.x - bl.x, dy = tgt.y - bl.y;
              const d = Math.hypot(dx,dy) || 1;
              const ROT = 0.14;
              const spd = Math.hypot(bl.vx,bl.vy) || (bl.sp ?? 1350);
              const nx = dx/d, ny = dy/d;
              bl.vx += (nx*spd - bl.vx) * ROT;
              bl.vy += (ny*spd - bl.vy) * ROT;
            }
          }
          if (bl.vz!=null){
            bl.z = (bl.z||0) + bl.vz*dt;
            bl.vz -= 380*dt;
            if (bl.z < 0){ bl.z = 0; bl.vz = 0; }
          }
        }

        bl.x += bl.vx*dt;
        bl.y += bl.vy*dt;

        if (bl.kind==="missile"){
          if (!bl._trail) bl._trail = [];
          bl._trail.push({x:bl.x, y:bl.y, z:bl.z||0});
          if (bl._trail.length > 18) bl._trail.shift();
        }

        // Swept collision for missiles to prevent tunneling through buildings at high speed.
        if (bl.kind==="missile"){
          const enemyTeam = bl.team===TEAM.PLAYER ? TEAM.ENEMY : TEAM.PLAYER;
          const segLen = Math.hypot(bl.x-px, bl.y-py) || 1;
          let hit = findUnitHitForBullet((px+bl.x)/2, (py+bl.y)/2, segLen/2 + 25, enemyTeam, (u)=>{
            const rr = (u.r||18) + 3;
            return segIntersectsCircle(px, py, bl.x, bl.y, u.x, u.y, rr);
          });
          if (!hit){
            for (const b of buildings){
              if (!b.alive||b.team!==enemyTeam) continue;
              if (b.attackable===false) continue;
              if (enemyTeam===TEAM.ENEMY){
                if (!buildingAnyExplored(TEAM.PLAYER,b)) continue;
              }
              const x0=b.x-b.w/2-2, y0=b.y-b.h/2-2;
              const x1=x0+b.w+4, y1=y0+b.h+4;
              if (segIntersectsAABB(px,py, bl.x,bl.y, x0,y0,x1,y1)){ hit=b; break; }
            }
          }
          if (hit){
            bl.tid = hit.id;
            explodeMissile(bl, bl.x, bl.y);
            bullets.splice(i,1);
            continue;
          }
          // 목표 지점(bl.tx,bl.ty) 근접 시 즉시 폭발 → 궤적이 공격 타일에서 끝남
          if (bl.tx!=null && bl.ty!=null && !bl.tid){
            const d2 = (bl.tx-bl.x)**2 + (bl.ty-bl.y)**2;
            if (d2 < 30*30){
              explodeMissile(bl, bl.tx, bl.ty);
              bullets.splice(i,1);
              continue;
            }
          }
        }

        if (bl.life<=0){
          if (bl.kind==="missile"){
            const ix = (bl.tx??bl.x), iy = (bl.ty??bl.y);
            explodeMissile(bl, ix, iy);
          }
          bullets.splice(i,1); continue;
        }

        const enemyTeam = bl.team===TEAM.PLAYER ? TEAM.ENEMY : TEAM.PLAYER;
        let hit = findUnitHitForBullet(bl.x, bl.y, 25, enemyTeam, (u)=>
          dist2(bl.x, bl.y, u.x, u.y) <= (u.r||8)*(u.r||8));
        if (!hit){
          for (const b of buildings){
            if (!b.alive||b.team!==enemyTeam) continue;
            if (b.attackable===false) continue;
            if (enemyTeam===TEAM.ENEMY){
              if (!buildingAnyExplored(TEAM.PLAYER,b)) continue;
            }
            const x0=b.x-b.w/2, y0=b.y-b.h/2;
            if (bl.x>=x0 && bl.x<=x0+b.w && bl.y>=y0 && bl.y<=y0+b.h){ hit=b; break; }
          }
        }
        if (hit){
          if (bl.kind==="missile"){
            bl.tid = hit.id;
            explodeMissile(bl, bl.x, bl.y);
            bullets.splice(i,1);
            continue;
          }
          let dmg = bl.dmg;
          const owner = getEntityById(bl.ownerId);
          if (owner && owner.kind==="tank"){
            if (BUILD[hit.kind] || hit.kind==="tank") dmg *= 1.25;
          }
          if (applyDamage) applyDamage(hit, dmg, bl.ownerId, bl.team, false);
          bullets.splice(i,1);
        }
      }
      for (let i=impacts.length-1;i>=0;i--){
        const p = impacts[i];
        p.delay = (p.delay||0) - dt;
        if (p.delay > 0) continue;
        p.life -= dt;
        p.x += p.vx*dt;
        p.y += p.vy*dt;
        // quick drag
        p.vx *= (1 - Math.min(1, dt*7.5));
        p.vy *= (1 - Math.min(1, dt*7.5));
        if (p.life<=0) impacts.splice(i,1);
      }
      // Use the same damage threshold as the artwork.
      for (const b of buildings){
        if (b.attackable===false||b.kind==='wall') continue;
        // The wrecked artwork already burns: no loose embers on top of it.
        if (window.OUBuildingCondition.damaged(b) && !window.OUTank3D?.showsFire?.(b)){
          b._fireAcc = (b._fireAcc||0) + dt;
          if (b._fireAcc >= 0.08){
            b._fireAcc = 0;
            const tw = (b.tw||1), th = (b.th||1);
            // spawn near the roof area
            const rx = (Math.random()-0.5) * tw * TILE * 0.55;
            const ry = (Math.random()-0.5) * th * TILE * 0.55;
            fires.push({
              x: b.x + rx, y: b.y + ry,
              vx: (Math.random()*2-1)*12,
              vy: (Math.random()*2-1)*12,
              rise: 18 + Math.random()*26,
              life: 0.55 + Math.random()*0.35
            });
          }
        } else {
          b._fireAcc = 0;
        }
      }

      for (let i=fires.length-1;i>=0;i--){
        const f = fires[i];
        f.life -= dt;
        if (f.life<=0){ fires.splice(i,1); continue; }
        f.x += f.vx*dt; f.y += f.vy*dt;
        f.rise *= (1 - Math.min(1, dt*2.5));
      }

      if (updateExplosions) updateExplosions(dt);
      if (updateDebris) updateDebris(dt);

      for (let i=healMarks.length-1;i>=0;i--){
        const h = healMarks[i];
        h.life -= dt;
        if (h.life<=0) healMarks.splice(i,1);
      }

      // shell casings physics (simple hop + fall)
      for (let i=casings.length-1;i>=0;i--){
        const c = casings[i];
        c.delay = (c.delay||0) - dt;
        if (c.delay > 0) continue;

        c.life -= dt;
        c.x += c.vx*dt;
        c.y += c.vy*dt;

        // gravity on z
        c.vz -= 820*dt;
        c.z += c.vz*dt;

        // ground bounce
        if (c.z < 0){
          c.z = 0;
          c.vz *= -0.42;
          c.vx *= 0.78;
          c.vy *= 0.78;
        }

        // air/ground drag
        c.vx *= (1 - Math.min(1, dt*1.6));
        c.vy *= (1 - Math.min(1, dt*1.6));
        c.rot += (c.vx*0.003 + c.vy*0.003);

        if (c.life<=0) casings.splice(i,1);
      }

      for (let i=traces.length-1;i>=0;i--){
        traces[i].delay = (traces[i].delay||0) - dt;
        if (traces[i].delay > 0) continue;
        if(traces[i].contactId!=null)settleContact(traces[i]);
        traces[i].life -= dt;
        if (traces[i].life<=0) traces.splice(i,1);
      }

      for (let i=flashes.length-1;i>=0;i--){
        flashes[i].delay = (flashes[i].delay||0) - dt;
        if (flashes[i].delay > 0) continue;
        flashes[i].life -= dt;
        if (flashes[i].life<=0) flashes.splice(i,1);
      }
    }

    function resolveUnitOverlaps(){
      const clsOf = (u)=> (u && UNIT[u.kind] && UNIT[u.kind].cls) ? UNIT[u.kind].cls : "";
      const effCollR = (u)=> (clsOf(u)==="inf" ? 9 : (u.r||18));
      _aliveCache.length = 0;
      for (const u of units) if (u.alive && !u.inTransport && !u._serviceLock) _aliveCache.push(u);
      const alive = _aliveCache;
      const n = alive.length;
      if (n<2) return;

      const isImmovableInCombat = (u)=>{
        if (!u || !u.alive) return false;
        if (!u.order || u.order.type!=="attack") return false;
        if ((u.fireHoldT||0) > 0) return true;
        if (!u.holdAttack) return false;
        if (u.target==null) return false;
        const t = getEntityById(u.target);
        if (!t || !t.alive) return false;
        const dEff = _effDist(u, t, u.x, u.y);
        return (dEff <= (u.range + 1.0));
      };

      const isAnchored = (u)=>{
        if (!u || !u.alive) return false;
        if (u.path && u.path.length && u.pathI < u.path.length) return false;
        if (u.target!=null){
          const tt = getEntityById(u.target);
          if (!tt || !tt.alive || tt.attackable===false){ u.target=null; }
        }
        if (u.target!=null) return false;
        const ot = u.order && u.order.type;
        if (ot && ot!=="idle" && ot!=="guard") return false;
        if (u.kind==="harvester" && (u.returning || u.manualOre!=null)) return false;
        return true;
      };

      const cell = 64;
      const grid = new Map();
      const key = (cx,cy)=> (cx<<16) ^ cy;

      // Stock infantry never enter the push grid; vehicle pushes are discarded.
      // Their positions cannot change between solver iterations. Keep stale-target
      // cleanup and the final attack anchor, but do this invariant pass only once.
      const stockOnly=alive.every(u=>{const c=clsOf(u);return c==='inf'||c==='veh';});
      const iters = stockOnly ? 1 : n > 50 ? 3 : 5;
      // 부드러운 스티어링: pushK/ maxPush 낮추면 떨림·벽 뚫림 완화
      const basePushK = 0.52;
      const baseMaxPush = 11.0;
      const eps = 1.0;

      for (let it=0; it<iters; it++){
        grid.clear();
        for (const uu of alive){
          uu._sepAx = 0; uu._sepAy = 0;
          if (clsOf(uu)==="inf") continue;
          const cx2 = (uu.x/cell)|0, cy2=(uu.y/cell)|0;
          const k2 = key(cx2,cy2);
          let arr2 = grid.get(k2);
          if (!arr2){ arr2=[]; grid.set(k2,arr2); }
          arr2.push(uu);
        }

        for (const u of alive){
          if (clsOf(u)==="inf") continue;
          const cx = (u.x/cell)|0, cy=(u.y/cell)|0;
          for (let oy=-1; oy<=1; oy++){
            for (let ox=-1; ox<=1; ox++){
              const arr = grid.get(key(cx+ox,cy+oy));
              if (!arr) continue;
              for (const v of arr){
                if (v===u) continue;
                if (v.id < u.id) continue;

                const cu = clsOf(u);
                const cv = clsOf(v);
                if (cu==="inf" && cv==="inf") continue;
                const dx = v.x - u.x;
                const dy = v.y - u.y;
                const rr = (effCollR(u)+effCollR(v));
                const d2 = dx*dx + dy*dy;
                if (d2 >= rr*rr) continue;

                const d = Math.sqrt(d2) || 0.001;
                const overlap = rr - d;
                if (overlap <= eps) continue;
                const nx = dx / d, ny = dy / d;
                const pushK = basePushK;
                const maxPush = baseMaxPush;
                const push = Math.min(maxPush, overlap * pushK);

                const au = isAnchored(u);
                const av = isAnchored(v);
                if(stockOnly)continue;

                const hu = isImmovableInCombat(u);
                const hv = isImmovableInCombat(v);
                if (hu && hv) continue;

                let wu = 0.5, wv = 0.5;
                if (au && !av){ wu = 0.0; wv = 1.0; }
                else if (!au && av){ wu = 1.0; wv = 0.0; }
                if (hu && !hv){ wu = 0.0; wv = 1.0; }
                else if (!hu && hv){ wu = 1.0; wv = 0.0; }
                if (u.kind==="harvester" && v.kind!=="harvester"){ wu = 0.08; wv = 0.92; }
                else if (v.kind==="harvester" && u.kind!=="harvester"){ wu = 0.92; wv = 0.08; }
                if (cu==="inf" && cv!=="inf"){ wu = 1.0; wv = 0.0; }
                else if (cv==="inf" && cu!=="inf"){ wu = 0.0; wv = 1.0; }

                u._sepAx = (u._sepAx||0) - nx * push * wu;
                u._sepAy = (u._sepAy||0) - ny * push * wu;
                v._sepAx = (v._sepAx||0) + nx * push * wv;
                v._sepAy = (v._sepAy||0) + ny * push * wv;
              }
            }
          }
        }

        // Apply accumulated separation with damping + steering blend (떨림·벽 뚫림 방지)
        // 보병은 bothInf 스킵으로 다른 보병에게서는 _sepAx 없음. 차량에 밀릴 때만 적용.
        for (const uu of alive){
          if (clsOf(uu)==="veh"||globalThis.OUInfantryMotion.cycling(uu,state.t)) { uu._sepAx=0; uu._sepAy=0; continue; }
          let ax = uu._sepAx || 0;
          let ay = uu._sepAy || 0;
          if (ax===0 && ay===0){ uu._sepAx = 0; uu._sepAy = 0; continue; }

          const damp = 0.62;
          ax *= damp; ay *= damp;

          const lx = uu._lastSepAx || 0;
          const ly = uu._lastSepAy || 0;
          if ((lx!==0 || ly!==0) && (ax*lx + ay*ly) < 0){
            const blend = 0.35;
            ax = ax*blend + lx*(1-blend);
            ay = ay*blend + ly*(1-blend);
          }

          const mag = Math.hypot(ax, ay);
          const maxStep = (clsOf(uu)==="inf") ? 3.2 : 4.8;
          if (mag > maxStep){
            const k = maxStep / (mag || 1);
            ax *= k; ay *= k;
          }

          uu.x += ax;
          uu.y += ay;

          uu._lastSepAx = ax;
          uu._lastSepAy = ay;

          uu._sepAx = 0; uu._sepAy = 0;
        }
      }
      // Attack-hold anchor
      for (const uu of alive){
        const holdAtk = isImmovableInCombat(uu)&&!globalThis.OUInfantryMotion.cycling(uu,state.t);
        if (!holdAtk){
          uu.atkX = null; uu.atkY = null;
          continue;
        }
        if (uu.atkX==null || uu.atkY==null){ uu.atkX = uu.x; uu.atkY = uu.y; }
        uu.x = uu.atkX;
        uu.y = uu.atkY;
      }
    }

    // v1415: combat goal selection for backline congestion.
    function _distPointToRect(px,py,x0,y0,x1,y1){
      const dx = Math.max(x0 - px, 0, px - x1);
      const dy = Math.max(y0 - py, 0, py - y1);
      return Math.hypot(dx, dy);
    }

    function _effDist(u, t, px, py){
      // Effective distance from point (px,py) to the target's hittable boundary.
      const ur = (u && u.r) ? u.r : 0;
      if (!t) return 1e9;
      const isB = (t.type==="building") || !!BUILD[t.kind];
      if (isB){
        const tw = (t.tw!=null)? t.tw : (t.w!=null? Math.max(1, Math.round(t.w/TILE)) : 1);
        const th = (t.th!=null)? t.th : (t.h!=null? Math.max(1, Math.round(t.h/TILE)) : 1);
        const tx = (t.tx!=null)? t.tx : ((t.x/TILE)|0);
        const ty = (t.ty!=null)? t.ty : ((t.y/TILE)|0);
        const x0 = tx*TILE, y0 = ty*TILE;
        const x1 = (tx+tw)*TILE, y1 = (ty+th)*TILE;
        const d = _distPointToRect(px,py,x0,y0,x1,y1);
        return Math.max(0, d - ur);
      } else {
        const raw = Math.hypot(t.x - px, t.y - py);
        return Math.max(0, raw - (t.r||0) - ur);
      }
    }

    function _occNearTile(tx, ty){
      let n = 0;
      for (const uu of units){
        if (!uu.alive) continue;
        const ux = (uu.x / TILE) | 0, uy = (uu.y / TILE) | 0;
        if (Math.abs(ux - tx) <= 1 && Math.abs(uy - ty) <= 1) n++;
      }
      return n;
    }

    function pickAttackTile(u, t, preferDist){
      const maxR = Math.max(2, Math.min(12, Math.ceil((u.range || 0) / TILE) + 4));
      const tTx = (t.x / TILE) | 0, tTy = (t.y / TILE) | 0;

      let best = null, bestScore = 1e18;
      for (let r = 0; r <= maxR; r++){
        for (let dy = -r; dy <= r; dy++){
          for (let dx = -r; dx <= r; dx++){
            if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
            const tx = tTx + dx, ty = tTy + dy;
            if (!inMap(tx, ty)) continue;
            if (!isWalkableTile(tx, ty)) continue;

            const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
            const dEff = _effDist(u, t, cx, cy);
            if (dEff > (u.range || 0)) continue;

            const occ = _occNearTile(tx, ty);
            const distPref = Math.abs(dEff - preferDist);
            const travel = Math.hypot(cx - u.x, cy - u.y) / TILE;

            const score = distPref*1.00 + travel*0.65 + occ*0.95 + (Math.random()*0.06);
            if (score < bestScore){
              bestScore = score;
              best = {x: cx, y: cy};
            }
          }
        }
        if (best && r >= 2 && bestScore < 7.0) break;
      }
      return best;
    }

    function pickApproachTile(u, t){
      const maxR = Math.max(3, Math.min(18, Math.ceil(((u.range || 0) + (TILE*3)) / TILE) + 6));
      const tTx = (t.x / TILE) | 0, tTy = (t.y / TILE) | 0;

      let best = null, bestScore = 1e18;
      const maxEff = (u.range || 0) + (TILE*3.0);
      for (let r = 1; r <= maxR; r++){
        for (let dy = -r; dy <= r; dy++){
          for (let dx = -r; dx <= r; dx++){
            if (Math.abs(dx) !== r && Math.abs(dy) !== r) continue;
            const tx = tTx + dx, ty = tTy + dy;
            if (!inMap(tx, ty)) continue;
            if (!isWalkableTile(tx, ty)) continue;

            const cx = (tx + 0.5) * TILE, cy = (ty + 0.5) * TILE;
            const dEff = _effDist(u, t, cx, cy);
            if (dEff > maxEff) continue;

            const occ = _occNearTile(tx, ty);
            const travel = Math.hypot(cx - u.x, cy - u.y) / TILE;

            const score = dEff*0.020 + travel*0.85 + occ*1.00 + (Math.random()*0.08);
            if (score < bestScore){
              bestScore = score;
              best = {x: cx, y: cy};
            }
          }
        }
        if (best && bestScore < 10.0) break;
      }
      return best;
    }

    function getCombatGoal(u, t){
      const isB = !!BUILD[t.kind];
      let gx = t.x, gy = t.y;

      if (isB){
        const x0 = (t.x - (t.w||0)/2), y0 = (t.y - (t.h||0)/2);
        const pad = TILE * 0.55;
        const rx0 = x0 - pad, ry0 = y0 - pad;
        const rx1 = x0 + (t.w||0) + pad, ry1 = y0 + (t.h||0) + pad;
        gx = clamp(u.x, rx0, rx1);
        gy = clamp(u.y, ry0, ry1);
      } else {
        let dx = u.x - t.x, dy = u.y - t.y;
        let L = Math.hypot(dx,dy);
        if (L < 1e-3){ dx = 1; dy = 0; L = 1; }
        const stop = Math.max(10, (u.range||0) * 0.88);
        gx = t.x + (dx / L) * stop;
        gy = t.y + (dy / L) * stop;
      }

      let gTx = tileOfX(gx), gTy = tileOfY(gy);
      if (!inMap(gTx,gTy)){ gTx = clamp(gTx,0,MAP_W-1); gTy = clamp(gTy,0,MAP_H-1); }

      if (!isWalkableTile(gTx,gTy)){
        let best=null, bestD=1e9;
        for (let r=1;r<=10;r++){
          for (let dy=-r;dy<=r;dy++){
            for (let dx=-r;dx<=r;dx++){
              const tx=gTx+dx, ty=gTy+dy;
              if (!inMap(tx,ty)) continue;
              if (!isWalkableTile(tx,ty)) continue;
              const d = dx*dx+dy*dy;
              if (d<bestD){ bestD=d; best={tx,ty}; }
            }
          }
          if (best) break;
        }
        if (best){ gTx=best.tx; gTy=best.ty; }
      }

      u.combatGX = (gTx+0.5)*TILE;
      u.combatGY = (gTy+0.5)*TILE;
      u.combatGoalMode = "commit";
      u.combatGoalT = 0.40;

      return {x:u.combatGX, y:u.combatGY};
    }

    // Pick an attack standoff point around the target so clumped units don't all try to stand on the same pixel.
    function getStandoffPoint(u, t, wantDist, isB, targetRad, seedAng){
      const tid = (t && t.id!=null) ? t.id : 0;
      const h = (((u.id*9301 + tid*49297 + 233280*7) % 233280) / 233280);
      const jitter = (h - 0.5);

      const base = (seedAng!=null && isFinite(seedAng)) ? seedAng : Math.atan2(u.y - t.y, u.x - t.x);

      const lateral = jitter * TILE * 0.95;

      const minDist = (targetRad||0) + Math.max((u.r||0) + 10, TILE*0.35);
      const startDist = (targetRad||0) + Math.max(wantDist, TILE*0.45);

      const radii = [];
      for (let r = startDist; r >= minDist; r -= TILE*0.55){
        radii.push(r);
        if (radii.length>=6) break;
      }
      if (!radii.length) radii.push(startDist);

      const angs = [];
      angs.push(base + jitter*1.35);
      for (let k=1;k<=6;k++){
        const s = (k%2?1:-1);
        const step = 0.34 + 0.20*Math.floor((k-1)/2);
        angs.push(base + jitter*1.10 + s*step);
      }

      const uTx = tileOfX(u.x), uTy = tileOfY(u.y);

      for (const dist of radii){
        for (const ang of angs){
          let gx = t.x + Math.cos(ang)*dist + Math.cos(ang + Math.PI/2)*lateral;
          let gy = t.y + Math.sin(ang)*dist + Math.sin(ang + Math.PI/2)*lateral;
          gx = clamp(gx, 0, WORLD_W);
          gy = clamp(gy, 0, WORLD_H);
          const tx=(gx/TILE)|0, ty=(gy/TILE)|0;
          if (!inMap(tx,ty)) continue;
          if (!isWalkableTile(tx,ty)) continue;

          const okGoal = (tx===uTx && ty===uTy) || canEnterTile(u, tx, ty) || (isB && !isSqueezedTile(tx,ty));
          if (okGoal) return {x:gx,y:gy};
        }
      }

      if (isB){
        const dock = getDockPoint(t,u);
        return {x:dock.x, y:dock.y};
      }

      const rawD = Math.hypot(t.x-u.x, t.y-u.y);
      const dist = clamp((targetRad||0) + wantDist, minDist, startDist);
      if (rawD > 1){
        const nx = (u.x - t.x)/rawD, ny = (u.y - t.y)/rawD;
        let gx = t.x + nx*dist, gy = t.y + ny*dist;
        gx = clamp(gx, 0, WORLD_W);
        gy = clamp(gy, 0, WORLD_H);
        return {x:gx, y:gy};
      }
      return {x:u.x, y:u.y};
    }

    const dist2PointToRect = (r.dist2PointToRect || (global.OU && global.OU.dist2PointToRect)) || function(px,py,rx,ry,rw,rh){ const hx=rw*0.5, hy=rh*0.5; const dx=Math.max(Math.abs(px-rx)-hx,0); const dy=Math.max(Math.abs(py-ry)-hy,0); return dx*dx+dy*dy; };





    function isReservedByOther(u, tx, ty){
      if (!inMap(tx,ty)) return false;
      const i = idx(tx,ty);
      const rid = occResId[i]|0;
      return (rid!==0 && rid!==u.id);
    }

    function reserveTile(u, tx, ty){
      if (!inMap(tx,ty)) return false;
      const cls = (UNIT[u.kind] && UNIT[u.kind].cls) ? UNIT[u.kind].cls : "";
      if (cls==="inf") { u.resTx=-1; u.resTy=-1; return true; }
      const i = idx(tx,ty);
      const rid = occResId[i]|0;
      if (rid===0 || rid===u.id){
        if(u.resTx!==tx||u.resTy!==ty)clearReservation(u);
        occResId[i]=u.id;
        u.resTx = tx; u.resTy = ty;
        return true;
      }
      return false;
    }

    function isSqueezedTile(tx, ty, u){
      const B = (x,y)=>inMap(x,y) && buildOcc[idx(x,y)]===1 && (!u || !isWalkableTile(x,y,u));
      if (B(tx-1,ty) && B(tx+1,ty)) return true;
      if (B(tx,ty-1) && B(tx,ty+1)) return true;
      if (B(tx-1,ty) && B(tx,ty-1)) return true;
      if (B(tx+1,ty) && B(tx,ty-1)) return true;
      if (B(tx-1,ty) && B(tx,ty+1)) return true;
      if (B(tx+1,ty) && B(tx,ty+1)) return true;
      return false;
    }

    function findNearestFreeStep(u){
      if (!u) return null;
      const s = snapWorldToTileCenter(u.x, u.y);
      const baseTx = s.tx, baseTy = s.ty;
      for (let r=1; r<=4; r++){
        let best = null;
        let bestD = 1e9;
        for (let dy=-r; dy<=r; dy++){
          for (let dx=-r; dx<=r; dx++){
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const tx = baseTx + dx;
            const ty = baseTy + dy;
            if (!inMap(tx,ty)) continue;
            if (!isWalkableTile(tx,ty,u)) continue;
            if (isSqueezedTile(tx,ty,u)) continue;
            const i = idx(tx,ty);
            if (occAll[i] !== 0) continue;
            if (isReservedByOther(u, tx, ty)) continue;
            const c = tileToWorldCenter(tx,ty);
            if (isBlockedWorldPoint(u, c.x, c.y)) continue;
            const d = dx*dx + dy*dy;
            if (d < bestD){
              bestD = d;
              best = {tx, ty};
            }
          }
        }
        if (best) return best;
      }
      return null;
    }

    function canEnterTileGoal(u, tx, ty, t){
      if (!inMap(tx,ty)) return false;
      if (!isWalkableTile(tx,ty,u)) return false;
      if (isSqueezedTile(tx,ty,u)) return false;

      const isB = !!(t && BUILD[t.kind]);
      if (isB && t && t.tx!=null && t.ty!=null && t.tw!=null && t.th!=null){
        if (tx>=t.tx && tx<(t.tx+t.tw) && ty>=t.ty && ty<(t.ty+t.th)) return false;
      } else {
        const c = tileToWorldCenter(tx,ty);
        if (isBlockedWorldPoint(u, c.x, c.y)) return false;
      }

      const i = idx(tx,ty);
      {
        const ucls = (UNIT[u.kind] && UNIT[u.kind].cls) ? UNIT[u.kind].cls : "";
        if (ucls==="inf"){
          if (occVeh[i] > 0) return false;
          if (occTeam[i]!==0 && occTeam[i]!==u.team) return false;
          if (occInf[i] >= INF_SLOT_MAX) return false;
          return true;
        }
        if (ucls==="veh" && canCrushInf(u)){
          if (occInf[i] > 0 && occTeam[i] === u.team) return false;
          const other = (occAll[i]||0) - (occInf[i]||0);
          return (occVeh[i] <= 0) && (other < 1);
        }
      }
      if (occTeam[i]===0) return true;
      if (occTeam[i]===u.team && occId[i]===u.id) return true;

      const otherId = occId[i];
      if (otherId!=null){
        const other = getEntityById(otherId);
        if (other && other.alive && other.type==="unit"){
          const ocls = (UNIT[other.kind] && UNIT[other.kind].cls) ? UNIT[other.kind].cls : "";
          const ucls = (UNIT[u.kind] && UNIT[u.kind].cls) ? UNIT[u.kind].cls : "";
          if (ucls==="veh" && ocls!=="veh"){
            if (canCrushInf(u) && ocls==="inf") return true;
          } else if (ucls!=="veh" && ocls==="veh"){
            if (!other.yieldCd || other.yieldCd<=0){
              other.yieldCd = 0.18;
              const step = findNearestFreeStep(other);
              if (step){
                setPathTo(other, (step.tx+0.5)*TILE, (step.ty+0.5)*TILE);
              }
            }
          }
        }
      }
      return (occTeam[i]===0);
    }

    function canEnterTile(u,tx,ty){
      if(!inMap(tx,ty)||!isWalkableTile(tx,ty,u)||isReservedByOther(u,tx,ty))return false;
      const cls=UNIT[u.kind]?.cls||'',c=tileToWorldCenter(tx,ty);
      if(isBlockedWorldPoint(u,c.x,c.y))return false;
      const i=idx(tx,ty),self=u.alive&&Number.isFinite(u.id)&&tileOfX(u.x)===tx&&tileOfY(u.y)===ty?1:0;
      if(cls==='veh'){
        if(canCrushInf(u)){
          if(occInf[i]>0&&occTeam[i]===u.team)return false;
          return Math.max(0,occVeh[i]-self)===0&&Math.max(0,occAll[i]-occInf[i]-self)===0;
        }
        return Math.max(0,occAll[i]-self)===0;
      }
      if(cls==='inf'){
        if(occVeh[i]>0)return false;
        if(occAll[i]>0&&occTeam[i]!==u.team)return false;
        return occInf[i]-self<INF_SLOT_MAX;
      }
      return occAll[i]-self<2;
    }

    function followPathInfantry(u, dt){
      if (u && u.order && (u.order.type==="idle" || u.order.type==="guard") && u.target==null){
        if (u.path){ u.path = null; u.pathI = 0; }
        u.stuckT = 0; u.yieldCd = 0;
        return false;
      }
      if (!u.path || u.pathI >= u.path.length){
        u.vx = 0; u.vy = 0;
        const ot = (u.order && u.order.type) ? u.order.type : null;
        if (ot==="move" || ot==="guard_return" || ot==="attackmove"){
          const gx = (u.order && u.order.x!=null) ? u.order.x : u.x;
          const gy = (u.order && u.order.y!=null) ? u.order.y : u.y;
          const d2 = dist2(u.x,u.y,gx,gy);
          if (d2 < 12*12){
            u.x = gx; u.y = gy;
            u.path = null; u.pathI = 0;
            clearReservation(u);
            if (ot==="attackmove"){
              u.guard = {x0:u.x, y0:u.y};
              u.order = {type:"guard", x:u.x, y:u.y, tx:null, ty:null};
            } else {
              u.order = {type:"idle", x:u.x, y:u.y, tx:null, ty:null};
            }
            return false;
          }
        }
        return false;
      }
      if (u.yieldCd && u.yieldCd>0){ u.yieldCd -= dt; if (u.yieldCd>0) return false; u.yieldCd=0; }

      const p = u.path[u.pathI];
      const curTx = tileOfX(u.x), curTy = tileOfY(u.y);

      const isLastTile = (u.pathI >= u.path.length - 1);
      let wx = (p.tx+0.5)*TILE, wy = (p.ty+0.5)*TILE;
      const ni = idx(p.tx,p.ty);
      // A transit cell does not own a destination slot. Recheck its actual
      // occupants on entry, not when starting an entire tile away.
      const mask = u.team===0 ? infSlotMask0[ni] : infSlotMask1[ni];
      const inside=curTx===p.tx && curTy===p.ty;
      const desired=isLastTile ? u.order?.subSlot : null;
      let slot=inside ? u.subSlot : desired;
      if (!inside && (slot==null || (mask & (1<<slot)))){
        slot=-1;
        for (let s=0; s<INF_SLOT_MAX; s++){
          if (!(mask & (1<<s))){slot=s;break;}
        }
      }
      u.navSlot=slot>=0?slot:null;u.navSlotTx=p.tx;u.navSlotTy=p.ty;
      if (slot>=0 && isLastTile && inside){
        const sp=tileToWorldSubslot(p.tx,p.ty,slot);
        if (!isBlockedWorldPoint(u,sp.x,sp.y)){wx=sp.x;wy=sp.y;}
      }

      if (u.holdPos && curTx===p.tx && curTy===p.ty){ u.vx=0; u.vy=0; return false; }

      if (!(p.tx===curTx && p.ty===curTy)){
        const _tGoal = (u.target!=null) ? getEntityById(u.target) : null;
        const _combatOrder = (u.order && (u.order.type==="attack" || u.order.type==="attackmove"));
        const _canEnter = (_combatOrder && _tGoal && BUILD[_tGoal.kind]) ? canEnterTileGoal(u, p.tx, p.ty, _tGoal) : canEnterTile(u, p.tx, p.ty);
        if (!_canEnter || !reserveTile(u, p.tx, p.ty)){
          const pi = idx(p.tx, p.ty);
          const blockedByEnemy = (occTeam && occTeam[pi]!==0 && occTeam[pi]!==u.team);
          const blockerId = blockedByEnemy ? (occAnyId && occAnyId[pi]|0) : 0;
          const blocker = blockerId ? getEntityById(blockerId) : null;
          const canEngageBlocker = blocker && blocker.alive && blocker.attackable!==false &&
            (u.dmg||0)>0 && (u.range||0)>0 && u.kind!=="engineer" && u.kind!=="harvester" &&
            dist2(u.x, u.y, blocker.x, blocker.y) <= ((u.range||0)*(u.range||0));
          if (blockedByEnemy && canEngageBlocker){
            u.target = blocker.id;
            u.order = {type:"attack", x:u.x, y:u.y, tx:null, ty:null, manual:!!(u.team===TEAM.ENEMY), allowAuto:!(u.team===TEAM.ENEMY), lockTarget:!!(u.team===TEAM.ENEMY)};
            setPathTo(u, blocker.x, blocker.y);
            u.pathI = 0; clearReservation(u);
            return true;
          }
          u.vx=0; u.vy=0;
          u.blockT = (u.blockT||0) + dt;
          if (u.blockT > 4.0 && u.pathI >= (u.path.length-1)){
            u.order={type:"idle",x:u.x,y:u.y,tx:null,ty:null};
            u.path=null; u.pathI=0; clearReservation(u); u.blockT=0;
            return false;
          }
          return false;
        }
      }

      const dx=wx-u.x, dy=wy-u.y, d=Math.hypot(dx,dy);
      const ARRIVE_EPS = 4;
      if (d < ARRIVE_EPS){
        if (u.pathI >= (u.path.length-1)){
          u.x=wx;u.y=wy;u.vx=u.vy=0;u.holdPos=true;
        }
        u.pathI++; clearReservation(u);
        if (u.pathI >= u.path.length){
          u.vx = 0; u.vy = 0; u.path = null; u.pathI = 0; clearReservation(u);
          if(u.order?.formation)u.order.formation.arrived=true;
          const ot2 = (u.order && u.order.type) ? u.order.type : null;
          if (ot2==="attackmove"){ u.guard={x0:u.x,y0:u.y}; u.order={type:"guard",x:u.x,y:u.y,tx:null,ty:null}; }
          else if (ot2==="move"||ot2==="guard_return"){ u.order={type:"idle",x:u.x,y:u.y,tx:null,ty:null}; }
        }
        u.blockT = 0; u.stuckT = 0;
        return true;
      }

      // targetTile === p, already verified above; skip redundant check

      u.queueWaitT = 0;
      const speed = getMoveSpeed(u)||80;
      const baseStep = speed * dt;
      const easeIn = (isLastTile && d < 18) ? Math.max(0.4, d/18) : 1;
      const step = Math.min(baseStep * easeIn, d);
      const ax = dx/(d||1), ay = dy/(d||1);
      const nx = u.x + ax*step, ny = u.y + ay*step;
      const ntx = tileOfX(nx), nty = tileOfY(ny);
      if (!isWalkableTile(ntx,nty,u)){ u.vx=0; u.vy=0; return false; }
      if (ntx!==curTx || nty!==curTy){
        if (!canEnterTile(u, ntx, nty) || isReservedByOther(u, ntx, nty)){ u.vx=0; u.vy=0; return false; }
      }
      if (isBlockedWorldPoint(u, nx, ny)){ u.vx=0; u.vy=0; return false; }

      u.x = clamp(nx, 0, WORLD_W);
      u.y = clamp(ny, 0, WORLD_H);
      const velMag = (dt > 0) ? (step / dt) : (speed || 80);
      u.vx = ax * velMag;
      u.vy = ay * velMag;
      u.faceDir = worldVecToDir8(ax, ay);
      u.dir = u.faceDir;
      u.blockT = 0;
      u.stuckT = Math.max(0, (u.stuckT||0) - dt*0.5);
      return true;
    }

    // Vehicles travel between cell centres. A route owns both the next-cell
    // reservation and movement heading; avoidance never pushes a hull sideways.
    function finishVehicleRoute(u){
      const ot=u.order?.type,trafficGoal=u._trafficGoal;
      u._trafficGoal=null;
      u.path=null;u.pathI=0;u.flowGoal=null;
      u.vx=u.vy=0;u.blockT=0;u.stuckTime=0;
      u.waitingForTile=false;clearReservation(u);
      if(trafficGoal){setPathTo(u,(trafficGoal.tx+.5)*TILE,(trafficGoal.ty+.5)*TILE);return;}
      if(u.order?.formation)u.order.formation.arrived=true;
      if(ot==="move"&&u.order.parkForService){u.order.type="serviceWait";return;}
      if(ot==='attackmove'){
        u.guard={x0:u.x,y0:u.y};u.order={type:'guard',x:u.x,y:u.y,tx:null,ty:null};
      }else if(ot==='move'||ot==='guard_return'){
        u.order={type:'idle',x:u.x,y:u.y,tx:null,ty:null};
      }
    }

    function yieldVehicleRoute(u){
      const next=u.path?.[u.pathI];
      if(!next||u._trafficGoal||!inMap(next.tx,next.ty))return false;
      const other=getEntityById(occAnyId[idx(next.tx,next.ty)]);
      if(!other?.alive||other.team!==u.team||other.id>=u.id||!other.path)return false;
      const tx=tileOfX(u.x),ty=tileOfY(u.y),ox=tileOfX(other.x),oy=tileOfY(other.y);
      const approach=other.path.slice(other.pathI).find(p=>p.tx!==ox||p.ty!==oy);
      if(!approach||approach.tx!==tx||approach.ty!==ty)return false;
      const goal=u.navGoal||u.path[u.path.length-1],dx=next.tx-tx,dy=next.ty-ty;
      // One stable id priority resolves head-on cell swaps. Prefer a side cell;
      // back up if necessary. The user's final destination stays unchanged.
      const choices=[[1,0],[-1,0],[0,1],[0,-1]].map(([x,y])=>({tx:tx+x,ty:ty+y,
        score:Math.abs(x*dx+y*dy)+(x*dx+y*dy>0?10:0)})).sort((a,b)=>a.score-b.score);
      for(const side of choices){
        if(!canEnterTile(u,side.tx,side.ty)||!reserveTile(u,side.tx,side.ty))continue;
        u._trafficGoal={tx:goal.tx,ty:goal.ty};u.flowGoal=null;
        u.path=[{tx,ty},{tx:side.tx,ty:side.ty}];
        u.pathI=Math.hypot(u.x-(tx+.5)*TILE,u.y-(ty+.5)*TILE)<.001?1:0;
        u.blockT=0;return true;
      }
      return false;
    }

    function waitVehicleRoute(u,dt){
      u.vx=u.vy=0;u.waitingForTile=true;
      u.blockT=(u.blockT||0)+dt;
      // A stopped vehicle may be yielding to a turn/traffic. Keep the order and
      // re-plan a validated route, without random nudges or position warps.
      if(u.blockT>=.35 && (u.repathCd||0)<=0){
        if(yieldVehicleRoute(u))return true;
        const goal=u.navGoal || (u.path?.length ? u.path[u.path.length-1] : null);
        clearReservation(u);
        if(goal)setPathTo(u,(goal.tx+.5)*TILE,(goal.ty+.5)*TILE);
        u.repathCd=.3+(u.id%5)*.035;u.blockT=0;
      }
      return false;
    }

    function followVehiclePath(u,dt){
      u.turningToPath=false;u.waitingForTile=false;
      const ot=u.order?.type;
      if((ot==='idle'||ot==='guard')&&u.target==null){finishVehicleRoute(u);return false;}
      if(!u.path||u.pathI>=u.path.length){u.vx=u.vy=0;return false;}
      const p=u.path[u.pathI],wx=(p.tx+.5)*TILE,wy=(p.ty+.5)*TILE;
      const dx=wx-u.x,dy=wy-u.y,d=Math.hypot(dx,dy);
      if(d<.001){
        u.x=wx;u.y=wy;u.pathI++;clearReservation(u);
        if(u.pathI>=u.path.length)finishVehicleRoute(u);
        return true;
      }
      const tx=tileOfX(u.x),ty=tileOfY(u.y);
      const leaving=p.tx!==tx||p.ty!==ty;
      if(leaving){
        // A* uses adjacent cells. Reject stale routes and diagonal corner cuts.
        const sx=Math.sign(p.tx-tx),sy=Math.sign(p.ty-ty);
        const adjacent=Math.abs(p.tx-tx)<=1&&Math.abs(p.ty-ty)<=1;
        const corner=sx&&sy&&(!isWalkableTile(tx+sx,ty,u)||!isWalkableTile(tx,ty+sy,u));
        if(!adjacent||corner||!isWalkableTile(p.tx,p.ty,u))return waitVehicleRoute(u,dt);
        if(!canEnterTile(u,p.tx,p.ty)||!reserveTile(u,p.tx,p.ty)){
          // A column can already start turning and closing distance inside
          // its own tile. Entry itself is always checked below.
          if(u.kind!=='tank' || d<TILE*.73)return waitVehicleRoute(u,dt);
        }
      }
      let ax=dx/d,ay=dy/d;
      const motion=u.kind==='mcv'?globalThis.OUMCV:u.kind==='harvester'?globalThis.OUHarvester:
        (u.kind==='tank'||u.kind==='ifv'||u.kind==='launcher')?globalThis.OUTankMotion:null;
      if(motion&&!motion.drive(u,ax,ay,dt,worldVecToDir8)){
        u.turningToPath=true;u.vx=u.vy=0;
        u.stuckTime=0;u.blockT=0;return true;
      }
      if(!motion){
        u.bodyYaw=Math.atan2(ay,ax);u.bodyDir=u.dir=worldVecToDir8(ax,ay);
        u.faceDir=u.dir;u.travelPhase='drive';
      }
      const arc=u.kind==='tank'&&u.travelPhase==='arc';
      let speed=getMoveSpeed(u);
      if(arc && leaving && tx!==p.tx && ty!==p.ty &&
          (!canEnterTile(u,p.tx,ty) || !canEnterTile(u,tx,p.ty))){
        u.turningToPath=true;u.vx=u.vy=0;return true;
      }
      if(arc){
        speed=motion.turnSpeed(u,speed,d);
        ax=Math.cos(u.bodyYaw);ay=Math.sin(u.bodyYaw);
      }
      const step=Math.min(d,speed*dt);
      const nx=u.x+ax*step,ny=u.y+ay*step,ntx=tileOfX(nx),nty=tileOfY(ny);
      // Do not swing through a wall or drift into another lane on a tight turn.
      if(arc && (ntx!==tx||nty!==ty) && (ntx!==p.tx||nty!==p.ty)){
        u.turningToPath=true;u.vx=u.vy=0;
        return true;
      }
      if(!isWalkableTile(ntx,nty,u)||isBlockedWorldPoint(u,nx,ny))return waitVehicleRoute(u,dt);
      if((ntx!==tx||nty!==ty)&&(!canEnterTile(u,ntx,nty)||isReservedByOther(u,ntx,nty)))
        return waitVehicleRoute(u,dt);
      u.x=nx;u.y=ny;u.vx=ax*step/Math.max(dt,.001);u.vy=ay*step/Math.max(dt,.001);
      u.blockT=0;u.stuckT=0;u.holdPos=false;
      if(!arc && step>=d-1e-7){
        u.x=wx;u.y=wy;u.pathI++;clearReservation(u);
        if(u.pathI>=u.path.length)finishVehicleRoute(u);
      }
      return true;
    }

    // A one-cell passage cannot accommodate two columns travelling in
    // opposite directions. Discover the pinch point once per route. Grant
    // priority to the first column to approach, keeping the far exit free.
    const passages=new Map();
    function passageOnRoute(u,path,from=1){
      if (!u.order.formation || !path) return null;
      for(let i=from;i+1<path.length;i++){
        const a=path[i-1],b=path[i],c=path[i+1];
        const dx=b.tx-a.tx,dy=b.ty-a.ty;
        if(Math.abs(dx)+Math.abs(dy)!==1 || c.tx-b.tx!==dx || c.ty-b.ty!==dy)continue;
        if(isWalkableTile(b.tx+dy,b.ty-dx,u)||isWalkableTile(b.tx-dy,b.ty+dx,u))continue;
        // Both directions must recognise the same corridor, including on
        // a replan partway through a multi-cell bridge.
        const narrow=(x,y)=>isWalkableTile(x,y,u) && !isWalkableTile(x+dy,y-dx,u) && !isWalkableTile(x-dy,y+dx,u);
        let first=0,last=0;
        while(narrow(b.tx+(first-1)*dx,b.ty+(first-1)*dy))first--;
        while(narrow(b.tx+(last+1)*dx,b.ty+(last+1)*dy))last++;
        const x=b.tx+first*dx,y=b.ty+first*dy;
        const origin=Math.min(idx(x,y),idx(b.tx+last*dx,b.ty+last*dy));
        return {order:u.order,key:origin*2+u.team,x:x+.5,y:y+.5,dx,dy,length:last-first,next:i+last+1};
      }
      return null;
    }
    function updatePassages(){
      for(const gate of passages.values())gate.active=false;
      for(const u of units){
        const p=u._passage;
        if(!p)continue;
        if(!u.alive || u.inTransport || u.order!==p.order || !u.path){u._passage=null;continue;}
        const x=p.x-u.x/TILE,y=p.y-u.y/TILE;
        const ahead=x*p.dx+y*p.dy;
        if(ahead < -p.length-2){
          u._passage=passageOnRoute(u,u.path,Math.max(p.next,u.pathI,1));
          continue;
        }
        if(ahead>7 || Math.abs(x*p.dy-y*p.dx)>7){p.wait=false;continue;}
        let gate=passages.get(p.key);
        if(!gate){
          gate={dx:p.dx,dy:p.dy,active:true};
          passages.set(p.key,gate);
        }
        const wait=(gate.dx!==p.dx || gate.dy!==p.dy) && ahead>2 && ahead<6;
        if(wait && !p.wait)clearReservation(u);
        p.wait=wait;
        if(gate.dx===p.dx && gate.dy===p.dy)gate.active=true;
      }
      for(const [key,gate] of passages)if(!gate.active)passages.delete(key);
    }

    function followPath(u,dt){
      u.turningToPath=false;
      const cls=UNIT[u.kind]?.cls;
      if(cls==='inf')return followPathInfantry(u,dt);
      if(u.flowGoal&&cls==='veh')return followFlowPath(u,dt);
      return followVehiclePath(u,dt);
    }

    function heuristic(ax,ay,bx,by){
      const dx=Math.abs(ax-bx), dy=Math.abs(ay-by);
      const D=10, D2=14;
      return D*(dx+dy) + (D2-2*D)*Math.min(dx,dy);
    }

    function aStarPath(sx,sy,gx,gy, maxNodes=12000){
      if (!inMap(sx,sy) || !inMap(gx,gy)) return null;
      if (!isWalkableTile(gx,gy)) return null;

      const W=MAP_W, H=MAP_H;
      const N=W*H;

      const open = new Int32Array(N);
      let openN=0;

      const inOpen = new Uint8Array(N);
      const closed = new Uint8Array(N);
      const gScore = new Int32Array(N);
      const fScore = new Int32Array(N);
      const came = new Int32Array(N);

      for (let i=0;i<N;i++){ gScore[i]=1e9; fScore[i]=1e9; came[i]=-1; }

      const s = sy*W+sx;
      const g = gy*W+gx;

      open[0]=s; inOpen[s]=1; openN=1;
      gScore[s]=0; fScore[s]=heuristic(sx,sy,gx,gy);

      const dirs = [
        [1,0,10],[-1,0,10],[0,1,10],[0,-1,10],
        [1,1,14],[1,-1,14],[-1,1,14],[-1,-1,14]
      ];

      let nodes = 0;
      while (openN>0 && nodes++ < maxNodes){
        let bestI=0, best=open[0], bestF=fScore[best];
        for (let i=1;i<openN;i++){
          const n=open[i];
          const f=fScore[n];
          if (f<bestF){ bestF=f; best=n; bestI=i; }
        }
        openN--;
        open[bestI]=open[openN];
        inOpen[best]=0;

        const cx=best%W, cy=(best/W)|0;
        if (best===g) break;
        closed[best]=1;

        for (let di=0;di<dirs.length;di++){
          const nx=cx+dirs[di][0], ny=cy+dirs[di][1];
          if (!inMap(nx,ny)) continue;
          const ni=ny*W+nx;
          if (closed[ni]) continue;
          if (!isWalkableTile(nx,ny)) continue;
          const cost=dirs[di][2];
          const tent=gScore[best]+cost;
          if (tent < gScore[ni]){
            came[ni]=best;
            gScore[ni]=tent;
            fScore[ni]=tent + heuristic(nx,ny,gx,gy);
            if (!inOpen[ni]){
              open[openN++]=ni;
              inOpen[ni]=1;
              if (openN>=N-4) break;
            }
          }
        }
      }

      if (came[g]===-1 && g!==s) return null;

      const path=[];
      let cur=g;
      path.push(cur);
      while (cur!==s){
        cur=came[cur];
        if (cur===-1) break;
        path.push(cur);
      }
      path.reverse();

      const out=[];
      let last=-1;
      for (let i=0;i<path.length;i++){
        const n=path[i];
        if (n===last) continue;
        last=n;
        out.push({tx:n%W, ty:(n/W)|0});
      }
      return out;
    }

  const MAX_ASTAR_EXPAND = 900;
  // Searches are synchronous; occupancy cannot change during one search.
  // Reuse storage only across completed searches, and reset every memo each time.
  let occPathWorkspace=null;
  function aStarPathOcc(u, sx, sy, gx, gy, formation=null){
      if (!inMap(sx,sy) || !inMap(gx,gy)) return null;
      const W=MAP_W, H=MAP_H, N=W*H;
      const s=sy*W+sx, g=gy*W+gx;
      if (s===g) return [{tx:sx, ty:sy}];

      if(!occPathWorkspace||occPathWorkspace.size!==N){
        occPathWorkspace={size:N,open:new Int32Array(N),inOpen:new Uint8Array(N),
          closed:new Uint8Array(N),came:new Int32Array(N),gScore:new Float32Array(N),
          fScore:new Float32Array(N),enter:new Uint8Array(N),heap:new Int32Array(N),
          heapAt:new Int32Array(N),openAt:new Int32Array(N)};
      }
      const {open,inOpen,closed,came,gScore,fScore,enter,heap,heapAt,openAt}=occPathWorkspace;
      inOpen.fill(0);closed.fill(0);enter.fill(0);
      came.fill(-1);gScore.fill(1e9);fScore.fill(1e9);

      function h(x,y,tx,ty){const dx=Math.abs(x-tx),dy=Math.abs(y-ty);return Math.max(dx,dy)+.42*Math.min(dx,dy);}

      let openN=0,heapN=0;
      // Preserve the old scan's exact tie order: equal scores choose the
      // smallest current open-array slot, including its swap-on-removal rule.
      const less=(a,b)=>fScore[a]<fScore[b]||(fScore[a]===fScore[b]&&openAt[a]<openAt[b]);
      function rise(n){
        let i=heapAt[n];
        while(i>0){const p=(i-1)>>1,m=heap[p];if(!less(n,m))break;heap[i]=m;heapAt[m]=i;i=p;}
        heap[i]=n;heapAt[n]=i;
      }
      function sink(n){
        let i=heapAt[n];
        while(i*2+1<heapN){let c=i*2+1;if(c+1<heapN&&less(heap[c+1],heap[c]))c++;
          if(!less(heap[c],n))break;heap[i]=heap[c];heapAt[heap[i]]=i;i=c;}
        heap[i]=n;heapAt[n]=i;
      }
      function push(n){openAt[n]=openN;open[openN++]=n;inOpen[n]=1;heapAt[n]=heapN;heap[heapN++]=n;rise(n);}
      function pop(){
        const best=heap[0],slot=openAt[best],tail=heap[--heapN];
        if(heapN){heap[0]=tail;heapAt[tail]=0;sink(tail);}
        const moved=open[--openN];open[slot]=moved;inOpen[best]=0;
        if(slot<openN){openAt[moved]=slot;rise(moved);}
        return best;
      }
      gScore[s]=0;fScore[s]=h(sx,sy,gx,gy);push(s);
      let expanded=0,end=-1,alternative=-1,bestDist=Infinity;
      const maxDistance=formation ? (formation.radius+TILE*1.45)**2 : 0;
      const dirs = [
        [1,0,1],[-1,0,1],[0,1,1],[0,-1,1],
        [1,1,1.42],[1,-1,1.42],[-1,1,1.42],[-1,-1,1.42],
      ];

      while (openN>0){
        if (expanded>=MAX_ASTAR_EXPAND || (alternative!==-1 && expanded>90)) break;
        expanded++;
        const best=pop();

        const cx=best%W, cy=(best/W)|0;
        if (best===g){end=g;break;}
        closed[best]=1;

        // The rear rank can arrive after its inner goal has been surrounded.
        // Keep the nearest reachable opening on the edge of this same group.
        if (formation && formation.arrived && (best===s || enter[best]===2)){
          const d=dist2((cx+.5)*TILE,(cy+.5)*TILE,formation.x,formation.y);
          if (d<=maxDistance && d<bestDist){bestDist=d;alternative=best;}
        }
        for (let di=0;di<dirs.length;di++){
          const nx=cx+dirs[di][0], ny=cy+dirs[di][1];
          if (!inMap(nx,ny)) continue;
          if (di>=4 && (!isWalkableTile(nx,cy,u) || !isWalkableTile(cx,ny,u))) continue;
          const ni=ny*W+nx;
          if (closed[ni]) continue;
          if (!isWalkableTile(nx,ny,u)) continue;
          let cost=dirs[di][2];
          if (di>=4 && best===s && (!canEnterTile(u,nx,cy) || !canEnterTile(u,cx,ny))) cost+=2;
          if (ni!==s && (ni!==g || formation)){
            // Queue behind a moving ally instead of treating every column as
            // a solid wall. Idle blockers and all terrain remain hard barriers.
            if(!enter[ni]){
              if(canEnterTile(u,nx,ny))enter[ni]=2;
              else {
                const other=getEntityById(occResId[ni]||occAnyId[ni]);
                enter[ni]=other && other.team===u.team && !other._passage?.wait &&
                  (other.order?.type==='move'||other.order?.type==='attackmove') &&
                  !isBlockedWorldPoint(u,(nx+.5)*TILE,(ny+.5)*TILE) ? 3 : 1;
              }
            }
            if(enter[ni]===1)continue;
            if(enter[ni]===3){
              if(formation?.arrived && u.blockT>.12 && best===s &&
                 dist2(u.x,u.y,formation.x,formation.y)<=maxDistance)continue;
              cost+=best===s && u.blockT>.12 ? 4 : .04;
            }
          }
          const tent=gScore[best]+cost;
          if (tent < gScore[ni]){
            came[ni]=best;
            gScore[ni]=tent;
            fScore[ni]=tent + h(nx,ny,gx,gy);
            if (!inOpen[ni]){
              push(ni);
              if (openN>=N-4) break;
            }else {
              // Float32 rounding can move a revised score in either direction.
              rise(ni);sink(ni);
            }
          }
        }
      }

      if (end===-1)end=alternative;
      if (end===-1)return null;
      const path=[];
      let cur=end;
      path.push(cur);
      while (cur!==s){
        cur=came[cur];
        if (cur===-1) break;
        path.push(cur);
      }
      path.reverse();

      const out=[];
      let last=-1;
      for (let i=0;i<path.length;i++){
        const n=path[i];
        if (n===last) continue;
        last=n;
        out.push({tx:n%W, ty:(n/W)|0});
      }
    return out;
  }

  // Flow Field: 군집 이동용. 같은 목표 5+ 유닛이면 1회 BFS로 대체.
  const FLOW_GROUP_THRESHOLD = 5;
  const FLOW_FIELD_MAX_AGE = 2.0;
  let _flowFieldCache = new Map();

  function assignFlowFieldToGroups() {
    if (!OUFlowField || !OUFlowField.computeFlowField || MAP_W <= 0 || MAP_H <= 0) return;
    const now = state.t || 0;
    const groups = new Map();
    for (const u of units) {
      if (!u.alive || u.inTransport) continue;
      const ot = (u.order && u.order.type) ? u.order.type : null;
      if (ot !== "move" && ot !== "attackmove") continue;
      if (u.flowGoal || state.t<(u.flowRetryAfter||0)) continue;
      let gTx = (u.order && u.order.tx != null) ? u.order.tx : null;
      let gTy = (u.order && u.order.ty != null) ? u.order.ty : null;
      if (gTx == null || gTy == null) {
        const gx = (u.order && u.order.x != null) ? u.order.x : null;
        const gy = (u.order && u.order.y != null) ? u.order.y : null;
        if (gx == null || gy == null) continue;
        gTx = tileOfX(gx); gTy = tileOfY(gy);
      }
      const cls = (UNIT[u.kind] && UNIT[u.kind].cls) ? UNIT[u.kind].cls : "";
      if (cls !== "veh") continue;
      const key = gTx + "," + gTy;
      let arr = groups.get(key);
      if (!arr) { arr = []; groups.set(key, arr); }
      arr.push(u);
    }
    for (const [key, arr] of groups) {
      if (arr.length < FLOW_GROUP_THRESHOLD) continue;
      const u0 = arr[0];
      const gTx = (u0.order.tx != null) ? u0.order.tx : tileOfX(u0.order.x);
      const gTy = (u0.order.ty != null) ? u0.order.ty : tileOfY(u0.order.y);
      let entry = _flowFieldCache.get(key);
      if (!entry || (now - entry.t) > FLOW_FIELD_MAX_AGE) {
        const field = OUFlowField.computeFlowField(gTx, gTy, MAP_W, MAP_H, (x,y)=>isWalkableTile(x,y,u0), inMap);
        if (!field) continue;
        entry = { field, t: now };
        _flowFieldCache.set(key, entry);
      }
      for (const u of arr) {
        u.flowGoal = { gTx, gTy, key };
        u.order.tx = gTx; u.order.ty = gTy;
        u.order.x = (gTx + 0.5) * TILE; u.order.y = (gTy + 0.5) * TILE;
        u.path = null;
        u.pathI = 0;
        clearReservation(u);
      }
    }
  }

  function followFlowPath(u,dt){
    const fg=u.flowGoal,entry=fg&&_flowFieldCache.get(fg.key);
    if(!entry){u.flowGoal=null;return false;}
    if(!u.path||u.pathI>=u.path.length){
      const field=entry.field,path=[];
      let tx=tileOfX(u.x),ty=tileOfY(u.y);
      for(let n=0;n<MAP_W*MAP_H;n++){
        path.push({tx,ty});
        if(tx===fg.gTx&&ty===fg.gTy)break;
        const next=OUFlowField.nextTile(field,tx,ty);
        if(!next){u.flowGoal=null;return false;}
        tx=next.tx;ty=next.ty;
      }
      u.path=path;u.pathI=0;
      if(path.length>1)u.pathI=1;
      u.navGoal={tx:fg.gTx,ty:fg.gTy};
    }
    return followVehiclePath(u,dt);
  }

  // Path setter (moved from game.js)
  function setPathTo(u, goalX, goalY){
    u._trafficGoal=null; // A new route request supersedes a temporary traffic yield.
    if(!inSimTick){
      externalPaths.set(u.id,{u,order:u.order,target:u.target,x:goalX,y:goalY});
      return true; // Command accepted; route is validated during the next tick.
    }
    if (_pathFindBudget <= 0 || performance.now() >= _pathDeadline) {
      // Keep a deferred request even if a temporary yield just reached its end.
      // The next tick retries it without erasing any still-valid current route.
      externalPaths.set(u.id,{u,order:u.order,target:u.target,x:goalX,y:goalY});
      return false;
    }
    _pathFindBudget--;
    // Temporary separation offset to reduce clump jitter
    if (!u.order?.manual && u.sepCd && u.sepCd>0){ goalX += (u.sepOx||0); goalY += (u.sepOy||0); }
    const sTx=tileOfX(u.x), sTy=tileOfY(u.y);
    let gTx=tileOfX(goalX), gTy=tileOfY(goalY);

    if (!isWalkableTile(gTx,gTy,u)){
      let found=false;
      for (let r=1;r<=4 && !found;r++){
        for (let dy=-r;dy<=r && !found;dy++){
          for (let dx=-r;dx<=r && !found;dx++){
            const tx=gTx+dx, ty=gTy+dy;
            if (!inMap(tx,ty)) continue;
            if (isWalkableTile(tx,ty,u)){ gTx=tx; gTy=ty; found=true; }
          }
        }
      }
      if (!found) return false;
    }

    // If the goal tile is crowded, we only "snap" to a nearby free tile for non-combat move orders.
    // For combat orders we intentionally keep the goal stable and allow compression; otherwise backliners can "dance".
    const _combatOrder = (u && u.order && (u.order.type==="attack" || u.order.type==="attackmove"));
    if (!_combatOrder && !u.order?.manual){
      if (!canEnterTile(u, gTx, gTy)){
        let best=null, bestD=1e9;
        for (let r=1;r<=6;r++){
          for (let dy=-r;dy<=r;dy++){
            for (let dx=-r;dx<=r;dx++){
              const tx=gTx+dx, ty=gTy+dy;
              if (!inMap(tx,ty)) continue;
              if (!isWalkableTile(tx,ty,u)) continue;
              if (!canEnterTile(u, tx, ty)) continue;
              const d = dx*dx+dy*dy;
              if (d<bestD){ bestD=d; best={tx,ty}; }
            }
          }
          if (best) break;
        }
        if (best){ gTx=best.tx; gTy=best.ty; }
      }
    }
    // Persist intended goal tile for repath/anti-jitter decisions.
    u.order = u.order || {type:"move"};
    u.navGoal = {tx:gTx, ty:gTy};
    // Ground-fire coordinates are a weapon target, never a walkable route endpoint.
    if (u.order.type!=="forcefire"){
      u.order.tx = gTx; u.order.ty = gTy;
      const end=u.order.subSlot!=null ? tileToWorldSubslot(gTx,gTy,u.order.subSlot) : tileToWorldCenter(gTx,gTy);
      u.order.x=end.x;u.order.y=end.y;
    }
    const formation=(u.order.type==="move"||u.order.type==="attackmove") ? u.order.formation : null;
    const path=aStarPathOcc(u,sTx,sTy,gTx,gTy,formation);
    if (formation && path){
      const end=path[path.length-1];
      u.navGoal=end;
      if (end.tx!==gTx || end.ty!==gTy){
        u.order.tx=end.tx;u.order.ty=end.ty;
        u.order.x=(end.tx+.5)*TILE;u.order.y=(end.ty+.5)*TILE;
      }
    }
    u.flowGoal = null;
    u.path=path;
    u.pathI=0;
    u._passage=passageOnRoute(u,path);
    // Reissuing a route mid-cell must not send the unit back to its own
    // centre first. The next step still goes through live collision checks.
    u.holdPos=false;
    if (path?.length>1 && path[0].tx===sTx && path[0].ty===sTy){
      const next=path[1];
      const narrowDiagonal=next.tx!==sTx && next.ty!==sTy &&
        (!canEnterTile(u,next.tx,sTy) || !canEnterTile(u,sTx,next.ty));
      if (!narrowDiagonal || Math.hypot(u.x-(sTx+.5)*TILE,u.y-(sTy+.5)*TILE)<.001) u.pathI=1;
    }
    u.lastGoalTx=gTx; u.lastGoalTy=gTy;
    return !!path;
  }



    function hasAnyRefinery(team){
      for (const b of buildings){
        if (b.alive && b.team===team && b.kind==="refinery") return true;
      }
      return false;
    }

    function getClosestPointOnBuilding(b, u){
      const x0 = b.tx*TILE, y0 = b.ty*TILE;
      const x1 = (b.tx+b.tw)*TILE, y1 = (b.ty+b.th)*TILE;
      const pad = (u && u.r) ? u.r*0.45 : TILE*0.20;
      const px = clamp(u ? u.x : (x0+x1)*0.5, x0-pad, x1+pad);
      const py = clamp(u ? u.y : (y0+y1)*0.5, y0-pad, y1+pad);
      return {x:px, y:py};
    }

    function getDockPoint(b, u){
      if(b.kind==="refinery"){
        const p=globalThis.OUHarvester.approach(b,TILE),owner=getEntityById(b.dockUnitId);
        if(u&&owner&&owner.id!==u.id&&owner.alive&&owner.harvesterDock&&owner.order?.type==='return')
          return {x:p.x+TILE*2,y:p.y+((u.id%2)?1:-1)*TILE*2};
        return p;
      }
      const x0 = b.tx*TILE, y0 = b.ty*TILE;
      const x1 = (b.tx+b.tw)*TILE, y1 = (b.ty+b.th)*TILE;
      const cx = (x0+x1)*0.5, cy = (y0+y1)*0.5;
      const pad = (u && u.r) ? u.r*0.65 : TILE*0.25;
      const px = clamp(u ? u.x : cx, x0-pad, x1+pad);
      const py = clamp(u ? u.y : cy, y0-pad, y1+pad);
      const candidates = [
        {x: x1 + pad, y: cy},
        {x: x0 - pad, y: cy},
        {x: cx, y: y1 + pad},
        {x: cx, y: y0 - pad},
        {x: px, y: py},
      ];
      const uTx = u ? tileOfX(u.x) : -999;
      const uTy = u ? tileOfY(u.y) : -999;
      let best = null, bestD = 1e18;
      for (const c of candidates){
        const tx=(c.x/TILE)|0, ty=(c.y/TILE)|0;
        if (!inMap(tx,ty)) continue;
        if (!isWalkableTile(tx,ty)) continue;
        if (!u) return c;
        if (canEnterTileGoal(u, tx, ty, b) || (tx===uTx && ty===uTy)){
          const d2 = (u.x - c.x)**2 + (u.y - c.y)**2;
          if (d2 < bestD){ bestD = d2; best = c; }
        }
      }
      return best || candidates[candidates.length-1];
    }

    function refineryAccessible(b){
      if(!b?.alive||b._refinerySelling)return false;
      if(state.t<(b._dockAccessCheckAt||0))return b._dockAccessOK;
      b._dockAccessCheckAt=state.t+.75;
      b._dockAccessOK=!globalThis.OUHarvester.accessBlocked(b,buildings,inMap,
        (x,y)=>terrain[idx(x,y)]!==0||treeHp[idx(x,y)]>0);
      return b._dockAccessOK;
    }
    function findNearestRefinery(team, wx, wy){
      let best=null, bestD=1e9;
      const fakeU = {x: wx, y: wy, r: 28};
      for (const b of buildings){
        if (!b.alive || b.team!==team || b.kind!=="refinery" || !refineryAccessible(b)) continue;
        const dock = getDockPoint(b, fakeU);
        const d2 = dist2(wx, wy, dock.x, dock.y);
        if (d2<bestD){ bestD=d2; best=b; }
      }
      return best;
    }

    function findNearestFreePoint(wx,wy,u,r=3){
      let best=null,bestD=Infinity;
      const cx=tileOfX(wx),cy=tileOfY(wy);
      for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++){
        const tx=cx+dx,ty=cy+dy;
        if(!canEnterTile(u,tx,ty))continue;
        const c=tileToWorldCenter(tx,ty),d=dist2(wx,wy,c.x,c.y);
        if(d<bestD){bestD=d;best={x:c.x,y:c.y,found:true};}
      }
      return best;
    }

    function clearReservation(u){
      if(u.resTx!=null&&u.resTy!=null&&inMap(u.resTx,u.resTy)){
        const i=idx(u.resTx,u.resTy);if(occResId[i]===u.id)occResId[i]=0;
      }
      u.resTx=null;u.resTy=null;
    }

    function settleInfantryToSubslot(u, dt){
      const cls = (UNIT[u.kind] && UNIT[u.kind].cls) ? UNIT[u.kind].cls : "";
      if (cls!=="inf") return;
      if (!u.alive || u.inTransport) return;
      if (u.target!=null) return;
      const ot = u.order && u.order.type;
      if (ot!=="idle" && ot!=="guard") return;
      // RA2 style: 매 틱 실행, sub-slot 근처면 즉시 고정

      const tx = tileOfX(u.x), ty = tileOfY(u.y);
      if (!inMap(tx,ty)) return;

      const ss = (u.subSlot==null) ? 0 : (u.subSlot & 3);
      const sp = tileToWorldSubslot(tx, ty, ss);
      if (isBlockedWorldPoint(u,sp.x,sp.y)) return;
      const toSlot2 = (u.x - sp.x)**2 + (u.y - sp.y)**2;
      if (toSlot2 < 25){ u.x = sp.x; u.y = sp.y; u.vx = 0; u.vy = 0; u.holdPos = true; return; }

      const center = tileToWorldCenter(tx, ty);
      const toCenter2 = (u.x - center.x)**2 + (u.y - center.y)**2;
      if (toCenter2 > (0.12 * TILE) ** 2) return;

      const i = idx(tx, ty);
      if (occInf && occInf[i] > INF_SLOT_MAX) {
        u.x = center.x; u.y = center.y;
        u.vx = 0; u.vy = 0;
        u.holdPos = true;
        u.subSlot = null; u.subSlotTx = null; u.subSlotTy = null;
        return;
      }

      const dx = sp.x - u.x, dy = sp.y - u.y;
      const d2 = dx*dx + dy*dy;
      if (d2 < 25){
        u.x = sp.x; u.y = sp.y;
        u.vx = 0; u.vy = 0;
        u.holdPos = true;
        return;
      }

      const d = Math.sqrt(d2);
      const easeIn = (d < 15) ? Math.max(0.35, d/15) : 1;
      const maxStep = Math.min(80 * dt * easeIn, Math.max(d * 0.25, 1.5));
      const step = Math.min(maxStep, d);
      const nx = dx / (d||1), ny = dy / (d||1);
      u.x += nx * step;
      u.y += ny * step;

      const velMag = (dt > 0 && step > 0) ? (step / dt) : 0;
      u.vx = nx * velMag;
      u.vy = ny * velMag;
      u.holdPos = true;
    }

    function _tankAimReady(u, desiredDir){
      return globalThis.OUTankMotion ? globalThis.OUTankMotion.ready(u)
        : (u.turretDir === desiredDir && !u.turretTurn);
    }

    function _tankUpdateTurret(u, desiredDir, dt, desiredYaw){
      if ((u.kind === "tank" || u.kind === "ifv") && globalThis.OUTankMotion) {
        if (u._turretUpdatedAt === state.t) return;
        u._turretUpdatedAt = state.t;
        globalThis.OUTankMotion.turret(u,
          Number.isFinite(desiredYaw) ? desiredYaw : globalThis.OUTankMotion.fromDir(desiredDir), dt, worldVecToDir8);
        return;
      }
      if (u.turretDir == null) u.turretDir = (u.dir!=null ? u.dir : 6);
      if (desiredDir == null || desiredDir === u.turretDir){
        u.turretTurn = null;
        return;
      }
      if (!u.turretTurn || u.turretTurn.fromDir==null || u.turretTurn.toDir==null){
        const step = _turnStepTowardTurret(u.turretDir, desiredDir);
        u.turretTurn = { fromDir: u.turretDir, toDir: step.nextDir, stepDir: step.stepDir, t: 0 };
      }
      const { done, frameNum } = _advanceTurnState(u.turretTurn, u.turretTurn.fromDir, u.turretTurn.toDir, dt, 0.045, _turretTurnFrameNum);
      u.turretTurn.frameNum = frameNum;
      if (done){
        u.turretDir = u.turretTurn.toDir;
        u.turretTurn = null;
      }
    }

    function findNearestEnemyFor(team, wx, wy, radius, infOnly=false, unitOnly=false, minRange=0){
      const enemyTeam = (team===TEAM.PLAYER) ? TEAM.ENEMY : TEAM.PLAYER;
      let best=null, bestD=Infinity;
      const r2=radius*radius;
      const iterUnits = (list)=>{
        for (const u of list){
          if (!u.alive || u.team!==enemyTeam || u.inTransport || u.hidden) continue;
          if (infOnly){
            const cls = (UNIT[u.kind] && UNIT[u.kind].cls) ? UNIT[u.kind].cls : "";
            if (cls!=="inf") continue;
          }
          const tx=tileOfX(u.x), ty=tileOfY(u.y);
          if (enemyTeam===TEAM.ENEMY && inMap(tx,ty) && !visible[TEAM.PLAYER][idx(tx,ty)]) continue;
          const d2=dist2(wx,wy,u.x,u.y);
          if (d2>=minRange*minRange && d2<bestD && d2<=r2){ bestD=d2; best=u; }
        }
      };
      if (_unitGridW>0 && _unitGridH>0 && enemyTeam>=0 && enemyTeam<=1){
        const gW=_unitGridW, gH=_unitGridH;
        const cx0=(wx/UNIT_GRID_CELL)|0, cy0=(wy/UNIT_GRID_CELL)|0;
        const cr=Math.ceil(radius/UNIT_GRID_CELL);
        for (let dy=-cr; dy<=cr; dy++){
          for (let dx=-cr; dx<=cr; dx++){
            const cx=cx0+dx, cy=cy0+dy;
            if (cx<0||cx>=gW||cy<0||cy>=gH) continue;
            const ci=cy*gW+cx;
            iterUnits(_unitGrid[enemyTeam][ci]||[]);
          }
        }
      } else {
        iterUnits(units);
      }
      if (infOnly || unitOnly) return best;
      for (const b of buildings){
        if (!b.alive || b.team!==enemyTeam) continue;
        if (b.attackable===false || b.civ || b.kind==='wall') continue;
        if (enemyTeam===TEAM.ENEMY && inMap(b.tx,b.ty) && !visible[TEAM.PLAYER][idx(b.tx,b.ty)]) continue;
        const d2=dist2(wx,wy,b.x,b.y);
        if (d2<bestD && d2<=r2){ bestD=d2; best=b; }
      }
      return best;
    }

    function findNearestAttackMoveTargetFor(team, wx, wy, radius, attackerKind){
      const enemyTeam = (team===TEAM.PLAYER) ? TEAM.ENEMY : TEAM.PLAYER;
      const enemySniper = (team===TEAM.ENEMY && attackerKind==="sniper");
      let best=null, bestD=Infinity;
      const r2=radius*radius;
      const iterUnits = (list)=>{
        for (const u of list){
          if (!u.alive || u.team!==enemyTeam || u.inTransport || u.hidden) continue;
          if (attackerKind==="sniper" && (u.kind==="tank" || u.kind==="harvester" || u.kind==="mcv")) continue;
          if (enemySniper && (UNIT[u.kind]?.cls!=="inf")) continue;
          const d2=dist2(wx,wy,u.x,u.y);
          if (attackerKind==='launcher' && d2<rocket.minRange**2)continue;
          if (d2<=r2 && d2<bestD){ best=u; bestD=d2; }
        }
      };
      if (_unitGridW>0 && _unitGridH>0 && enemyTeam>=0 && enemyTeam<=1){
        const gW=_unitGridW, gH=_unitGridH;
        const cx0=(wx/UNIT_GRID_CELL)|0, cy0=(wy/UNIT_GRID_CELL)|0;
        const cr=Math.ceil(radius/UNIT_GRID_CELL);
        for (let dy=-cr; dy<=cr; dy++){
          for (let dx=-cr; dx<=cr; dx++){
            const cx=cx0+dx, cy=cy0+dy;
            if (cx<0||cx>=gW||cy<0||cy>=gH) continue;
            iterUnits(_unitGrid[enemyTeam][cy*gW+cx]||[]);
          }
        }
      } else {
        iterUnits(units);
      }
      if (!enemySniper){
        if (attackerKind!=="sniper"){
          for (const b of buildings){
            if (!b.alive || b.team!==enemyTeam || b.civ || b.kind==='wall') continue;
            if (b.attackable===false) continue;
            const d2=dist2(wx,wy,b.x,b.y);
            if (attackerKind==='launcher' && d2<rocket.minRange**2)continue;
            if (d2<=r2 && d2<bestD){ best=b; bestD=d2; }
          }
        } else {
          for (const b of buildings){
            if (!b.alive || b.team!==enemyTeam || b.civ || b.kind==='wall') continue;
            if (b.attackable===false || b.kind!=="turret") continue;
            const d2=dist2(wx,wy,b.x,b.y);
            if (attackerKind==='launcher' && d2<rocket.minRange**2)continue;
            if (d2<=r2 && d2<bestD){ best=b; bestD=d2; }
          }
        }
      }
      return best;
    }

    function revealCircle(team, wx, wy, radius){
      const t0x=clamp(((wx-radius)/TILE)|0,0,MAP_W-1);
      const t1x=clamp(((wx+radius)/TILE)|0,0,MAP_W-1);
      const t0y=clamp(((wy-radius)/TILE)|0,0,MAP_H-1);
      const t1y=clamp(((wy+radius)/TILE)|0,0,MAP_H-1);
      const r2=radius*radius;
      for (let ty=t0y; ty<=t1y; ty++){
        for (let tx=t0x; tx<=t1x; tx++){
          const cx=(tx+.5)*TILE, cy=(ty+.5)*TILE;
          if (dist2(wx,wy,cx,cy)<=r2){
            const i=idx(tx,ty);
            visible[team][i]=1;
            explored[team][i]=1;
          }
        }
      }
    }

    function updateVision(){
      const fogOn = (typeof getFogEnabled==="function") ? !!getFogEnabled() : true;
      if (!fogOn){
        visible[TEAM.PLAYER].fill(1); explored[TEAM.PLAYER].fill(1);
        visible[TEAM.ENEMY].fill(1);  explored[TEAM.ENEMY].fill(1);
        return;
      }
      visible[TEAM.PLAYER].fill(0);
      visible[TEAM.ENEMY].fill(0);

      for (const b of buildings){
        if (!b.alive) continue;
        if (b.civ) continue;
        const v = BUILD[b.kind]?.vision || 0;
        if (v>0 && (b.team===TEAM.PLAYER || b.team===TEAM.ENEMY)) {
          revealCircle(b.team,b.x,b.y,v);
        }
        if (b.team===TEAM.PLAYER || b.team===TEAM.ENEMY){
          const t=b.team;
          for (let ty=b.ty; ty<b.ty+b.th; ty++){
            for (let tx=b.tx; tx<b.tx+b.tw; tx++){
              if (!inMap(tx,ty)) continue;
              const i=idx(tx,ty);
              visible[t][i]=1;
              explored[t][i]=1;
            }
          }
        }
      }

      for (const u of units){
        if (!u.alive) continue;
        // 저격IFV: 사정거리(1200)만큼 시야 확보 (저격병과 동일). vision < range인 경우 range로 reveal.
        const visR = Math.max(UNIT[u.kind]?.vision || 200, u.range || 0);
        revealCircle(u.team,u.x,u.y, visR);
      }
    }

    function spawnBullet(team,x,y,tx,ty,dmg,ownerId, opt={}){
      const kind = opt.kind || "bullet";
      if (kind==="shell"){
        const dx=tx-x, dy=ty-y;
        const dist=Math.hypot(dx,dy)||1;
        const dur = opt.dur ?? Math.max(0.10, Math.min(0.18, dist/2200));
        bullets.push({
          kind:"shell",
          team,
          x0:x, y0:y, x1:tx, y1:ty,
          x, y,
          t:0, dur, z0: opt.z0 ?? 0,
          h: opt.h ?? (18 + Math.min(46, dist*0.10)),
          dmg, ownerId, groundSplashDmg:opt.groundSplashDmg||0,
          tid: opt.tid ?? null,
          allowFriendly: !!opt.allowFriendly
        });
        return;
      }
      const sp = opt.sp ?? 680;
      const dx=tx-x, dy=ty-y;
      const d=Math.hypot(dx,dy)||1;
      const bl = {kind: (opt.kind||"bullet"),team,x,y,vx:dx/d*sp,vy:dy/d*sp,life:(opt.life??0.35),dmg,ownerId, tx:(opt.tx??tx), ty:(opt.ty??ty)};
      if (opt.kind==="missile"){
        bl.z = opt.z0 ?? 0; bl.vz = opt.vz ?? 80;
        bl.tid = opt.tid ?? null;
        bl.sp = sp;
        bl._trail = [{x,y,z:bl.z}];
      }
      bullets.push(bl);
    }

    // The ground pivot is still used for range, damage and fog. Store a
    // separate visual elevation for the beam and its contact flash. Values
    // are measured on the V4 / V2 poses at 1x, before camera zoom.
    function contactHeight(target){
      if(!target?.kind)return 0;
      let lift=0;
      if(global.OUInfantryMotion.supports(target)){
        const low=global.OUInfantryMotion.poseAt(target,state.t).blend;
        const upright=target.kind==='infantry'?28:27;
        lift=upright+(7.5-upright)*low;
      }else if(UNIT[target.kind]?.cls==='veh'){
        lift=(target.r||24)*.58;
      }else if(BUILD[target.kind]){
        lift=BUILD[target.kind].hLevel*17;
      }
      return lift/global.OUTankConfig.heightToScreen;
    }

    // A delayed pose or a burst can start after the target has moved or
    // crouched. Sample once per flash, then leave the whole segment fixed.
    function settleContact(tr){
      const target=getEntityById(tr.contactId);
      if(target?.alive&&!target.hidden&&!target.inTransport){
        tr.x1=target.x+tr.offsetX;
        tr.y1=target.y+tr.offsetY;
        tr.z1=contactHeight(target);
      }
      tr.contactId=null;
    }

    function spawnTrace(x0,y0,x1,y1,team, opt={}){
      if (traces.length > 70) return;  // 대규모 교전 시 렌더 부하 방지
      const life = (opt.life ?? 0.09);
      window.__combatUntil = Math.max(window.__combatUntil||0, performance.now()+12000);
      const tr={x0,y0,x1,y1,z0:opt.z0||0,z1:contactHeight(opt.target),team,life,
        maxLife:opt.maxLife??life,kind:opt.kind||"line",delay:opt.delay??0,fx:opt.fx||null};
      if(opt.target?.id!=null&&tr.delay>0){
        tr.contactId=opt.target.id;
        tr.offsetX=x1-opt.target.x;
        tr.offsetY=y1-opt.target.y;
      }
      traces.push(tr);
    }

    function spawnMGTracers(shooter, target){
      const vehicleMuzzle=shooter.kind==='infantry'?globalThis.OUTank3D?.infantryMuzzleWorld?.(shooter,state.t):shooter.kind==='ifv'?globalThis.OUIFV.muzzle(shooter,state.t):null;
      const dx = target.x - shooter.x;
      const dy = target.y - shooter.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx/d, ny = dy/d;
      const px = -ny, py = nx;

      const MUZZLE_RISE = 48;
      const lift = (x,y)=>{
        const iso = worldToIso(x,y);
        const w = isoToWorld(iso.x, iso.y - MUZZLE_RISE);
        return {x:w.x, y:w.y};
      };

      const fxCount = traces.length + casings.length + impacts.length;
      const ultraLite = fxCount > 50;   // 대규모 교전 시 최소 이펙트만 (확대 시 렉 방지)
      const lite = fxCount > 28 || ultraLite;
      const bursts = ultraLite ? 1 : (lite ? 2 : 3);
      const gap = shooter.kind === 'ifv' ? .102 : .073;
      const tracerLife = 0.055;
      const muzzleLife = 0.045;
      // Only the visual event waits for the second pose. Damage stays on this tick.
      const lead=shooter.kind==='infantry' ? Math.max(0,shooter.firePose.effectAt-state.t) : 0;

      for (let i=0;i<bursts;i++){
        const delay = lead+i*gap;
        const spread = (Math.random()*2-1) * (target.kind ? 2 : 6);
        const endX = target.x + px*spread;
        const endY = target.y + py*spread;

        const mx = shooter.x + px*((Math.random()*2-1)*3) + nx*(6 + Math.random()*4);
        const my = shooter.y + py*((Math.random()*2-1)*3) + ny*(6 + Math.random()*4);

        const m0 = vehicleMuzzle || lift(mx, my);
        const mx2 = m0.x, my2 = m0.y;

        spawnTrace(mx2, my2, endX, endY, shooter.team, { kind:"mg", fx:shooter.kind, life:tracerLife, delay, target, z0:vehicleMuzzle?.z||0 });

        if (flashes.length <= 90){
          const f0 = vehicleMuzzle || lift(shooter.x + nx*14, shooter.y + ny*14);
          // The audio sample contains all three transients. The other flashes are visual only.
          flashes.push({ fx:shooter.kind, sound:shooter.kind==='ifv'?'crew':shooter.kind, silent:i!==0,
            team:shooter.team, maxLife:muzzleLife, x: f0.x, y: f0.y, z:vehicleMuzzle?.z||0, r: shooter.kind==='infantry'?5+Math.random()*3:22+Math.random()*8, life: muzzleLife, delay });
        }

        if (!lite && !ultraLite){
          const side = (Math.random() < 0.5) ? -1 : 1;
          const ex = shooter.x + px*side*6 + nx*6;
          const ey = shooter.y + py*side*6 + ny*6;
          const e0 = lift(ex, ey);
          const ex2 = e0.x, ey2 = e0.y;
          const sp = 260 + Math.random()*260;
          casings.push({
            x: ex2, y: ey2,
            vx: (px*side*0.85 - nx*0.25) * sp + (Math.random()*2-1)*30,
            vy: (py*side*0.85 - ny*0.25) * sp + (Math.random()*2-1)*30,
            z: 8 + Math.random()*10,
            vz: 260 + Math.random()*220,
            rot: Math.random()*Math.PI*2,
            w: 4.5, h: 2.0,
            life: 0.20,
            delay
          });
        }

        // Entity hits already flash at the raised endpoint in combat_lights.
        // Reserve ground sparks for actual terrain hits.
        const sparks = target.kind || ultraLite ? 0 : (lite ? 1 : 4);
        for (let k=0;k<sparks;k++){
          const ang = Math.random()*Math.PI*2;
          const spd = 40 + Math.random()*90;
          impacts.push({
            x: target.x + px*((Math.random()*2-1)*8) + nx*((Math.random()*2-1)*8),
            y: target.y + py*((Math.random()*2-1)*8) + ny*((Math.random()*2-1)*8),
            vx: Math.cos(ang)*spd,
            vy: Math.sin(ang)*spd,
            delay, life: 0.16 + Math.random()*0.08
          });
        }
      }
    }

    function spawnSniperTracer(shooter, target){
      const vehicleMuzzle=shooter.kind==='ifv'?globalThis.OUIFV.muzzle(shooter,state.t):
        globalThis.OUTank3D?.infantryMuzzleWorld?.(shooter,state.t);
      const delay=shooter.kind==='sniper'?Math.max(0,shooter.firePose.effectAt-state.t):0;
      const dx = target.x - shooter.x;
      const dy = target.y - shooter.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx/d, ny = dy/d;

      const MUZZLE_RISE = 48;
      const lift = (x,y)=>{
        const iso = worldToIso(x,y);
        const w = isoToWorld(iso.x, iso.y - MUZZLE_RISE);
        return {x:w.x, y:w.y};
      };

      const mx = shooter.x + nx*12;
      const my = shooter.y + ny*12;
      const m0 = vehicleMuzzle || lift(mx, my);

      spawnTrace(m0.x, m0.y, target.x, target.y, shooter.team, { kind:"snip", fx:shooter.kind, life: 0.10, delay, target, z0:vehicleMuzzle?.z||0 });

      const f0 = vehicleMuzzle || lift(shooter.x + nx*14, shooter.y + ny*14);
      flashes.push({ fx:'sniper', team:shooter.team, maxLife:.075, x: f0.x, y: f0.y, z:vehicleMuzzle?.z||0, r: 18 + Math.random()*6, life: .075, delay });
    }

    const quietShot = u => u.kind==='sniper' || (u.kind==='ifv' && u.passKind==='sniper');
    function isHitscanUnit(u){
      return !!(u.hitscan || UNIT[u.kind]?.hitscan || (u.kind==="ifv" && u.passKind==="sniper"));
    }

    function setFacingForShot(shooter, target){
      if (!shooter || shooter.inTransport) return;
      if (shooter.kind!=="infantry" && shooter.kind!=="sniper") return;
      if (!target) return;
      const dx = (target.x - shooter.x);
      const dy = (target.y - shooter.y);
      const fd = worldVecToDir8(dx, dy);
      shooter.faceDir = fd;
      shooter.dir = fd;
      shooter.fireDir = fd;
      shooter.fireHoldT = Math.max(shooter.fireHoldT||0, 0.40);
      globalThis.OUInfantryMotion.shot(shooter,state.t);
    }

    function hitscanShot(shooter,target){
      const cover=global.OUWall.intercept(buildings,shooter,target,TILE);
      if(cover)target=cover;
      setFacingForShot(shooter, target);
      if(shooter.kind==='ifv'){shooter.lastShotAt=state.t;shooter.shotSerial=(shooter.shotSerial||0)+1;}
      if (shooter.kind==="infantry" || (shooter.kind==="ifv" && shooter.passKind==="infantry")){
        spawnMGTracers(shooter, target);
      } else if (shooter.kind==="sniper" || (shooter.kind==="ifv" && shooter.passKind==="sniper")){
        if (spawnSniperTracer) spawnSniperTracer(shooter, target);
      } else {
        spawnTrace(shooter.x,shooter.y,target.x,target.y,shooter.team);
      }
      let dmg = shooter.dmg;
      const isInfTarget = (target && !BUILD[target.kind] && (UNIT[target.kind]?.cls==="inf"));
      if (shooter.kind==="sniper" || (shooter.kind==="ifv" && shooter.passKind==="sniper")){
        dmg = isInfTarget ? 125 : 1;
      }
      dmg *= getVeteranCombat(shooter);
      applyDamage(target, dmg, shooter.id, shooter.team, quietShot(shooter));
      return !cover;
    }

    function fireTankShell(shooter,target,opt={}){
      target=global.OUWall.intercept(buildings,shooter,target,TILE)||target;
      // Sound follows the shooter even if the brief visual is culled before the next draw.
      const queued = global.OUFieldAudio?.at('tank', shooter);
      if (globalThis.OUTankMotion) {
        shooter.lastShotAt = state.t;
        shooter.shotSerial = (shooter.shotSerial || 0) + 1;
        const muzzle = globalThis.OUTankMotion.muzzle(shooter, state.t);
        flashes.push({fx:'tank',silent:!!queued,x:muzzle.x,y:muzzle.y,z:muzzle.z,r:24,life:.08,maxLife:.08,delay:0});
        spawnBullet(shooter.team,muzzle.x,muzzle.y,target.x,target.y,opt.dmg ?? shooter.dmg,shooter.id,
          {kind:"shell",dur:.12,h:18,z0:muzzle.z,groundSplashDmg:opt.groundSplashDmg||0,tid:target.id,allowFriendly:!!shooter.order?.allowFriendly});
        return;
      }
      const dx = target.x - shooter.x, dy = target.y - shooter.y;
      const d = Math.hypot(dx,dy)||1;
      const nx = dx/d, ny = dy/d;

      const lift = (x,y)=>{ const iso = worldToIso(x,y); return isoToWorld(iso.x, iso.y - 48); };
      const muzzle = lift(shooter.x + nx*16, shooter.y + ny*16);

      flashes.push({fx:'tank',silent:!!queued,maxLife:.1,x: muzzle.x, y: muzzle.y, r: 26 + Math.random()*12, life: 0.10, delay: 0});
      spawnTrace(muzzle.x, muzzle.y, muzzle.x + nx*26, muzzle.y + ny*26, shooter.team, { kind:"mg", life: 0.06, delay: 0 });

      spawnBullet(shooter.team, muzzle.x, muzzle.y, target.x, target.y, shooter.dmg, shooter.id, { kind:"shell", dur: 0.12, h: 18, tid: target.id, allowFriendly: !!(shooter.order && shooter.order.allowFriendly) });
    }

    // RA2-style shared hover missile (IFV, Patriot, Aegis 공통)
    // 공격 타일과 1:1 매칭: life를 목표 도달 시점에 맞춰 궤적 오버슈트 방지
    function spawnHoverMissile(team, muzzleX, muzzleY, target, dmg, ownerId, opt){
      const tx = target.x, ty = target.y;
      const dx = tx - muzzleX, dy = ty - muzzleY;
      const dist = Math.hypot(dx,dy) || 1;

      const sp = opt.sp ?? 1350;
      const baseLife = dist / sp;
      // 최소 버퍼만 사용 (0.06→0.015): 81유닛 오버슈트 → ~20유닛
      const life = Math.max(0.06, Math.min(2.0, baseLife + (opt.lifeAdd ?? 0.015)));

      const tid = (target && typeof target.id==="number") ? target.id : null;
      const count = opt.count ?? 1;

      for (let i = 0; i < count; i++){
        spawnBullet(team, muzzleX, muzzleY, tx, ty, dmg, ownerId, {
          sp, kind:"missile", life, tx, ty, tid, aimX:tx, aimY:ty, vz: opt.vz ?? 80, z0:opt.z0??0
        });
      }
    }

    function fireIFVMissiles(u, t){
      const queued = global.OUFieldAudio?.at('ifv', u);
      for(let port=0;port<2;port++){
        const muzzle=globalThis.OUIFV.muzzle(u,state.t,port);
        flashes.push({fx:'ifv',silent:!!queued || port!==0,team:u.team,x:muzzle.x,y:muzzle.y,z:muzzle.z,r:23,life:.085,maxLife:.085,delay:0});
        spawnHoverMissile(u.team,muzzle.x,muzzle.y,t,u.dmg,u.id,{count:1,z0:muzzle.z});
      }
    }

    const oreCandidates=[];
    function rebuildOreCandidates(){
      oreCandidates.length=0;
      for(let i=0;i<ore.length;i++)if(ore[i]>0)oreCandidates.push(i);
    }
    function findBestOrePatch(u,center){
      const wx=center?.x??u.x,wy=center?.y??u.y,cx=tileOfX(wx),cy=tileOfY(wy);
      let nearby=null,global=null,occupied=null,nearD=Infinity,globalD=Infinity,occupiedD=Infinity;
      // Preserve row-major tie-breaking and the original three search priorities.
      for(const ii of oreCandidates){
        if(ore[ii]<=0)continue;
        const tx=ii%MAP_W,ty=Math.floor(ii/MAP_W);
        if(!isWalkableTile(tx,ty))continue;
        const near=Math.abs(tx-cx)<=18&&Math.abs(ty-cy)<=18;
        const p=tileToWorldCenter(tx,ty),d=dist2(wx,wy,p.x,p.y);
        if(occVeh&&(occVeh[ii]||0)>0){
          if(near&&d<occupiedD){occupiedD=d;occupied={tx,ty};}
        }else{
          if(near&&d<nearD){nearD=d;nearby={tx,ty};}
          if(d<globalD){globalD=d;global={tx,ty};}
        }
      }
      return nearby||global||occupied;
    }

    function resetVehiclePath(u){
      clearReservation(u);
      externalPaths.delete(u.id);attackPaths.delete(u.id);
      u.path=null;u.pathI=0;u.flowGoal=null;u.navGoal=null;u._trafficGoal=null;
      u.holdAttack=u.holdPos=u.waitingForTile=u.turningToPath=false;
      u.repathCd=u.stuckTime=u.blockT=0;
      u.vx=u.vy=0;
    }

    // The temporary order owns movement. Neither a wave nor an auto-target
    // may overwrite the interrupted job. Cargo and manual ore stay on the unit.
    function updateVehicleResponse(u,dt){
      if(u.harvesterDock || u._serviceDepot!=null || u.inTransport || u.hidden)return false;
      let job=u.order?.type==="pursue" ? u.order : null;
      const a=crushIndex.nextAttacker(u);
      if(!job && !a)return false;
      if(job && (!a || state.t>job.until || state.t-job.progressAt>1.8)){
        const {resume,target}=job;
        // An unreachable attacker must not immediately take ownership
        // again via either the damage hook or normal tank retaliation.
        if(a){
          u._pursuitRetry=state.t+3.5;
          u._blockedAttacker=a.id;
          crushIndex.forget(u);
        }
        resetVehiclePath(u);
        u.order=resume;u.target=target;
        if(resume.type==="attack" && !getEntityById(target)){
          u.order={type:"idle",x:u.x,y:u.y};u.target=null;
        }else if(resume.type==="harvest" && inMap(resume.tx,resume.ty) && ore[idx(resume.tx,resume.ty)]>0){
          setPathTo(u,(resume.tx+.5)*TILE,(resume.ty+.5)*TILE);
        }else if(["move","attackmove","guard_return"].includes(resume.type)){
          setPathTo(u,resume.x,resume.y);
        }
        return true;
      }
      if(!job){
        job={type:"pursue",manual:true,resume:u.order,target:u.target,until:state.t+7};
        u.order=job;u.target=null;
      }
      if(job.pursuing!==a.id){
        resetVehiclePath(u);
        job.pursuing=a.id;job.progressAt=state.t;job.bestDistance=Infinity;
      }
      const d=Math.hypot(a.x-u.x,a.y-u.y);
      if(d<job.bestDistance-TILE*.15){job.bestDistance=d;job.progressAt=state.t;}
      // Repeated hits do not restart a good path or reset the turn.
      if(u.repathCd<=0 && !externalPaths.has(u.id) &&
          (!u.path || u.navGoal?.tx!==tileOfX(a.x) || u.navGoal?.ty!==tileOfY(a.y))){
        setPathTo(u,a.x,a.y);
        u.repathCd=.24;
      }
      followVehiclePath(u,dt);
      crushInfantry(u);
      return true;
    }

    function tickUnits(dt){
        rebuildOreCandidates();
        crushIndex.rebuild();
        if (units.length >= UNIT_GRID_MIN_UNITS && (!state._lastGridRebuild || state.t - state._lastGridRebuild > 0.1)) {
          state._lastGridRebuild = state.t;
          buildUnitSpatialGrid();
        } else if (units.length < UNIT_GRID_MIN_UNITS && _unitGridW > 0) {
          _unitGridW = 0; _unitGridH = 0;
        }
        clearOcc(dt);
        _pathDeadline = performance.now() + 4;
        drainExternalPaths();
        drainAttackPaths();
        assignFlowFieldToGroups();
        updatePassages();
        for (let i=0; i<units.length; i++){
          const u = units[i];
          if (i>0){
            const prev = units[i-1];
            crushIndex.update(prev);
            if (prev.alive && !prev.inTransport && prev._occOldTx!=null && prev._occOldTy!=null){
              const nTx=tileOfX(prev.x), nTy=tileOfY(prev.y);
              if (prev._occOldTx!==nTx || prev._occOldTy!==nTy){
                updateOccForUnitMove(prev, prev._occOldTx, prev._occOldTy, nTx, nTy);
              }
            }
          }
          u._occOldTx = tileOfX(u.x), u._occOldTy = tileOfY(u.y);
          if (!u.alive) continue;
          const screenRange=u.kind==='launcher'?rocket.minRange:0;
          if(screenRange){
            // Only a current, in-range order may keep the rack raised.
            const target=u.order?.type==='forcefire'?u.order:u.order?.type==='attack'?getEntityById(u.target):null;
            if(!target||target.alive===false||target.attackable===false||target.hidden||target.inTransport||
               u._serviceLock||u.order.type==='serviceWait'||Math.hypot(target.x-u.x,target.y-u.y)>u.range){
              rocket.lower(u,dt);
              if(target?.hidden||target?.inTransport){u.target=null;u.order={type:'idle',x:u.x,y:u.y};}
            }
          }
          if ((u._serviceLock && !u._serviceLeaving)||u.order?.type==='serviceWait') continue; // Entry and repair own the pose.
          applyEliteHeal(u, dt);
          const eliteFx = (u.kind==="infantry" || u.kind==="sniper") ? u :
            (u.kind==="ifv" && u.passengerId && (u.passKind==="infantry" || u.passKind==="sniper") ? getEntityById(u.passengerId) : null);
          if (eliteFx && eliteFx.eliteFlashUntil && state.t < eliteFx.eliteFlashUntil){
            if ((eliteFx._eliteSparkNext || 0) <= state.t){
              eliteFx._eliteSparkNext = state.t + 0.12;
              const fx = (u.kind==="ifv") ? u : eliteFx;
              for (let k=0;k<6;k++){
                impacts.push({x:fx.x+(Math.random()*12-6), y:fx.y+(Math.random()*12-6), vx:(Math.random()*160-80), vy:(Math.random()*160-80), life:0.22});
              }
            }
          }
          if (u.shootCd>0) u.shootCd -= dt;
          if (u.flash && u.flash>0) u.flash -= dt;
          if (u.repathCd>0) u.repathCd -= dt;
          if (u.avoidCd>0) u.avoidCd -= dt;
          if (u.holdPosT>0) u.holdPosT -= dt;
          if (u.fireHoldT>0) u.fireHoldT -= dt;
    
          u._justShot = false;
    
          // IFV weapon stats by passenger: apply early so u.range/u.dmg are correct for rest of tick (저격IFV 사정거리 = 저격병과 동일).
          if (u.kind==="ifv"){
            if (u.passengerId && u.passKind==="sniper"){
              u.dmg = 125; u.range = (UNIT.sniper && UNIT.sniper.range) || 1200; u.rof = 2.20/2.0; u.hitscan = true;
            } else if (u.passengerId && u.passKind==="infantry"){
              u.dmg = (UNIT.infantry && UNIT.infantry.dmg) || 12; u.range = 620; u.rof = ((UNIT.infantry && UNIT.infantry.rof) || 0.55)/2.0; u.hitscan = true;
            } else if (u.passengerId && u.passKind==="engineer"){
              u.dmg = 0; u.range = 0; u.rof = UNIT.ifv.rof; u.hitscan = true;
            } else {
              u.dmg = UNIT.ifv.dmg; u.range = UNIT.ifv.range; u.rof = UNIT.ifv.rof; u.hitscan = UNIT.ifv.hitscan;
            }
          }
    
          // If a movement order is active, cancel any lingering firing pose
          if (u.order && (u.order.type==="move" || u.order.type==="attackmove")){ u.fireHoldT=0; u.fireDir=null; }
          // Also: if we're currently moving and we did NOT fire this tick, don't keep the firing pose.
          // This prevents 'attack animation while approaching' or while chasing.
          const mv = (Math.abs(u.vx||0) + Math.abs(u.vy||0));
          if (mv > 0.5 && !u._justShot){ u.fireHoldT = 0; u.fireDir = null; }
    
    
          // Ensure core flags exist (prevents command filters from dropping orders)
          if (u.type!=="unit") u.type="unit";
          u.canAttack = ((u.dmg||0)>0 && (u.range||0)>0 && u.kind!=="engineer" && u.kind!=="harvester");
    
    
          if (u.aggroCd>0) u.aggroCd -= dt;
          // Keep the command system's latest order and route. Stop, changes of
          // destination and boarding replace that order normally during the hold.
          if (globalThis.OUInfantryMotion.cycling(u,state.t)){
            global.OUFieldAudio?.cycle(u);
            u.vx=u.vy=0;
            continue;
          }
          // Safety: clear stale targets so idle units don't get treated as "active" and pushed around.
          if (u.target!=null && (u.order==null || u.order.type==="idle" || u.order.type==="guard")){
            const tt=getEntityById(u.target);
            if (!tt || !tt.alive || tt.attackable===false) u.target=null;
          }
    
          // Dynamic combat flags (fix: some units couldn't attack because these were missing).
          u.canAttack = ((u.dmg||0)>0 && (u.range||0)>0);
          // hitscan may change (e.g., IFV passenger), keep it truthy if either dynamic or static says so.
          u.hitscan = !!(u.hitscan || UNIT[u.kind]?.hitscan);
    
          // 차량(탱크/굴착기): 정지 상태에서도 겹친 적 보병 즉사 (이동 없이 밟기)
          if (canCrushInf(u)) crushInfantry(u);
          if (u.team===TEAM.ENEMY && (u.kind==="tank" || u.kind==="harvester") &&
              updateVehicleResponse(u,dt)) continue;
    
          if (!u.order || u.order.type!=="attack") u.holdAttack = false;
    
          // HARD IDLE LOCK: if a unit should be stationary, freeze it completely (no path, no nudges, no steering drift).
          // Auto-attack fix: if we can shoot and we're idle/guard/attackmove with no target, acquire enemies automatically.
          // Throttle: don't run findNearestEnemyFor every frame for every unit (huge cost in mass combat).
          if (!u.inTransport && !u.hidden && u.team!==TEAM.CIV && (u.dmg||0)>0 && (u.range||0)>0){
            const otPre = u.order && u.order.type;
            const wantsAuto = (!u.target && (otPre==="idle" || otPre==="guard" || otPre==="guard_return" || otPre==="attackmove"));
            if (wantsAuto && u.aggroCd<=0 && state.t >= (u._nextAcquire||0)){
              const infThrottle = (u.team===TEAM.ENEMY && (u.kind==="infantry" || u.kind==="sniper")) ? 0.65 + (u.id % 13)*0.05 : 0.18 + (u.id % 7)*0.02;
              u._nextAcquire = state.t + infThrottle;
              const sniperMode = (u.kind==="sniper" || (u.kind==="ifv" && u.passKind==="sniper"));
      const manualLock = !!(u.order && u.order.manual && u.order.allowAuto!==true);
              const vis = Math.max(UNIT[u.kind]?.vision || 300, u.range || 0); // 저격IFV: u.range(1200) 사용
              const cand = findNearestEnemyFor(u.team, u.x, u.y, vis, sniperMode, true, screenRange); // unitOnly
              if (cand){
                if (!sniperMode || isEnemyInf(cand)){
                  u.order = {type:"attack", x:u.x, y:u.y, tx:null, ty:null};
                  u.target = cand.id;
                  setPathTo(u, cand.x, cand.y);
                  u.repathCd = 0.25;
                  u.aggroCd = aggroDelay(u, 0.25);
                }
              }
            }
          }
    
          const ot0 = u.order && u.order.type;
          const shouldRest = (u.alive && !u.inTransport && u.target==null && (ot0==="idle" || ot0==="guard") &&
                              !(u.kind==="harvester" && (u.returning || u.manualOre!=null)));
          if (shouldRest){
            u.restX = u.x; u.restY = u.y;
            u.path = null; u.pathI = 0;
            u.flowGoal = null;
            clearReservation(u);
            u.vx = 0; u.vy = 0;
            u.stuckT = 0; u.stuckTime = 0; u.yieldCd = 0; u.avoidCd = 0;
            u.x = u.restX; u.y = u.restY;
            const cls = (UNIT[u.kind] && UNIT[u.kind].cls) ? UNIT[u.kind].cls : "";
            if (cls === "inf") u.holdPos = true;
          } else {
            u.restX = null; u.restY = null;
          }
    
          // Sniper cloaking:
    // - Cloak when idle/standing.
    // - Reveal while moving (including any path-follow), and for a while after firing.
    // v130: detect movement without relying on vx/vy (some paths update position directly).
    if (u.kind==="sniper"){
      // v1441: Sniper sprite was turning invisible due to default cloak logic.
      // Cloaking is now optional. Default is OFF (UNIT.sniper.cloak=false).
      if (!UNIT.sniper.cloak){
        u.cloakBreak = 999;
        u.cloaked = false;
        u._justShot = false;
      } else {
      if (u.cloakBreak>0) u.cloakBreak -= dt;
    
      const ot = (u.order && u.order.type) ? u.order.type : "idle";
      const hasPath = (u.path && u.path.length && u.pathI < u.path.length);
    
      // Goal distance heuristic for orders that should count as "moving"
      let gx = u.x, gy = u.y;
      if (ot==="move" || ot==="guard_return" || ot==="attackmove"){
        gx = (u.order && (u.order.tx!=null)) ? u.order.tx : ((u.order && u.order.x!=null) ? u.order.x : u.x);
        gy = (u.order && (u.order.ty!=null)) ? u.order.ty : ((u.order && u.order.y!=null) ? u.order.y : u.y);
      } else if (ot==="forcefire"){
        gx = (u.order && u.order.x!=null) ? u.order.x : u.x;
        gy = (u.order && u.order.y!=null) ? u.order.y : u.y;
      } else if (ot==="attack"){
        const tt = (u.target!=null) ? getEntityById(u.target) : null;
        if (tt){ gx = tt.x; gy = tt.y; }
      }
    
      const dGoal2 = dist2(u.x,u.y,gx,gy);
      const vel = Math.hypot(u.vx||0, u.vy||0);
    
      const moving = hasPath || vel>2.0 || ((ot==="move" || ot==="attackmove" || ot==="guard_return" || ot==="forcefire") && dGoal2 > 24*24);
    
      if (moving){
        // Reveal while moving.
        u.cloakBreak = Math.max(u.cloakBreak, 0.65);
      }
    
      u.cloaked = (u.cloakBreak<=0.001);
      u._justShot = false;
      }
    }
    
    // IFV: passenger and repair timer
          if (u.kind==="ifv"){
            if (u.repairCd>0) u.repairCd -= dt;
          }
    
          // IFV weapon mode switching based on passenger (dmg/range/rof already set at tick start; keep in sync for engineer repair branch).
          if (u.kind==="ifv"){
            u.dmg = UNIT.ifv.dmg; u.range = UNIT.ifv.range; u.rof = UNIT.ifv.rof; u.hitscan = UNIT.ifv.hitscan;
            if (u.passKind==="infantry"){
              u.dmg = (UNIT.infantry && UNIT.infantry.dmg) || 12; u.range = 620; u.rof = ((UNIT.infantry && UNIT.infantry.rof) || 0.55)/2.0; u.hitscan = true;
            } else if (u.passKind==="sniper"){
              u.dmg = 125; u.range = (UNIT.sniper && UNIT.sniper.range) || 1200; u.rof = 2.20/2.0; u.hitscan = true;
            } else if (u.passKind==="engineer"){
              // Engineer IFV: repairs friendly vehicles (auto + manual).
              // Rules:
              // - Moves to the target, then repairs ONLY while idle/standing still (no "drive-by" repairing).
              // - Heal rate is moderate (no instant full heal).
              u.dmg = 0; u.range = 0; u.hitscan = true;
    
              const REPAIR_RANGE = 260;         // v54: looser repair range (in-range repairs feel responsive)
              const REPAIR_INTERVAL = 1.25;     // seconds per tick (slower ticks, bigger heals)
              const REPAIR_AMOUNT = 24;         // hp per tick
    
              // validate / auto-pick a repair target
              const allowAutoRepair = (!u.order || u.order.type==="idle" || u.order.type==="guard" || u.order.type==="attackmove" || u.order.type==="attack");
    
              let rt = (u.repairTarget!=null) ? getEntityById(u.repairTarget) : null;
              const isRepairableVeh = (e)=>{
                if (!e || !e.alive || e.team!==u.team) return false;
                if (e.id===u.id) return false; // never self-repair
                if (BUILD[e.kind]) return false;
                const cls = (UNIT[e.kind] && UNIT[e.kind].cls) ? UNIT[e.kind].cls : "";
                if (cls!=="veh") return false;
                if (e.hp>=e.hpMax-0.5) return false;
                return true;
              };
              if (!isRepairableVeh(rt)){ u.repairTarget=null; rt=null; }
    
              if (!rt && allowAutoRepair && state.t >= (u._nextRepairSearch||0)){
                u._nextRepairSearch = state.t + 0.4;
                let best=null, bestD2=Infinity;
                for (const tu of units){
                  if (!isRepairableVeh(tu)) continue;
                  const d2 = dist2(u.x,u.y,tu.x,tu.y);
                  if (d2<760*760 && d2<bestD2){ best=tu; bestD2=d2; }
                }
                if (best){ u.repairTarget=best.id; rt=best; }
              }
    
              if (rt){
                const d2 = dist2(u.x,u.y,rt.x,rt.y);
    
                // Approach phase: move toward target
                if (d2 > REPAIR_RANGE*REPAIR_RANGE){
                  // Approach phase: force move toward target (engineer IFV never auto-attacks)
                  u.target = null; u.attackTarget = null;
                  u.order = {type:"move", x:u.x, y:u.y, tx:null, ty:null};
                  if (u.repathCd<=0){
                    setPathTo(u, rt.x, rt.y);
                    u.repathCd = 0.30;
                  }
                } else {
                  // In-range: STOP and repair only while idle (no repair while moving)
                  if (u.order.type!=="idle"){
                    u.order = {type:"idle", x:u.x, y:u.y, tx:null, ty:null};
                    u.path = null; u.pathI = 0;
                  clearReservation(u);
                  }
    
                  // Repair tick (only when standing still)
                  if ((!u.path || u.pathI>= (u.path?.length||0)) && u.repairCd<=0){
                    rt.hp = Math.min(rt.hpMax, rt.hp + REPAIR_AMOUNT);
                    global.OUFieldAudio?.weld(u,rt);
                    rt.flash = Math.max(rt.flash||0, 0.16);
                    healMarks.push({x:rt.x, y:rt.y-18, life:0.25});
                    // weld sparks + red-cross marker
                    for (let k=0;k<6;k++){
                      impacts.push({x:rt.x+(Math.random()*12-6), y:rt.y+(Math.random()*12-6), vx:(Math.random()*160-80), vy:(Math.random()*160-80), life:0.22});
                    }
                    healMarks.push({x:rt.x, y:rt.y-24, life:0.55});
                    u.repairCd = REPAIR_INTERVAL;
                  }
                }
              }
            } else {
              u.dmg = 18; u.range = 420; u.rof = 0.85; u.hitscan = false;
            }
          }
    
    
    // Boarding owns movement until completed or superseded by another command.
    if(r.updateIFVBoarding(u,dt,followPath))continue;

    // Units inside transports do not move/act.
          if (u.inTransport){
            const carrier = getEntityById(u.inTransport);
            if (!carrier || !carrier.alive){ u.inTransport=null; u.hidden=false; u.selectable=true; }
            else { u.x = carrier.x; u.y = carrier.y; }
            continue;
          }
    
    
          // Passive regen: Harvester slowly repairs itself if not taking damage for 1s.
          if (u.kind==="harvester" && u.hp<u.hpMax){
            if (state.t - (u.lastDamaged ?? -1e9) >= 1.0){
              const regenRate = 18; // hp per second (slow)
              u.hp = Math.min(u.hpMax, u.hp + regenRate*dt);
            }
          }
    
          // Tank damage state: below 30% HP -> crippled (slower) until healed above 50%.
          if (u.kind==="tank"){
            const hpPct = (u.hpMax>0) ? (u.hp/u.hpMax) : 1;
            if (u.crippled){
              if (hpPct>=0.50) u.crippled=false;
            } else {
              if (hpPct<=0.30) u.crippled=true;
            }
          }
    
          // Combat target priority for ALL teams:
    // 1) If we were recently attacked, retaliate (sniper doctrine: only vs infantry).
    // 2) If idle/guarding/moving without a target, auto-acquire nearby enemy UNITS.
    // 3) If attacking a building, switch to a nearby enemy unit (non-sniper only).
    if (u.range>0 && u.kind!=="harvester" && u.kind!=="engineer"){
      const enemyTeam = (u.team===TEAM.PLAYER) ? TEAM.ENEMY : TEAM.PLAYER;
      const sniperMode = (u.kind==="sniper" || (u.kind==="ifv" && u.passKind==="sniper"));
      const manualLock = !!(u.order && u.order.manual && u.order.allowAuto!==true);
      // 교전중 이동명령 시: forceMoveUntil 동안 보복/자동탐색으로 덮어쓰지 않음 (경전차 등)
      const forceMoveActive = !!(u.order && u.order.type==="move" && u.forceMoveUntil && state.t < u.forceMoveUntil);
    
      // Damage-directed reaction: one ID lookup on a staggered clock. Enemy
      // strategic orders must not suppress self-defense against a sentry.
      const retryingBlockedTarget=state.t<(u._pursuitRetry||0) && u.lastAttacker===u._blockedAttacker;
      if (!screenRange && !forceMoveActive && !retryingBlockedTarget && (!manualLock || u.team===TEAM.ENEMY) &&
          state.t-(u.lastAttackedAt??-1e9)<2 && state.t>=(u._nextRetaliateCheck||0)){
        u._nextRetaliateCheck=state.t+.25+(u.id%8)*.015;
        const a=getEntityById(u.lastAttacker);
        if(a&&a.alive&&a.team===enemyTeam&&!a.hidden&&!a.inTransport&&!a.cloaked&&a.attackable!==false&&(!sniperMode||isEnemyInf(a))){
          const radius=Math.max(UNIT[u.kind]?.vision||280,u.range||0,(a.range||BUILD[a.kind]?.range||0)+TILE);
          if(dist2(u.x,u.y,a.x,a.y)<=radius*radius){
            u._retaliateUntil=state.t+2;
            if(u.target!==a.id||u.order?.type!=='attack'){
              u.target=a.id;u.order={type:'attack',x:u.x,y:u.y,tx:null,ty:null};
              u.path=null;u.pathI=0;u.flowGoal=null;u.attackApproach=null;u.holdAttack=false;
              // Existing attack scheduler owns range/approach and path budgets.
              u.repathCd=(u.id%8)*.025;u.aggroCd=aggroDelay(u,.35);
            }
          }
        }
      }

      // (3) If attacking a building, but a unit is nearby, switch to that unit (non-sniper only)
      // Player manual-locked attack must NOT retarget. Throttle to reduce cost in mass combat.
      if (!screenRange && !sniperMode && state.t >= (u._retaliateUntil||0) && u.aggroCd<=0 && state.t >= (u._nextAcquire||0) && u.order && u.order.type==="attack" && !(u.order.manual && u.order.lockTarget)){
        const cur = getEntityById(u.target);
        if (cur && BUILD[cur.kind]){
          const retargetThrottle = (u.team===TEAM.ENEMY && (u.kind==="infantry" || u.kind==="sniper")) ? 0.42 + (u.id % 11)*0.03 : 0.18 + (u.id % 7)*0.02;
          u._nextAcquire = state.t + retargetThrottle;
          const vis = UNIT[u.kind].vision || 280;
          const cand = findNearestEnemyFor(u.team, u.x, u.y, vis, false, true, screenRange); // unitOnly
          if (cand){
            u.target = cand.id;
            setPathTo(u, cand.x, cand.y);
            u.repathCd = 0.35;
            u.aggroCd = aggroDelay(u, 0.35);
          }
        }
      }
    
      // (2) Auto-acquire if we don't have a target and are not currently committed to a building attack
      const committed = (u.order && u.order.type==="attack" && u.target!=null);
      const okAuto = (!committed) && !u.target && !manualLock &&
        (u.order.type==="idle" || u.order.type==="guard" || u.order.type==="guard_return" ||
         (u.order.type==="move" && !(u.forceMoveUntil && state.t < u.forceMoveUntil)));
    
      if (u.aggroCd<=0 && okAuto){
        const atkR = (u.range||0) * 1.08;
        if (atkR > 0){
          let inRange = null;
          const inRangeThrottle = (u.team===TEAM.ENEMY && (u.kind==="infantry" || u.kind==="sniper")) ? 0.10 : 0.06;
          if (state.t >= (u._nextInRangeCheck||0)){
            u._nextInRangeCheck = state.t + inRangeThrottle;
            inRange = findNearestEnemyFor(u.team, u.x, u.y, atkR, sniperMode, true, screenRange);
          }
          if (inRange && (!sniperMode || isEnemyInf(inRange))){
            u.order = {type:"attack", x:u.x,y:u.y, tx:null,ty:null};
            u.target = inRange.id;
            setPathTo(u, inRange.x, inRange.y);
            u.repathCd = 0.35;
            u.aggroCd = aggroDelay(u, 0.35);
          }
        }
        if (!u.target && state.t >= (u._nextAcquire||0)){
        const okAutoThrottle = (u.team===TEAM.ENEMY && (u.kind==="infantry" || u.kind==="sniper")) ? 0.12 + (u.id % 7)*0.01 : 0.18 + (u.id % 7)*0.02;
        u._nextAcquire = state.t + okAutoThrottle;
        const vis = Math.max(UNIT[u.kind]?.vision || 280, u.range || 0); // 저격IFV: u.range 사용
        const cand = findNearestEnemyFor(u.team, u.x, u.y, vis, sniperMode, true, screenRange); // unitOnly
        if (cand){
          if (!sniperMode || isEnemyInf(cand)){
            u.order = {type:"attack", x:u.x,y:u.y, tx:null,ty:null};
            u.target = cand.id;
            setPathTo(u, cand.x, cand.y);
            u.repathCd = 0.35;
            u.aggroCd = aggroDelay(u, 0.35);
          }
          }
        }
        }
      }
    if(u._passage?.wait && u._passage.order===u.order){
      u.vx=u.vy=u.stuckTime=0;
      continue;
    }
    const moved=Math.hypot(u.x-u.lastPosX, u.y-u.lastPosY);
    const tryingToMove = (u.order && (u.order.type==="move" || u.order.type==="attackmove" || u.order.type==="attack") && !u.holdAttack);
          if (tryingToMove && !u.turningToPath && !u.waitingForTile){
            if (moved<0.55) u.stuckTime += dt;
            else { u.stuckTime=0; u.lastPosX=u.x; u.lastPosY=u.y; }
          } else {
            u.stuckTime = 0;
            u.lastPosX=u.x; u.lastPosY=u.y;
          }
    
          // Vehicle traffic preserves its command and position while re-planning.
          if(UNIT[u.kind]?.cls==='veh'&&u.stuckTime>.6&&u.repathCd<=0){
            if(u.order&&Number.isFinite(u.order.x)&&Number.isFinite(u.order.y))setPathTo(u,u.order.x,u.order.y);
            u.stuckTime=0;u.repathCd=.35;
          }
          if (UNIT[u.kind]?.cls==='inf' && u.stuckTime>.32 && u.repathCd<=0){
            const goal=u.navGoal;
            if (goal && !externalPaths.has(u.id)){
              setPathTo(u,(goal.tx+.5)*TILE,(goal.ty+.5)*TILE);
            }
            u.stuckTime=0;u.repathCd=.25+(u.id%5)*.025;
          }

          // Combat behavior: guard + attack-move
          if (u.kind!=="harvester"){
            // Guard mode (G): hold position, chase kills, then return to guard point.
            if (u.order.type==="guard" || u.order.type==="guard_return"){
              // returning to origin
              if (u.order.type==="guard_return"){
                followPath(u, dt);
                if (dist2(u.x,u.y,u.guard?.x0||u.x,u.guard?.y0||u.y) < 70*70){
                  // snap back and resume scanning
                  if (u.guard){ u.x=u.guard.x0; u.y=u.guard.y0; }
                  u.order.type="guard";
                  u.guardFrom=false;
                  u.path=null;
                }
                continue;
              }
    
              // scan for enemy in vision, then engage. Throttle to reduce cost in mass combat.
              const atkR = (u.range||0) * 1.08;
              const atkKindG = (u.kind==="ifv" && u.passKind==="sniper") ? "sniper" : u.kind;
              let inRangeG = null;
              const guardScanThrottle = (u.team===TEAM.ENEMY && (u.kind==="infantry" || u.kind==="sniper")) ? 0.24 : 0.05;
              if (atkR > 0 && state.t >= (u._nextGuardScan||0)){
                u._nextGuardScan = state.t + guardScanThrottle;
                inRangeG = findNearestAttackMoveTargetFor(u.team, u.x, u.y, atkR, atkKindG);
              }
              if (inRangeG){
                const lock = (u.team===TEAM.ENEMY);
                u.order={type:"attack", x:u.x, y:u.y, tx:null,ty:null, manual:lock, allowAuto:!lock, lockTarget:lock};
                u.target=inRangeG.id;
                u.guardFrom=true;
                setPathTo(u, inRangeG.x, inRangeG.y);
                u.repathCd=0.25;
                continue;
              } else if (state.t < (u._nextAcquire||0)) { settleInfantryToSubslot(u, dt); continue; }
              else {
              const guardThrottle = (u.team===TEAM.ENEMY && (u.kind==="infantry" || u.kind==="sniper")) ? 0.22 + (u.id % 9)*0.02 : 0.18 + (u.id % 7)*0.02;
              u._nextAcquire = state.t + guardThrottle;
              const scanR = Math.max(u.vision||0, (u.range||0));
              const atkKind = (u.kind==="ifv" && u.passKind==="sniper") ? "sniper" : u.kind;
              const enemy = findNearestAttackMoveTargetFor(u.team, u.x, u.y, scanR, atkKind);
              if (enemy){
                const lock = (u.team===TEAM.ENEMY);
                u.order={type:"attack", x:u.x, y:u.y, tx:null,ty:null, manual:lock, allowAuto:!lock, lockTarget:lock};
                u.target=enemy.id;
                // mark that this attack came from guard
                u.guardFrom=true;
                setPathTo(u, enemy.x, enemy.y);
                u.repathCd=0.25;
              }
              // otherwise, just stay put
              settleInfantryToSubslot(u, dt);
              }
              continue;
            }
    
            // Attack-move: march toward destination, but engage enemies on the way.
    
            if (u.order.type==="attackmove"){
              const atkR = (u.range||0) * 1.08;
              const atkKind = (u.kind==="ifv" && u.passKind==="sniper") ? "sniper" : u.kind;
              let inRange = null;
              const atkMoveScanThrottle = (u.team===TEAM.ENEMY && (u.kind==="infantry" || u.kind==="sniper")) ? 0.24 : 0.05;
              if (atkR > 0 && state.t >= (u._nextAtkMoveScan||0)){
                u._nextAtkMoveScan = state.t + atkMoveScanThrottle;
                inRange = findNearestAttackMoveTargetFor(u.team, u.x, u.y, atkR, atkKind);
              }
              if (inRange){
                const lock = (u.team===TEAM.ENEMY);
                u.order={type:"attack", x:u.x, y:u.y, tx:null,ty:null, manual:lock, allowAuto:!lock, lockTarget:lock};
                u.target=inRange.id;
                setPathTo(u, inRange.x, inRange.y);
                u.repathCd=0.25;
              } else if (state.t >= (u._nextAcquire||0)) {
                const atkMoveThrottle = (u.team===TEAM.ENEMY && (u.kind==="infantry" || u.kind==="sniper")) ? 0.22 + (u.id % 9)*0.02 : 0.18 + (u.id % 7)*0.02;
                u._nextAcquire = state.t + atkMoveThrottle;
                const scanR = Math.max(520, UNIT[u.kind]?.vision || 400, u.range || 0); // 터렛(520)보다 넓게 선제 탐색
                const enemy = findNearestAttackMoveTargetFor(u.team, u.x, u.y, scanR, atkKind);
                if (enemy){
                  const lock = (u.team===TEAM.ENEMY);
                  u.order={type:"attack", x:u.x, y:u.y, tx:null,ty:null, manual:lock, allowAuto:!lock, lockTarget:lock};
                  u.target=enemy.id;
                  setPathTo(u, enemy.x, enemy.y);
                  u.repathCd=0.25;
                } else {
                  followPath(u, dt);
                  crushInfantry(u);
                }
              } else {
                followPath(u, dt);
                crushInfantry(u);
              }
              continue;
            }

            // Keep infantry glued to its tile sub-slot after arrival (prevents post-arrival vibration when stacked).
            settleInfantryToSubslot(u, dt);
    
            // Guard/idle auto-acquire: if standing idle and an enemy enters range, engage. Throttle in mass combat.
            if (u.order.type==="idle" && (u.range||0)>0 && u.kind!=="engineer" && state.t >= (u._nextAcquire||0)){
              const idleThrottle = (u.team===TEAM.ENEMY && (u.kind==="infantry" || u.kind==="sniper")) ? 0.55 + (u.id % 13)*0.04 : 0.18 + (u.id % 7)*0.02;
              u._nextAcquire = state.t + idleThrottle;
              const sniperMode = (u.kind==="sniper" || (u.kind==="ifv" && u.passKind==="sniper"));
      const manualLock = !!(u.order && u.order.manual && u.order.allowAuto!==true);
              const enemy = findNearestEnemyFor(u.team, u.x, u.y, u.range||0, sniperMode, true, screenRange);
              if (enemy){
              const lock = (u.team===TEAM.ENEMY);
              if (sniperMode){
                if (BUILD[enemy.kind]) { /* ignore */ }
                else {
                  const cls = (UNIT[enemy.kind] && UNIT[enemy.kind].cls) ? UNIT[enemy.kind].cls : "";
                  if (cls!=="inf") { /* ignore */ }
                  else {
                u.order={type:"attack", x:u.x, y:u.y, tx:null,ty:null, manual:lock, allowAuto:!lock, lockTarget:lock};
                u.target=enemy.id;
                setPathTo(u, enemy.x, enemy.y);
                u.repathCd=0.3;
              }
                  }
                }
              }
            }
          }
    
    if (u.kind==="harvester"){
      if(u.harvesterDock && (u.order.type!=="return"||u.target!==u.harvesterDock.refId||!getEntityById(u.harvesterDock.refId)?.alive)){
        const ref=getEntityById(u.harvesterDock.refId);if(ref?.dockUnitId===u.id)ref.dockUnitId=null;
        u.harvesterDock=null;
      }
            // Harvester orders: move, harvest, return (deposit)
            if (u.order.type==="move"){
              followPath(u,dt);
              crushInfantry(u);
              continue;
            }
    
            if (u.order.type==="return"){
              if(state.t<(u._dockRetryAt||0))continue;
              // Force-return to refinery and deposit carry.
              let ref = getEntityById(u.target);
              if (!ref || !ref.alive || ref.kind!=="refinery" || ref.team!==u.team || !refineryAccessible(ref)){
                if(u.harvesterDock){const old=getEntityById(u.harvesterDock.refId);if(old?.dockUnitId===u.id)old.dockUnitId=null;u.harvesterDock=null;}
                ref = findNearestRefinery(u.team,u.x,u.y);
                u.target = ref ? ref.id : null;
              }
              if (!ref && hasAnyRefinery(u.team)){
                // Preserve cargo while blocked. Retry at a bounded cadence, not
                // pathfinding every frame or switching a full truck back to mining.
                if(u.harvesterDock){const old=getEntityById(u.harvesterDock.refId);if(old?.dockUnitId===u.id)old.dockUnitId=null;u.harvesterDock=null;}
                u.path=null;u.flowGoal=null;u.vx=u.vy=0;u.target=null;
                u._dockRetryAt=state.t+1;continue;
              }
              if (!ref){
                u.target=null;u.order.type='idle';continue;
              }

              const dock=getDockPoint(ref,u);
              if(!u.harvesterDock){
                if(u.repathCd<=0 && (!u.path||u.pathI>=u.path.length||u.lastGoalTx!==tileOfX(dock.x)||u.lastGoalTy!==tileOfY(dock.y))){
                  setPathTo(u,dock.x,dock.y);u.repathCd=.55;
                }
                followPath(u,dt);crushInfantry(u);
              }
              const done=globalThis.OUHarvester.tickDock(u,ref,dt,{T:TILE,time:state.t,dir8:worldVecToDir8,getUnit:getEntityById,
                canMove:(x,y)=>{const tx=tileOfX(x),ty=tileOfY(y);return isWalkableTile(tx,ty,u)&&!isBlockedWorldPoint(u,x,y)&&((tx===tileOfX(u.x)&&ty===tileOfY(u.y))||canEnterTile(u,tx,ty));},
                credit:add=>{const wallet=u.team===TEAM.PLAYER?state.player:state.enemy;wallet.money=Math.floor((wallet.money||0)+add);if(state.stats)state.stats.harvest[u.team]=(state.stats.harvest[u.team]||0)+add;}
              });
              if(done){
                // Back to manual ore if set, otherwise auto.
                if (u.manualOre){
                  u.order={type:"harvest", x:u.x,y:u.y, tx:u.manualOre.tx, ty:u.manualOre.ty};
                  setPathTo(u, (u.manualOre.tx+0.5)*TILE, (u.manualOre.ty+0.5)*TILE);
                  u.repathCd=0.25;
                } else {
                  // After deposit: immediately resume auto-harvest; retry a few times before idle.
                  // Refinery-on-ore: harvester at dock may not see ore (blocked by building); try multiple origins.
                  let best = findBestOrePatch(u);
                  if (!best && ref){
                    best = findBestOrePatch(u,{x:ref.x, y:ref.y});
                    if (!best){
                      const pad = TILE * 1.5;
                      const origins = [
                        {x: ref.x + pad, y: ref.y}, {x: ref.x - pad, y: ref.y},
                        {x: ref.x, y: ref.y + pad}, {x: ref.x, y: ref.y - pad}
                      ];
                      for (const o of origins){ best = findBestOrePatch(u,o); if (best) break; }
                    }
                  }
                  if (best){
                    u.order={type:"harvest", x:u.x,y:u.y, tx:best.tx, ty:best.ty};
                    setPathTo(u, (best.tx+0.5)*TILE, (best.ty+0.5)*TILE);
                    u.repathCd=0.25;
                    u._harvestNoOreTicks = 0;
                  } else {
                    // findBestOrePatch null: switch to harvest so harvest block can retry (seekNearbyOre, path loss recovery).
                    // Refinery-on-ore edge case: at dock after deposit, nearby ore depleted/blocked; harvest block has better retry.
                    const cx = tileOfX(u.x), cy = tileOfY(u.y);
                    u.order = {type:"harvest", x:u.x, y:u.y, tx:cx, ty:cy};
                    u.path = null; u.pathI = 0;
                    u._harvestNoOreTicks = (u._harvestNoOreTicks||0) + 1;
                    if ((u._harvestNoOreTicks||0) >= 48){
                      u.order = {type:"idle", x:u.x, y:u.y, tx:null, ty:null};
                      u.target = null;
                      u.path = null; u.pathI = 0;
                      u.manualOre = null;
                      u._harvestNoOreTicks = 0;
                    }
                    u.repathCd = 0.12;
                  }
                }
              }
              continue;
            }

            if (u.order.type==="idle"){
              u._harvestNoOreTicks = 0;
              // 제련소 복구 시 즉시 복귀 (적군 제련소 파괴 후 재건 대응)
              if ((u.carry||0) > 0 && hasAnyRefinery(u.team)){
                const ref = findNearestRefinery(u.team,u.x,u.y);
                if (ref){
                  u.target = ref.id;
                  u.order.type="return";
                  const dock=getDockPoint(ref,u);
                  setPathTo(u,dock.x,dock.y);
                  u.repathCd=0.25;
                  continue;
                }
              }
              // 현재 타일에 ore 있으면 즉시 채굴
              const curTx0 = tileOfX(u.x), curTy0 = tileOfY(u.y);
              if (inMap(curTx0, curTy0) && isWalkableTile(curTx0, curTy0) && ore[idx(curTx0, curTy0)]>0){
                u.order = {type:"harvest", x:u.x,y:u.y, tx:curTx0, ty:curTy0};
                if (!u.path || !u.path.length){
                  setPathTo(u, (curTx0+0.5)*TILE, (curTy0+0.5)*TILE);
                  u.repathCd=0.25;
                }
                continue;
              }
              // carry 있으면 정제소로 복귀
              if ((u.carry||0) > 0 && hasAnyRefinery(u.team)){
                const ref = findNearestRefinery(u.team,u.x,u.y);
                if (ref){
                  u.target = ref.id;
                  u.order.type="return";
                  const dock=getDockPoint(ref,u);
                  setPathTo(u,dock.x,dock.y);
                  u.repathCd=0.25;
                  continue;
                }
              }
              // ore 찾아서 채굴 (정제소 있으면 계속 재시도, 절대 포기 안 함)
              const best = findBestOrePatch(u);
              if (best){
                u.order={type:"harvest", x:u.x,y:u.y, tx:best.tx, ty:best.ty};
                setPathTo(u, (best.tx+0.5)*TILE, (best.ty+0.5)*TILE);
                u.repathCd=0.25;
              } else if (hasAnyRefinery(u.team)){
                u.repathCd = 0.08; // ore 없어도 다음 틱에 재시도
              }
              continue;
            }
            if (u.order.type==="harvest"){
              // v27: Harvester will keep mining nearby ore until full,
              // unless there is no ore left in the nearby area.
    
              const seekNearbyOre = () => {
                const cx=tileOfX(u.x), cy=tileOfY(u.y);
                const R=7;
                let best=null, bestD=Infinity;
                const skipOcc = (ii) => (occVeh && (occVeh[ii]||0) > 0);
                for (let dy=-R; dy<=R; dy++){
                  for (let dx=-R; dx<=R; dx++){
                    const ax=cx+dx, ay=cy+dy;
                    if (!inMap(ax,ay)) continue;
                    if (!isWalkableTile(ax,ay)) continue;
                    const ii=idx(ax,ay);
                    if (ore[ii]<=0) continue; // ore/gem 공통
                    if (skipOcc(ii)) continue; // 다른 하베스터 선점 타일 제외
                    const pA=tileToWorldCenter(ax,ay);
                    const px=pA.x, py=pA.y;
                    const d=dist2(u.x,u.y,px,py);
                    if (d<bestD){ bestD=d; best={tx:ax, ty:ay}; }
                  }
                }
                if (!best){
                  for (let dy=-R; dy<=R; dy++){
                    for (let dx=-R; dx<=R; dx++){
                      const ax=cx+dx, ay=cy+dy;
                      if (!inMap(ax,ay)) continue;
                      if (!isWalkableTile(ax,ay)) continue;
                      const ii=idx(ax,ay);
                      if (ore[ii]<=0) continue;
                      const pA=tileToWorldCenter(ax,ay);
                      const px=pA.x, py=pA.y;
                      const d=dist2(u.x,u.y,px,py);
                      if (d<bestD){ bestD=d; best={tx:ax, ty:ay}; }
                    }
                  }
                }
                return best;
              };
    
              let tx=u.order.tx, ty=u.order.ty;
              const curOk = inMap(tx,ty) && ore[idx(tx,ty)]>0;

              // If we lost the path to ore, re-pick a valid ore patch.
              if (!u.path || !u.path.length){
                // If we're already on ore, keep mining without path.
                const cx = tileOfX(u.x), cy = tileOfY(u.y);
                if (inMap(cx,cy) && isWalkableTile(cx,cy) && ore[idx(cx,cy)]>0){
                  u.order.tx = cx; u.order.ty = cy;
                  u._harvestNoOreTicks = 0;
                } else {
                  const best = findBestOrePatch(u);
                  if (best){
                    u.order.tx=best.tx; u.order.ty=best.ty;
                    if (setPathTo(u, (best.tx+0.5)*TILE, (best.ty+0.5)*TILE)) u._harvestNoOreTicks = 0;
                    u.repathCd=0.25;
                  } else {
                    // Don't go idle on first failure: retry for several ticks (pathfinding/race).
                    u._harvestNoOreTicks = (u._harvestNoOreTicks||0) + 1;
                    if ((u._harvestNoOreTicks||0) >= 48){ u.order.type="idle"; u._harvestNoOreTicks=0; }
                    u.repathCd = 0.12;
                    continue;
                  }
                }
              }

              if (!curOk){
                if (u.carry < u.carryMax-1){
                  const n=seekNearbyOre();
                  if (n){
                    u.order.tx=n.tx; u.order.ty=n.ty;
                    setPathTo(u, (n.tx+0.5)*TILE, (n.ty+0.5)*TILE);
                    u.repathCd=0.25;
                    continue;
                  }
                  // No nearby ore: try global findBestOrePatch before giving up.
                  const best = findBestOrePatch(u);
                  if (best){
                    u.order.tx=best.tx; u.order.ty=best.ty;
                    setPathTo(u, (best.tx+0.5)*TILE, (best.ty+0.5)*TILE);
                    u.repathCd=0.25;
                    continue;
                  }
                }
                if (u.carry>0){
                  const ref=findNearestRefinery(u.team,u.x,u.y);
                  if (ref){
                    u.target = ref.id;
                    u.order.type="return";
                    const dock=getDockPoint(ref,u);
                    setPathTo(u,dock.x,dock.y);
                    u.repathCd=0.25;
                  } else {
                    u._needsRef = true;
                    if (hasAnyRefinery(u.team)) {
                      u.order.type="harvest";
                      const best = findBestOrePatch(u);
                      if (best){ setPathTo(u, (best.tx+0.5)*TILE, (best.ty+0.5)*TILE); u.repathCd=0.25; }
                    } else u.order.type="idle";
                  }
                } else {
                  u.order.type="idle";
                  u.manualOre=null;
                }
                continue;
              }
    
              // Harvest eligibility uses actual displacement, including the arrival tick.
              const harvestStartX=u.x,harvestStartY=u.y;
              u.harvestUntil=0;
              followPath(u,dt);
              crushInfantry(u);
              tx=u.order.tx; ty=u.order.ty;
              const pTile=tileToWorldCenter(tx,ty);
                  const px=pTile.x, py=pTile.y;
    
              if (dist2(u.x,u.y,px,py) < (TILE*0.75)*(TILE*0.75)){
                // Mine ONLY when standing still on the ore tile (no mining while moving).
                if (!globalThis.OUHarvester.canHarvest(u,harvestStartX,harvestStartY)) { continue; }
    
                const ii=idx(tx,ty);
                const take=Math.min(globalThis.OUHarvester.harvestRate*dt, ore[ii], (u.carryMax-u.carry)/((isGem&&isGem[ii])?2:1));
                if(take>0){u.harvestUntil=state.t+.15;u.harvestTile={tx,ty};}
                ore[ii] -= take;
                const credit = (isGem && isGem[ii]) ? take*2 : take;
                u.carry = Math.min(u.carryMax, u.carry + credit);
    
                // If full, go deposit.
                if (u.carry >= u.carryMax-1){
                  const ref=findNearestRefinery(u.team,u.x,u.y);
                  if (ref){
                    u.target = ref.id;
                    u.order.type="return";
                    const dock=getDockPoint(ref,u);
                    setPathTo(u,dock.x,dock.y);
                    u.repathCd=0.25;
                  } else {
                    u.order.type="idle";
                  }
                } else if (ore[ii] <= 0){
                  // Current tile depleted: nearby ore, then global ore, then return or idle.
                  const n=seekNearbyOre();
                  if (n){
                    u.order.tx=n.tx; u.order.ty=n.ty;
                    setPathTo(u, (n.tx+0.5)*TILE, (n.ty+0.5)*TILE);
                    u.repathCd=0.25;
                  } else if (u.carry>0){
                    const ref=findNearestRefinery(u.team,u.x,u.y);
                    if (ref){
                      u.target = ref.id;
                      u.order.type="return";
                      const dock=getDockPoint(ref,u);
                      setPathTo(u,dock.x,dock.y);
                      u.repathCd=0.25;
                    } else {
                      u._needsRef = true;
                      if (hasAnyRefinery(u.team)) {
                        u.order.type="harvest";
                        const best = findBestOrePatch(u);
                        if (best){ setPathTo(u, (best.tx+0.5)*TILE, (best.ty+0.5)*TILE); u.repathCd=0.25; }
                      } else u.order.type="idle";
                    }
                  } else {
                    // No carry: try global findBestOrePatch before giving up to idle.
                    const best = findBestOrePatch(u);
                    if (best){
                      u.order.tx=best.tx; u.order.ty=best.ty;
                      setPathTo(u, (best.tx+0.5)*TILE, (best.ty+0.5)*TILE);
                      u.repathCd=0.25;
                    } else {
                      u.order.type="idle";
                      u.manualOre=null;
                    }
                  }
                }
                }
              }
              continue;
            }
          if (u.kind==="engineer"){
            if (u.order.type==="move"){
              followPath(u,dt);
              crushInfantry(u);
            } else if (u.order.type==="repairenter"){
              const t=getEntityById(u.target);
              if (!t || !BUILD[t.kind] || t.civ || t.team!==u.team){ u.order.type="idle"; u.target=null; continue; }
              const dock=getClosestPointOnBuilding(t,u);
              if (u.repathCd<=0){
                const gTx=(dock.x/TILE)|0, gTy=(dock.y/TILE)|0;
                if (u.lastGoalTx!==gTx || u.lastGoalTy!==gTy){
                  setPathTo(u,dock.x,dock.y);
                  u.repathCd=0.55;
                }
              }
              followPath(u,dt);
              const edgeD2 = dist2PointToRect(u.x,u.y, t.x, t.y, t.w, t.h);
              const dock2 = dist2(u.x,u.y, dock.x, dock.y);
              if (edgeD2 < 85*85 || dock2 < 90*90){
                // instant full repair, consume engineer
                t.hp = t.hpMax;
                t.repairOn = false;
                u.alive=false;
                state.selection.delete(u.id);
                u.order.type="idle";
                u.target=null;
              }
            } else if (u.order.type==="capture"){
    
              const t=getEntityById(u.target);
              if (!t || !BUILD[t.kind] || t.civ){ u.order.type="idle"; u.target=null; continue; }
              const dock=getClosestPointOnBuilding(t,u);
              if (u.repathCd<=0){
                const gTx=(dock.x/TILE)|0, gTy=(dock.y/TILE)|0;
                if (u.lastGoalTx!==gTx || u.lastGoalTy!==gTy){
                  setPathTo(u,dock.x,dock.y);
                  u.repathCd=0.55;
                }
              }
              followPath(u,dt);
              const edgeD2 = dist2PointToRect(u.x,u.y, t.x, t.y, t.w, t.h);
              const dock2 = dist2(u.x,u.y, dock.x, dock.y);
              if (edgeD2 < 85*85 || dock2 < 90*90){
                if (t.team!==u.team) captureBuilding(u,t);
                else { u.order.type="idle"; u.target=null; }
              }
            }
            continue;
          }
    
          // Auto-acquire: combat units will engage enemies that enter vision while idle.
          // Sniper rule: do NOT pre-emptively attack buildings or vehicle-class units (tanks/IFV/harvester, etc).
          // Uses spatial grid + throttle to avoid O(n) per-frame cost in mass combat.
          if (u.order.type==="idle" && u.dmg>0 && u.range>0 && state.t >= (u._nextIdleAcquire||0)){
            const idleAcquireThrottle = (u.team===TEAM.ENEMY && (u.kind==="infantry" || u.kind==="sniper")) ? 0.25 + (u.id % 9)*0.02 : 0.15 + (u.id % 7)*0.02;
            u._nextIdleAcquire = state.t + idleAcquireThrottle;
            const sniperLike = (u.kind==="sniper" || (u.kind==="ifv" && u.passKind==="sniper"));
            const vis = Math.max(u.vision||280, u.range||0);
            const best = findNearestEnemyFor(u.team, u.x, u.y, vis, sniperLike, !sniperLike, screenRange);
            if (best){
              u.order.type="attack";
              u.target = best.id;
              setPathTo(u, best.x, best.y);
              u.repathCd=0.25;
            }
          }
    
    if (u.order.type==="move"){
            const gx = u.order.x, gy = u.order.y;
            followPath(u,dt);
            crushInfantry(u);
    
            const hasPath = u.flowGoal || (u.path && u.pathI < u.path.length);
            if (!hasPath && u.order && u.order.type==="move"){
              const d2 = dist2(u.x, u.y, u.order.x, u.order.y);
              if (d2 < 16*16){
                u.order = {type:"idle", x:u.x, y:u.y, tx:null, ty:null};
                u.target = null;
                u.path = null; u.pathI = 0;
                u.vx = 0; u.vy = 0;
                u.stuckT = 0; u.stuckTime = 0; u.yieldCd = 0; u.avoidCd = 0;
                u.restX = u.x; u.restY = u.y;
              } else if (u.repathCd <= 0){
                setPathTo(u, u.order.x, u.order.y);
                u.repathCd = 0.22;
              }
            }
    
          } else if (u.order.type==="forcefire"){
            // Persistently fire at a ground position (Ctrl+Click). If out of range, walk closer.
            const tx = u.order.x, ty = u.order.y;
            const d2 = dist2(u.x,u.y, tx, ty);
            const dEff = Math.sqrt(d2);
            if(screenRange && dEff<=u.range){
              if(dEff<screenRange){
                rocket.lower(u,dt);u.path=null;u.flowGoal=null;u.vx=u.vy=0;
                u.forceFire=null;u.order={type:'idle',x:u.x,y:u.y};
              }else launch(u,tx,ty,null,dt);
              continue;
            }
            // Lite tank: rotate turret toward ground target too (Ctrl+Click force-fire)
            let _ffAimDir = null;
            if ((u.kind==="tank" || u.kind==="ifv") && !u.inTransport && dEff<=(u.range||0)){
              _ffAimDir = worldVecToDir8(tx - u.x, ty - u.y);
              _tankUpdateTurret(u, _ffAimDir, dt, Math.atan2(ty-u.y, tx-u.x));
              u.fireDir = _ffAimDir;
              u.faceDir = _ffAimDir;
            }
            if (u.repathCd<=0){
              const gTx=(tx/TILE)|0, gTy=(ty/TILE)|0;
              if (u.lastGoalTx!==gTx || u.lastGoalTy!==gTy){
                setPathTo(u, tx, ty);
                u.repathCd=0.45;
              }
            }
            if (dEff > (u.range||0)){
              followPath(u,dt);
              crushInfantry(u);
            } else {
              u.path=null;
              u.vx=0; u.vy=0;
              if (u.shootCd<=0 && (!["tank","ifv"].includes(u.kind) || (_ffAimDir!=null && _tankAimReady(u, _ffAimDir)))){
                u.shootCd=u.rof*getVeteranROF(u);
                u.holdPosT = 0.10;
                u.fireHoldT = Math.max(u.fireHoldT||0, 0.28);
                if (u.kind==="sniper"){ u.cloakBreak = Math.max(u.cloakBreak, 1.15); }
                // Visual + light splash damage.
                if (isHitscanUnit(u)){
                  // Make ground-fire consistent with unit-fire visuals for all hitscan weapons (sniper/infantry/IFV passenger).
                  if(!hitscanShot(u, { x: tx, y: ty, cls:"inf" }))continue;
                  const d = Math.max(1, u.dmg*0.35);
                  applyAreaDamageAt(tx,ty, 18, d, u.id, u.team, false, quietShot(u));
                  applyOreDamageInRadius(tx, ty, 18, d);
                } else if (u.kind==="tank") {
                  fireTankShell(u, {x:tx, y:ty}, {dmg:Math.max(1,u.dmg*0.6),groundSplashDmg:Math.max(1,u.dmg*.45)});
                  // Shell impact owns terrain damage; do not damage on launch too.
                } else if (u.kind==="ifv") {
                  // IFV force-fire should use its normal weapon visuals (no tank arc).
                  if (isHitscanUnit(u)){
                    if (u.passKind==="sniper"){
                      spawnSniperTracer(u,{x:tx,y:ty});
                      const d = Math.max(1, u.dmg*0.20);
                      applyAreaDamageAt(tx,ty, 14, d, u.id, u.team, false, quietShot(u));
                      applyOreDamageInRadius(tx, ty, 14, d);
                    } else {
                      spawnMGTracers(u, { x: tx, y: ty, cls:"inf" });
                      const d = Math.max(1, u.dmg*0.35);
                      applyAreaDamageAt(tx,ty, 18, d, u.id, u.team, false, quietShot(u));
                      applyOreDamageInRadius(tx, ty, 18, d);
                    }
                  } else {
                    // unloaded IFV missile mode (ground fire): 타일 중심으로 1:1 매칭
                    const tTx = tileOfX(tx), tTy = tileOfY(ty);
                    const tc = tileToWorldCenter(tTx, tTy);
                    fireIFVMissiles(u, {x:tc.x, y:tc.y, id:null, _ground:true});
                  }
                } else {
                  spawnBullet(u.team, u.x, u.y, tx, ty, Math.max(1, u.dmg*0.6), u.id, { sp: 720 });
                  const d = Math.max(1, u.dmg*0.35);
                  applyAreaDamageAt(tx,ty, 20, d, u.id, u.team, true);
                  applyOreDamageInRadius(tx, ty, 20, d);
                }
              }
            }
    
          } else if (u.order.type==="attack"){
            const t=getEntityById(u.target);
            const enemySniper = (u.team===TEAM.ENEMY && (u.kind==="sniper" || (u.kind==="ifv" && u.passKind==="sniper")));
            if (!t || t.attackable===false || !t.alive || (enemySniper && (BUILD[t.kind] || (UNIT[t.kind]?.cls==="veh")))){
              u.target=null;
              if (u.guard && u.guard.on && u.guardFrom){
                u.order={type:"guard_return", x:u.guard.x0, y:u.guard.y0, tx:null,ty:null};
                setPathTo(u, u.guard.x0, u.guard.y0);
                u.repathCd=0.35;
                continue;
              }
              u.order.type="idle";
              u.guardFrom=false;
              continue;
            }
    
            // v1413: stable standoff slot seed per target to prevent orbit/jitter.
            if (u.atkSeedTgt !== u.target){
              u.atkSeedTgt = u.target;
              u.atkSeedAng = Math.atan2(u.y - t.y, u.x - t.x);
            } else if (u.atkSeedAng==null || !isFinite(u.atkSeedAng)){
              u.atkSeedAng = Math.atan2(u.y - t.y, u.x - t.x);
            }
    
    
    // Face the aim point while attacking (infantry/sniper).
    // Use projected direction (worldVecToDir8) so sprite matches on-screen compass.
    if ((u.kind==="infantry" || u.kind==="sniper") && !u.inTransport){
      // Aim point: use target's current world position.
      const aimX = t.x;
      const aimY = t.y;
      const fdx = (aimX - u.x);
      const fdy = (aimY - u.y);
      const fd = worldVecToDir8(fdx, fdy);
      u.faceDir = fd;
      u.dir = fd;
      u.fireDir = fd;
    }
    
            const isB = !!BUILD[t.kind];
            // Effective distance to target boundary (unit radius or building footprint)
            const dEff = screenRange ? Math.hypot(t.x-u.x,t.y-u.y) : _effDist(u, t, u.x, u.y);
            if(screenRange && dEff<=u.range){
              if(dEff<screenRange){
                rocket.lower(u,dt);u.target=null;u.holdAttack=false;
                u.path=null;u.flowGoal=null;u.vx=u.vy=0;
                u.order={type:'idle',x:u.x,y:u.y};
              }else launch(u,t.x,t.y,t.id,dt);
              continue;
            }
    
            // Movement while attacking:
            //  - For UNIT targets: once in range, STOP moving/repathing completely (prevents '움찔' jitter)
            //  - For BUILDING targets: keep standoff positioning (ok to adjust)
            // Hysteresis to prevent "in range" flicker causing micro step-jitter.
            // Once we enter hold, we stay holding until target moves clearly out of range.
            const enterHold = 0.0; // px margin (enter as soon as we are in nominal range)
            // Hysteresis: big margin prevents jitter, but against fast moving vehicles (IFV) it can cause
            // infantry to 'give up' pursuit while target kites just outside range. So shrink hysteresis
            // for moving unit targets.
            let exitHold  = 14.0;
            if (!isB && t && t.type==="unit"){
              const tv = Math.hypot(t.vx||0, t.vy||0);
              if (tv > 8) exitHold = 8.0; // chase sooner when target is moving
            }
            if (u.team===TEAM.ENEMY && u.kind==="infantry"){
              // Enemy infantry: stick to target more, reduce "shoot-move-shoot" jitter.
              exitHold = Math.max(exitHold, 28.0);
            }
            if (u.holdAttack==null || screenRange) u.holdAttack=false;
            if (!u.holdAttack) u.holdAttack = (dEff <= (u.range - enterHold));
            else u.holdAttack = !(dEff > (u.range + exitHold));
    
            let deadZone = 1.5; // smaller deadzone: prevents "stare" when slightly out of range in crowds
            if (u.team===TEAM.ENEMY && u.kind==="infantry"){
              deadZone = 6.0;
            }
            const needMove = screenRange ? dEff>u.range : (!u.holdAttack) && (dEff > (u.range + deadZone));
            // If we entered holdAttack right at max range and then got nudged / target drifted,
            // hysteresis could keep us "holding" while actually out of range, causing a stare-lock.
            if (dEff > u.range){
              u._oorT = (u._oorT||0) + dt;
            } else {
              u._oorT = 0;
            }
            const oorLimit = (u.team===TEAM.ENEMY && u.kind==="infantry") ? 0.35 : 0.12;
            if (u.holdAttack && (u._oorT||0) > oorLimit){
              u.holdAttack = false;
              u.atkX = null; u.atkY = null;
            }
    
    
            if (u.holdAttack){
    // Hard-hold position when already in range vs a unit.
    // v130: also clear any leftover path progress and pin a per-attack anchor to eliminate micro "움찔".
    u.path = null; u.pathI = 0;
    u.vx = 0; u.vy = 0;
    u.repathCd = Math.max(u.repathCd||0, 0.20);
    // Record an attack anchor when we enter in-range hold.
    if (u.atkX==null || u.atkY==null){ u.atkX = u.x; u.atkY = u.y; }
    // Keep a small hold timer so other systems won't micro-adjust this frame.
    u.holdPosT = Math.max(u.holdPosT||0, 0.25);
        u.combatGoalT = Math.max(0, (u.combatGoalT||0) - dt);
    
            } else {
              // Combat approach:
    //  - UNIT targets: simple chase toward center until in range.
    //  - BUILDING targets: move to a stable standoff point near max range.
    //    This avoids picking a goal inside/too close to the blocked building footprint (which causes jitter/dance).
    u.atkX = null; u.atkY = null;
    
    let goalX, goalY;
    if (isB){
      const targetRad = screenRange ? 0 : Math.max(t.w||0, t.h||0) * 0.5;
      const wantDist = u.range * 0.88;
      const old = u.attackApproach;
      const g = old && old.target===t.id && u.path && u._atkStuckT<.45
        ? old : getStandoffPoint(u, t, wantDist, true, targetRad, u.atkSeedAng);
      u.attackApproach = {target:t.id,x:g.x,y:g.y};
      goalX = g.x; goalY = g.y;
    } else {
      // Use target TILE center as chase goal to avoid constant repath "움찔" on moving targets.
      const ttX = tileOfX(t.x), ttY = tileOfY(t.y);
      const tc = tileToWorldCenter(ttX, ttY);
      goalX = tc.x; goalY = tc.y;
    }
    
    // If we are out of range, keep pushing in. If path is missing or we're stuck, repath promptly.
      if (needMove){
      const spd = Math.hypot(u.vx||0, u.vy||0);
      u._atkStuckT = (spd < 1.0 && !u.turningToPath && u.path) ? (u._atkStuckT||0)+dt : 0;
    
      const gTx=(goalX/TILE)|0, gTy=(goalY/TILE)|0;
      const goalChanged = (u.lastGoalTx!==gTx || u.lastGoalTy!==gTy);
      const stuck = ((u._atkStuckT||0) > 0.45);
      // Repath rules (anti-"댄스" / anti-"움찔"):
      // - If we have no path: path now.
      // - If we're stuck: path now.
      // - If repath timer elapsed: ONLY repath when the goal tile actually changed.
      if (u.repathCd<=0 && (!u.path || u.pathI>=u.path.length || stuck || goalChanged)){
          queueAttackPath(u, goalX, goalY);
          // Buildings repath slower; moving unit targets also slower now because goal is tile-centered.
          u.repathCd = isB ? 0.35 : 0.26;
          u._atkStuckT = 0;
      }
      followPath(u,dt);
      crushInfantry(u);
    } else {
      // In (or very near) range: stop cleanly and let firing logic handle shots.
      u.path = null;
      u.vx = 0; u.vy = 0;
      u._atkStuckT = 0;
    }
    
    
            }
            // Turret aim (lite tank): rotate turret independently of hull.
            let _tankAimDir = null;
            if ((u.kind==="tank" || u.kind==="ifv") && !u.inTransport && !needMove){
              _tankAimDir = worldVecToDir8(t.x - u.x, t.y - u.y);
              _tankUpdateTurret(u, _tankAimDir, dt, Math.atan2(t.y-u.y, t.x-u.x));
              u.fireDir = _tankAimDir;
              u.faceDir = _tankAimDir;
            }
    
            // Fire whenever in range (even if we are still sliding into position).
            if (dEff <= u.range && u.shootCd<=0 && (!["tank","ifv"].includes(u.kind) || _tankAimReady(u, _tankAimDir))){
              u.shootCd=u.rof*getVeteranROF(u);
              u.holdPosT = 0.12;
              u.fireHoldT = Math.max(u.fireHoldT||0, 0.28);
              if (u.kind==="sniper"){ u.cloakBreak = Math.max(u.cloakBreak, 1.15); u._justShot = true; }
              if (u.kind==="ifv" && u.passKind==="sniper"){ /* revealed via passenger */ }
              if (isHitscanUnit(u)) hitscanShot(u,t);
              else {
                if (u.kind==="tank") fireTankShell(u,t);
                else if (u.kind==="ifv" && !u.passKind) fireIFVMissiles(u,t);
                else spawnBullet(u.team,u.x,u.y,t.x,t.y,u.dmg,u.id);
              }
              u._justShot = true;
            }
          }
    
        }
    
        // Tank post-FX: turret idle tracking + dust trail + damage smoke
        for (const u of units){
          if (!u.alive || u.inTransport) continue;
          if((!u.path||u.pathI>=u.path.length)&&!u.flowGoal)clearReservation(u);
    
          if(globalThis.OUInfantryMotion.supports(u))globalThis.OUInfantryMotion.travel(u,state.t);
          // Dust trail for vehicles (tank/ifv/etc) while moving
          const _uDef = (typeof UNIT!=="undefined" && UNIT) ? UNIT[u.kind] : null;
          const _isVeh = (u.cls==="veh") || (_uDef && _uDef.cls==="veh");
          if (_isVeh){
            // Velocity estimate from actual displacement (movement code may not maintain u.vx/u.vy consistently)
            let vx = 0, vy = 0;
            if (u._fxLastX!=null && u._fxLastY!=null && dt>0){
              vx = (u.x - u._fxLastX) / dt;
              vy = (u.y - u._fxLastY) / dt;
            }
            u._fxLastX = u.x; u._fxLastY = u.y;
            // Keep legacy fields updated for other systems
            u.vx = vx; u.vy = vy;
    
            const spd = Math.hypot(vx, vy);
            if (spd > 6){
              u._dustAcc = (u._dustAcc || 0) + dt;
              const interval = 0.04;
              if (u._dustAcc >= interval){
                u._dustAcc = 0;
    
                const backx = -vx / spd, backy = -vy / spd;
    
                // Track smoke should come from the *rear* of the hull (visible behind the sprite).
                const backOff = TILE * 0.42;
    
                // Alternate left/right to feel like two tracks.
                u._dustSide = (u._dustSide || 0) ^ 1;
                const sideSign = u._dustSide ? 1 : -1;
    
                const px = -backy, py = backx; // perpendicular unit (since backx/backy is unit)
                const sideOff = TILE * 0.16 * sideSign;
    
                const wx = u.x + backx * backOff + px * sideOff;
                const wy = u.y + backy * backOff + py * sideOff;
    
                // Subtle track haze (uses the same soft gradient style as building smoke)
                spawnTrailPuff(wx, wy, vx, vy, 0.85);
                spawnTrailPuff(wx + px*(TILE*0.10), wy + py*(TILE*0.10), vx, vy, 0.65);
    }
            } else {
              u._dustAcc = 0;
            }
    
            // Damage smoke when HP is in yellow/red. 일정시간(6초) 후 종료.
            const hpPct = (u.hpMax>0) ? (u.hp / u.hpMax) : 1;
            if (hpPct < 0.50 && (UNIT[u.kind] && UNIT[u.kind].cls==="veh")){
              if (u._dmgSmokeT0 == null) u._dmgSmokeT0 = state.t;
              const smokeDur = state.t - u._dmgSmokeT0;
              if (smokeDur < 6.0){
                u._dmgSmokeAcc = (u._dmgSmokeAcc || 0) + dt;
                const interval = (hpPct < 0.20) ? 0.12 : 0.20;
                if (u._dmgSmokeAcc >= interval){
                  u._dmgSmokeAcc = 0;
                  const wx = u.x + (Math.random()*2-1)*(TILE*0.12);
                  const wy = u.y - (TILE * 0.06) + (Math.random()*2-1)*(TILE*0.08);
                  spawnDmgSmokePuff(wx, wy, 0.7 + Math.random()*0.6);
                }
              }
            } else {
              u._dmgSmokeAcc = 0;
              u._dmgSmokeT0 = null;
            }
          }
    
          // Tank turret auto facing:
          // - If no valid unit target in range, turret looks where the hull is moving.
          // - If an enemy unit is in range, turret tracks that unit.
          // - Buildings are ignored for auto-tracking.
          if (u.kind === "tank" || u.kind === "ifv"){
            const ot = u.order ? u.order.type : null;
            if (ot !== "attack" && ot !== "forcefire" && !u.flowGoal && !(u.path && u.pathI<u.path.length)){
              let desired = null;
              if (state.t >= (u._nextTurretScan||0)){
                u._nextTurretScan = state.t + 0.08;
                const tgt = findNearestEnemyFor(u.team, u.x, u.y, u.range, false, true);
                if (tgt && tgt.alive && tgt.kind !== "harvester"){
                  desired = worldVecToDir8(tgt.x - u.x, tgt.y - u.y);
                  u._lastTurretDesired = desired;
                  u._lastTurretYaw = Math.atan2(tgt.y-u.y,tgt.x-u.x);
                } else { u._lastTurretDesired = null; u._lastTurretYaw = null; }
              }
              if (desired == null) desired = u._lastTurretDesired;
              if (desired == null){
                const vx = u.vx || 0, vy = u.vy || 0;
                const spd = Math.hypot(vx, vy);
                if (spd > 20) desired = worldVecToDir8(vx, vy);
                else if (typeof u.bodyDir === "number") desired = u.bodyDir;
                else if (typeof u.dir === "number") desired = u.dir;
              }

              if (desired != null){
                const yaw = u._lastTurretYaw ?? (Math.hypot(u.vx||0,u.vy||0)>20
                  ? Math.atan2(u.vy,u.vx) : u.bodyYaw);
                _tankUpdateTurret(u, desired, dt, yaw);
              }
            }
          }
        }
    
        // Resolve overlaps after movement so units don't clump forever.
        resolveUnitOverlaps();
      }
      if (units.length>0){
        const last = units[units.length-1];
        if (last.alive && !last.inTransport && last._occOldTx!=null && last._occOldTy!=null){
          const nTx=tileOfX(last.x), nTy=tileOfY(last.y);
          if (last._occOldTx!==nTx || last._occOldTy!==nTy){
            updateOccForUnitMove(last, last._occOldTx, last._occOldTy, nTx, nTy);
          }
        }
      }

    let inSimTick=false;
    const externalPaths=new Map();
    function drainExternalPaths(){
      for(const [id,q] of externalPaths){
        if(_pathFindBudget<=0||performance.now()>=_pathDeadline)break;
        externalPaths.delete(id);
        if(q.u.alive&&!q.u.inTransport&&q.u.order===q.order&&q.u.target===q.target)setPathTo(q.u,q.x,q.y);
      }
    }
    let _pathFindBudget = 0;
    const MAX_PATHFINDS_PER_FRAME = 8;
    let _pathDeadline = Infinity;
    const attackPaths = new Map();
    const pathStats = {processed:0, pending:0, maxPerTick:0};

    // Keep combat approaches separate so a superseded order can be dropped.
    function queueAttackPath(u, x, y){
      attackPaths.set(u.id, {u, order:u.order, target:u.target, x, y});
    }
    function drainAttackPaths(){
      let processed = 0;
      for (const [id, req] of attackPaths){
        if (_pathFindBudget <= 0 || performance.now() >= _pathDeadline) break;
        attackPaths.delete(id);
        const {u, order, target, x, y} = req;
        if (!u.alive || u.inTransport || u.order!==order || u.target!==target || u.holdAttack) continue;
        setPathTo(u,x,y);
        u.repathCd = Math.max(u.repathCd||0, .4 + (u.id%7)*.04);
        processed++;
      }
      pathStats.processed += processed;
      pathStats.pending = attackPaths.size;
      pathStats.maxPerTick = Math.max(pathStats.maxPerTick,processed);
    }

    function tickSim(dt) {
      _pathFindBudget = MAX_PATHFINDS_PER_FRAME;
      _pathDeadline = performance.now() + 4;
      inSimTick=true;
      try{tickUnits(dt);tickTurrets(dt);tickBullets(dt);}
      finally{inSimTick=false;}
    }

    return {
      tickSim,
      noteVehicleHit:crushIndex.noteVehicleHit,
      pathStats,
      clearOcc,
      resolveUnitOverlaps,
      getStandoffPoint,
      updateVision,
      isReservedByOther,
      reserveTile,
      isSqueezedTile,
      findNearestFreeStep,
      canEnterTile,
      canEnterTileGoal,
      heuristic,
      aStarPath,
      aStarPathOcc,
      setPathTo,
      clearReservation,
      settleInfantryToSubslot,
      findNearestFreePoint,
      findNearestRefinery,
      getDockPoint,
      getClosestPointOnBuilding,
      dist2PointToRect,
      recordKill,
      recordLoss,
      recordConstruction,
      recordCapture,
      recordProduction
    };
  };
})(window);





















