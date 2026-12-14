import {createDisclosureInterviewScreen} from './disclosure-interview-screen.mjs';
import {disclosureStatus} from './saved-disclosure-content.mjs';
export function createDisclosureWorkspaceScreen(ui) {
  const {React, SafeAreaView, ScrollView, View, Text, TextInput, Pressable, ActivityIndicator, BackHandler, colors} = ui;
  const InterviewScreen = ui.InterviewScreen || createDisclosureInterviewScreen(ui);
  const h = React.createElement, {useRef, useState, useEffect} = React;
  const styles = {screen:{flex:1,backgroundColor:colors.paper},content:{padding:20,gap:12},title:{color:colors.ink,fontSize:24,fontWeight:'700'},
    text:{color:colors.ink,fontSize:16,lineHeight:23},muted:{color:colors.muted,fontSize:14,lineHeight:21},error:{color:colors.red,fontSize:16,lineHeight:23},
    card:{backgroundColor:colors.card,padding:14,borderRadius:10,gap:8},input:{color:colors.ink,backgroundColor:colors.card,padding:13,fontSize:16,borderRadius:8,minHeight:48},
    button:{backgroundColor:colors.accent,padding:14,borderRadius:8,minHeight:48},label:{color:colors.accentText,fontSize:16,fontWeight:'700'}};
  return function DisclosureWorkspaceScreen({model,onClose,backLabel='Back to your workspace'}) {
    const ref=useRef(null);if(ref.current?.model!==model)ref.current={model,active:true};
    const token=ref.current,current=()=>ref.current===token&&token.active&&model.isCurrent();
    const [snapshot,setSnapshot]=useState(()=>({model,state:model.getSnapshot()}));
    const state=snapshot.model===model?snapshot.state:model.getSnapshot();
    useEffect(()=>{token.active=true;const off=model.subscribe(value=>{if(current())setSnapshot({model,state:value});});void model.load();
      return()=>{token.active=false;off();Promise.resolve().then(()=>{if(!token.active)model.dispose();});};},[model]);
    const back=()=>{if(!current()||model.getSnapshot().busy)return;if(state.route==='history')onClose?.();else return model.backToHistory();};
    useEffect(()=>{if(state.route==='interview')return;const listener=BackHandler?.addEventListener('hardwareBackPress',()=>{back();return true;});return()=>listener?.remove();},[model,state.route]);
    useEffect(()=>{if(state.route==='saved'&&!state.busy&&token.visibleDraft===`${state.saved.id}:${state.saved.version}`&&current())void model.confirmVisible({draftId:state.saved.id,version:state.saved.version});},[model,state.route,state.saved?.id,state.saved?.version,state.busy]);
    if(state.route!=='saved')token.visibleDraft=null;
    if(!current())return null;
    if(state.route==='interview')return h(InterviewScreen,{model:state.interview,userId:model.userId,sourceId:state.source.id,sourceRevision:state.source.revision,
      addressLookup:state.addressLookup,isCurrent:current,onSave:answers=>model.save(answers),onRecover:()=>model.recoverInterview(),
      savedActionLabel:state.editMode?'Open latest saved disclosure':'Open saved disclosure',onSaved:async result=>{if(!await model.openSaved(result))throw Error('Saved disclosure unavailable.');},onClose:()=>{void model.backToHistory();}});
    const button=(label,action,disabled=false,visibleLabel=label)=>h(Pressable,{accessibilityRole:'button',accessibilityLabel:label,disabled:state.busy||disabled,
      accessibilityState:{disabled:state.busy||disabled,busy:state.busy},style:{...styles.button,opacity:state.busy||disabled?0.5:1},
      onPress:()=>{if(current()&&!model.getSnapshot().busy&&!disabled)return action();}},h(Text,{style:styles.label},visibleLabel));
    const draftPdfActions=state.canOpenDraftPdf?h(View,{style:{gap:8}},
          h(Text,{style:styles.muted},'Unsigned draft copy. Seller review and signatures are separate.'),
          button('Open unsigned disclosure draft PDF',()=>model.openDraftPdf('preview')),
          button('Print unsigned disclosure draft PDF',()=>model.openDraftPdf('print')),
          button('Share unsigned disclosure draft PDF',()=>model.openDraftPdf('share')),
          state.pdfMessage?h(Text,{style:styles.muted,accessibilityLiveRegion:'polite'},state.pdfMessage):null):null;
    const completedPdfActions=state.canOpenCompletedPdf?h(View,{style:{gap:8}},
      h(Text,{style:styles.muted},'Signed copy from the completed signature request.'),
      button('Open completed disclosure PDF',()=>model.openCompletedPdf('preview')),
      button('Print completed disclosure PDF',()=>model.openCompletedPdf('print')),
      button('Share completed disclosure PDF',()=>model.openCompletedPdf('share')),
      state.pdfMessage?h(Text,{style:styles.muted,accessibilityLiveRegion:'polite'},state.pdfMessage):null):null;
    const reviewLabels={complete:'Review complete',verified:'Identity verified; review confirmation needed',viewed:'Opened; review confirmation needed',awaiting_review:'Awaiting seller review',expired:'Review link expired',needs_new_review:'New review required',not_requested:'Review not requested for these answers'};
    const signingLabels={'Awaiting Buyer Signature':'Awaiting signature',Viewed:'Viewed by a signer','Partially Signed':'Some signatures complete','Buyer Signatures Complete':'All signatures complete',Declined:'Declined',Expired:'Expired',Cancelled:'Cancelled',Bounced:'Email delivery bounced',Error:'Signing service reported an issue','Draft - not sent':'Draft — not sent'};
    const saved=state.route==='saved';
    return h(SafeAreaView,{style:styles.screen},h(ScrollView,{style:{flex:1},contentContainerStyle:styles.content,keyboardShouldPersistTaps:'handled'},
      h(Text,{style:styles.title,accessibilityRole:'header'},saved?'Saved disclosure':'Seller disclosures'),
      saved?h(View,{key:`${state.saved.id}:${state.saved.version}`,onLayout:()=>{if(current()){token.visibleDraft=`${state.saved.id}:${state.saved.version}`;void model.confirmVisible({draftId:state.saved.id,version:state.saved.version});}},style:{gap:12}},
        h(Text,{style:styles.text},disclosureStatus(state.saved.status)+(state.saved.editable?'':' · Read-only')),
        h(Text,{style:styles.muted},state.saved.status==='signed'?'Saved answers for this signed disclosure. Open the completed PDF for its signatures.':'These are saved answers. Seller review, document review and signatures are separate.'),
        state.canRefreshSigning||state.signingRefreshUnconfirmed||state.signingStatus?h(View,{style:styles.card},
          h(Text,{style:styles.text},'Signature request'),h(Text,{style:styles.muted},state.saved.status==='draft'?'Delivery is not yet confirmed. Check the saved request before taking another action. This does not send another invitation.':'Check the existing request. This does not send another invitation.'),
          state.canRefreshSigning?button('Refresh disclosure signing status',()=>model.refreshSigningStatus()):null,
          state.signingStatus?h(Text,{style:styles.text,accessibilityLiveRegion:'polite'},signingLabels[state.signingStatus]):null,
          state.signingRefreshUnconfirmed?h(Text,{style:styles.muted},'Reopen the latest saved disclosure before checking again.'):null):null,
        state.canPrepareSigning||state.canResumeSigning||state.signingPlan?h(View,{style:styles.card},
          h(Text,{style:styles.text},'Disclosure signing'),
          state.canResumeSigning?button('Review existing signing request',()=>model.reviewExistingSigning()):null,
          state.canPrepareSigning?button('Prepare disclosure for signature',()=>model.startSigning()):null,
          state.signingPlan?.phase==='contacts'?h(View,{style:{gap:10}},
            h(Text,{style:styles.muted},'Enter one email for every named seller and buyer. Invitations are simultaneous.'),
            ...[...state.saved.intake.sellerNames.map(name=>({name,role:'Seller'})),...state.saved.intake.buyerNames.map(name=>({name,role:'Buyer'}))].map((row,index)=>h(View,{key:index,style:{gap:4}},
              h(Text,{style:styles.text},`${row.role} · ${row.name}`),h(TextInput,{accessibilityLabel:`Signing email for ${row.role} ${row.name}`,value:state.signingPlan.emails[index],
                onChangeText:value=>model.setSigningEmail(index,value),editable:!state.busy,keyboardType:'email-address',autoCapitalize:'none',autoCorrect:false,placeholder:'Signing email',placeholderTextColor:colors.muted,style:styles.input}))),
            button('Review disclosure signing packet',()=>model.prepareSigning()),button('Cancel disclosure signing',()=>model.cancelSigning())):null,
          state.signingPlan?.phase==='review'?h(View,{style:{gap:10}},
            h(Text,{style:styles.text},`${state.signingPlan.review.packet.included.join(' + ')} · ${state.signingPlan.review.packet.pageCount} pages`),
            ...state.signingPlan.review.recipients.map(row=>h(Text,{key:row.id,style:styles.text,selectable:true},`${row.role} · ${row.name} · ${row.email}`)),
            h(Text,{style:styles.muted},state.signingPlan.recovery?'The saved request is confirmed unsent. Review its original documents and recipients before continuing. Contacts cannot be changed here; no replacement request will be created.':'Open the signing PDF and confirm every recipient. All recipients receive invitations at the same time.'),
            button('Open disclosure signing PDF',()=>model.openSigningPdf('preview')),button('Print disclosure signing PDF',()=>model.openSigningPdf('print')),
            h(Pressable,{accessibilityRole:'checkbox',accessibilityLabel:'I reviewed the disclosure signing PDF and recipients',accessibilityState:{checked:state.signingPlan.confirmed,disabled:state.busy||!state.signingPlan.viewed},
              disabled:state.busy||!state.signingPlan.viewed,onPress:()=>model.confirmSigning(!state.signingPlan.confirmed),style:{paddingVertical:10}},
              h(Text,{style:styles.text},`${state.signingPlan.confirmed?'☑':'☐'} I reviewed the signing PDF and all recipients.`)),
            button(state.signingPlan.recovery?'Continue existing signing request':'Send disclosure to all signers',()=>model.sendSigning(),!state.signingPlan.viewed||!state.signingPlan.confirmed),button('Cancel disclosure signing',()=>model.cancelSigning())):null,
          state.signingPlan?.phase==='sent'?h(Text,{style:styles.text,accessibilityLiveRegion:'polite'},`Signature requests confirmed for ${state.signingPlan.recipientCount} recipients.${state.signingPlan.testMode?' Test mode — not a live signing request.':''}`):null,
          state.signingPlan?.phase==='unconfirmed'?h(Text,{style:styles.muted},'Reopen the latest disclosure and check its saved signing status. Nothing will be sent again automatically.'):null):null,
        draftPdfActions,completedPdfActions,
        h(View,{style:styles.card},h(Text,{style:styles.text},'Seller review'),
          h(Text,{style:styles.muted},'Check who reviewed these saved answers. Signatures are separate.'),
          button('Check seller review progress',()=>model.checkSellerReview()),
          state.canRequestReview?button('Request seller review',()=>model.prepareSellerReview()):null,
          state.reviewInvitation?.phase==='editing'?h(View,{style:{gap:10}},
            h(Text,{style:styles.text},'Who should review these saved answers?'),
            h(Text,{style:styles.muted},'Enter a different email for each seller. This requests review; it does not request signatures.'),
            ...state.saved.intake.sellerNames.map((name,index)=>h(View,{key:index,style:{gap:4}},
              h(Text,{style:styles.text},name),h(TextInput,{accessibilityLabel:`Review email for ${name}`,value:state.reviewInvitation.emails[index],
                onChangeText:value=>model.setReviewEmail(index,value),editable:!state.busy,keyboardType:'email-address',autoCapitalize:'none',autoCorrect:false,
                placeholder:'Seller email',placeholderTextColor:colors.muted,style:styles.input}))),
            button('Review seller recipients',()=>model.reviewRecipients()),button('Cancel review request',()=>model.cancelSellerReview())):null,
          state.reviewInvitation?.phase==='confirm'?h(View,{style:{gap:10}},
            h(Text,{style:styles.text},'Confirm review recipients'),h(Text,{style:styles.muted},state.saved.intake.propertyAddress),
            ...state.reviewInvitation.recipients.map(row=>h(Text,{key:row.index,style:styles.text,selectable:true},`${row.name} · ${row.email}`)),
            h(Text,{style:styles.muted},'Send each seller a private review link and verification code for these saved answers. Sellers confirm their own review. No signature request is sent.'),
            button('Send seller review requests',()=>model.sendSellerReview()),button('Cancel review request',()=>model.cancelSellerReview())):null,
          state.reviewInvitation?.phase==='accepted'?h(Text,{style:styles.text,accessibilityLiveRegion:'polite'},`Review requests accepted for email delivery to ${state.reviewInvitation.recipientCount} seller${state.reviewInvitation.recipientCount===1?'':'s'}. Check progress for their response.`):null,
          ['blocked','unconfirmed'].includes(state.reviewInvitation?.phase)?h(Text,{style:styles.muted,accessibilityLiveRegion:'polite'},
            'A review request already exists or was attempted for these saved answers. Check seller review progress before any follow-up. Nothing will be sent again automatically.'):null,

          state.reviewProgress?h(View,{style:{gap:8}},
            ...state.reviewProgress.sellers.map(row=>h(Text,{key:row.index,style:styles.text},`${row.name}: ${reviewLabels[row.state]}`)),
            state.reviewProgress.allSellersReviewed?h(Text,{style:styles.muted},'All sellers reviewed these saved answers. Signing eligibility is checked separately.'):null):null),
        h(Text,{style:styles.muted},`TREC-55-1 · ${state.saved.sourceRevision}${state.saved.waterSourceRevision?' · TREC-61-0 '+state.saved.waterSourceRevision:''}`),
        ...model.savedSections().map((section,index)=>h(View,{key:index,style:styles.card},h(Text,{style:styles.title},section.title),
          ...section.rows.map(([label,value],i)=>h(View,{key:i,style:{gap:4}},h(Text,{style:styles.muted},label),h(Text,{style:styles.text,selectable:true},value))))))
        :h(View,{style:{gap:12}},h(Text,{style:styles.text},'Prepare a seller’s disclosure or reopen saved answers.'),
          h(TextInput,{accessibilityLabel:'Search loaded disclosures',value:state.query,onChangeText:value=>model.setQuery(value),editable:!state.busy,
            style:styles.input,placeholder:'Address or seller name',placeholderTextColor:colors.muted,autoCorrect:false}),
          h(Text,{style:styles.muted},'Newest created first. Search covers loaded disclosures; load older records to search more.'),
          state.recoveryError?h(Text,{style:styles.error,accessibilityLiveRegion:'polite'},state.recoveryError):null,
          state.recoveredId?h(View,{style:{gap:8}},h(Text,{style:styles.muted},'Your last disclosure is saved. Open it before starting another.'),button('Open last saved disclosure',()=>model.open(state.recoveredId))):null,
          ...state.visibleItems.map(row=>h(View,{key:row.id,style:styles.card},h(Text,{style:styles.text,selectable:true},row.propertyAddress),
            h(Text,{style:styles.text},row.sellerNames.join(' · ')),h(Text,{style:styles.muted},disclosureStatus(row.status)),
            h(Text,{style:styles.muted},`Created ${row.createdAt.slice(0,10)}`),button(`Open disclosure at ${row.propertyAddress}`,()=>model.open(row.id),false,'Open disclosure'))),
          state.phase==='ready'&&!state.visibleItems.length?h(Text,{style:styles.text},state.items.length?'No loaded disclosures match.':'No saved disclosures yet.'):null,
          state.nextCursor?button('Load older disclosures',()=>model.loadMore()):null)),
      h(View,{style:{padding:16,gap:8,borderTopWidth:1,borderColor:colors.line}},
        state.busy?h(ActivityIndicator,{color:colors.accent,accessibilityLabel:'Checking disclosures'}):null,
        state.error?h(Text,{style:styles.error,accessibilityLiveRegion:'polite'},state.error):null,
        saved? h(View,{style:{gap:8}},state.saved.editable?button('Edit disclosure answers',()=>model.edit()):null,
          state.saved.editable?h(Text,{style:styles.muted},'After changes are saved, the seller must review the disclosure again before signing.'):null,
          state.acknowledgementError?h(Text,{style:styles.error,accessibilityLiveRegion:'polite'},state.acknowledgementError):null,
          state.acknowledgementError||state.signingRefreshUnconfirmed||state.signingPlan?.phase==='unconfirmed'?button('Reopen latest disclosure',()=>model.reloadSaved()):null,
          !state.acknowledged&&!state.acknowledgementError?button('Check saved version',()=>model.confirmVisible({draftId:state.saved.id,version:state.saved.version})):null)
          :h(View,{style:{gap:8}},button('New disclosure',()=>model.start(),Boolean(state.recoveryError||state.recoveredId)),button('Refresh disclosures',()=>model.load())),
        button(saved?'Back to disclosures':backLabel,back)));
  };
}
