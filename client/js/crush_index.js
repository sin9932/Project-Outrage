/* Simulation-owned broad phase. Exact crush rules are unchanged. */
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
    return {rebuild,update,crush};
  }};
})(window);
