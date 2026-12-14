import {requestAgentMagicLink,requestAgentRegistrationLink,isValidAgentEmail} from './magic-link.mjs';
import {addSignInResendCooldown,getSignInResendCooldownSeconds} from './sign-in-cooldown.mjs';

// One memory-only request lane/cooldown across registration and sign-in.
export function createNativeAuthEntry({client,redirectTo,now=Date.now,timeoutMs}={}) {
  let pending=false,cooldowns=[];
  const cooldownSeconds=email=>getSignInResendCooldownSeconds(email,cooldowns,now());
  async function request(kind,email,confirmed) {
    if(!isValidAgentEmail(email))return {ok:false,cooldown:false,message:'Enter a valid email address.'};
    if(kind==='register'&&confirmed!==true)return {ok:false,cooldown:false,message:'Confirm account creation and the Terms of Use before continuing.'};
    if(pending)return {ok:false,cooldown:false,message:'A sign-in link request is still being checked. Wait a moment before trying again.'};
    const seconds=cooldownSeconds(email);
    if(seconds)return {ok:false,cooldown:true,message:`Wait ${seconds} seconds before requesting another link for this email.`};
    pending=true;
    try{
      const result=await (kind==='register'?requestAgentRegistrationLink(client,email,redirectTo,{confirmed,timeoutMs}):requestAgentMagicLink(client,email,redirectTo,{timeoutMs}));
      if(result.cooldown===true)cooldowns=addSignInResendCooldown(cooldowns,email,now());
      return result;
    }finally{pending=false;}
  }
  return Object.freeze({cooldownSeconds,signIn:email=>request('signin',email),register:({email,confirmed}={})=>request('register',email,confirmed)});
}
