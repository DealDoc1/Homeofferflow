import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=new URL('../',import.meta.url),require=createRequire(new URL('../mobile/package.json',import.meta.url));
const {parse}=require('@babel/parser'),traverse=require('@babel/traverse').default;
export function nativeDisclosureRules(source){
 const selected=new Map();traverse(parse(source),{VariableDeclarator({node}){if(node.id.name==='normalize')selected.set('normalize','const normalize = '+source.slice(node.init.start,node.init.end)+';');},FunctionDeclaration({node}){if(['matches','eligible','validatePreview'].includes(node.id?.name))selected.set(node.id.name,'export '+source.slice(node.start,node.end));}});
 if(selected.size!==4)throw Error('Canonical disclosure rules missing.');
 return '// Generated from assets/saved-disclosure-attachment.js; do not edit.\n'+['normalize','matches','eligible','validatePreview'].map(key=>selected.get(key)).join('\n')+'\n';
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
const output=new URL('mobile/src/interview/web-disclosure-rules.generated.mjs',root),value=nativeDisclosureRules(readFileSync(new URL('assets/saved-disclosure-attachment.js',root),'utf8'));
if(process.argv.includes('--check')){if(readFileSync(output,'utf8')!==value)throw Error('Native disclosure rules differ from the website.');}else writeFileSync(output,value);
}
