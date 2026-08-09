import assert from 'node:assert/strict';
import test from 'node:test';
import type { Client } from '@notionhq/client';
import { buildPropertyValue, syncNotion } from './handle-notion';
import { ItemCategory, ItemStatus, type FeedItem } from './types';

const movieFeed: FeedItem = {
  id: '1234567',
  title: 'RSS 电影标题',
  link: 'https://movie.douban.com/subject/1234567/',
  rating: 4,
  comment: '测试短评',
  time: '2026-08-10T10:20:30.000Z',
  status: ItemStatus.Complete,
  category: ItemCategory.Movie,
};

const movieSchema = {
  片名: { type: 'title' },
  个人评分: { type: 'select' },
  打分日期: { type: 'date' },
  我的短评: { type: 'rich_text' },
  条目链接: { type: 'url' },
  上映日期: { type: 'date' },
  导演: { type: 'rich_text' },
};

function fakeClient(existing: boolean) {
  const creates: unknown[] = [];
  const updates: unknown[] = [];
  const client = {
    dataSources: {
      retrieve: async () => ({ properties: movieSchema }),
      query: async () => ({
        results: existing ? [{
          id: 'existing-page',
          properties: {
            条目链接: {
              type: 'url',
              url: 'http://movie.douban.com/subject/1234567/',
            },
          },
        }] : [],
      }),
    },
    pages: {
      create: async (parameters: unknown) => {
        creates.push(parameters);
        return { id: 'created-page' };
      },
      update: async (parameters: unknown) => {
        updates.push(parameters);
        return { id: 'existing-page' };
      },
    },
  } as unknown as Client;

  return { client, creates, updates };
}

test('creates a minimal page when metadata enrichment fails', async () => {
  const fake = fakeClient(false);
  const result = await syncNotion([movieFeed], {
    client: fake.client,
    databaseIds: {
      movie: 'movie-db',
      music: 'music-db',
      book: 'book-db',
    },
    enrich: async () => { throw new Error('blocked'); },
    delayMs: 0,
  });

  assert.deepEqual(result, { created: 1, updated: 0 });
  assert.equal(fake.creates.length, 1);
  const request = fake.creates[0] as { properties: Record<string, unknown> };
  assert.deepEqual(request.properties.片名, {
    title: [{ text: { content: 'RSS 电影标题' } }],
  });
  assert.equal('封面链接' in request.properties, false);
});

test('updates an existing page without requesting metadata', async () => {
  const fake = fakeClient(true);
  let enrichCalls = 0;
  const result = await syncNotion([{ ...movieFeed, rating: null, comment: null }], {
    client: fake.client,
    databaseIds: {
      movie: 'movie-db',
      music: 'music-db',
      book: 'book-db',
    },
    enrich: async () => {
      enrichCalls += 1;
      return { title: '不应调用' };
    },
    delayMs: 0,
  });

  assert.deepEqual(result, { created: 0, updated: 1 });
  assert.equal(enrichCalls, 0);
  assert.equal(fake.updates.length, 1);
  const request = fake.updates[0] as { properties: Record<string, unknown> };
  assert.deepEqual(request.properties.个人评分, { select: null });
  assert.deepEqual(request.properties.我的短评, { rich_text: [] });
});

test('serializes values according to the actual Notion property type', () => {
  assert.deepEqual(buildPropertyValue('number', '9780000000001'), { number: 9780000000001 });
  assert.deepEqual(buildPropertyValue('rich_text', '9780000000001'), {
    rich_text: [{ type: 'text', text: { content: '9780000000001' } }],
  });
});
