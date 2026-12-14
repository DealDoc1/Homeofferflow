import {createRepresentationDeliveryScreen} from '../representation/representation-delivery-screen.mjs';
export function createListingDeliveryScreen(options){
 return createRepresentationDeliveryScreen({...options,loadingLabel:'Checking listing packet',
  clientEmailLabel:(agreement,name,index)=>`${agreement.formCode==='TXR-1101'?'Seller':'Landlord'} ${index+1} email — ${name}`,
  renderDocuments:(packet,{h,Text,styles})=>[
   ...packet.included.map(row=>h(Text,{key:row.code,style:styles.text},`${row.informationOnly?'Saved IABS — information only, no signature fields':row.label} (pages ${row.startPage}–${row.endPage})`)),
   ...(packet.pending.length?[h(Text,{key:'pending-title',accessibilityRole:'header',style:styles.title},'Still to prepare separately'),...packet.pending.map(row=>h(Text,{key:'pending-'+row.code,style:styles.text},row.label+(row.reason?' — '+row.reason:'')))]:[]),
   ...(packet.otherDocuments?[h(Text,{key:'other-title',accessibilityRole:'header',style:styles.title},'Other documents to prepare separately'),h(Text,{key:'other',style:styles.text},packet.otherDocuments)]:[]),
   ...(packet.remainingActions.length?[h(Text,{key:'actions-title',accessibilityRole:'header',style:styles.title},'Remaining delivery steps'),...packet.remainingActions.map((text,index)=>h(Text,{key:'action-'+index,style:styles.text},text))]:[])
  ]});
}
