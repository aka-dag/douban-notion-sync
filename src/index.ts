import 'dotenv/config';
import { Client } from '@notionhq/client';
import { consola } from 'consola';
import { loadConfig } from './config';
import { syncNotion } from './handle-notion';
import { fetchRSSFeeds, handleRSSFeeds } from './handle-rss';
import { ItemStatus } from './types';

export async function main(): Promise<void> {
  const config = loadConfig();
  const rssItems = await fetchRSSFeeds(config.doubanUserId);
  const completedItems = handleRSSFeeds(rssItems)
    .filter((item) => item.status === ItemStatus.Complete);

  if (completedItems.length === 0) {
    consola.info('No completed movie, music, or book items in the current RSS feed.');
    return;
  }

  const client = new Client({
    auth: config.notionToken,
    notionVersion: '2025-09-03',
  });
  const result = await syncNotion(completedItems, {
    client,
    databaseIds: config.databaseIds,
  });

  consola.success(`Sync finished. Created ${result.created}, updated ${result.updated}.`);
}

main().catch((error) => {
  consola.error(error);
  process.exitCode = 1;
});
