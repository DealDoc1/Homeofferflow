// One native store connection across price inspection and purchase sessions.
// Noncancellable I/O retains its lease; uncertain teardown requires a restart.
const lanes=new WeakMap();
export function claimStoreConnection(sdk,failure){
 const previous=lanes.get(sdk);
 if(previous)throw failure(previous.state);
 const lease={state:'busy'};lanes.set(sdk,lease);
 return {
  release(){if(lanes.get(sdk)===lease)lanes.delete(sdk);},
  poison(){if(lanes.get(sdk)===lease)lease.state='restart';}
 };
}
