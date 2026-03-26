import { describe, it, expect, beforeAll } from 'vitest';
import { PocketCasts } from '../src/index.js';

const email = process.env.POCKETCASTS_EMAIL;
const password = process.env.POCKETCASTS_PASSWORD;
const shouldRun = process.env.RUN_INTEGRATION === 'true' && email && password;

describe.skipIf(!shouldRun)('integration: real API', () => {
  let client: PocketCasts;

  beforeAll(async () => {
    client = new PocketCasts();
    await client.login(email!, password!);
  });

  it('gets subscriptions', async () => {
    const result = await client.getSubscriptions();
    expect(result.podcasts).toBeDefined();
    expect(Array.isArray(result.podcasts)).toBe(true);
  });

  it('gets in-progress episodes', async () => {
    const result = await client.getInProgress();
    expect(result.episodes).toBeDefined();
    expect(Array.isArray(result.episodes)).toBe(true);
  });

  it('gets starred episodes', async () => {
    const result = await client.getStarred();
    expect(result.episodes).toBeDefined();
  });

  it('gets listening stats', async () => {
    const result = await client.getStats();
    expect(result).toHaveProperty('timeListened');
  });

  it('searches for podcasts', async () => {
    const result = await client.search('technology');
    expect(result.podcasts).toBeDefined();
    expect(Array.isArray(result.podcasts)).toBe(true);
  });

  it('gets trending (unauthenticated)', async () => {
    const unauthClient = new PocketCasts();
    const result = await unauthClient.getTrending();
    expect(result.podcasts).toBeDefined();
  });
});
