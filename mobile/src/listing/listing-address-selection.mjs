import {clientAddressSelection,validatedGoogleAddressParts} from '../representation/native-client-address.mjs';
export function listingAddressSelection(name,selection){
 if(name==='client_address'||name==='broker_notice_address'){
  const client=clientAddressSelection(selection);
  return name==='client_address'?{client_address:client.street,client_city_state_zip:client.cityStateZip}:{broker_notice_address:client.street,broker_notice_city_state_zip:client.cityStateZip};
 }
 if(name!=='property_address')throw Error('Choose an available listing address.');
 const parts=validatedGoogleAddressParts(selection);
 if(!selection.formattedAddress.trim()||selection.formattedAddress.length>400||parts.city.length>180||parts.county.length>120)throw Error('Review the complete property address.');
 // A new selected property must not inherit the previous property's city/county.
 return {property_address:selection.formattedAddress,city:parts.city,county:parts.county};
}
