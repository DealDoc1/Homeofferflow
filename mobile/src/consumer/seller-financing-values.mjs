// Native input checks/formatting mirror lib/seller_financing.py. The server
// validator remains authoritative; these helpers never choose financial terms.
export function sellerMoneyValid(value) {
  if(typeof value!=='string'||!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(value.trim()))return false;
  const amount=Number(value.trim().replaceAll(',',''));
  return amount>0&&amount<=999999999.99;
}
export function sellerMoneyCanonical(value) {
  if(!sellerMoneyValid(value))throw TypeError('Enter the agreed dollar amount.');
  const [integer,fraction='']=value.trim().replaceAll(',','').split('.');
  const digits=integer.replace(/^0+(?=\d)/,'');
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g,',')+(Number(fraction)?'.'+fraction.padEnd(2,'0'):'');
}
export const sellerRateValid=value=>typeof value==='string'&&/^\d{1,3}(?:\.\d{1,4})?$/.test(value.trim())&&Number(value)<=100;
export const sellerMonthsValid=(value,allowZero=false)=>typeof value==='string'&&/^\d{1,3}$/.test(value.trim())&&(allowZero||Number(value)>0);
