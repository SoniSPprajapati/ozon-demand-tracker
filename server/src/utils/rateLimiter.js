import { env } from '../config/env.js';
import { USER_AGENTS } from '../config/constants.js';

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function randomDelayMs(min = env.scraperMinDelayMs, max = env.scraperMaxDelayMs) {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  return Math.floor(low + Math.random() * (high - low + 1));
}

export function pickRandomUserAgent() {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

/**
 * Concurrency-limited FIFO queue with minimum polite spacing between starts.
 */
export class PoliteTaskQueue {
  constructor({ concurrency = env.scraperConcurrency, minIntervalMs = 500 } = {}) {
    this.concurrency = concurrency;
    this.minIntervalMs = minIntervalMs;
    this.activeCount = 0;
    this.lastStartedAt = 0;
    this.queue = [];
  }

  enqueue(fn) {
    return new Promise((resolve, reject) => {
      this.queue.push({ fn, resolve, reject });
      this.#drain();
    });
  }

  async #drain() {
    if (this.activeCount >= this.concurrency || this.queue.length === 0) return;

    const item = this.queue.shift();
    this.activeCount += 1;

    try {
      const elapsed = Date.now() - this.lastStartedAt;
      if (elapsed < this.minIntervalMs) {
        await sleep(this.minIntervalMs - elapsed);
      }
      this.lastStartedAt = Date.now();
      const result = await item.fn();
      item.resolve(result);
    } catch (err) {
      item.reject(err);
    } finally {
      this.activeCount -= 1;
      this.#drain();
    }
  }
}

/**
 * Retries transient network/5xx errors with exponential backoff.
 * Never retries 403/captcha/antibot blocks — immediately aborts on block.
 */
export async function withBackoff(fn, { maxRetries = env.scraperMaxRetries, baseDelayMs = 1500 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      if (err?.isBlocked || err?.isRateLimited || err?.status === 403 || err?.status === 429) {
        throw err;
      }
      if (attempt < maxRetries) {
        const waitMs = baseDelayMs * Math.pow(2, attempt) + Math.floor(Math.random() * 400);
        await sleep(waitMs);
      }
    }
  }
  throw lastError;
}
