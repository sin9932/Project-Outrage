import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../js/prerender_page_cache.js',import.meta.url),'utf8');
const {trimSpritePages:trim}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const image=bytes=>({width:bytes/4,height:1,closed:false,close(){assert(!this.closed);this.closed=true;}});
// Pinned pages alone exceed the old global limit; newly loaded infantry must survive.
const pinned=image(300),arriving=image(32),pages=new Map([['pinned',pinned],['infantry',arriving]]),pins=new Set(['pinned']);
let stats=trim(pages,pins,332,'infantry',256);
assert.equal(stats.budget,556);assert.equal(stats.streamBytes,32);assert(!arriving.closed);assert(pages.has('infantry'));
// LRU streaming entries are evicted without closing pinned or just-loaded bitmaps.
const old=image(224),latest=image(64);pages.set('old',old);pages.set('latest',latest);
stats=trim(pages,pins,620,'latest',256);assert.equal(stats.bytes,364);assert.equal(stats.evicted,2);
assert(arriving.closed&&old.closed);assert(!pinned.closed&&!latest.closed);assert.equal(stats.pinnedBytes,300);
// A single oversized page still gets one usable residence instead of a reload loop.
const large=image(512);pages.set('large',large);stats=trim(pages,pins,876,'large',256);
assert.equal(stats.bytes,812);assert.equal(stats.budget,812);assert(!large.closed);assert(latest.closed);
// Releasing pins returns to the normal bounded streaming working set.
pins.clear();stats=trim(pages,pins,812,'large',256);assert.equal(stats.bytes,512);assert(pinned.closed);
console.log('PASS: pinned overflow, arriving-page residency, LRU eviction, oversized pages, released pins');
