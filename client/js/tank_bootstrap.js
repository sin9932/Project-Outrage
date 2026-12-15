// Deferred after tank_config and tank_motion; game startup awaits this promise.
window.OUTank3DReady = import('./tank3d.js?v=run1-ff1-sp3-common1-hud1-yard29-rocket1').then(m => m.ready).catch(error => {
  console.error('[tank3d] bootstrap failed', error);
  return false;
});
