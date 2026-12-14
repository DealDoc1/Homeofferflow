// Bind an explicit UI action to one account-scoped SDK session. Native cleanup
// can outlive a deadline; its SDK lane remains held by the session until settled.
export async function runApplePendingRecoveryAction({createSession,isCurrent,onProgress=()=>{}}){
 if(![createSession,isCurrent,onProgress].every(value=>typeof value==='function'))throw TypeError('Owned recovery callbacks are required.');
 const check=()=>{if(!isCurrent())throw Object.assign(Error('Your account changed.'),{code:'account_changed'});};
 let session,stop;
 try{
  check();session=await createSession({isCurrent});check();
  if(!['recover','subscribe','getSnapshot','dispose'].every(key=>typeof session?.[key]==='function'))throw Error('Recovery is unavailable.');
  stop=session.subscribe(value=>{if(isCurrent())onProgress(value);});
  await session.recover();check();return session.getSnapshot();
 }finally{
  stop?.();
  if(session?.dispose){
   // Do not wait forever for uncancellable native I/O. Its eventual restart
   // warning may update only the still-current UI action, never another account.
   try{Promise.resolve(session.dispose()).then(()=>{if(isCurrent()&&session.getSnapshot?.().restartRequired===true)onProgress(session.getSnapshot());}).catch(()=>{});}catch{/* No new operation after uncertain teardown. */}
  }
 }
}
