/* Simulation-owned infantry grid and CPU vehicle response to incoming damage. */
(function(global){
  global.OUCrushIndex={create({units,UNIT,TEAM,TILE,state,tileOfX,tileOfY,dist2}){
    const cells=new Map(),membership=new Map(),pool=[];
    let maxRadius=0;
    const key=(x,y)=>x+','+y;
    function insert(u){
      const k=key(tileOfX(u.x),tileOfY(u.y));
      let cell=cells.get(k);
      if(!cell){cell=pool.pop()||[];cells.set(k,cell);}
      cell.push(u);membership.set(u,k);
      maxRadius=Math.max(maxRadius,u.r||0);
    }
    function rebuild(){
      for(const cell of cells.values()){cell.length=0;pool.push(cell);}
      cells.clear();membership.clear();maxRadius=0;
      for(const u of units)if(UNIT[u.kind]?.cls==='inf')insert(u);
    }
    function update(u){
      if(!u||UNIT[u.kind]?.cls!=='inf')return;
      const old=membership.get(u),next=key(tileOfX(u.x),tileOfY(u.y));
      maxRadius=Math.max(maxRadius,u.r||0);
      if(old===next)return;
      if(old!==undefined){const cell=cells.get(old),i=cell.indexOf(u);if(i>=0){cell[i]=cell.at(-1);cell.pop();}}
      insert(u);
    }
    function crush(mover){
      if(mover.kind!=='tank'&&mover.kind!=='harvester')return;
      const enemyTeam=mover.team===TEAM.PLAYER?TEAM.ENEMY:TEAM.PLAYER;
      const mtx=tileOfX(mover.x),mty=tileOfY(mover.y);
      const radius=(mover.r+maxRadius)*Math.sqrt(1.45);
      const x0=Math.min(mtx,tileOfX(mover.x-radius)),x1=Math.max(mtx,tileOfX(mover.x+radius));
      const y0=Math.min(mty,tileOfY(mover.y-radius)),y1=Math.max(mty,tileOfY(mover.y+radius));
      for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
        const cell=cells.get(key(x,y));if(!cell)continue;
        for(const u of cell){
          if(!u.alive||u.team!==enemyTeam||u.inTransport||u.hidden)continue;
          const sameTile=tileOfX(u.x)===mtx&&tileOfY(u.y)===mty;
          if(sameTile||dist2(mover.x,mover.y,u.x,u.y)<=(mover.r+u.r)*(mover.r+u.r)*1.45){
            global.OUFieldAudio?.at('crush',u);
            u.alive=false;state.selection.delete(u.id);
          }
        }
      }
    }
    // Only actual attackers enter the list. No map scan or per-frame AI poll.
    const threats=new WeakMap();
    function eligible(v,a){
      return a?.alive && a.team===TEAM.PLAYER && UNIT[a.kind]?.cls==='inf' &&
        !a.hidden && !a.inTransport && !a.cloaked && a.attackable!==false &&
        dist2(v.x,v.y,a.x,a.y)<=(TILE*5)**2;
    }
    function noteVehicleHit(v,a){
      if(v.team!==TEAM.ENEMY || v.harvesterDock || v._serviceDepot!=null ||
          !eligible(v,a) || (v._blockedAttacker===a.id && state.t<v._pursuitRetry))return;
      let hits=threats.get(v);
      if(!hits){hits=new Map();threats.set(v,hits);}
      hits.set(a,state.t);
    }
    function nextAttacker(v){
      const hits=threats.get(v);
      if(!hits)return null;
      const current=v.order?.pursuing;
      let best=null,score=Infinity;
      for(const [a,hit] of hits){
        if(!eligible(v,a) || state.t-hit>3.5){hits.delete(a);continue;}
        // Finish one approach before turning toward the next shooter.
        if(a.id===current)return a;
        const d=dist2(v.x,v.y,a.x,a.y);
        if(d<score){score=d;best=a;}
      }
      if(!best)threats.delete(v);
      return best;
    }
    function forget(v){threats.delete(v);}
    return {rebuild,update,crush,noteVehicleHit,nextAttacker,forget};
  }};
})(window);
