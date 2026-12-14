import {WEB_AMENDMENT,bindWebAmendmentConditions} from './web-amendment-questions.generated.mjs';

// A small control adapter for the canonical synchronous web conditions. No DOM,
// browser, auth, storage, legal-term normalization, save, PDF or provider access.
export function amendmentQuestionSnapshot(values={}) {
  const names=new Set(WEB_AMENDMENT.fields.map(field=>field.name));
  if(!values||typeof values!=='object'||Array.isArray(values)||Object.keys(values).some(name=>!names.has(name)))throw TypeError('Use the named amendment controls.');
  const controls=Object.fromEntries(WEB_AMENDMENT.fields.map(field=>{
    const value=Object.hasOwn(values,field.name)?values[field.name]:field.type==='checkbox'?false:'';
    if(field.type==='checkbox'?typeof value!=='boolean':typeof value!=='string')throw TypeError('Use checkbox choices and text for amendment controls.');
    return [field.name,{...field,value:field.type==='checkbox'?field.choiceValue||'on':value,checked:field.type==='checkbox'?value:false,
      disabled:false,required:field.required,addEventListener(){}}];
  }));
  const panels=WEB_AMENDMENT.panels.map(panel=>({...panel,dataset:{changePanel:panel.id},hidden:true,style:{},
    querySelectorAll(selector){
      if(selector!=='[data-required-when-visible]')throw Error('Review the changed amendment condition adapter.');
      return Object.values(controls).filter(field=>field.panel===panel.id&&field.requiredWhenVisible);
    }}));
  const total={textContent:''};
  const form={elements:controls,addEventListener(){},querySelectorAll(selector){
    if(selector!=='[data-change-panel]')throw Error('Review the changed amendment condition adapter.');return panels;
  },querySelector(selector){
    if(selector==='#trec3911PriceTotal')return total;
    const match=/^(?:\[name="amendmentChange"\])?\[value="([a-z_]+)"\]$/.exec(selector);
    if(!match)throw Error('Review the changed amendment condition adapter.');
    const control=controls['amendmentChange:'+match[1]];if(!control)throw Error('Review the changed amendment choices.');return control;
  }};
  bindWebAmendmentConditions(form);
  return {formCode:WEB_AMENDMENT.formCode,title:WEB_AMENDMENT.title,introduction:WEB_AMENDMENT.introduction,
    sourceSha256:WEB_AMENDMENT.sourceSha256,priceTotalText:total.textContent,
    values:Object.fromEntries(Object.values(controls).map(field=>[field.name,field.type==='checkbox'?field.checked:field.value])),
    panels:panels.map(panel=>({id:panel.id,title:panel.title,hidden:panel.hidden||panel.style.display==='none'})),
    fields:Object.values(controls).map(control=>{
      const {checked,addEventListener,...field}=control;
      return {...field,value:field.type==='checkbox'?checked:field.value,hidden:field.panel?panels.find(panel=>panel.id===field.panel).hidden:false,
        ...(field.options?{options:field.options.map(option=>({...option}))}:{})};
    })};
}
