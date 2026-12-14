// Exercised by the Python handler tests using fictional JSON over stdin.
import {readFileSync} from 'node:fs';
import {buildListingCreate,projectListingAgreement} from '../src/api/listing-drafts.mjs';
const input=JSON.parse(readFileSync(0,'utf8'));
const value=input.mode==='create'?buildListingCreate(input.input):projectListingAgreement(input.row,input.context);
process.stdout.write(JSON.stringify(value));
