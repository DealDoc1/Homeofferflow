import {WEB_DISCLOSURE_GROUPS} from './web-disclosure-questions.generated.mjs';
import {createDisclosureInterviewModel} from './disclosure-interview-model.mjs';
import {projectDisclosureDraft} from '../api/disclosure-drafts.mjs';
const clone = value => JSON.parse(JSON.stringify(value));
export function createDisclosureEditModel({draft,userId}) {
  draft=projectDisclosureDraft(draft,{userId,draftId:draft?.id});
  if(!draft.editable)throw Error('This saved disclosure is read-only.');
  const intake=draft.intake, initialValues={propertyAddress:intake.propertyAddress,
    sellerOne:intake.sellerNames[0]||'',sellerTwo:intake.sellerNames[1]||'',
    buyerOne:intake.buyerNames[0]||'',buyerTwo:intake.buyerNames[1]||''};
  const probe=createDisclosureInterviewModel({userId,waterAvailable:Boolean(intake.waterSourceId)});
  if(intake.waterSourceId)probe.set('includeWaterRights',true);
  const fields=[...probe.getSteps()[0].fields,...Object.values(WEB_DISCLOSURE_GROUPS).flatMap(groups=>groups.flatMap(group=>group.fields))];probe.dispose();
  for(const field of fields){
    if(!field.kind)continue;
    const value=(field.kind==='seller'?intake.responseData:intake.waterRightsData)[field.responseKey];
    if(typeof value==='string'&&(!field.options||field.options.some(option=>option.value===value)))initialValues[field.name]=value;
    else if(Number.isInteger(value)&&field.type==='input')initialValues[field.name]=String(value);
  }
  if(intake.waterSourceId)initialValues.includeWaterRights=true;
  const model=createDisclosureInterviewModel({userId,waterAvailable:Boolean(intake.waterSourceId),initialValues});
  const touched=new Set(), lookup=new Map(fields.map(field=>[field.name,field]));
  const visible=step=>({...step,fields:step.fields.filter(field=>field.name!=='includeWaterRights').map(field=>{
    if(!field.kind)return field;
    const value=(field.kind==='seller'?intake.responseData:intake.waterRightsData)[field.responseKey];
    const retained=value!==undefined&&!Object.hasOwn(initialValues,field.name)&&!touched.has(field.name);
    return retained?{...field,help:`Previously saved answer: ${Array.isArray(value)?value.join('; '):String(value)}. It is kept unless you change this field.`}:field;
  })});
  return Object.freeze({...model,
    introduction:model.introduction+' Editing keeps other saved information. After saving changes, the seller must review the disclosure again before signing.',
    getSteps:()=>model.getSteps().map(visible),getFields:()=>model.getSteps().map(visible).flatMap(step=>step.fields),
    set(name,value){if(name==='includeWaterRights')throw Error('An edit keeps the saved disclosure documents.');model.set(name,value);touched.add(name);},
    collect(){
      const answers=model.collect(),values=model.getValues();
      answers.responseData=clone(intake.responseData);answers.waterRightsData=clone(intake.waterRightsData);
      for(const name of touched){const field=lookup.get(name);if(!field?.kind)continue;
        const target=field.kind==='seller'?answers.responseData:answers.waterRightsData;
        if(values[name]==='')delete target[field.responseKey];else target[field.responseKey]=values[name];
      }
      return answers;
    },
  });
}
