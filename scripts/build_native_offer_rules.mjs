// Copy the existing website's complete collection/validation dependency graph.
// Generated output is ordinary JavaScript: no browser, HTML renderer or eval.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(resolve(root, 'mobile/package.json'));
const { parse } = require('@babel/parser'), traverse = require('@babel/traverse').default;
export const ENTRY_POINTS = ['collectData', 'validateCurrentStep', 'getCurrentSteps', 'getCurrentStepNames', 'updateAppraisalAddendumVisibility', 'restoreConditionalSections', 'applyAudienceWorkflow', 'updateSurveyExistingDetails', 'syncFinancingFieldsFromPrice', 'updatePaymentCalculator', 'applyOfferDataToFields', 'cleanOfferDraftData', '_googleAddressParts', 'suggestedUploadedDisclosureType', 'applyProfileDefaultsToWizard', 'syncAgentQuickFields'];
const ADAPTER_HOOKS = new Set(['showFieldRecommendation']);
export function extractWebOfferRules(html) {
  const main = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes('const STEP_CONFIG'));
  if (!main) throw new Error('Website interview script missing.');
  const ast = parse(main), functions = new Map(); let config;
  traverse(ast, {
    FunctionDeclaration(path) { if (path.parent.type==='Program') functions.set(path.node.id.name, main.slice(path.node.start,path.node.end)); },
    VariableDeclarator(path) { if(path.node.id.name==='STEP_CONFIG') config=main.slice(path.node.init.start,path.node.init.end); }
  });
  const constant=node=>{
    if(node.type==='NumericLiteral'||node.type==='StringLiteral')return node.value;
    if(node.type==='ArrayExpression')return node.elements.map(constant);
    if(node.type==='BinaryExpression'&&node.operator==='*')return constant(node.left)*constant(node.right);
    if(node.type==='CallExpression'&&node.callee.type==='MemberExpression'&&node.callee.object.name==='Math'&&node.callee.property.name==='floor'&&node.arguments.length===1)return Math.floor(constant(node.arguments[0]));
    throw new Error('Attachment contract must remain explicit source constants.');
  };
  let attachmentTypes;const attachmentLimits={};
  traverse(ast,{VariableDeclarator(path){if(path.node.id.name==='uploadedDisclosureTypes')attachmentTypes=constant(path.node.init);}});
  traverse(parse(functions.get('appendUploadedDisclosureDocs')),{VariableDeclarator(path){if(['maxFiles','maxFileBytes','maxTotalBytes'].includes(path.node.id.name))attachmentLimits[path.node.id.name]=constant(path.node.init);}});
  if(!attachmentTypes?.length||Object.keys(attachmentLimits).length!==3)throw new Error('Website attachment contract missing.');
  const selected = new Map(), pending = [...ENTRY_POINTS];
  while(pending.length) {
    const name=pending.pop(); if(selected.has(name))continue;
    const code=functions.get(name);if(!code)throw new Error(`Required website rule missing: ${name}`);
    selected.set(name,code);
    traverse(parse(code),{ReferencedIdentifier(path) { if(!path.scope.hasBinding(path.node.name)&&functions.has(path.node.name)&&!ADAPTER_HOOKS.has(path.node.name)) pending.push(path.node.name); }});
  }
  const allowedGlobals=new Set(['Object','String','Number','Array','Math','undefined','Boolean','Set','state','document','window','STEP_CONFIG','hofAuth',...ADAPTER_HOOKS]);
  for(const [name,code] of selected)traverse(parse(code),{
    ReferencedIdentifier(path) {
      const id=path.node.name;
      if(!path.scope.getBinding(id)&&!selected.has(id)&&!allowedGlobals.has(id))throw new Error(`Unsupported shared rule dependency: ${name}/${id}`);
    },
    MemberExpression(path) {
      const object=path.node.object,property=path.node.property;
      if(object.type==='Identifier'&&object.name==='window'&&(path.node.computed||property.name!=='setTimeout'))throw new Error('Native rules cannot call browser side effects.');
      if(object.type==='Identifier'&&object.name==='document'&&(path.node.computed||!['getElementById','querySelector','querySelectorAll'].includes(property.name)))throw new Error('Native control adapter requires an explicit update.');
    }
  });
  if(!config)throw new Error('Website interview step configuration missing.');
  let reusableTermKeys;
  traverse(parse(functions.get('reuseOfferTerms')),{VariableDeclarator(path){if(path.node.id.name==='reusableTermKeys'&&path.node.init.type==='ArrayExpression')reusableTermKeys=path.node.init.elements.map(node=>{if(node.type!=='StringLiteral')throw new Error('Terms reuse requires explicit keys.');return node.value;});}});
  if(!reusableTermKeys?.length)throw new Error('Website terms reuse allowlist missing.');
  const outputIds=[];
  traverse(parse(functions.get('updatePaymentCalculator')), {CallExpression(path){if(path.node.callee.type==='Identifier'&&path.node.callee.name==='set'&&path.node.arguments[0]?.type==='StringLiteral')outputIds.push(path.node.arguments[0].value);}});
  const ordered=[...selected].sort(([a],[b])=>a.localeCompare(b));
  const ruleSource=ordered.map(([,code])=>code).join('\n\n');
  const hash=createHash('sha256').update(config+'\n'+ruleSource).digest('hex');
  return { config, ruleSource, names:ordered.map(([name])=>name), outputIds, reusableTermKeys, attachmentTypes, attachmentLimits, hash };
}
export function generatedRules(html) {
  const rules=extractWebOfferRules(html);
  return `// Generated by scripts/build_native_offer_rules.mjs; edit the shared website rules, then regenerate.\n// Production identity is verified separately in release evidence, never inferred by this generator.\nexport const WEB_OFFER_RULES_SHA256 = ${JSON.stringify(rules.hash)};\nexport const WEB_OFFER_RULE_NAMES = Object.freeze(${JSON.stringify(rules.names)});\nexport const WEB_OFFER_OUTPUT_IDS = Object.freeze(${JSON.stringify(rules.outputIds)});\nexport const WEB_REUSABLE_TERM_KEYS = Object.freeze(${JSON.stringify(rules.reusableTermKeys)});\nexport const WEB_ATTACHMENT_TYPES = Object.freeze(${JSON.stringify(rules.attachmentTypes)});\nexport const WEB_ATTACHMENT_LIMITS = Object.freeze(${JSON.stringify(rules.attachmentLimits)});\nexport function createWebOfferRules({ state, document, window, showFieldRecommendation, hofAuth = {} }) {\nconst STEP_CONFIG = ${rules.config};\n${rules.ruleSource}\nreturn { ${ENTRY_POINTS.join(', ')} };\n}\n`;
}
export function generatedControls(htmlPath) {
  const metadata=JSON.parse(execFileSync('python3',[resolve(root,'scripts/native_offer_controls.py'),htmlPath],{encoding:'utf8'}));
  return '// Generated from the website interview HTML; no HTML is rendered in the app.\nexport const WEB_OFFER_CONTROLS = Object.freeze('+JSON.stringify(metadata.controls,null,2)+');\nexport const WEB_OFFER_ELEMENTS = Object.freeze('+JSON.stringify(metadata.elements,null,2)+');\n';
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const html=readFileSync(resolve(root,'index.html'),'utf8');
  const rules=generatedRules(html),controls=generatedControls(resolve(root,'index.html'));
  writeFileSync(resolve(root,'mobile/src/interview/web-offer-rules.generated.mjs'),rules);
  writeFileSync(resolve(root,'mobile/src/interview/web-offer-controls.generated.mjs'),controls);
  console.log({functions:extractWebOfferRules(html).names.length,ruleBytes:rules.length,controlMetadataBytes:controls.length});
}
