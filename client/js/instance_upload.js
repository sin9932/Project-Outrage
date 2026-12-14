// Send only the instances in use. Capacity follows the largest page, so a single
// sentry would otherwise upload the storage of a whole tank column every frame.
export function uploadInstances(count,...attributes){
 for(const a of attributes)if(a){a.clearUpdateRanges();a.addUpdateRange(0,count*a.itemSize);a.needsUpdate=true;}
}
