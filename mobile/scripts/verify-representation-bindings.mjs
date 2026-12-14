// Compile the not-yet-routed concrete module graph locally, without native build/signing/upload.
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,dirname,join} from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(import.meta.url);
const cli=require.resolve('expo/bin/cli'),output=mkdtempSync(join(tmpdir(),'hof-representation-bindings-'));
for(const platform of ['ios','android']){
 const result=spawnSync(process.execPath,[cli,'export:embed','--entry-file',join(root,'src/representation/native-representation-bindings.mjs'),'--platform',platform,'--dev','false','--bytecode','--max-workers','2','--bundle-output',join(output,platform+'.hbc'),'--assets-dest',join(output,platform)],{cwd:root,env:{...process.env,CI:'1',EXPO_NO_TELEMETRY:'1',EXPO_OFFLINE:'1'},stdio:'inherit',shell:false});
 if(result.error||result.status!==0){console.error(`Local ${platform} representation compilation failed; no cloud build or upload started.`);process.exit(result.status||1);}
 if(readFileSync(join(output,platform+'.hbc')).subarray(0,8).toString('hex')!=='c61fbc03c103191f')throw Error('Representation output is not verified Hermes bytecode.');
}
console.log(`Representation module graph compiled for both native platforms: ${output}`);
console.log('Compilation only; app routing, native binary, signing and physical-device QA are separate.');
