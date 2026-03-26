import { PocketCasts } from '../src/index.js';

const email = process.env.POCKETCASTS_EMAIL;
const password = process.env.POCKETCASTS_PASSWORD;

if (!email || !password) {
  console.error('Set POCKETCASTS_EMAIL and POCKETCASTS_PASSWORD env vars');
  process.exit(1);
}

// Helper for probing raw endpoints outside the client
async function probeEndpoint(url: string, options?: RequestInit): Promise<void> {
  try {
    const res = await fetch(url, options);
    const contentType = res.headers.get('content-type') ?? 'unknown';
    console.log(`  ${res.status} ${contentType}`);
    if (contentType.includes('json')) {
      const body = await res.json();
      console.log(`  ${JSON.stringify(body, null, 2).slice(0, 1500)}`);
    } else {
      const text = await res.text();
      console.log(`  (non-JSON) ${text.slice(0, 200)}`);
    }
  } catch (e: any) {
    console.log(`  ERROR: ${e.message}`);
  }
}

async function explore() {
  const client = new PocketCasts();

  console.log('--- Login ---');
  let token: string;
  try {
    await client.login(email!, password!);
    console.log('Login successful\n');
    // Extract token for raw probing (login response is stored privately,
    // so we do a second login just to get the token)
    const loginRes = await fetch('https://api.pocketcasts.com/user/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, scope: 'webplayer' }),
    });
    const loginData = await loginRes.json() as { token: string };
    token = loginData.token;
  } catch (e) {
    console.error('Login failed:', e);
    process.exit(1);
  }

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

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

  // Probe category endpoints — the static lists.pocketcasts.com ones are dead,
  // but authenticated api.pocketcasts.com versions may exist
  console.log('=== CATEGORY ENDPOINT DISCOVERY ===\n');
  const categoryPaths = [
    '/discover/categories',
    '/categories',
    '/categories/list',
    '/discover/categories_v2',
    '/content/categories',
  ];
  for (const path of categoryPaths) {
    const url = `https://api.pocketcasts.com${path}`;
    console.log(`--- POST ${url} ---`);
    await probeEndpoint(url, { method: 'POST', headers: authHeaders, body: '{}' });
    console.log(`--- GET ${url} ---`);
    await probeEndpoint(url, { headers: authHeaders });
    console.log();
  }

  // Probe write endpoint paths — the paths from the old Python client may not work
  console.log('=== WRITE ENDPOINT DISCOVERY ===\n');
  const testPodcastUuid = '011acde0-b8ca-0134-10a8-25324e2a541d'; // Courage & Clarity
  const testEpisodeUuid = 'a440a33e-c2f4-41e5-9a9c-e0a4fdd3e594';

  const writeProbePaths = [
    // Subscribe — /user/podcast/subscribe WORKS (returned 200)
    { path: '/user/podcast/subscribe', body: { uuid: testPodcastUuid } },
    { path: '/user/podcast/unsubscribe', body: { uuid: testPodcastUuid } },
    // Star — try /user/ prefix pattern
    { path: '/user/starred/update', body: { uuid: testEpisodeUuid, starred: true } },
    { path: '/user/episode/star', body: { uuid: testEpisodeUuid } },
    { path: '/user/star', body: { uuid: testEpisodeUuid } },
    { path: '/user/episode/starred', body: { uuid: testEpisodeUuid, starred: 1 } },
    { path: '/user/update_episode_star', body: { uuid: testEpisodeUuid, starred: 1 } },
    // Playing status — try /user/ prefix pattern
    { path: '/user/episode/update_position', body: { uuid: testEpisodeUuid, playing_status: 2 } },
    { path: '/user/play_status', body: { uuid: testEpisodeUuid, status: 2 } },
    { path: '/user/episode/position', body: { uuid: testEpisodeUuid, played_up_to: 100 } },
    { path: '/user/update_episode', body: { uuid: testEpisodeUuid, playing_status: 2 } },
    { path: '/user/episode/update', body: { uuid: testEpisodeUuid, playing_status: 2 } },
    // Sync-based approach
    { path: '/sync/update_episode', body: { uuid: testEpisodeUuid, starred: 1 } },
    { path: '/sync/episode', body: { uuid: testEpisodeUuid, starred: 1 } },
    { path: '/user/sync/update', body: { uuid: testEpisodeUuid, starred: 1 } },
  ];

  for (const { path, body } of writeProbePaths) {
    const url = `https://api.pocketcasts.com${path}`;
    console.log(`--- POST ${url} ---`);
    await probeEndpoint(url, { method: 'POST', headers: authHeaders, body: JSON.stringify(body) });
    console.log();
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

    // Find an unstarred episode to use for star/unstar round-trip
    const history = await client.getHistory();
    const unstarredEpisode = history.episodes.find((ep) => !ep.starred);

    const writeEndpoints = [
      { name: 'subscribe (no-op, already subscribed)', fn: () => client.subscribe(testPodcast.uuid) },
      { name: 'unsubscribe then re-subscribe', fn: async () => {
        await client.unsubscribe(testPodcast.uuid);
        await client.subscribe(testPodcast.uuid);
      }},
    ];

    if (unstarredEpisode) {
      console.log(`Using episode for star test: "${unstarredEpisode.title}" (${unstarredEpisode.uuid}) from podcast ${unstarredEpisode.podcastUuid}\n`);
      writeEndpoints.push(
        { name: 'starEpisode then unstarEpisode', fn: async () => {
          await client.starEpisode(unstarredEpisode.podcastUuid, unstarredEpisode.uuid);
          console.log('  starred, now unstarring...');
          await client.unstarEpisode(unstarredEpisode.podcastUuid, unstarredEpisode.uuid);
        }},
      );
    } else {
      console.log('No unstarred episodes found in history, skipping star test\n');
    }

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
