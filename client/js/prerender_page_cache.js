// Pinned startup pages and the streaming working set have separate budgets.
// Otherwise adding pinned art can evict every arriving animation page immediately.
export function trimSpritePages(pages,pins,bytes,loadedKey,streamLimit=256*1024*1024){
 let pinnedBytes=0,evicted=0;
 const size=image=>image.width*image.height*4;
 for(const [key,image] of pages)if(pins.has(key))pinnedBytes+=size(image);
 const loaded=pages.get(loadedKey),reserve=Math.max(streamLimit,loaded&&!pins.has(loadedKey)?size(loaded):0);
 const budget=pinnedBytes+reserve;
 for(const [key,image] of pages){
  if(bytes<=budget)break;
  if(pins.has(key)||key===loadedKey)continue;
  pages.delete(key);bytes-=size(image);image.close();evicted++;
 }
 return {bytes,pinnedBytes,streamBytes:bytes-pinnedBytes,budget,evicted};
}
