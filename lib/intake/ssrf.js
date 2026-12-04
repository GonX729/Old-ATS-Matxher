// Only public HTTP(S) destinations may be fetched. Every hop (including redirects)
// is resolved and checked, and the socket connects to the address that was checked.
import ipaddr from 'ipaddr.js';
import dns from 'node:dns/promises';

export class BlockedUrlError extends Error {
  constructor(msg) { super(msg); this.name = 'BlockedUrlError'; }
}

export function isPublicIp(ip) {
  let addr;
  try { addr = ipaddr.parse(ip); } catch { return false; }
  if (addr.kind() === 'ipv6' && addr.isIPv4MappedAddress()) addr = addr.toIPv4Address();
  return addr.range() === 'unicast';
}

export function validateUrlShape(raw) {
  let u;
  try { u = new URL(String(raw).trim()); } catch { throw new BlockedUrlError('That is not a valid web address.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new BlockedUrlError('Only http and https links can be analyzed.');
  if (u.username || u.password) throw new BlockedUrlError('Links containing credentials are not allowed.');
  if (u.port && !['80', '443'].includes(u.port)) throw new BlockedUrlError('Only standard web ports are allowed.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (ipaddr.isValid(host) && !isPublicIp(host)) throw new BlockedUrlError('That address points to a private or local network.');
  if (/^(localhost|.*\.localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i.test(host) || !host.includes('.')) throw new BlockedUrlError('That address points to a private or local network.');
  return u;
}

export async function resolvePublic(hostname, resolver = (h) => dns.lookup(h, { all: true, verbatim: true })) {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (ipaddr.isValid(host)) {
    if (!isPublicIp(host)) throw new BlockedUrlError('That address points to a private or local network.');
    return [{ address: host, family: host.includes(':') ? 6 : 4 }];
  }
  let addrs;
  try { addrs = await resolver(host); } catch { throw new BlockedUrlError('We could not find that website.'); }
  if (!addrs.length || addrs.some((a) => !isPublicIp(a.address))) throw new BlockedUrlError('That address points to a private or local network.');
  return addrs;
}
