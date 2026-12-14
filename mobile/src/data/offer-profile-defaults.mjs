// These existing public profile columns supply editable interview defaults, not
// permissions. Account/transaction authorization remains with the shared APIs.
export const OFFER_PROFILE_COLUMNS='agent_name,agent_email,agent_phone,brokerage_name,license_number,brokerage_license,preferred_title_company,preferred_escrow_agent,preferred_escrow_address,default_option_fee,default_option_days,default_earnest_amount,default_title_payer,default_survey_choice,default_survey_if_rejected_paid_by';
const fields=OFFER_PROFILE_COLUMNS.split(',');
export function captureOfferProfileDefaults({workspace,userId,accountEmail='',available=false}){
 const sameOwner=!!userId&&workspace?.account?.userId===userId;
 const profile=sameOwner&&available?workspace.profile||{}:{};
 const accountProfile=Object.fromEntries(fields.filter(key=>typeof profile[key]==='string'&&profile[key].length<=2000||typeof profile[key]==='number'&&Number.isFinite(profile[key])).map(key=>[key,profile[key]]));
 const role=sameOwner&&workspace.account.role?workspace.account.role:'agent';
 return {role:['agent','investor','homebuyer'].includes(role)?role:'',accountProfile,session:{user:{email:typeof accountEmail==='string'&&accountEmail.length<=254?accountEmail:''}}};
}
