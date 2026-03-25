import { PocketCasts } from '../src/index.js';

const email = process.env.POCKETCASTS_EMAIL;
const password = process.env.POCKETCASTS_PASSWORD;

if (!email || !password) {
  console.error('Set POCKETCASTS_EMAIL and POCKETCASTS_PASSWORD env vars');
  process.exit(1);
}

async function explore() {
  const client = new PocketCasts();

  console.log('--- Login ---');
  try {
    await client.login(email!, password!);
    console.log('Login successful\n');
  } catch (e) {
    console.error('Login failed:', e);
    process.exit(1);
  }

  const endpoints = [
    { name: 'getSubscriptions', fn: () => client.getSubscriptions() },
    { name: 'getNewReleases', fn: () => client.getNewReleases() },
    { name: 'getInProgress', fn: () => client.getInProgress() },
    { name: 'getStarred', fn: () => client.getStarred() },
    { name: 'getHistory', fn: () => client.getHistory() },
    { name: 'getStats', fn: () => client.getStats() },
    { name: 'search("technology")', fn: () => client.search('technology') },
    { name: 'getTrending', fn: () => client.getTrending() },
    { name: 'getPopular', fn: () => client.getPopular() },
    { name: 'getFeatured', fn: () => client.getFeatured() },
    { name: 'getCategories', fn: () => client.getCategories() },
  ];

  for (const { name, fn } of endpoints) {
    console.log(`--- ${name} ---`);
    try {
      const result = await fn();
      console.log(JSON.stringify(result, null, 2).slice(0, 2000));
      console.log('\n');
    } catch (e: any) {
      console.error(`FAILED: ${e.message}\n`);
    }
  }

  // Write operations — only test if --write flag is passed
  if (process.argv.includes('--write')) {
    console.log('=== WRITE OPERATIONS (use a test podcast/episode) ===\n');

    const subs = await client.getSubscriptions();
    if (subs.podcasts.length === 0) {
      console.log('No subscriptions found, skipping write tests');
      return;
    }
    const testPodcast = subs.podcasts[0];
    console.log(`Using podcast: ${testPodcast.title} (${testPodcast.uuid})\n`);

    const writeEndpoints = [
      { name: 'subscribe', fn: () => client.subscribe(testPodcast.uuid) },
      { name: 'unsubscribe (then re-subscribe)', fn: async () => {
        await client.unsubscribe(testPodcast.uuid);
        await client.subscribe(testPodcast.uuid);
      }},
    ];

    for (const { name, fn } of writeEndpoints) {
      console.log(`--- ${name} ---`);
      try {
        await fn();
        console.log('SUCCESS\n');
      } catch (e: any) {
        console.error(`FAILED: ${e.message}\n`);
      }
    }
  } else {
    console.log('Skipping write operations (pass --write to test them)');
  }
}

explore();
