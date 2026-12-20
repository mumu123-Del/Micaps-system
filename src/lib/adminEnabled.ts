// Set by the validated HTTPS launcher, never by request headers.
export function adminEnabled() {
  if (process.env.MICAPS_WEB_MODE !== '1' || !process.env.MICAPS_WEB_ORIGIN?.startsWith('https://')) return false;
  return process.env.MICAPS_WEB_PUBLIC === '1'
    ? process.env.MICAPS_ADMIN_LISTENER === 'production' && process.env.MICAPS_WEB_DMZ === '1' && process.env.MICAPS_WEB_ADMIN === '1'
    : process.env.MICAPS_ADMIN_LISTENER === 'local';
}
