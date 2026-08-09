import { JSDOM } from 'jsdom';
import Parser from 'rss-parser';
import {
  ALL_STATUS,
  LISTEN_STATE,
  RATING_TEXT,
  READ_STATE,
  SEE_STATE,
} from './const';
import {
  ItemCategory,
  type FeedItem,
  type RSSFeedItem,
} from './types';

type ItemInfo = Pick<FeedItem, 'category' | 'id' | 'status' | 'link'>;

export async function fetchRSSFeeds(
  userId: string,
  parser = new Parser(),
): Promise<RSSFeedItem[]> {
  const feed = await parser.parseURL(
    `https://www.douban.com/feed/people/${encodeURIComponent(userId)}/interests`,
  );
  return feed.items;
}

export function handleRSSFeeds(feeds: RSSFeedItem[]): FeedItem[] {
  return feeds.flatMap((item) => {
    const normalized = normalizeRSSFeedItem(item);
    return normalized ? [normalized] : [];
  });
}

export function normalizeRSSFeedItem(item: RSSFeedItem): FeedItem | undefined {
  if (!item.title || !item.link) {
    return;
  }

  const itemInfo = extractItemInfo(item.title, item.link);
  const time = item.isoDate ?? item.pubDate;
  if (!itemInfo || !time) {
    return;
  }

  const document = new JSDOM(item.content?.trim() ?? '').window.document;
  const paragraphs = [...document.querySelectorAll('td p')];
  const ratingText = paragraphs
    .find((element) => element.textContent?.trim().startsWith('推荐'))
    ?.textContent?.replace(/^推荐:\s*/, '').trim();
  const comment = paragraphs
    .find((element) => element.textContent?.trim().startsWith('备注'))
    ?.textContent?.replace(/^备注:\s*/, '').trim();
  const contentTitle = document.querySelector('a[title]')?.getAttribute('title')?.trim();
  const title = contentTitle || item.title.replace(ALL_STATUS, '').trim();

  if (!title) {
    return;
  }

  return {
    ...itemInfo,
    title,
    rating: ratingText ? RATING_TEXT[ratingText] ?? null : null,
    comment: comment || null,
    time,
  };
}

export function extractItemInfo(title: string, link: string): ItemInfo | undefined {
  const state = title.match(ALL_STATUS)?.[1];
  if (!state) {
    return;
  }

  const definitions = [
    {
      category: ItemCategory.Movie,
      host: 'movie.douban.com',
      states: SEE_STATE,
      pattern: /movie\.douban\.com\/subject\/(\d+)/,
    },
    {
      category: ItemCategory.Music,
      host: 'music.douban.com',
      states: LISTEN_STATE,
      pattern: /music\.douban\.com\/subject\/(\d+)/,
    },
    {
      category: ItemCategory.Book,
      host: 'book.douban.com',
      states: READ_STATE,
      pattern: /book\.douban\.com\/subject\/(\d+)/,
    },
  ] as const;

  for (const definition of definitions) {
    const status = definition.states[state];
    const id = link.match(definition.pattern)?.[1];
    if (status && id) {
      return {
        category: definition.category,
        id,
        status,
        link: `https://${definition.host}/subject/${id}/`,
      };
    }
  }
}
