// One verification at a time for an Auth client/owner, across receipt and recovery.
const pending=new WeakMap();
export function claimGoogleVerification(client,userId,onBusy){
 let owners=pending.get(client);if(!owners){owners=new Set();pending.set(client,owners);}
 if(owners.has(userId))throw onBusy();
 owners.add(userId);let released=false;
 return ()=>{if(!released){released=true;owners.delete(userId);}};
}
