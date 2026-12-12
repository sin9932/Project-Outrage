// Matches start with one MCV per team. Fixtures that remove every unit must give
// both teams a construction yard first, or the match ends and simulation stops.
exports.keepTeamsViable=async p=>{
 await p.waitForFunction(()=>OUTankTest.buildings.some(b=>b.alive&&b.team===OUTankTest.TEAM.ENEMY&&b.kind==='hq'),null,{timeout:15000});
 await p.evaluate(()=>{const g=OUTankTest,m=g.units.find(u=>u.alive&&u.team===g.TEAM.PLAYER&&u.kind==='mcv');
  if(m&&!g.buildings.some(b=>b.alive&&b.team===g.TEAM.PLAYER&&b.kind==='hq'))g.addBuilding(g.TEAM.PLAYER,'hq',Math.floor(m.x/g.TILE)-2,Math.floor(m.y/g.TILE)-2);});
};
