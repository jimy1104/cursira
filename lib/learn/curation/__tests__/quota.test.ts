// Run: npx tsx lib/learn/curation/__tests__/quota.test.ts
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FileBackedCache } from '../cache';
import {
  blockQuota,
  nextPacificMidnight,
  parseRetryDelayMs,
  quotaBlockedUntil,
  quotaFetch,
  quotaPauseMs,
  QuotaBlockedError,
} from '../quota';

async function main() {
  assert.equal(parseRetryDelayMs('Please retry in 1h6m5.764203784s.'), (3600 + 6 * 60 + 5.764203784) * 1000);
  assert.equal(parseRetryDelayMs('"retryDelay": "37s"'), 37000);
  assert.equal(parseRetryDelayMs('nothing here'), null);

  const now = Date.UTC(2026, 10, 28, 6, 53);
  assert.equal(nextPacificMidnight(now), Date.UTC(2026, 10, 28, 8, 5));
  assert.equal(nextPacificMidnight(Date.UTC(2026, 10, 28, 9)), Date.UTC(2026, 10, 29, 8, 5));

  const yt = '{"error":{"code":429,"message":"Quota exceeded for quota metric \'Search Queries\' and limit \'Search Queries per day\'"}}';
  assert.equal(quotaPauseMs('youtube', 429, yt, now), Date.UTC(2026, 10, 28, 8, 5) - now);
  assert.equal(quotaPauseMs('youtube', 400, 'bad request', now), null);
  assert.ok((quotaPauseMs('gemini', 429, 'Please retry in 2m0s', now) ?? 0) >= 120000);

  // breaker: a 429 blocks further calls without hitting the network
  let calls = 0;
  const fake = (async () => {
    calls++;
    return new Response('{"error":{"message":"limit: 20 ... Please retry in 1h0m0s"}}', { status: 429 });
  }) as typeof fetch;
  const f = quotaFetch('gemini', fake);
  const r = await f('https://example.test');
  assert.equal(r.status, 429);
  assert.ok(quotaBlockedUntil('gemini'));
  await assert.rejects(() => f('https://example.test'), QuotaBlockedError);
  assert.equal(calls, 1);
  blockQuota('youtube', Date.now() - 1);
  assert.equal(quotaBlockedUntil('youtube'), null);
  console.log('ok   quota breaker');

  // file cache survives a "restart" (new instance, same dir) and honours TTL
  const dir = mkdtempSync(join(tmpdir(), 'cursito-cache-'));
  const a = new FileBackedCache(dir);
  await a.set('curate:v2:python', { video: 'abc' }, 60_000);
  await a.set('short', 1, 1);
  const b = new FileBackedCache(dir);
  assert.deepEqual(await b.get('curate:v2:python'), { video: 'abc' });
  await new Promise((res) => setTimeout(res, 5));
  assert.equal(await b.get('short'), undefined);
  await b.delete('curate:v2:python');
  assert.equal(await new FileBackedCache(dir).get('curate:v2:python'), undefined);
  console.log('ok   file-backed cache');
  console.log('quota/cache tests passed');
}

main();
