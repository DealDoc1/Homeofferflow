import { WEB_OFFER_CONTROLS, WEB_OFFER_ELEMENTS } from './web-offer-controls.generated.mjs';
import { WEB_OFFER_OUTPUT_IDS } from './web-offer-rules.generated.mjs';

// In-memory controls for the unchanged shared rules. No browser/document API,
// network, HTML parsing, executable strings or platform UI is used here.
// HTML date inputs expose an empty value for incomplete/impossible dates.
// Native text entry retains the raw edit while the shared rules read that same
// normalized value, so typing is stable and invalid dates cannot pass review.
function calendarDate(value) {
  const parts=/^([0-9]{4,})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/.exec(value);
  if(!parts)return '';
  const year=Number(parts[1]),month=Number(parts[2]),day=Number(parts[3]);
  if(!Number.isSafeInteger(year)||year<1)return '';
  const days=[31,year%4===0&&(year%100!==0||year%400===0)?29:28,31,30,31,30,31,31,30,31,30,31];
  return day<=days[month-1]?value:'';
}

export function createOfferControlStore(answers = {}) {
  const controls=[], elements=new Map(), groups=new Map(); let focused=null;
  const makeNode=(definition={})=>{
    const attrs={...definition};
    const node={id:definition.id||'',name:definition.name||'',type:definition.type||definition.tag||'',tagName:(definition.tag||'div').toUpperCase(),
      defaultValue:String(definition.value??''),style:{display:definition.display||''},dataset:{},hidden:!!definition.hidden,textContent:definition.text||'',
      setAttribute:(key,value)=>{attrs[key]=String(value);},removeAttribute:key=>{delete attrs[key];},getAttribute:key=>attrs[key]??null,
      closest:()=>node,matches:()=>['INPUT','SELECT','TEXTAREA'].includes(node.tagName),scrollIntoView:()=>{},focus:()=>{focused=node.id||node.name;},
      classList:{toggle:()=>{},add:()=>{},remove:()=>{}},
      checkValidity:()=>node.type!=='email'||!node.value||/^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)*$/.test(node.value)
    };
    let value=String(definition.value??'');
    Object.defineProperty(node,'value',{get:()=>node.type==='date'?calendarDate(value):value,set:next=>{value=String(next??'');if(node.type==='email')value=value.replace(/[\r\n]/g,'').trim();}});
    Object.defineProperty(node,'displayValue',{get:()=>value});
    let checked=!!definition.checked;
    Object.defineProperty(node,'checked',{get:()=>checked,set:value=>{
      checked=!!value;
      if(checked&&node.type==='radio')for(const sibling of groups.get(node.name)||[])if(sibling!==node)sibling.checked=false;
    }});
    return node;
  };
  const metadata=new Map(WEB_OFFER_ELEMENTS.map(element=>[element.id,element]));
  for(const definition of WEB_OFFER_ELEMENTS)elements.set(definition.id,makeNode(definition));
  for(const definition of WEB_OFFER_CONTROLS) {
    const node=makeNode({...metadata.get(definition.id),...definition});node.definition=definition;
    if(definition.tag==='select')node.value=(definition.options.find(x=>x.selected)||definition.options[0])?.value||'';
    controls.push(node);if(node.id)elements.set(node.id,node);
    if(node.name){if(!groups.has(node.name))groups.set(node.name,[]);groups.get(node.name).push(node);}
    for(const id of definition.ancestors)if(!elements.has(id))elements.set(id,makeNode({id}));
  }
  for(const id of ['validationStatus','appraisalAddendumRequired'])if(!elements.has(id))elements.set(id,makeNode({id}));
  const allNodes=()=>[...new Set([...elements.values(),...controls])];
  const inside=(node,within)=>!within||node.definition?.stepId===within||(node.definition?.ancestors||metadata.get(node.id)?.ancestors||[]).includes(within);
  const select=(selector,within)=>{
    if(selector==='[data-validation-invalid="true"]')return allNodes().filter(n=>n.dataset.validationInvalid==='true'&&inside(n,within));
    if(selector==='input, select, textarea, button')return controls.filter(n=>inside(n,within));
    if(selector==='#wizardOverlay input, #wizardOverlay textarea, #wizardOverlay select')return controls;
    if(selector==='#wizardOverlay .smart-recommendation')return controls.filter(node=>node.recommendation).map(node=>({remove:()=>{node.recommendation='';}}));
    if(selector==='#wizardOverlay .radio-card')return controls.filter(node=>node.type==='radio');
    if(selector==='#wizardOverlay .pricing-card, #wizardOverlay .upsell-mini')return [];

    const name=selector.match(/\[name="([^\"]+)"\]/)?.[1],value=selector.match(/\[value="([^\"]*)"\]/)?.[1];
    if(!name)throw new Error('Unsupported shared interview selector. Update the control adapter before shipping.');
    return (groups.get(name)||[]).filter(n=>(value===undefined||n.value===value)&&(!selector.includes(':checked')||n.checked));
  };
  for(const node of elements.values()){
    node.querySelector=selector=>select(selector,node.id).at(0)||null;
    node.querySelectorAll=selector=>select(selector,node.id);
  }
  const setAnswer=(key,value)=>{
    const group=groups.get(key);
    if(group?.some(n=>n.type==='radio')){
      if(typeof value!=='string'||value&&!group.some(n=>n.value===value))throw new Error('Choose a supported interview answer.');
      for(const node of group){node.checked=node.value===value;node._userEdited=true;}return;
    }
    if(group?.length&&group.every(n=>n.type==='checkbox')){
      if(!Array.isArray(value)||value.some(v=>typeof v!=='string'||!group.some(n=>n.value===v)))throw new Error('Choose supported interview options.');
      for(const node of group){node.checked=value.includes(node.value);node._userEdited=true;}return;
    }
    const node=elements.get(key);
    if(!node?.definition)throw new Error('Unknown interview field.');
    node._userEdited=true;
    if(node.type==='checkbox'){if(typeof value!=='boolean')throw new Error('Choose whether to include this item.');node.checked=value;return;}
    if(typeof value!=='string')throw new Error('Enter a valid interview answer.');
    node.value=node.type==='email' ? value.replace(/[\r\n]/g,'').trim() : value;
  };
  for(const [key,value] of Object.entries(answers))setAnswer(key,value);
  const visible=ancestors=>!ancestors.some(id=>!/^step(?:\d+|Success)$/.test(id)&&(elements.get(id)?.hidden||elements.get(id)?.style.display==='none'));
  return {
    document:{getElementById:id=>elements.get(id)||null,querySelector:selector=>select(selector).at(0)||null,querySelectorAll:selector=>select(selector)},
    setAnswer,
    clearValidation:()=>{focused=null;for(const node of allNodes()){delete node.dataset.validationInvalid;node.removeAttribute('aria-invalid');}},
    validation:()=>({message:elements.get('validationStatus').textContent,firstField:focused,invalidFields:[...new Set(allNodes().filter(n=>n.dataset.validationInvalid==='true').map(n=>n.id||n.name).filter(Boolean))]}),
    recommend:(node,text)=>{if(node)node.recommendation=String(text||'');},
    outputs:stepId=>WEB_OFFER_ELEMENTS.filter(element=>element.stepId===stepId&&visible(element.ancestors)&&['assumptionTotals',...WEB_OFFER_OUTPUT_IDS].includes(element.id)).map(element=>({id:element.id,text:elements.get(element.id)?.textContent?((element.caption?element.caption+' ':'')+elements.get(element.id).textContent):''})).filter(element=>element.text),
    guidance:stepId=>WEB_OFFER_ELEMENTS.filter(element=>element.stepId===stepId&&element.kind&&visible(element.ancestors)&&!element.ancestors.some(id=>['notice','helper'].includes(metadata.get(id)?.kind))).map(element=>({id:element.id,order:element.order,kind:element.kind,title:element.title,text:elements.get(element.id)?.textContent||''})).filter(element=>element.text),
    getAnswers:()=>{const values={};for(const node of controls){if(node.type==='radio')values[node.name]=groups.get(node.name).find(n=>n.checked)?.value||'';else if(node.name&&node.type==='checkbox')values[node.name]=groups.get(node.name).filter(n=>n.checked).map(n=>n.value);else if(node.id)values[node.id]=node.type==='checkbox'?node.checked:node.displayValue;}return values;},
    snapshot:()=>controls.map(n=>({...n.definition,label:elements.get(n.definition.labelId)?.textContent||n.definition.label,recommendation:n.recommendation||'',visible:visible(n.definition.ancestors),ancestors:[...n.definition.ancestors],...(n.definition.options?{options:n.definition.options.map(option=>({...option}))}:{}),value:n.displayValue,checked:n.checked})),
  };
}
