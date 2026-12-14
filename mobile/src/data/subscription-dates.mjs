import {parseCalendarDate} from './calendar-date.mjs';

// Billing timestamps are instants; calendar-only dates keep their local day.
// Invalid/rolled-over/provider diagnostics must never become customer copy.
export function formatSubscriptionDate(value) {
  if (typeof value !== 'string' || value.length > 40) return '';
  const day = parseCalendarDate(value.slice(0, 10));
  if (!day) return '';
  let date = day;
  if (value.length !== 10) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return '';
    if (Number(value.slice(11,13)) > 23 || Number(value.slice(14,16)) > 59 || Number(value.slice(17,19)) > 59) return '';
    date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
  }
  return date.toLocaleDateString(undefined, {month:'long', day:'numeric', year:'numeric'});
}

export function subscriptionDateNotices(subscription) {
  if (!subscription || !['active', 'trialing'].includes(subscription.status)) return [];
  const trial = formatSubscriptionDate(subscription.trial_ends_at);
  const period = formatSubscriptionDate(subscription.current_period_end);
  const cancellation = formatSubscriptionDate(subscription.cancel_at) || period;
  const notices = [];
  if (subscription.cancel_at_period_end === true) {
    notices.push(cancellation ? `Cancellation scheduled for ${cancellation}.` : 'Cancellation is scheduled.');
    // Never promise active access, a future charge, or an exact refund from display data.
    return notices;
  }
  if (subscription.status === 'trialing' && trial) notices.push(`Free trial ends ${trial}.`);
  if (subscription.status === 'active' && period) notices.push(`Current billing period ends ${period}.`);
  return notices;
}

export function createSubscriptionDateDetails({React,Text,style}) {
  return function SubscriptionDateDetails({subscription}) {
    return subscriptionDateNotices(subscription).map(text => React.createElement(Text,
      {key:text,style},text));
  };
}
