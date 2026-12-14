(function(global){
  "use strict";
  const OUCommands = global.OUCommands || (global.OUCommands = {});

  OUCommands.create = function(ctx){
    const {
      state,
      getEntityById,
      TEAM,
      BUILD,
      UNIT,
      setPathTo,
      clearReservation,
      pushOrderFx,
      showUnitPathFx,
      canEnterTile,
      reserveTile,
      findNearestFreePoint,
      tileToWorldCenter,
      tileToWorldSubslot,
      inMap,
      snapWorldToTileCenter,
      buildFormationOffsets,
      shouldIgnoreCmd,
      stampCmd,
      TILE,
      getClosestPointOnBuilding,
      getChasePointForAttack,
      tileOfX,
      tileOfY,
      toast,
      L,
      INF_SLOT_MAX,
      clamp,
      dist2,
      updateSelectionUI
    } = ctx;

    const boardable=u=>u?.alive&&!u.inTransport&&['infantry','engineer','sniper'].includes(u.kind);
    const boardingRange=TILE*1.5;
    function stopRoute(u){
      u.path=null;u.pathI=0;u.flowGoal=null;u.navGoal=null;u.vx=u.vy=0;
      u.turningToPath=false;u._trafficGoal=null;clearReservation(u);
    }
    function pruneBoardingQueue(ifv){
      ifv.boardingQueue=(ifv.boardingQueue||[]).filter(id=>{
        const q=getEntityById(id);return boardable(q)&&q.wantsBoard===ifv.id&&q.order?.type==='board';
      });
      ifv.boardingUnitId=ifv.boardingQueue[0]??null;
    }
    function cancelBoarding(u){
      const carrier=getEntityById(u.wantsBoard);u.wantsBoard=null;
      if(carrier)pruneBoardingQueue(carrier);
      if(u.order?.type==='board'){u.order={type:'idle',x:u.x,y:u.y};stopRoute(u);}
    }
    function boardUnitIntoIFV(unit,ifv){
      if(!boardable(unit)||!ifv?.alive||ifv.kind!=='ifv'||ifv.team!==unit.team||ifv.passengerId)return false;
      cancelBoarding(unit);stopRoute(unit);ifv.passengerId=unit.id;ifv.passKind=unit.kind;
      if(unit.kind==='sniper'){ifv.dmg=125;ifv.range=UNIT.sniper?.range||1200;ifv.rof=1.1;ifv.hitscan=true;}
      else if(unit.kind==='infantry'){ifv.dmg=UNIT.infantry?.dmg||12;ifv.range=620;ifv.rof=.275;ifv.hitscan=true;}
      else {ifv.dmg=0;ifv.range=0;ifv.hitscan=true;}
      unit.inTransport=ifv.id;unit.hidden=true;unit.selectable=false;
      unit.x=ifv.x;unit.y=ifv.y;unit.order={type:'idle'};unit.target=null;unit.fireHoldT=0;
      if(state.selection.delete(unit.id)){
        if(!state.selection.size)state.selection.add(ifv.id);
        updateSelectionUI?.();
      }
      return true;
    }
    function routeToBoardingSide(u,ifv){
      const tx=tileOfX(ifv.x),ty=tileOfY(ifv.y),points=[];
      for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
        const x=tx+dx,y=ty+dy;if(!canEnterTile(u,x,y))continue;
        const p=tileToWorldCenter(x,y);points.push({...p,score:dist2(u.x,u.y,p.x,p.y)});
      }
      points.sort((a,b)=>a.score-b.score);
      for(const p of points)if(setPathTo(u,p.x,p.y)){u._boardGoalX=ifv.x;u._boardGoalY=ifv.y;return true;}
      return false;
    }
    function tryBoardIFV(ifv){
      if(!ifv?.alive||ifv.kind!=='ifv'||ifv.team!==TEAM.PLAYER)return false;
      const candidates=[...state.selection].map(getEntityById).filter(u=>boardable(u)&&u.team===ifv.team);
      if(!candidates.length)return false;
      pruneBoardingQueue(ifv);
      candidates.sort((a,b)=>dist2(a.x,a.y,ifv.x,ifv.y)-dist2(b.x,b.y,ifv.x,ifv.y)||a.id-b.id);
      if(!ifv.boardingQueue.length){
        const first=candidates[0],dx=first.x-ifv.x,dy=first.y-ifv.y;
        ifv._queueDX=Math.abs(dx)>=Math.abs(dy)?(dx>=0?1:-1):0;
        ifv._queueDY=ifv._queueDX?0:(dy>=0?1:-1);
      }
      for(const u of candidates){
        if(ifv.boardingQueue.includes(u.id))continue;
        cancelBoarding(u);stopRoute(u);u.wantsBoard=ifv.id;ifv.boardingQueue.push(u.id);
        u.guard=null;u.guardFrom=false;u.restX=u.restY=null;u.target=null;u.fireDir=null;u.fireHoldT=0;u.holdPos=false;
        u.order={type:'board',targetId:ifv.id,manual:true,allowAuto:false,x:ifv.x,y:ifv.y};
        u._boardRepathAt=0;u._queueIndex=-1;
        pushOrderFx(u.id,'move',ifv.x,ifv.y,ifv.id,'rgba(90,255,90,.95)');
      }
      pruneBoardingQueue(ifv);
      // Wait once on loading. Later commands to the carrier take precedence.
      stopRoute(ifv);ifv.target=null;ifv.order={type:'idle',x:ifv.x,y:ifv.y};
      return true;
    }
    function updateIFVBoarding(u,dt,followPath){
      if(!u.wantsBoard)return false;
      const ifv=getEntityById(u.wantsBoard);
      if(u.order?.type!=='board'||!ifv?.alive||ifv.kind!=='ifv'||ifv.team!==u.team){cancelBoarding(u);return false;}
      pruneBoardingQueue(ifv);const index=ifv.boardingQueue.indexOf(u.id);
      if(index<0){cancelBoarding(u);return false;}
      if(ifv.passengerId||index>0){
        // Give each waiting unit a distinct cell, outside the loading position.
        const slot=index+2,gx=ifv.x+(ifv._queueDX||0)*TILE*slot,gy=ifv.y+(ifv._queueDY||0)*TILE*slot;
        if(state.t>=(u._boardRepathAt||0)&&(u._queueIndex!==index||dist2(gx,gy,u._queueX??-1e9,u._queueY??-1e9)>TILE*TILE*.16)){
          const point=findNearestFreePoint(gx,gy,u,3);
          if(point?.x!=null){setPathTo(u,point.x,point.y);u._queueX=gx;u._queueY=gy;u._queueIndex=index;}
          u._boardRepathAt=state.t+.3;
        }
        u.target=null;u.fireHoldT=0;followPath(u,dt);return true;
      }
      if(u._queueIndex!==-1){u._queueIndex=-1;u._boardRepathAt=0;u._boardGoalX=null;stopRoute(u);}
      const nearby=()=>dist2(u.x,u.y,ifv.x,ifv.y)<=boardingRange*boardingRange;
      if(nearby()){boardUnitIntoIFV(u,ifv);return true;}
      const moved=dist2(ifv.x,ifv.y,u._boardGoalX??-1e9,u._boardGoalY??-1e9)>TILE*TILE*.16;
      if(state.t>=(u._boardRepathAt||0)&&(moved||!u.path||u.pathI>=u.path.length||(u.blockT||0)>.2)){
        routeToBoardingSide(u,ifv);u._boardRepathAt=state.t+.3;
      }
      u.target=null;u.fireHoldT=0;followPath(u,dt);
      if(nearby())boardUnitIntoIFV(u,ifv);
      return true;
    }

    function tryUnloadIFV(ifv){
      if (!ifv || !ifv.alive || ifv.kind!=="ifv") return false;
      if (!ifv.passengerId) return false;
      const u=getEntityById(ifv.passengerId);

      const sp = findNearestFreePoint(ifv.x+TILE*0.8, ifv.y+TILE*0.2, ifv, 6);
      const maxUnloadDist2 = (4 * TILE) * (4 * TILE);
      const spValid = sp && (sp.found || (sp.x!=null && sp.y!=null)) && dist2(ifv.x, ifv.y, sp.x, sp.y) <= maxUnloadDist2;
      const x = spValid ? sp.x : (ifv.x + TILE*0.8);
      const y = spValid ? sp.y : (ifv.y + TILE*0.2);

      if (!spValid){
        if (ifv.team===TEAM.PLAYER) toast(L ? L("toast.noUnloadSpace") : "하차할 공간이 없습니다");
        return false;
      }
      if (u){
        u.inTransport = null;
        u.hidden = false;
        u.selectable = true;
        u.x=x; u.y=y;
        u.order = {type:"move", x:x, y:y, tx:null, ty:null};
        setPathTo(u, x, y);
      }
      ifv.passengerId = null;
      ifv.passKind = null;
      if (ifv.team===TEAM.PLAYER) toast(L ? L("toast.unboard") : "하차");
      return true;
    }

    function issueMoveAll(x,y){
      const ids=[...state.selection];
      const snap = snapWorldToTileCenter(x,y);
      const baseTx=snap.tx, baseTy=snap.ty;

      const baseCenter = tileToWorldCenter(baseTx, baseTy);
      const intentVX = x - baseCenter.x;
      const intentVY = y - baseCenter.y;

      const offsets = buildFormationOffsets(Math.max(16, ids.length*6));
      const used = new Set();
      const infCount = new Map();
      const __tileSubMask = new Map();
      let k=0;
      for (const id of ids){
        const e=getEntityById(id);
        if (!e || e.team!==TEAM.PLAYER) continue;
        if (BUILD[e.kind]) continue;
        if (shouldIgnoreCmd(e,'move',x,y,null)) continue;

        e.guard=null; e.guardFrom=false;
        e.restX=null; e.restY=null;
        e.target=null;
        e.fireHoldT=0; e.fireDir=null;
        e.forceMoveUntil = state.t + 1.25;
        e.repathCd=0.15;

        let chosen=null;
        let bestScore=1e18;
        for (let j=0; j<offsets.length; j++){
          const tx = baseTx + offsets[j].dx;
          const ty = baseTy + offsets[j].dy;
          if (!inMap(tx,ty)) continue;
          const key = tx+"," + ty;
          if(UNIT[e.kind]?.cls!=="inf") { if(used.has(key)) continue; }
          else { const c = infCount.get(key)||0; if(c>=INF_SLOT_MAX) continue; infCount.set(key,c+1); }
          if (!canEnterTile(e, tx, ty)) continue;
          const wpC = tileToWorldCenter(tx,ty);
          const dxw = (wpC.x - x), dyw = (wpC.y - y);
          const ring = (Math.abs(offsets[j].dx)+Math.abs(offsets[j].dy));
          const dot = (offsets[j].dx*intentVX + offsets[j].dy*intentVY);
          const score = dxw*dxw + dyw*dyw + ring*9 - dot*1.2;
          if (score < bestScore){
            bestScore=score;
            chosen={tx,ty};
          }
          if (score < 1) break;
        }
        if (chosen){
          if (!reserveTile(e, chosen.tx, chosen.ty)){
            chosen=null;
          } else {
            used.add(chosen.tx+","+chosen.ty);
          }
        }
        if (!chosen){
          const spot=findNearestFreePoint(baseCenter.x, baseCenter.y, e, 5);
          if (spot && spot.found){
            const nTx=tileOfX(spot.x), nTy=tileOfY(spot.y);
            if (inMap(nTx,nTy) && canEnterTile(e, nTx, nTy)){
              const key=nTx+","+nTy;
              const eCls=(UNIT[e.kind] && UNIT[e.kind].cls) ? UNIT[e.kind].cls : "";
              if (eCls==="inf"){
                const c=infCount.get(key)||0;
                if (c<INF_SLOT_MAX && reserveTile(e, nTx, nTy)){
                  infCount.set(key, c+1);
                  chosen={tx:nTx, ty:nTy};
                }
              } else if (reserveTile(e, nTx, nTy)){
                chosen={tx:nTx, ty:nTy};
                used.add(key);
              }
            }
          }
          if (!chosen) chosen={tx:baseTx, ty:baseTy};
        }
        const cls = (UNIT[e.kind] && UNIT[e.kind].cls) ? UNIT[e.kind].cls : "";
        let wp;
        let subSlot = null;
        if (cls==="inf"){
          const tkey = chosen.tx + "," + chosen.ty;
          let mask = __tileSubMask.get(tkey) || 0;
          let pick = 0;
          for (let s=0; s<4; s++){
            if (((mask>>s)&1)===0){ pick=s; break; }
          }
          subSlot = pick;
          mask = (mask | (1<<pick)) & 0x0F;
          __tileSubMask.set(tkey, mask);
          wp = tileToWorldSubslot(chosen.tx, chosen.ty, pick);
        } else {
          wp = tileToWorldCenter(chosen.tx, chosen.ty);
        }
        e.order={type:"move", x:wp.x, y:wp.y, tx:chosen.tx, ty:chosen.ty, subSlot:subSlot, manual:true, allowAuto:false};

        e.holdPos = false;

        pushOrderFx(e.id,"move",wp.x,wp.y,null,"rgba(90,255,90,0.95)");
        setPathTo(e, wp.x, wp.y);
        showUnitPathFx(e, wp.x, wp.y, "rgba(255,255,255,0.85)");
        stampCmd(e,'move',wp.x,wp.y,null);
        global.OUFieldAudio?.radio(e.kind,'move');
        k++;
      }
    }

    function issueMoveCombatOnly(x,y){
      const ids=[...state.selection];
      let k=0; const spacing=46;
      for (const id of ids){
        const e=getEntityById(id);
        if (!e || e.team!==TEAM.PLAYER) continue;
        if (BUILD[e.kind]) continue;
        if (e.kind==="harvester") continue;
        if (shouldIgnoreCmd(e,'move',x,y,null)) continue;
        const col=k%5, row=(k/5)|0;
        const ox=(col-2)*spacing;
        const oy=row*spacing - spacing;
        let gx=x+ox, gy=y+oy;
        const spot=findNearestFreePoint(gx,gy,e,4);
        if (spot && spot.found){ gx=spot.x; gy=spot.y; }
        e.order={type:"move", x:gx, y:gy, tx:null,ty:null, manual:true, allowAuto:false, lockTarget:false};
        e.restX=null; e.restY=null;
        e.target=null;
        e.fireHoldT=0; e.fireDir=null;
        pushOrderFx(e.id,"move",gx,gy,null,"rgba(90,255,90,0.95)");
        e.forceMoveUntil = state.t + 1.25;
        setPathTo(e, gx, gy);
        showUnitPathFx(e, gx, gy, "rgba(255,255,255,0.85)");
        e.repathCd=0.25;
        stampCmd(e,'move',gx,gy,null);
        global.OUFieldAudio?.radio(e.kind,'move');
        k++;
      }
    }

    function issueAttackMove(x,y){
      const ids=[...state.selection];
      let k=0; const spacing=46;
      for (const id of ids){
        const u=getEntityById(id);
        if (!u || u.team!==TEAM.PLAYER) continue;
        if (BUILD[u.kind]) continue;
        u.guard=null; u.guardFrom=false;
        if (u.kind==="harvester" || u.kind==="engineer") continue;
        if ((u.range||0) <= 0) continue;

        const col=k%5, row=(k/5)|0;
        const ox=(col-2)*spacing;
        const oy=row*spacing - spacing;
        let gx=x+ox, gy=y+oy;
        const spot=findNearestFreePoint(gx,gy,u,4);
        if (spot && spot.found){ gx=spot.x; gy=spot.y; }

        if (shouldIgnoreCmd(u,'attackmove',gx,gy,null)) { k++; continue; }
        u.order={type:"attackmove", x:gx, y:gy, tx:null,ty:null, manual:true, allowAuto:true, lockTarget:false};
        u.holdPos = false;
        u.target=null;
        u.fireHoldT=0; u.fireDir=null;
        setPathTo(u, gx, gy);
        pushOrderFx(u.id,"attackmove",gx,gy,null,"rgba(255,90,90,0.95)");
        u.repathCd=0.25;
        k++;
        stampCmd(u,'attackmove',gx,gy,null);
        global.OUFieldAudio?.radio(u.kind,'move');
      }
    }

    function issueGuard(){
      const ids=[...state.selection];
      for (const id of ids){
        const u=getEntityById(id);
        if (!u || u.team!==TEAM.PLAYER) continue;
        if (BUILD[u.kind]) continue;
        if ((u.range||0)<=0 || u.kind==="engineer" || u.kind==="harvester") continue;

        global.OUFieldAudio?.play('confirm');
        u.guard = { on:true, x0:u.x, y0:u.y };
        u.order = { type:"guard", x:u.x, y:u.y, tx:null,ty:null };
        u.target = null;
        u.path = null;

        showUnitPathFx(u, u.x, u.y, "rgba(120,255,120,0.9)");
      }
    }

    function issueAttack(targetId){
      const t=getEntityById(targetId);
      if (!t || t.attackable===false) return;

      const ids=[...state.selection];
      const spacing=0.85*TILE;
      const atkUnits = [];
      for (let k=0;k<ids.length;k++){
        const uu=getEntityById(ids[k]);
        if (!uu || !uu.alive || uu.type!=="unit") continue;
        const isEngIFV = (uu.kind==="ifv" && uu.passKind==="engineer");
        if (isEngIFV) continue;
        if (!uu.canAttack) continue;
        atkUnits.push(uu);
      }
      let cx=0, cy=0;
      for (const uu of atkUnits){ cx+=uu.x; cy+=uu.y; }
      if (atkUnits.length){ cx/=atkUnits.length; cy/=atkUnits.length; }
      const baseAng = Math.atan2(cy - t.y, cx - t.x);
      const baseDist = Math.max(2*TILE, (atkUnits[0] && atkUnits[0].range ? (atkUnits[0].range*0.85) : 2*TILE));
      const slotsPerRing = clamp(((Math.PI*2*baseDist)/(TILE*0.9))|0, 8, 16);
      for (let j=0;j<atkUnits.length;j++){
        const uu = atkUnits[j];
        const ring = (j/slotsPerRing)|0;
        const idx = j - ring*slotsPerRing;
        const ringCount = Math.min(slotsPerRing, atkUnits.length - ring*slotsPerRing);
        const ang = baseAng + (idx / Math.max(1, ringCount)) * (Math.PI*2);
        uu.atkSlotT = t.id;
        uu.atkSlotAng = ang;
        uu.atkSlotRing = ring;
      }

      for (let i=0;i<ids.length;i++){
        const u=getEntityById(ids[i]);
        if (!u || !u.alive || u.type!=="unit") continue;

        const isEngIFV = (u.kind==="ifv" && u.passKind==="engineer");

        if (!isEngIFV){
          if (!u.canAttack) continue;
        } else {
          u.target = null;
          u.forceFire = null;
        }
        if (state.mouseMode==="repair" || state.mouseMode==="sell") continue;
        if (shouldIgnoreCmd(u,"attack",u.x,u.y,targetId)) continue;

        const ring=Math.floor(Math.sqrt(i));
        const ang=(i*2.1)%(Math.PI*2);
        const off=(ring+1)*spacing;
        const ox=Math.cos(ang)*off;
        const oy=Math.sin(ang)*off;

        if (isEngIFV){
          u.order = { type:"move", x:u.x, y:u.y, tx:null, ty:null, manual:true, allowAuto:false, lockTarget:false };
          u.holdPos = false;
          const p=getChasePointForAttack(u,t);
          const gx = p.x+ox, gy = p.y+oy;
          u.order.x=gx; u.order.y=gy;
          u.path=null; u.pathI=0; u.flowGoal=null;
          setPathTo(u,gx,gy);
          u.orderFx = {t:0.55, kind:"move", x:gx, y:gy, targetId};
          pushOrderFx(u.id,"move",gx,gy,targetId,"rgba(90,255,90,0.95)");
          global.OUFieldAudio?.radio(u.kind,'move');
        } else {
          u.order={type:"attack", x:u.x, y:u.y, tx:null, ty:null, manual:true, allowAuto:false, lockTarget:true};
          u.target=targetId;
          u.forceFire=null;

          // Simulation owns ranged approach goals and schedules validated paths.
          u.path=null; u.pathI=0; u.flowGoal=null; u.holdAttack=false;
          u.attackApproach=null; u._atkStuckT=0; u.turningToPath=false;
          u.repathCd=0; u.holdPos=false;
          const gx=t.x, gy=t.y;
          u.orderFx = {t:0.55, kind:"attack", x:gx, y:gy, targetId};
          pushOrderFx(u.id,"attack",gx,gy,targetId,"rgba(255,70,70,0.95)");
          global.OUFieldAudio?.radio(u.kind,'attack');
        }
      }
    }

    function issueForceAttack(targetId){
      const t=getEntityById(targetId);
      if (!t || t.attackable===false || !t.alive) return;
      for (const id of state.selection){
        const e=getEntityById(id);
        if (!e || e.team!==TEAM.PLAYER) continue;
        if (BUILD[e.kind]){
          if (e.kind==="turret"){
            e.forceFire = { mode:"id", id: targetId };
            toast(L ? L("toast.attackSet") : "공격 지정");
          }
          continue;
        }
        if (e.kind==="harvester"||e.kind==="engineer") continue;
        if ((e.range||0)<=0) continue;
        e.guard=null; e.guardFrom=false;
        if (shouldIgnoreCmd(e,'forceattack',e.x,e.y,targetId)) continue;
        e.order={type:"attack", x:e.x,y:e.y, tx:null,ty:null, manual:true, allowAuto:false, lockTarget:true, allowFriendly: (t.team===e.team)};
        e.holdPos = false;
        e.target=targetId;
        e.forceFire = null;
        const p=getChasePointForAttack(e, t);
        setPathTo(e, p.x, p.y);
        pushOrderFx(e.id,"attack",p.x,p.y,targetId,"rgba(255,70,70,0.95)");
        e.repathCd=0.35;
        stampCmd(e,'attack',p.x,p.y,targetId);
        global.OUFieldAudio?.radio(e.kind,'attack');
      }
    }

    function issueForceFirePos(x,y){
      const tx=Math.floor(x/TILE), ty=Math.floor(y/TILE);
      if (!inMap(tx,ty)) return;
      const target=tileToWorldCenter(tx,ty);
      x=target.x; y=target.y;
      for (const id of state.selection){
        const e=getEntityById(id);
        if (!e || e.team!==TEAM.PLAYER) continue;
        if (BUILD[e.kind]){
          if (e.kind==="turret"){
            e.forceFire = { mode:"pos", x, y };
            toast(L ? L("toast.attackSet") : "공격 지정");
          }
          continue;
        }
        if (e.kind==="harvester"||e.kind==="engineer") continue;
        if ((e.range||0)<=0) continue;
        e.guard=null; e.guardFrom=false;
        e.target=null;
        e.forceFire = { x, y };
        if (shouldIgnoreCmd(e,'forcefire',x,y,null)) continue;
        e.order={type:"forcefire", x, y, tx:null,ty:null};
        e.path=null; e.pathI=0; e.flowGoal=null;
        setPathTo(e, x, y);
        showUnitPathFx(e, x, y, "rgba(255,80,80,0.95)");
        e.repathCd=0.35;
        stampCmd(e,'forcefire',x,y,null);
        global.OUFieldAudio?.radio(e.kind,'attack');
      }
    }

    function issueCapture(targetId){
      const t=getEntityById(targetId);
      if (!t || t.civ) return;
      for (const id of state.selection){
        const e=getEntityById(id);
        if (!e || e.team!==TEAM.PLAYER) continue;
        if (e.kind!=="engineer") continue;
        if (shouldIgnoreCmd(e,'capture',e.x,e.y,targetId)) continue;
        e.order={type:"capture", x:e.x,y:e.y, tx:null,ty:null};
        e.target=targetId;
        const dock=getClosestPointOnBuilding(t,e);
        setPathTo(e, dock.x, dock.y);
        showUnitPathFx(e, t.x, t.y, "rgba(255,220,120,0.95)");
        e.repathCd=0.35;
        stampCmd(e,'capture',dock.x,dock.y,targetId);
        global.OUFieldAudio?.radio(e.kind,'capture');
      }
    }

    function issueEngineerRepair(targetId){
      const t=getEntityById(targetId);
      if (!t || !BUILD[t.kind] || t.civ) return;
      if (t.team!==TEAM.PLAYER) return;
      if (t.hp >= t.hpMax-0.5){ toast(L ? L("toast.repairUnneeded") : "수리 불필요"); return; }
      for (const id of state.selection){
        const e=getEntityById(id);
        if (!e || e.team!==TEAM.PLAYER) continue;
        if (e.kind!=="engineer") continue;
        const dock=getClosestPointOnBuilding(t,e);
        if (shouldIgnoreCmd(e,'repairenter',dock.x,dock.y,targetId)) continue;
        e.order={type:"repairenter", x:e.x,y:e.y, tx:null,ty:null};
        e.target=targetId;
        setPathTo(e, dock.x, dock.y);
        showUnitPathFx(e, dock.x, dock.y, "rgba(120,255,120,0.95)");
        e.repathCd=0.35;
        stampCmd(e,'repairenter',dock.x,dock.y,targetId);
      }
    }

    function issueHarvest(tx,ty){
      const gx = (tx+0.5)*TILE, gy = (ty+0.5)*TILE;
      for (const id of state.selection){
        const u=getEntityById(id);
        if (!u || u.team!==TEAM.PLAYER || u.kind!=="harvester") continue;
        if (shouldIgnoreCmd(u,'harvest',gx,gy,null)) continue;

        u.manualOre={tx,ty};
        u.order={type:"harvest", x:u.x,y:u.y, tx,ty};
        u.returning=false;
        u.path=null; u.pathI=0;

        setPathTo(u, gx, gy);
        pushOrderFx(u.id,"harvest",gx,gy,null,"rgba(255,70,70,0.95)");
        showUnitPathFx(u, gx, gy, "rgba(255,90,90,0.85)");
        stampCmd(u,'harvest',gx,gy,null);

        u.repathCd=0.25;
        u.stuckTime=0;
      }
    }

    function issueIFVRepair(targetId){
      const t=getEntityById(targetId);
      if (!t || !t.alive || t.team!==TEAM.PLAYER) return;
      if (BUILD[t.kind]) return;
      const tcls = (UNIT[t.kind] && UNIT[t.kind].cls) ? UNIT[t.kind].cls : "";
      if (tcls!=="veh") return;
      if (t.hp >= t.hpMax-0.5){ toast(L ? L("toast.repairUnneeded") : "수리 불필요"); return; }

      for (const id of state.selection){
        const u=getEntityById(id);
        if (!u || !u.alive || u.team!==TEAM.PLAYER) continue;
        if (u.kind!=="ifv" || u.passKind!=="engineer") continue;
        u.repairTarget = t.id;
        u.order = {type:"move", x:u.x,y:u.y, tx:null,ty:null};
        setPathTo(u, t.x, t.y);
        u.repathCd = 0.25;
      }
      toast(L ? L("toast.ifvRepair") : "IFV 수리");
    }

    function issueForceMoveAll(x,y){
      const ids=[...state.selection];
      const snap = snapWorldToTileCenter(x,y);
      const baseTx=snap.tx, baseTy=snap.ty;

      const baseCenter = tileToWorldCenter(baseTx, baseTy);
      const intentVX = x - baseCenter.x;
      const intentVY = y - baseCenter.y;

      const offsets = buildFormationOffsets(Math.max(16, ids.length*6));
      const used = new Set();
      const infCount = new Map();
      const __tileSubMask = new Map();
      let k=0;
      for (const id of ids){
        const e=getEntityById(id);
        if (!e || e.team!==TEAM.PLAYER) continue;
        if (BUILD[e.kind]) continue;
        if (shouldIgnoreCmd(e,'move',x,y,null)) continue;

        e.guard=null; e.guardFrom=false;
        e.restX=null; e.restY=null;
        e.target=null;
        e.fireHoldT=0; e.fireDir=null;
        e.forceMoveUntil = state.t + 2.5;
        e.repathCd=0.10;

        let chosen=null;
        let bestScore=1e18;
        for (let j=0; j<offsets.length; j++){
          const tx = baseTx + offsets[j].dx;
          const ty = baseTy + offsets[j].dy;
          if (!inMap(tx,ty)) continue;
          const key = tx+"," + ty;
          if(UNIT[e.kind]?.cls!=="inf") { if(used.has(key)) continue; }
          else { const c = infCount.get(key)||0; if(c>=INF_SLOT_MAX) continue; infCount.set(key,c+1); }
          if (!canEnterTile(e, tx, ty)) continue;
          const wpC = tileToWorldCenter(tx,ty);
          const dxw = (wpC.x - x), dyw = (wpC.y - y);
          const ring = (Math.abs(offsets[j].dx)+Math.abs(offsets[j].dy));
          const dot = (offsets[j].dx*intentVX + offsets[j].dy*intentVY);
          const score = dxw*dxw + dyw*dyw + ring*9 - dot*1.2;
          if (score < bestScore){
            bestScore=score;
            chosen={tx,ty};
          }
          if (score < 1) break;
        }
        if (chosen){
          if (!reserveTile(e, chosen.tx, chosen.ty)){
            chosen=null;
          } else {
            used.add(chosen.tx+","+chosen.ty);
          }
        }
        if (!chosen){
          const spot=findNearestFreePoint(baseCenter.x, baseCenter.y, e, 5);
          if (spot && spot.found){
            const nTx=tileOfX(spot.x), nTy=tileOfY(spot.y);
            if (inMap(nTx,nTy) && canEnterTile(e, nTx, nTy)){
              const key=nTx+","+nTy;
              const eCls=(UNIT[e.kind] && UNIT[e.kind].cls) ? UNIT[e.kind].cls : "";
              if (eCls==="inf"){
                const c=infCount.get(key)||0;
                if (c<INF_SLOT_MAX && reserveTile(e, nTx, nTy)){
                  infCount.set(key, c+1);
                  chosen={tx:nTx, ty:nTy};
                }
              } else if (reserveTile(e, nTx, nTy)){
                chosen={tx:nTx, ty:nTy};
                used.add(key);
              }
            }
          }
          if (!chosen) chosen={tx:baseTx, ty:baseTy};
        }
        const cls = (UNIT[e.kind] && UNIT[e.kind].cls) ? UNIT[e.kind].cls : "";
        let wp;
        let subSlot = null;
        if (cls==="inf"){
          const tkey = chosen.tx + "," + chosen.ty;
          let mask = __tileSubMask.get(tkey) || 0;
          let pick = 0;
          for (let s=0; s<4; s++){
            if (((mask>>s)&1)===0){ pick=s; break; }
          }
          subSlot = pick;
          mask = (mask | (1<<pick)) & 0x0F;
          __tileSubMask.set(tkey, mask);
          wp = tileToWorldSubslot(chosen.tx, chosen.ty, pick);
        } else {
          wp = tileToWorldCenter(chosen.tx, chosen.ty);
        }
        e.order={type:"move", x:wp.x, y:wp.y, tx:chosen.tx, ty:chosen.ty, subSlot:subSlot, manual:true, allowAuto:false, lockTarget:false};

        e.holdPos = false;
        pushOrderFx(e.id,"move",wp.x,wp.y,null,"rgba(90,255,90,0.95)");
        setPathTo(e, wp.x, wp.y);
        showUnitPathFx(e, wp.x, wp.y, "rgba(255,255,255,0.85)");
        stampCmd(e,'move',wp.x,wp.y,null);
        global.OUFieldAudio?.radio(e.kind,'move');
        k++;
      }
    }

    return {
      issueMoveAll,
      issueMoveCombatOnly,
      issueAttackMove,
      issueGuard,
      issueAttack,
      issueForceAttack,
      issueForceFirePos,
      issueCapture,
      issueEngineerRepair,
      issueHarvest,
      issueIFVRepair,
      issueForceMoveAll,
      updateIFVBoarding,
      boardUnitIntoIFV,
      tryBoardIFV,
      tryUnloadIFV
    };
  };
})(window);
