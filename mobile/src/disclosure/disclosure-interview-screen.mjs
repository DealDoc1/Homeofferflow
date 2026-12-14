import {createConsumerInterviewScreen} from '../consumer/consumer-interview-screen.mjs';
// A native interview only. The owning disclosure workspace must supply a fixed
// account/source context, durable request recovery, and owned saved readback.
export function createDisclosureInterviewScreen(ui) {
  return createConsumerInterviewScreen({...ui, prepareLabel: 'Save disclosure draft', omitEmptyReview: true, allowBlankChoice: true, compactChoices: true,
    invalidCodes: ['disclosure_answers_invalid', 'disclosure_source_changed'],
    savedMessage: result => result.saveConfirmed === false
      ? 'Latest saved disclosure loaded. The attempted changes were not confirmed. Open and review the saved answers before editing again.'
      : result.draft?.status === 'signed'
      ? 'This disclosure is already signed. No new signature request was sent.'
      : result.draft?.editable === false ? 'This saved disclosure is read-only. No review invitation or signature request was sent.'
        : 'Disclosure draft saved. The seller must review their own answers before signing. No review invitation or signature request was sent.'});
}
