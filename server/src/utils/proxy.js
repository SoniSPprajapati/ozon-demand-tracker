import { ProxyAgent } from 'undici';
import { env } from '../config/env.js';

let proxyIndex = 0;

/**
 * Returns all configured proxy URLs (deduplicated).
 */
export function getConfiguredProxies() {
  const list = [];
  if (env.proxyUrl) list.push(env.proxyUrl);
  for (const p of env.proxyList) {
    if (!list.includes(p)) list.push(p);
  }
  return list;
}

/**
 * Masks credentials in a proxy URL for safe logging/UI status display.
 */
export function maskProxyUrl(url) {
  if (!url) return '';
  return url.replace(/\/\/([^:@]+):([^@]+)@/, '//***:***@');
}

/**
 * Round-robin proxy dispatcher for undici/fetch.
 * Returns undefined when no proxy is configured.
 */
export function getNextProxyDispatcher() {
  const proxies = getConfiguredProxies();
  if (proxies.length === 0) return { dispatcher: undefined, proxyUrl: null };
  const selected = proxies[proxyIndex % proxies.length];
  proxyIndex += 1;
  return {
    dispatcher: new ProxyAgent(selected),
    proxyUrl: maskProxyUrl(selected),
  };
}
