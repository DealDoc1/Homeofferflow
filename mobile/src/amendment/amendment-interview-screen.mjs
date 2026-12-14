import {createConsumerInterviewScreen} from '../consumer/consumer-interview-screen.mjs';
// Pure interview screen. The owning runtime must supply approved source, owned
// persistence, durable recovery and reviewed-PDF access before adding app entry.
export function createAmendmentInterviewScreen(ui){
 if(!ui.DateInput)throw TypeError('Native amendment calendar controls are required.');
 return createConsumerInterviewScreen({...ui,prepareLabel:'Save amendment draft',omitEmptyReview:true,
  invalidCodes:['amendment_answers_invalid','standalone_answers_invalid','standalone_source_changed'],
  savedMessage:'Amendment draft saved. Review the complete PDF before requesting signatures.'});
}
