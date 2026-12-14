import {createAmendmentInterviewModel} from '../mobile/src/amendment/amendment-interview-model.mjs';
import fs from 'node:fs';
import {buildStandaloneCreate, projectStandaloneDraft} from '../mobile/src/api/standalone-form-drafts.mjs';
import {createConsumerInterviewModel} from '../mobile/src/consumer/consumer-interview-model.mjs';
const input = JSON.parse(fs.readFileSync(0, 'utf8'));
process.stdout.write(JSON.stringify(input.mode === 'collect' ? (input.input.formCode==='TREC-39-11'?createAmendmentInterviewModel:createConsumerInterviewModel)(input.input).collect()
  : input.mode === 'create' ? buildStandaloneCreate(input.input) : projectStandaloneDraft(input.row, input.context)));
