import {readFileSync} from 'node:fs';
import {projectListingSigningReview} from '../src/api/listing-drafts.mjs';
const input=JSON.parse(readFileSync(0,'utf8'));
process.stdout.write(JSON.stringify(projectListingSigningReview(input.review,input.agreement,input.userId)));
