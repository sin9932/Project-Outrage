// Shared authored cadence; independent of unit world speed or camera zoom.
export const UNIT_SPRITE_TIMING=Object.freeze({frameSeconds:.04,moveFrames:6,cycleSeconds:.24});
globalThis.OUSpriteTiming=UNIT_SPRITE_TIMING;

// E, NE, N, NW, W, SW, S, SE. Standing crown-to-sole source landmarks.
// Sniper rifle barrels are excluded. These constants never depend on a frame's bounds.
export const SOLDIER_ART_SCALE=Object.freeze({
 targetHeight:47,
 infantry:Object.freeze([420,436,425,436,420,429,422,429]),
 sniper:Object.freeze([421,406,439,427,434,442,428,422]),
 engineer:47/46.98393104680927,
 legacy(kind,dir){return this.targetHeight/(this[kind][dir]*.11);}
});
globalThis.OUSoldierArtScale=SOLDIER_ART_SCALE;
