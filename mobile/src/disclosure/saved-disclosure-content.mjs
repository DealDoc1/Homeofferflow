import {WEB_DISCLOSURE_GROUPS} from './web-disclosure-questions.generated.mjs';
import {projectDisclosureDraft} from '../api/disclosure-drafts.mjs';
export const disclosureStatus = status => ({draft: 'Draft', ready_for_review: 'Ready for seller review', sent: 'Sent for signatures', signed: 'Signed', void: 'Voided'}[status] || 'Status unavailable');
const humanize = key => key.replace(/_/g, ' ').replace(/^./, value => value.toUpperCase());
export function savedDisclosureSections(raw, userId) {
  const draft = projectDisclosureDraft(raw, {userId, draftId: raw?.id});
  const sections = [{title: 'Property and parties', rows: [
    ['Property address', draft.intake.propertyAddress], ['Sellers', draft.intake.sellerNames.join('\n')],
    ...(draft.intake.buyerNames.length ? [['Buyers', draft.intake.buyerNames.join('\n')]] : [])]}];
  for (const [kind, values] of [['seller', draft.intake.responseData], ['water', draft.intake.waterRightsData]]) {
    const remaining = new Set(Object.keys(values));
    for (const group of WEB_DISCLOSURE_GROUPS[kind]) {
      const rows = [];
      for (const field of group.fields) {
        if (!remaining.has(field.responseKey)) continue; remaining.delete(field.responseKey);
        const value = values[field.responseKey]; if (value === '' || Array.isArray(value) && !value.length) continue;
        const display = Array.isArray(value) ? value.join('\n') : typeof value === 'boolean' ? value ? 'Yes' : 'No'
          : field.options?.find(option => option.value === value)?.label || String(value);
        rows.push([field.label, display]);
      }
      if (rows.length) sections.push({title: group.title, rows});
    }
    const rows = [...remaining].filter(key => values[key] !== '' && (!Array.isArray(values[key]) || values[key].length))
      .map(key => [humanize(key), Array.isArray(values[key]) ? values[key].join('\n') : typeof values[key] === 'boolean' ? values[key] ? 'Yes' : 'No' : String(values[key])]);
    if (rows.length) sections.push({title: kind === 'seller' ? 'Previously saved seller information' : 'Previously saved water-rights information', rows});
  }
  return sections;
}
