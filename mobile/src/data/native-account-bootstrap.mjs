import {isValidAgentEmail} from '../auth/magic-link.mjs';

// Match the website's first-login shell, using database defaults and RLS.
// Never upsert/update a role or derive authority from user-editable metadata.
export async function bootstrapNativeAgentAccount(client,userId,{signal}={}) {
  const failure=()=>new Error('We couldn’t finish setting up your account. Refresh your workspace to check the saved account before trying again.');
  const check=()=>{if(signal?.aborted)throw failure();};
  const scoped=query=>typeof query?.abortSignal==='function'?query.abortSignal(signal):query;
  check();
  let verified;
  try{verified=await client.auth.getUser();}catch{throw failure();}
  check();
  const user=verified?.data?.user;
  if(verified?.error||user?.id!==userId||!isValidAgentEmail(user?.email)||!user?.email_confirmed_at)throw failure();
  try{
    await scoped(client.from('hof_profiles').insert({id:userId,email:user.email,updated_at:new Date().toISOString()}));
  }catch{/* A lost reply/conflict is resolved only by the same owned read. */}
  check();
  let read;
  try{read=await scoped(client.from('hof_profiles').select('id,email,role').eq('id',userId)).maybeSingle();}catch{throw failure();}
  check();
  if(read?.error||read?.data?.id!==userId)throw failure();
  return read.data;
}
