/* Repair and traffic share a 3x3 deck. Only an explicit service order reserves
 * the bay. Other vehicles still path across free cells under normal tile rules.
 * Render coordinates in metres, +Y up, horizontal X/Z = world x/y. */
(function(g){
  'use strict';
  const D={scale:20,renderSpan:32,deck:.865,heading:Math.PI/2,enter:1.16,open:.91,
    close:.78,hpPerSecond:30,price:5,portOffset:2,
    // Approximate contact track along each vehicle side (half-width, height, travel).
    tracks:{launcher:[1.66,1.61,2.83],tank:[1.97,1.36,2.21],ifv:[1.63,1.41,1.98],harvester:[2.03,1.57,2.44],mcv:[1.81,1.52,2.36]}};
  const clamp=x=>Math.min(1,Math.max(0,x)),smooth=x=>x*x*(3-2*x);
  const stationed=new Set(['open','work','hold']);
  D.vehicle=u=>!!u&&Object.hasOwn(D.tracks,u.kind);
  D.inside=(b,u)=>u.x>=b.x-b.w/2&&u.x<b.x+b.w/2&&u.y>=b.y-b.h/2&&u.y<b.y+b.h/2;
  // Normal traffic may cross the whole platform. Once entry begins, vehicles
  // already inside may drive out, but only the active ticket may drive in.
  D.ready=(b,t)=>b?.kind==='repair'&&g.OUTech.operational(b)&&g.OUTech.industrialProgress(b,t)>=1;
  D.access=(b,u,t)=>D.vehicle(u)&&D.ready(b,t)&&
    (!b.bay?.exclusive||b.bay.uid===u.id||D.inside(b,u));
  D.visible=b=>b?.bay&&b.bay.phase!=='approach'&&b.bay.uid!=null;
  D.welding=b=>b?.bay?.phase==='work'&&b.bay.active;
  D.height=s=>D.deck*clamp(((s.lift??1)-.23)/.22);
  D.create=function(c){
    const {state,buildings,units,TEAM,COST,TILE,getEntityById,toast,clearReservation,reserveTile,
      canEnterTile,route,setPathTo,tryUnloadIFV,checkElimination,worldVecToDir8}=c;
    const ready=b=>D.ready(b,state.t);
    const valid=u=>!!(u?.alive&&u.hp>0&&D.vehicle(u)&&!u.inTransport&&!u.hidden&&!u._mcvPending&&!u.harvesterDock);
    const point=(b,dx,dy)=>({x:b.x+dx*TILE,y:b.y+dy*TILE,tx:b.tx+1+dx,ty:b.ty+1+dy});
    const port=b=>point(b,0,D.portOffset);
    const distance=(u,p)=>Math.hypot(u.x-p.x,u.y-p.y);
    const free=(u,p)=>canEnterTile(u,p.tx,p.ty);
    const rim=[[0,2],[2,0],[-2,0],[0,-2],[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[-1,2],[1,-2],[-1,-2],[2,2],[2,-2],[-2,2],[-2,-2]];
    function halt(u){
      clearReservation(u);u.target=u.repairTarget=u.forceFire=u.flowGoal=u.path=u._trafficGoal=null;
      u.navGoal=null;u.pathI=0;u.vx=u.vy=0;u.stuckTime=u.stuckT=0;
      u.order={type:'idle',x:u.x,y:u.y};
    }
    function unlock(u,b){
      if(!u||u._serviceDepot!==b.id)return;
      u._serviceLock=false;u._serviceLeaving=false;u._serviceDepot=null;clearReservation(u);
    }
    function release(b){
      const s=b?.bay;if(!s)return;
      const u=getEntityById(s.uid);
      if(u&&u._serviceDepot===b.id){
        unlock(u,b);
        if(u.alive&&u.order===s.order)halt(u);
      }
      b.bay=null;
    }
    function change(s,phase){s.phase=phase;s.progress=0;s.active=false;}
    function fold(s){
      s.uid=null;
      if(s.phase==='fold')return;
      s.from=s.open;change(s,'fold');
    }
    function orderMove(u,s,p){
      u.order=s.order={type:'move',x:p.x,y:p.y,manual:true};
      u.forceMoveUntil=state.t+1.25;
      setPathTo(u,p.x,p.y);
    }
    function admit(b,u){
      if(!ready(b)||b.bay||!valid(u)||u.team!==b.team||u.hp>=u.hpMax)return false;
      const center=point(b,0,0),front=port(b);
      // The v20 runway faces +Y in world coordinates (+Z in the model).
      // Arrivals from the front reverse in. Other approaches go straight to
      // the centre through ordinary navigation, including an occupied front.
      // A parked bystander at the centre is evicted when the customer reaches the gate.
      const reverse=u.y>=b.y+1.5*TILE&&Math.abs(u.x-b.x)<TILE*1.5&&free(u,front)&&free(u,point(b,0,1));
      const goal=reverse?front:center;
      halt(u);
      if(u.kind==='harvester'){
        u.crushUntil=0;u.crushTargetId=null;u.harvestUntil=0;u.returning=false;
      }
      u._serviceDepot=b.id;
      const s=b.bay={uid:u.id,kind:u.kind,phase:'approach',progress:0,open:0,scan:0,paid:0,
        active:false,nextRoute:state.t+1,goal,reverse,lift:reverse?0:1,exclusive:distance(u,b)<2.7*TILE};
      orderMove(u,s,goal);return true;
    }
    // FIFO tickets belong to the depot. We track order identity so a newer
    // command always takes precedence over a pending parking/repair request.
    function detach(b,ticket){
      const u=getEntityById(ticket.uid);
      if(u&&u._serviceDepot===b.id){
        if(u.order===ticket.order)halt(u);
        u._serviceDepot=null;
      }
    }
    function dispose(b){
      release(b);
      for(const entry of b.serviceQueue||[])detach(b,entry);
      b.serviceQueue=[];
    }
    function clean(b){
      if(!b.serviceQueue?.length)return;
      b.serviceQueue=b.serviceQueue.filter(entry=>{
        const u=getEntityById(entry.uid);
        if(valid(u)&&u._serviceDepot===b.id&&u.team===b.team&&u.hp<u.hpMax&&u.order===entry.order)return true;
        detach(b,entry);return false;
      });
    }
    function park(b,u,entry,claimed,afterExit=false){
      const sx=Math.floor(u.x/TILE),sy=Math.floor(u.y/TILE);
      let dest=null;
      // Prefer nearby spaces, keeping the four cardinal exits clear.
      for(let r=afterExit?4:3;r<=8&&!dest;r++){
        const slots=[];
        for(let x=-r;x<=r;x++)for(let y=-r;y<=r;y++){
          if(Math.max(Math.abs(x),Math.abs(y))!==r||!x||!y)continue;
          const p=point(b,x,y);
          if(!claimed.has(p.tx+','+p.ty)&&free(u,p))slots.push(p);
        }
        slots.sort((p,q)=>distance(u,p)-distance(u,q));
        for(const p of slots.slice(0,4)){
          if(route(u,sx,sy,p.tx,p.ty)){dest=p;break;}
        }
      }
      entry.nextTry=state.t+.75+(u.id%5)*.06;
      if(!dest)return false;
      halt(u);entry.goal=dest;claimed.add(dest.tx+','+dest.ty);
      if(distance(u,dest)<.1){
        entry.order=u.order={type:'serviceWait',manual:true};
      }else{
        orderMove(u,entry,dest);
        entry.order.parkForService=!afterExit;
      }
      return true;
    }
    function traffic(b){
      const s=b.bay;
      if(!s)return;
      const customer=getEntityById(s.uid);
      if(!s.exclusive&&customer&&distance(customer,b)<2.7*TILE)s.exclusive=true;
      const waiting=b.serviceQueue||[],claimed=new Set();
      for(const entry of waiting)if(entry.goal)claimed.add(entry.goal.tx+','+entry.goal.ty);
      for(const entry of waiting){
        const u=getEntityById(entry.uid);
        if(!u||state.t<entry.nextTry)continue;
        if(!entry.goal||u.order.type==='move'&&(!u.path||u.waitingForTile)){
          if(entry.goal)claimed.delete(entry.goal.tx+','+entry.goal.ty);
          park(b,u,entry,claimed);
        }
      }
      s.clearing=false;
      if(!s.exclusive)return;
      for(const u of units){
        if(!valid(u)||u===customer||!D.inside(b,u))continue;
        s.clearing=true;
        if(u._serviceDepot===b.id||u._serviceLock)continue;
        // Preserve an existing outbound destination, including a through-route.
        if(u.order?.type==='move'&&!D.inside(b,u.order)&&u.path&&!u.waitingForTile)continue;
        if(state.t<(u._depotClearRetry||0))continue;
        u._depotClearRetry=state.t+.4;
        const sx=Math.floor(u.x/TILE),sy=Math.floor(u.y/TILE);
        const options=rim.map(([x,y])=>point(b,x,y)).sort((a,c)=>distance(u,a)-distance(u,c));
        for(const p of options){
          const key=p.tx+','+p.ty;
          if(claimed.has(key)||!free(u,p)||!route(u,sx,sy,p.tx,p.ty))continue;
          if(s.reverse&&p.tx===b.tx+1&&p.ty===b.ty+3)continue;
          claimed.add(key);halt(u);orderMove(u,{},p);break;
        }
      }
    }
    function advance(b){
      while(!b.bay&&b.serviceQueue?.length){
        const e=b.serviceQueue.shift(),u=getEntityById(e.uid);
        if(u&&u.order===e.order&&admit(b,u))break;
        detach(b,e);
      }
    }
    function request(b,u){
      if(!ready(b)||!valid(u)||u.team!==b.team||u.hp>=u.hpMax)return false;
      if(u._serviceDepot===b.id)return true;
      if(u._serviceLock)return false;
      if(u._serviceDepot!=null){
        const prev=getEntityById(u._serviceDepot);
        if(prev?.bay?.uid===u.id)release(prev);
        u._serviceDepot=null;
      }
      if(!b.bay&&!b.serviceQueue?.length)return admit(b,u);
      halt(u);u._serviceDepot=b.id;
      u.order={type:'serviceWait',manual:true};
      (b.serviceQueue??=[]).push({uid:u.id,order:u.order,goal:null,nextTry:0});
      return true;
    }
    function orderSelected(b){
      if(b?.kind!=='repair'||b.team!==TEAM.PLAYER)return false;
      const chosen=[...state.selection].map(getEntityById).filter(u=>u?.team===b.team&&u.alive&&D.vehicle(u));
      if(!chosen.length)return false;
      // Tie-break a simultaneous group click by distance, then stable unit ID.
      chosen.sort((a,c)=>distance(a,b)-distance(c,b)||a.id-c.id);
      let added=0;
      for(const u of chosen)if(request(b,u))added++;
      if(!added)toast(!ready(b)?'수리소 건설 중':'입고 가능한 손상 차량이 없습니다');
      else if(b.serviceQueue?.length)toast('수리 대기 '+b.serviceQueue.length+'대');
      return true;
    }
    function queueInfo(u){
      if(!u||(u.kind!=='repair'&&u._serviceDepot==null))return '';
      const b=u.kind==='repair'?u:getEntityById(u._serviceDepot);
      if(!b?.serviceQueue?.length||b.team!==TEAM.PLAYER)return '';
      const index=b.serviceQueue.findIndex(e=>e.uid===u.id);
      return index<0?'수리 대기 '+b.serviceQueue.length+'대':'수리 대기 '+(index+1)+' / '+b.serviceQueue.length;
    }
    function quote(u){
      if(!valid(u)||u.team!==TEAM.PLAYER||!u._serviceLock)return 0;
      const b=getEntityById(u._serviceDepot),s=b?.bay;
      if(!ready(b)||b.team!==u.team||s?.uid!==u.id||!stationed.has(s.phase)||s.order!==u.order)return 0;
      return Math.floor(COST[u.kind]/2);
    }
    function sell(u){
      const refund=quote(u);
      if(!refund)return false;
      const b=getEntityById(u._serviceDepot);
      if(u.passengerId!=null&&!tryUnloadIFV(u))return false;
      // Retire the unit before crediting. Repeated commands see no live target.
      unlock(u,b);u.alive=false;state.selection.delete(u.id);
      fold(b.bay);state.player.money+=refund;
      g.OUFieldAudio?.play('vehicleSale');
      toast('매각  +'+refund);checkElimination();return true;
    }
    function exitRoute(b,u,s){
      const sx=Math.floor(u.x/TILE),sy=Math.floor(u.y/TILE);
      s.nextRoute=state.t+.35;
      for(const [dx,dy] of rim){
        const p=point(b,dx,dy);
        if(!free(u,p)||!route(u,sx,sy,p.tx,p.ty))continue;
        s.goal=p;u._serviceLeaving=true;
        orderMove(u,s,p);return;
      }
      // A fully enclosed bay must wait and retry without charging the owner.
      u._serviceLeaving=false;s.goal=null;
    }
    function depart(b,u,s){
      // Start moving in the tick that restores the final HP. Folding and
      // egress overlap. The regular vehicle controller handles all traffic.
      s.from=s.open;change(s,'exit');clearReservation(u);exitRoute(b,u,s);
    }
    function exitStep(b,u,s,dt){
      s.progress=clamp(s.progress+dt/D.close);s.open=s.from*(1-s.progress);
      s.lift=1-Math.max(Math.abs(u.x-b.x),Math.abs(u.y-b.y))/(TILE*2);
      if(u.order!==s.order||s.goal&&distance(u,s.goal)<.01){
        const outside=Math.abs(u.x-b.x)>=1.5*TILE||Math.abs(u.y-b.y)>=1.5*TILE;
        if(u.order.type!=='idle'&&u.order!==s.order){
          // A fresh player order overrides automatic egress.
          unlock(u,b);fold(s);return;
        }
        if(outside){
          unlock(u,b);halt(u);
          if(s.follow&&s.follow.type!=='idle'){
            u.order=s.follow;u.target=s.followTarget;
            if(Number.isFinite(u.order.x)&&Number.isFinite(u.order.y))setPathTo(u,u.order.x,u.order.y);
          }
          // Do not let completed hulls form a closed ring around the 16 exits.
          // Large convoys roll on to a nearby outer space. Haulers resume work.
          if(!s.follow&&u.kind!=='harvester'&&(b.serviceQueue?.length>2||
             rim.filter(([x,y])=>!free(u,point(b,x,y))).length>5)){
            const claimed=new Set((b.serviceQueue||[]).filter(e=>e.goal).map(e=>e.goal.tx+','+e.goal.ty));
            park(b,u,{},claimed,true);
          }
          if(s.open>0)fold(s);else b.bay=null;
          return;
        }
        s.goal=null;
      }
      if(state.t>=s.nextRoute&&(!s.goal||!free(u,s.goal)||!u.path||u.waitingForTile)){
        clearReservation(u);exitRoute(b,u,s);
      }
    }
    function step(b,dt){
      const s=b.bay;
      const u=s.uid==null?null:getEntityById(s.uid);
      if(!valid(u)||u._serviceDepot!==b.id){
        unlock(u,b);fold(s);
        s.progress=clamp(s.progress+dt/D.close);s.open=s.from*(1-s.progress);
        if(!s.open)b.bay=null;
        return;
      }
      if(s.phase==='exit'){exitStep(b,u,s,dt);return;}
      if(s.phase==='approach'){
        const close=distance(u,s.goal)<.02;
        if(u.team!==b.team||u.hp>=u.hpMax||
           (u.order!==s.order&&!(close&&u.order?.type==='idle'))){release(b);return;}
        if(!close){
          if(state.t>s.nextRoute&&(!u.path||u.waitingForTile)){
            // A blocked gate changes the approach, never the customer's turn.
            if(s.reverse&&!free(u,s.goal)){s.reverse=false;s.goal=point(b,0,0);}
            setPathTo(u,s.goal.x,s.goal.y);s.nextRoute=state.t+1;
          }
          return;
        }
        halt(u);u._serviceLock=true;u.order={type:'service',manual:true};s.order=u.order;
        change(s,'enter');
      }else if(u.order!==s.order||u.team!==b.team){
        s.follow=u.order;s.followTarget=u.target;
        halt(u);u.order=s.order;depart(b,u,s);return;
      }
      if(s.phase==='enter'){
        if(s.clearing)return;
        const m=g.OUTankMotion;
        u.bodyYaw=m.toward(m.readPose(u).bodyYaw,D.heading,6,dt);
        if(u.kind==='tank'||u.kind==='ifv')m.turret(u,D.heading,dt,worldVecToDir8);
        if(Math.abs(m.wrap(u.bodyYaw-D.heading))>.01)return;
        u.bodyYaw=D.heading;u.bodyDir=u.dir=worldVecToDir8(0,1);
        if(s.reverse){
          const next=point(b,0,u.y>b.y+1.5*TILE?1:0);
          if(!free(u,next)||!reserveTile(u,next.tx,next.ty)){
            return;
          }
          s.progress=clamp(s.progress+dt/D.enter);s.lift=smooth(s.progress);
          u.x=b.x;u.y=b.y+(1-s.lift)*TILE*D.portOffset;
          if(s.progress<1)return;
        }
        // The opening pose is only reachable at the exact middle of the 3x3.
        clearReservation(u);u.x=b.x;u.y=b.y;s.lift=1;change(s,'open');
      }else if(s.phase==='open'){
        s.progress=clamp(s.progress+dt/D.open);s.open=s.progress;
        if(s.open>=1)change(s,'work');
      }else if(s.phase==='work'||s.phase==='hold'){
        if(u.hp>=u.hpMax){depart(b,u,s);return;}
        const wallet=b.team===TEAM.PLAYER?state.player:state.enemy;
        // Carry fractional frames over each 30 HP billing boundary.
        let left=Math.min(dt*D.hpPerSecond,u.hpMax-u.hp);
        s.active=false;
        while(left>1e-7){
          if(s.paid<1e-7){
            if(wallet.money<D.price){change(s,'hold');return;}
            wallet.money-=D.price;s.paid=D.hpPerSecond;
          }
          const heal=Math.min(s.paid,left);
          u.hp+=heal;s.paid-=heal;left-=heal;s.scan+=heal/D.hpPerSecond;
          s.phase='work';s.active=true;
        }
        if(s.active)g.OUFieldAudio?.weld(b,u);
        if(u.hpMax-u.hp<1e-7)u.hp=u.hpMax;
        if(u.hp>=u.hpMax)depart(b,u,s);
      }
    }
    function tick(dt){
      for(const b of buildings){
        if(b.kind!=='repair')continue;
        if(!ready(b)){if(b.bay||b.serviceQueue?.length)dispose(b);continue;}
        clean(b);advance(b);
        if(b.bay){traffic(b);step(b,dt);if(!b.bay)advance(b);}
        else if(b.team===TEAM.ENEMY&&state.t>=(b._serviceThink||0)){
          b._serviceThink=state.t+1;
          const u=units.find(u=>u.team===b.team&&valid(u)&&u._serviceDepot==null&&u.hp<u.hpMax&&
            u.order?.type==='idle'&&Math.hypot(u.x-b.x,u.y-b.y)<TILE*2.7);
          if(u)request(b,u);
        }
      }
    }
    return {tick,request,orderSelected,sell,quote,queueInfo,release,dispose,port};
  };
  g.OUService=Object.freeze(D);
})(globalThis);
