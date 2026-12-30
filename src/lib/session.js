/** When a session is renewed, and when to warn that it ends. Plain functions, so
 *  they can be tested without a browser. Times are in milliseconds. */
export const RENEW_AFTER = 5 * 60e3
export const WARN_BEFORE = 15 * 60e3

/** Renew only for someone who did something since the last time. */
export const renewalDue = ({ now, renewed, active }) => active > renewed && now - renewed >= RENEW_AFTER
export const endsSoon = (now, endsAt) => Boolean(endsAt) && endsAt - now <= WARN_BEFORE

/** Only a refused token means the person is signed out. No answer, or a fault on
 *  the server, says nothing about who they are. */
export const signedOut = error => error.status === 401

/** The fields that differ from what the person was shown, ready to send. */
export const changedFields = (shown, form) => Object.fromEntries(Object.entries(form)
  .filter(([name, value]) => value !== shown[name]).map(([name, value]) => [name, value === '' ? null : value]))
