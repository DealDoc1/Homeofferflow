export function describeSigningRefreshResult(result, checkedAt = new Date()) {
  const status = String(typeof result === 'string' ? result : result?.status || '').trim();
  const checkedDate = checkedAt instanceof Date ? checkedAt : new Date(checkedAt);
  const checkedTime = Number.isFinite(checkedDate.getTime())
    ? checkedDate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : '';
  const checkedLabel = checkedTime ? `Status check completed at ${checkedTime}.` : '';
  if (!status) return checkedLabel ? `Signing ${checkedLabel.replace(/^Status/, 'status')}` : 'Signing status checked.';
  const progress = result && typeof result === 'object' ? result.signerProgress : null;
  if (progress && Number.isSafeInteger(progress.completed) && Number.isSafeInteger(progress.total)
    && progress.total > 0 && progress.completed >= 0 && progress.completed <= progress.total) {
    const signerLabel = progress.total === 1 ? 'signer' : 'signers';
    return `Current status: ${status}. ${progress.completed} of ${progress.total} ${signerLabel} complete.${checkedLabel ? ` ${checkedLabel}` : ''}`;
  }
  return `Current status: ${status}.${checkedLabel ? ` ${checkedLabel}` : ''}`;
}
