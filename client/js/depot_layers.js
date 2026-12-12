/* Frame-local presentation. The original building sprite retains ownership of
 * construction, team colour, power and damage. The tools alone get an atlas
 * cell, shared by idle depots. No extra building or simulation entity exists. */
import {weldingFx} from './depot_arms.js';
const D=globalThis.OUService;
export const TOOLS='depotTools';

export class DepotLayers {
  constructor(){
    this.jobs=new Map();
    this.byVehicle=new Map();
    this.reset();
  }
  reset(){
    this.jobs.clear();
    this.byVehicle.clear();
  }
  plan(visible,time,project){
    for(const b of visible){
      if(!D.ready(b,time)||b._industrialDeath!=null||b._collapseAt!=null)continue;
      const job={depot:b,id:TOOLS+'-'+b.id,kind:TOOLS,team:b.team,x:b.x,y:b.y,
        origin:project(b.x,b.y),customer:null,painted:false};
      this.jobs.set(b.id,job);
      // A passing vehicle must remain visible over the floor, regardless of
      // which half of the diamond it crosses. Keep its ordinary unit slot.
      for(const u of visible){
        if(!D.vehicle(u)||!D.inside(b,u))continue;
        this.byVehicle.set(u.id,job);
        if(u._serviceLock&&D.visible(b)&&b.bay.uid===u.id)job.customer=u;
      }
    }
    if(!this.jobs.size)return visible;
    const out=visible.filter(u=>this.byVehicle.get(u.id)?.customer!==u);
    for(const job of this.jobs.values())out.push(job);
    return out;
  }
  shadows(entities){
    if(!this.jobs.size)return entities;
    // Reuse the fog-filtered entity list. No new visibility rule.
    const out=entities.slice();
    // The floor and the vehicle can straddle an exploration boundary.
    // Never let the earlier draw of one reveal its hidden neighbour.
    for(const job of this.jobs.values()){
      job.showFloor=entities.includes(job.depot);
      job.showTools=job.showFloor&&(!job.customer||entities.includes(job.customer));
      if(job.showTools)out.push(job);
    }
    return out;
  }
  lift(u){
    const job=this.byVehicle.get(u.id);
    return job?.customer===u?D.height(job.depot.bay)*D.scale*Math.sqrt(3/8):0;
  }
  draw(ctx,u,zoom,slots,drawSlot){
    if(!this.jobs.size)return false;
    const job=this.jobs.get(u.id)||this.byVehicle.get(u.id);
    if(!job||job.showFloor===false)return false;
    // The normal depth sort may visit the vehicle before its floor. Paint
    // the pair at the first visit so selection, badges and HP stay on top.
    if(!job.painted){
      const floor=slots.get(job.depot.id),tools=slots.get(job.id);
      if(floor)drawSlot(ctx,floor,job.origin);
      if(floor&&tools&&job.showTools!==false){
        drawSlot(ctx,tools,job.origin);
        if(job.customer?.alive)weldingFx(ctx,job.depot,job.origin,zoom);
      }
      job.painted=true;
    }
    return u===job.depot||u===job.customer;
  }
}
