import {createRepresentationDeliveryScreen} from '../representation/representation-delivery-screen.mjs';
export function createAmendmentDeliveryScreen(ui){
 return createRepresentationDeliveryScreen({...ui,loadingLabel:'Checking saved amendment signing',editActionLabel:'Edit amendment terms',hasProfessionalRecipient:false,allowUnsignedShare:true,
  clientEmailLabel:(agreement,name,index,recipient)=>`${recipient.label} signing email — ${name}`,
  renderDocuments:(packet,{h,View,Text,styles})=>[h(View,{key:'amendment'},h(Text,{style:styles.text},'Amendment to Contract (TREC-39-11)'),h(Text,{style:styles.text},'Only the listed Buyers and Sellers sign. The broker’s final acceptance area remains blank.'))]});
}
