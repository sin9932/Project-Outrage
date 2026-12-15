/* ou_economy.js
   Economy / production module (step2): money drain, power, unit production, build lanes.
   Keep it boring and predictable: no DOM here. UI is injected via callbacks.
*/
(function(global){
  "use strict";

  function noop(){}

  function create(ctx){
    ctx = ctx || {};

    // Required game refs
    const state = ctx.state;
    const buildings = ctx.buildings || [];
    const TEAM = ctx.TEAM || {};
    const COST = ctx.COST || {};
    const POWER = ctx.POWER || {};

    // Shared queue data (kept in game.js for now, passed in by reference)
    const prodFIFO = ctx.prodFIFO || { barracks:[], factory:[] };
    const prodTotal = ctx.prodTotal || {};
    const prodFeedStopped = ctx.prodFeedStopped || {};
    const QCAP = (typeof ctx.QCAP==="number") ? ctx.QCAP : 30;

    // Tunables / helpers
    const clamp = ctx.clamp || function(v,a,b){ return Math.max(a, Math.min(b, v)); };
    const creditsInt = (typeof ctx.creditsInt==="function") ? ctx.creditsInt : ((v)=>Math.floor(Number(v)||0));
    const BUILD_SPEED_MIN_PER_1000 = (typeof ctx.BUILD_SPEED_MIN_PER_1000==="number") ? ctx.BUILD_SPEED_MIN_PER_1000 : 8;
    const GAME_SPEED = (typeof ctx.GAME_SPEED==="number") ? ctx.GAME_SPEED : 1;
    const BUILD_PROD_MULT = (typeof ctx.BUILD_PROD_MULT==="number") ? ctx.BUILD_PROD_MULT : 1;
    const MULTIPLE_FACTORY = (typeof ctx.MULTIPLE_FACTORY==="boolean") ? ctx.MULTIPLE_FACTORY : true;
    const ENEMY_PROD_SPEED = (typeof ctx.ENEMY_PROD_SPEED==="number") ? ctx.ENEMY_PROD_SPEED : 1;

    // UI hooks (optional)
    const toast = ctx.toast || noop;
    const L = ctx.L || null;
    const updateProdBadges = ctx.updateProdBadges || noop;

    // Progress helpers (single source of truth for UI overlays)
    function _calcQueuePct(q){
      if (!q) return 0;
      let pct = 0;
      if (q.tNeed > 0) pct = (q.t || 0) / q.tNeed;
      else if (q.cost > 0) pct = (q.paid || 0) / q.cost;
      if (!Number.isFinite(pct)) pct = 0;
      return pct < 0 ? 0 : (pct > 1 ? 1 : pct);
    }

    // Spawn helpers (optional but needed for real production)
    const addUnit = ctx.addUnit || null;
    const setPathTo = ctx.setPathTo || null;
    const findSpawnPointNear = ctx.findSpawnPointNear || null;
    const findNearestFreePoint = ctx.findNearestFreePoint || null;

    // Build placement (optional - needs refs from game.js)
    const BUILD = ctx.BUILD || {};
    const TILE = (typeof ctx.TILE==="number") ? ctx.TILE : 64;
    const MAP_W = (typeof ctx.MAP_W==="number") ? ctx.MAP_W : 32;
    const MAP_H = (typeof ctx.MAP_H==="number") ? ctx.MAP_H : 32;
    const buildingWorldFromTileOrigin = ctx.buildingWorldFromTileOrigin || null;
    const inBuildRadius = ctx.inBuildRadius || (()=>false);
    const isBlockedFootprint = ctx.isBlockedFootprint || (()=>true);
    const addBuilding = ctx.addBuilding || noop;

    // Harvester spawn (refinery)
    const terrain = ctx.terrain || [];
    const buildOcc = ctx.buildOcc || [];
    const ore = ctx.ore || [];
    const occAll = ctx.occAll || [];
    const inMap = ctx.inMap || (()=>false);
    const idx = ctx.idx || ((tx,ty)=>ty*MAP_W+tx);
    const tileToWorldCenter = ctx.tileToWorldCenter || ((tx,ty)=>({x:(tx+0.5)*TILE,y:(ty+0.5)*TILE}));
    const isWalkableTile = ctx.isWalkableTile || (()=>true);

    function findHarvesterSpawnNearBuilding(b){
      if (!b) return { x: 0, y: 0 };
      const cx = b.tx + (b.tw>>1);
      const cy = b.ty + (b.th>>1);
      const maxR = 12;
      for (let r=1; r<=maxR; r++){
        for (let dy=-r; dy<=r; dy++){
          for (let dx=-r; dx<=r; dx++){
            if (Math.abs(dx)!==r && Math.abs(dy)!==r) continue;
            const tx = cx + dx;
            const ty = cy + dy;
            if (!inMap(tx,ty)) continue;
            if (!isWalkableTile(tx,ty)) continue; // 나무/지형/건물 등 유닛 이동 불가 타일 제외
            const i=idx(tx,ty);
            if (ore[i]>0) continue;
            if ((occAll[i]||0)>0) continue;
            const p = tileToWorldCenter(tx,ty);
            return { x:p.x, y:p.y };
          }
        }
      }
      return { x: b.x + TILE, y: b.y + TILE };
    }

    function spawnFreeHarvester(team, nearBuilding){
      if (!addUnit) return null;
      const p = findHarvesterSpawnNearBuilding(nearBuilding);
      const u = addUnit(team, "harvester", p.x, p.y);
      if (!u) return null;
      u.homeRefineryId=nearBuilding.id;
      u.order = {type:"idle", x:u.x, y:u.y, tx:null, ty:null};
      u.manualOre = null;
      u.returning = false;
      u.target = null;
      u.holdPos = false;
      u.path = null; u.pathI=0;
      u.repathCd = 0.10;
      return u;
    }

    function onBuildingPlaced(b){
      if (b && b.kind==="refinery") b._freeHarvesterPending=true;
    }

    // -------------------------
    // Repairs (돈 쓰는 로직 → economy 단일 지갑 관리)
    // -------------------------
    const repairWrenches = ctx.repairWrenches || [];

    function tickRepairs(dt){
      if (!(dt > 0)) return;
      const rate = 35;
      const costPerHp = 1.0;

      for (const b of buildings){
        if (!b.alive || b.civ || b.kind==='wall') continue;

        if (b.team===TEAM.ENEMY){
          const recentlyHit = (state.t - (b.lastDamaged||-9999)) < 2.5;
          if (recentlyHit && b.hp < b.hpMax) b.repairOn = true;
        }

        if (!b.repairOn) continue;

        if (b.hp >= b.hpMax){ b.repairOn = false; continue; }

        const wallet = (b.team===TEAM.PLAYER) ? state.player : state.enemy;

        // Buy whole credits and keep unused fractions on this building.
        // Pausing a repair must not discard paid work or allow free healing.
        const prepaid = b.repairCredit || 0;
        const available = creditsInt(wallet.money) + prepaid;
        const heal = Math.min(rate * dt, b.hpMax - b.hp, available / costPerHp);
        if (heal > 0){
          const used = heal * costPerHp;
          const cost = Math.max(0, Math.ceil(used - prepaid - 1e-7));
          wallet.money -= cost;
          b.repairCredit = Math.max(0, prepaid + cost - used);
          b.hp += heal;
          // Avoid a one-HP display error at whole points, including the last
          // affordable point when the wallet runs dry.
          const whole = Math.round(b.hp);
          if (Math.abs(b.hp - whole) < 1e-7) b.hp = whole;

          b.repairFxCd = (b.repairFxCd||0) - dt;
          if (b.repairFxCd<=0){
            let fx = null;
            for (const w of repairWrenches){ if (w.bid===b.id){ fx=w; break; } }
            if (!fx){
              fx = { bid:b.id, x:b.x, y:b.y, t0:state.t, last:state.t, ttl:0.70 };
              repairWrenches.push(fx);
            } else {
              fx.x = b.x; fx.y = b.y;
              fx.last = state.t;
              fx.ttl = 0.70;
            }
            b.repairFxCd = 0.12;
          }
        } else {
          b.repairOn = false;
        }
      }
    }

    function tickEconomyPost(dt){
      for(const b of buildings){
        if(!b._freeHarvesterPending)continue;
        if(!b.alive||b._refinerySelling){b._freeHarvesterPending=false;continue;}
        const end=global.PO?.buildings?.constructionEnd?.(b);
        if(Number.isFinite(end)&&state.t>=end&&spawnFreeHarvester(b.team,b))b._freeHarvesterPending=false;
      }
      tickProduction(dt);
      const m2 = (state.player && typeof state.player.money==="number") ? state.player.money : null;
      // 수리 체크: 2프레임마다 (시야처럼) → 건물 많을 때 루프 부담 완화
      if (!state._repairFrame) state._repairFrame = 0;
      state._repairFrame++;
      if (state._repairFrame % 2 === 0){
        state._repairAcc = (state._repairAcc || 0) + dt;
        tickRepairs(state._repairAcc);
        state._repairAcc = 0;
      } else {
        state._repairAcc = (state._repairAcc || 0) + dt;
      }
      const m3 = (state.player && typeof state.player.money==="number") ? state.player.money : null;
      if (state.enemy){
        if (state._enemyMoneyT == null) state._enemyMoneyT = 0;
        state._enemyMoneyT -= dt;
        if (state._enemyMoneyT <= 0){
          state._enemyMoneyT = 5.0;
          state.enemy.money = creditsInt((state.enemy.money || 0) + 1000);
        }
      }
      return { m2, m3 };
    }

    function tryPlaceBuild() {
      const build = state.build || {};
      const kind = build.kind;
      if (!kind || !buildingWorldFromTileOrigin || !addBuilding) return;
      const spec = BUILD[kind];
      if (!spec) return;
      const hover = state.hover || {};
      let tx = (hover.wx / TILE) | 0;
      let ty = (hover.wy / TILE) | 0;
      tx = clamp(tx, 0, MAP_W - spec.tw);
      ty = clamp(ty, 0, MAP_H - spec.th);
      const wpos = buildingWorldFromTileOrigin(tx, ty, spec.tw, spec.th);
      if (typeof inBuildRadius !== "function" || !inBuildRadius(TEAM.PLAYER, wpos.cx, wpos.cy,kind) ||
          isBlockedFootprint(tx, ty, spec.tw, spec.th,kind)) {
        ctx.audio?.play('cancel');
        ctx.audio?.say('cannotBuild');
        return;
      }
      const placed = addBuilding(TEAM.PLAYER, kind, tx, ty);
      if(kind==='wall'){
        for(const cell of global.OUWall.fill(buildings,TEAM.PLAYER,tx,ty,isBlockedFootprint))
          addBuilding(TEAM.PLAYER,kind,cell.tx,cell.ty,{wallFill:true});
      }
      ctx.audio?.assemble(placed);
      if (build.lane && state.buildLane) {
        const lane = state.buildLane[build.lane];
        if (lane && lane.ready === kind) lane.ready = null;
      }
      build.active = false;
      build.kind = null;
      build.lane = null;
      if (typeof state.suppressClickUntil === "number") state.suppressClickUntil = (state.t || 0) + 0.12;
    }

    // -------------------------
    // Power / rates
    // -------------------------
    function getPowerFactor(team){
      return isUnderPower(team) ? .5 : 1;
    }
    function isUnderPower(team){
      const p = team===TEAM.PLAYER ? state.player : state.enemy;
      return p.powerUse>0 && p.powerProd<=p.powerUse;
    }

    // -------------------------
    // Build lane timing
    // -------------------------
    function getBaseBuildTime(kind){
      const c = COST[kind] || 0;
      // (cost/1000) * BuildSpeed * 60 seconds
      // keep a small floor so ultra-cheap items still have visible progress
      return clamp((c/1000) * BUILD_SPEED_MIN_PER_1000 * 60, 2.2, 90);
    }

    // Charge the difference between cumulative cost and actual payments.
    // Per-step rounding would discard the entire drain at high frame rates.
    function advanceProduction(q, team, dt, speed, laneKey){
      const player = team === TEAM.PLAYER;
      const wallet = player ? state.player : state.enemy;
      const cost = q.cost ?? COST[q.kind] ?? 0;
      const paid = q.paid || 0;
      const need = q.tNeed;
      if (q.t >= need && paid === cost) return true; // waiting for a free exit
      if (q.paused && !q.autoPaused) return false;

      // Fast production changes duration only. Holds and costs still apply.
      const step = dt * (player && state.debug?.fastProd ? need : speed);
      if (!(step > 0)) return false;
      const budget = Math.min(cost, paid + Math.max(0, creditsInt(wallet.money)));
      const limit = budget === cost ? need : need * budget / cost;
      const next = q.t + step;
      // Another queue can spend the last credit between ticks. Freeze any
      // fractional progress already made instead of rewinding the clock.
      q.t = Math.max(q.t, next >= limit - 1e-7 ? limit : next);
      const total = q.t >= limit ? budget : creditsInt(cost * q.t / need + 1e-7);
      wallet.money -= total - paid;
      q.paid = total;

      const waiting = budget < cost && q.t >= limit;
      if (waiting && !q.autoPaused && player){
        ctx.audio?.say("funds", laneKey);
        toast(L ? L("toast.wait") : "대기");
      }
      q.paused = q.autoPaused = waiting;
      return q.t >= need && total === cost;
    }

    function advanceBuilding(q, team, dt, laneKey){
      const speed = getPowerFactor(team) * GAME_SPEED * BUILD_PROD_MULT;
      return advanceProduction(q, team, dt, speed, laneKey);
    }

    function tickBuildLanes(dt){
      // Main and defense each hold one active order until placement.
      function startNextIfIdle(lane){
        if (!lane) return;
        if (lane.ready || lane.queue) return;
        if (lane.fifo && lane.fifo.length){
          const kind = lane.fifo.shift();
          lane.queue = { kind, t:0, tNeed:getBaseBuildTime(kind), cost:(COST[kind]||0), paid:0 };
        }
      }

      function tickLane(laneKey){
        const lane = state.buildLane[laneKey];
        if (!lane) return;

        // If idle, kick next reservation
        startNextIfIdle(lane);

        if (!lane.queue) return;
        if (lane.ready) return;

        const q = lane.queue;
        if (advanceBuilding(q, TEAM.PLAYER, dt, laneKey)){
          lane.ready = q.kind;
          ctx.audio?.play("complete");
          ctx.audio?.say("complete");
          lane.queue = null;
        }
      }

      tickLane("main");
      tickLane("def");
    }

    // -------------------------
    // Unit production queue
    // -------------------------
    function kindToProducer(kind){
      return global.OUTech.producer(kind);
    }

    function queueUnit(kind){
      const need = kindToProducer(kind);
      const cue = need === "barracks" ? "training" : "building";
      // A held order already owns its slot, even at the production cap.
      // Count requests made this tick as well as those fed to a producer.
      let hasProducer = false, resumed = false, busy = prodFIFO[need].length > 0;
      for (const b of buildings){
        if (!b.alive || b.civ || b.team!==TEAM.PLAYER || b.kind!==need) continue;
        hasProducer = true;
        const q = b.buildQ && b.buildQ[0];
        if (!q) continue;
        busy = true;
        if (q.kind===kind && q.paused){
          q.paused = false;
          q.autoPaused = false;
          resumed = true;
        }
      }
      if (resumed){
        prodFeedStopped[kind] = false;
        ctx.audio?.say(cue, need);
        toast(L ? L("toast.resume") : "재개");
        return;
      }
      if (!global.OUTech.canUnit(buildings,TEAM.PLAYER,kind,state.t)){toast("생산 조건이 부족합니다");return;}
      if (prodTotal[kind] >= QCAP) return;
      if (!hasProducer){ toast(L ? L("toast.noProducer") : "생산 건물이 없습니다"); return; }

      prodFeedStopped[kind] = false;
      prodFIFO[need].push({ kind });
      if (!busy) ctx.audio?.say(cue, need);
      if (prodTotal[kind]==null || Number.isNaN(prodTotal[kind])) prodTotal[kind]=0;
      prodTotal[kind] += 1;
      updateProdBadges();
    }

    function ensurePrimaryProducer(kind){
      if (kind!=="barracks" && kind!=="factory") return null;
      const pid = (kind==="barracks") ? state.primary.player.barracks : state.primary.player.factory;
      const pb = pid ? buildings.find(b=>b.alive && !b.civ && b.team===TEAM.PLAYER && b.kind===kind && b.id===pid) : null;
      if (pb) return pb;
      // clear stale id
      if (kind==="barracks") state.primary.player.barracks = null;
      else state.primary.player.factory = null;
      const first = buildings.find(b=>b.alive && !b.civ && b.team===TEAM.PLAYER && b.kind===kind) || null;
      if (first){
        if (kind==="barracks") state.primary.player.barracks = first.id;
        else state.primary.player.factory = first.id;
      }
      return first;
    }

    function findProducer(team, need){
      // PRIMARY building override (player only)
      if (team===TEAM.PLAYER && (need==="barracks" || need==="factory")){
        const pb = ensurePrimaryProducer(need);
        if (pb) return pb;
      }
      // Fallback: prefer smallest queue
      const list = buildings.filter(b=>b.alive && !b.civ && b.team===team && b.kind===need);
      if (!list.length) return null;
      list.sort((a,b)=>a.buildQ.length-b.buildQ.length);
      return list[0];
    }

    function normalizeProducerQueues(kind){
      // Enforce C&C-style: one active queue per producer type (barracks/factory) for the player.
      if (kind!=="barracks" && kind!=="factory") return;
      const pb = ensurePrimaryProducer(kind);
      if (!pb) return;
      const cap = (kind==="barracks") ? 12 : 10;

      for (const b of buildings){
        if (!b.alive || b.civ || b.team!==TEAM.PLAYER || b.kind!==kind) continue;
        if (b.id===pb.id) continue;
        if (!b.buildQ || !b.buildQ.length) continue;

        // Move as much as possible into primary queue.
        while (b.buildQ.length && pb.buildQ.length < cap){
          pb.buildQ.push(b.buildQ.shift());
        }

        // Anything left: put back to the GLOBAL FIFO (front), preserving order.
        if (b.buildQ.length){
          const rest = b.buildQ.splice(0);
          for (let i=rest.length-1;i>=0;i--){
            const it = rest[i];
            prodFIFO[kind].unshift({ kind: it.kind });
          }
        }
      }
    }

    function feedProducers(){
      normalizeProducerQueues("barracks");
      normalizeProducerQueues("factory");

      // Barracks queue (infantry + engineer share order)
      let guard=0;
      while (prodFIFO.barracks.length && guard++<200){
        const req = prodFIFO.barracks[0];
        if (prodFeedStopped[req.kind]) break;
        const b = findProducer(TEAM.PLAYER, "barracks");
        if (!b) break;
        if (b.buildQ.length >= 12) break;

        prodFIFO.barracks.shift();
        const k = req.kind;
        b.buildQ.push({ kind:k, t:0, tNeed:getBaseBuildTime(k), cost:COST[k], paid:0 });
      }

      // Factory queue (vehicles)
      guard=0;
      while (prodFIFO.factory.length && guard++<200){
        const req = prodFIFO.factory[0];
        if (prodFeedStopped[req.kind]) break;
        const b = findProducer(TEAM.PLAYER, "factory");
        if (!b) break;
        if (b.buildQ.length >= 10) break;

        prodFIFO.factory.shift();
        const k = req.kind;
        b.buildQ.push({ kind:k, t:0, tNeed:getBaseBuildTime(k), cost:COST[k], paid:0 });
      }
    }

    // -------------------------
    // Production tick (progress + pay + spawn)
    // -------------------------
    function tickProduction(dt){
        for (const b of buildings){
            if (!b.alive || b.civ || b.kind==='wall') continue;
            const dispatch=b._factoryDispatch;
            let dispatchOwner=dispatch&&buildings.find(x=>x.id===dispatch.ownerId);
            if(dispatch&&!dispatchOwner?.buildQ.includes(dispatch.ticket))dispatchOwner=buildings.find(x=>x.alive&&x.buildQ.includes(dispatch.ticket));
            if(dispatch&&dispatchOwner)dispatch.ownerId=dispatchOwner.id;
            if(dispatch&&(!dispatchOwner?.alive||!dispatchOwner.buildQ.includes(dispatch.ticket))){b._factoryDispatch=null;b._factoryDoorClosedAt=state.t;}
            if(b.kind==='factory'&&!global.OUFactory.complete(b,state.t))continue;
            if (!b.buildQ.length) continue;


          // PRIMARY producer spawn routing (player): production can progress on any producer,
          // but finished units spawn/rally from the current PRIMARY of that producer type.
          const primarySpawn = (b.team===TEAM.PLAYER && (b.kind==="barracks" || b.kind==="factory"))
            ? ensurePrimaryProducer(b.kind)
            : null;
          let spawnB = primarySpawn || b;
          if(b.buildQ[0]?._factorySource){const active=buildings.find(x=>x.id===b.buildQ[0]._factorySource&&x.alive&&!x._factorySelling);if(active)spawnB=active;}


          const pf=getPowerFactor(b.team);
          const sameCount = buildings.filter(x=>x.alive && !x.civ && x.team===b.team && x.kind===b.kind).length || 1;
          // MultipleFactory: build time multiplier = MULTIPLE_FACTORY^(sameCount-1)
          // 즉, 속도(진행률)는 1 / MULTIPLE_FACTORY^(sameCount-1)
          const mf = Math.min(20, sameCount); // 안전 상한
          const multiSpeed = 1 / Math.pow(MULTIPLE_FACTORY, (mf - 1));
          let speed = pf * multiSpeed * GAME_SPEED * BUILD_PROD_MULT * ((b.team===TEAM.ENEMY)?ENEMY_PROD_SPEED:1);
          // v139: HQ(메인건물) 건설 속도 더 상향
          if (b.kind==="hq") speed *= 3;

          const q=b.buildQ[0];
          if((q.kind==='mcv'||q.kind==='launcher')&&!b._factoryDispatch&&!global.OUTech.canUnit(buildings,b.team,q.kind,state.t))continue;

          if (advanceProduction(q, b.team, dt, speed, b.kind)){
            const sp = spawnB.kind==='factory'
              ? global.OUFactory.dispatch(spawnB,q,b,state.t,TILE,(x,y,kind)=>ctx.canFactoryExit(spawnB,kind,x,y))
              : findSpawnPointNear(spawnB, q.kind);
            if (!sp){
              q.spawnReady = true;
              continue;
            }
            const u = addUnit(spawnB.team, q.kind, sp.x, sp.y);
            if (u && spawnB.team===TEAM.PLAYER) { ctx.audio?.play("ready"); ctx.audio?.say("ready"); }
            if(spawnB.kind==='factory'){
              u.bodyYaw=u.turretYaw=global.OUFactory.heading;
              u.dir=u.faceDir=u.bodyDir=u.turretDir=ctx.worldVecToDir8(Math.cos(u.bodyYaw),Math.sin(u.bodyYaw));
              u.bodyTurn=u.turretTurn=null;
              u._factoryBornFrom=spawnB.id;
            }

            // Harvester: start idle so sim assigns harvest order next tick (avoids "idle harvester" bug for enemy).
            if (q.kind === "harvester" && spawnB.kind!=="factory"){
              u.order = { type:"idle", x: u.x, y: u.y, tx: null, ty: null };
              u.target = null;
            } else if (spawnB.rally && spawnB.rally.x!=null && spawnB.rally.y!=null){
              u.order = { type:"move", x:spawnB.rally.x, y:spawnB.rally.y, tx:null, ty:null };
              u.target = null;
              setPathTo(u, spawnB.rally.x, spawnB.rally.y);
              u.repathCd = 0.25;
            } else {
              const clear = spawnB.kind==='factory' ? global.OUFactory.clearance(spawnB,TILE) : u;
              const fp = findNearestFreePoint(clear.x, clear.y, u, 6);
              if (fp){
                u.order = { type:"move", x:fp.x, y:fp.y, tx:null, ty:null };
                u.target = null;
                setPathTo(u, fp.x, fp.y);
                u.repathCd = 0.25;
              }
            }

            b.buildQ.shift();
            if (prodTotal[q.kind]==null || Number.isNaN(prodTotal[q.kind])) prodTotal[q.kind]=0;
            prodTotal[q.kind] = Math.max(0, (prodTotal[q.kind]||0)-1);
            updateProdBadges();
          }
        }
      }

    // -------------------------
    // Power recompute + tech queue validation
    // -------------------------
    // Only operational plants scale with HP. Record changes even when repair
    // increments are smaller than one displayed power unit.
    const plantHp = new WeakMap();
    const drain = {
      refinery:POWER.refineryUse, barracks:POWER.barracksUse, factory:POWER.factoryUse,
      radar:POWER.radarUse, turret:POWER.turretUse
    };
    function recomputePower(){
      const {player,enemy}=state;
      player.powerProd=player.powerUse=enemy.powerProd=enemy.powerUse=0;
      for (const b of buildings){
        if (!global.OUTech.operational(b)) continue;
        const grid=b.team===TEAM.PLAYER ? player : b.team===TEAM.ENEMY ? enemy : null;
        if (!grid) continue;
        if (b.kind==="power"){
          const hp=clamp(b.hp,0,b.hpMax);
          grid.powerProd+=POWER.powerPlant*hp/b.hpMax;
          const prev=plantHp.get(b);
          if (prev!==undefined && prev!==hp) grid.powerPulse=(grid.powerPulse||0)+1;
          plantHp.set(b,hp);
        } else if (b.kind==="hq") grid.powerProd+=POWER.hqProd;
        else grid.powerUse+=drain[b.kind]||0;
      }
      player.powerProd=Math.round(player.powerProd);
      enemy.powerProd=Math.round(enemy.powerProd);
      validateTechQueues();
    }

    function validateTechQueues(){
        // If tech prerequisites are lost, remove invalid reservations/queues so they don't soft-lock construction.
        function hasP(team, kind){
          return buildings.some(b=>global.OUTech.operational(b) && b.team===team && b.kind===kind);
        }
        const tech = global.OUTech;
        function prereqOk(team, kind, map){
          const req = map[kind];
          if (!req || !req.length) return true;
          for (const k of req) if (!hasP(team, k)) return false;
          return true;
        }
        // Building lanes (player only)
        for (const laneKey of ["main","def"]){
          const lane = state.buildLane[laneKey];
          if (!lane) continue;
          if (lane.queue && !prereqOk(TEAM.PLAYER, lane.queue.kind, tech.buildPrereq)){
            // refund what was already paid (snap to int to avoid 1-credit drift)
            state.player.money += Math.round(lane.queue.paid||0);
            state.player.money = Math.round(state.player.money||0);
            lane.queue = null;
          }
          if (lane.fifo && lane.fifo.length){
            lane.fifo = lane.fifo.filter(k=>prereqOk(TEAM.PLAYER, k, tech.buildPrereq));
          }
        }
        // Unit production FIFO (player only)
        if (prodFIFO && prodFIFO.barracks){
          prodFIFO.barracks = prodFIFO.barracks.filter(req=>prereqOk(TEAM.PLAYER, req.kind, tech.unitPrereq));
        }
        if (prodFIFO && prodFIFO.factory){
          prodFIFO.factory = prodFIFO.factory.filter(req=>prereqOk(TEAM.PLAYER, req.kind, tech.unitPrereq));
        }
      }

    // -------------------------
    // Progress accessors (UI)
    // -------------------------
    function getBuildProgress(kind, laneKey){
      try{
        const lane = (laneKey && state.buildLane) ? state.buildLane[laneKey] : null;
        if (!lane) return null;
        if (lane.ready === kind) return { pct: 1, paused: false, ready: true };
        const q = lane.queue;
        if (!q || q.kind !== kind) return null;
        const pct = _calcQueuePct(q);
        return { pct, paused: !!q.paused, ready: false };
      } catch (_e) {
        return null;
      }
    }

    function getUnitProgress(kind, producerKind){
      try{
        let best = null;
        for (const b of buildings){
          if (!b || !b.alive) continue;
          if (b.team !== TEAM.PLAYER) continue;
          if (producerKind && b.kind !== producerKind) continue;
          const q = b.buildQ && b.buildQ[0];
          if (!q || q.kind !== kind) continue;
          const pct = _calcQueuePct(q);
          if (!best || pct > best.pct){
            best = { pct, paused: !!q.paused, producerId: b.id };
          }
        }
        return best;
      } catch (_e) {
        return null;
      }
    }

    function getLaneStatus(laneKey){
      try{
        const lane = (laneKey && state.buildLane) ? state.buildLane[laneKey] : null;
        if (!lane) return null;
        const q = lane.queue;
        return {
          pct: q ? _calcQueuePct(q) : 0,
          ready: lane.ready || null,
          queue: q ? q.kind : null,
          fifoLen: (lane.fifo && lane.fifo.length) ? lane.fifo.length : 0
        };
      }catch(_e){
        return null;
      }
    }

    function getProducerStatus(producerKind){
      try{
        let best = null;
        let bestQueueLen = 0;
        for (const b of buildings){
          if (!b || !b.alive) continue;
          if (b.team !== TEAM.PLAYER) continue;
          if (producerKind && b.kind !== producerKind) continue;
          if (!b.buildQ || !b.buildQ.length) continue;
          const q = b.buildQ[0];
          const pct = _calcQueuePct(q);
          if (!best || pct > best){
            best = pct;
            bestQueueLen = b.buildQ.length || 0;
          }
        }
        const fifoLen = (prodFIFO && prodFIFO[producerKind]) ? prodFIFO[producerKind].length : 0;
        return {
          pct: (best != null) ? best : 0,
          queueLen: bestQueueLen,
          fifoLen
        };
      }catch(_e){
        return null;
      }
    }

    function enqueueEcon(action) {
      if (!action) return;
      state.econActions = state.econActions || [];
      state.econActions.push(action);
    }

    function processEconActions(handlers) {
      const q = state.econActions;
      if (!q || !q.length) return;
      const h = handlers || {};
      while (q.length) {
        const a = q.shift();
        if (!a || !a.type) continue;
        switch (a.type) {
          case "setBuild": if (h.setBuild) h.setBuild(a.kind); break;
          case "laneRClick": if (h.laneRClick) h.laneRClick(a.laneKey, a.kind); break;
          case "unitRClick": if (h.unitRClick) h.unitRClick(a.kind); break;
          case "queueUnit": if (h.queueUnit) h.queueUnit(a.kind); break;
          case "cancelBuild": if (h.cancelBuild) h.cancelBuild(); break;
          case "toggleRepair": if (h.toggleRepair) h.toggleRepair(); break;
          case "toggleRepairById": if (h.toggleRepairById) h.toggleRepairById(a.id); break;
          case "sellSelected": if (h.sellSelected) h.sellSelected(); break;
          case "sellById": if (h.sellById) h.sellById(a.id); break;
          case "sellByIdAny": if (h.sellByIdAny) h.sellByIdAny(a.id); break;
        }
      }
    }

    return {
      // shared data (by reference)
      prodFIFO, prodTotal, QCAP,

      enqueueEcon,
      processEconActions,

      // build placement
      tryPlaceBuild,

      // build lanes
      getBaseBuildTime,
      advanceBuilding,
      tickBuildLanes,

      // unit queues
      kindToProducer,
      queueUnit,
      ensurePrimaryProducer,
      findProducer,
      normalizeProducerQueues,
      feedProducers,
      tickProduction,
      tickRepairs,
      tickEconomyPost,

      // power + tech
      getPowerFactor,
      isUnderPower,
      recomputePower,
      validateTechQueues,

      // progress accessors for UI
      getBuildProgress,
      getUnitProgress,
      getLaneStatus,
      getProducerStatus,

      // harvester spawn (refinery)
      findHarvesterSpawnNearBuilding,
      spawnFreeHarvester,
      onBuildingPlaced
    };
  }

  global.OUEconomy = { create };
})(window);
