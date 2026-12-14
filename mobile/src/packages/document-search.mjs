// Local document lookup only; never changes catalog eligibility or saved data.
const tokens = value => String(value ?? '').normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
export function matchesDocumentSearch(values, query) {
  const terms = tokens(query);
  if (!terms.length) return !String(query ?? '').trim();
  const text = tokens(values.join(' ')).join(' ');
  const compactCodes = values.filter(value => /^(?:TXR|TREC)[-\s]?\d+(?:-\d+)*$/iu.test(String(value))).map(value => tokens(value).join(''));
  return terms.every(term => text.includes(term) || /^(?:txr|trec)\d+$/u.test(term) && compactCodes.some(code => code.includes(term)));
}
export function filterDocumentLibrary(documents, query) {
  return documents.filter(row => matchesDocumentSearch([row.code, row.name], query));
}
