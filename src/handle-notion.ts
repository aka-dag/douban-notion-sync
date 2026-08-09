import dayjs from 'dayjs';
import { consola } from 'consola';
import type { Client } from '@notionhq/client';
import { CATEGORY_EMOJI } from './const';
import { fetchDoubanMetadata } from './handle-douban';
import {
  ItemCategory,
  type DatabaseIds,
  type DoubanMetadata,
  type FeedItem,
  type SyncResult,
} from './types';
import { sleep } from './utils';

type NotionPropertySchema = Record<string, { type: string }>;
type InputValue = string | string[] | number | null | undefined;
type CreatePageParameters = Parameters<Client['pages']['create']>[0];

type SyncOptions = {
  client: Client;
  databaseIds: DatabaseIds;
  enrich?: (link: string, category: ItemCategory) => Promise<DoubanMetadata>;
  delayMs?: number;
};

const COMMON_PROPERTIES = {
  rating: '个人评分',
  activityDate: '打分日期',
  comment: '我的短评',
  itemLink: '条目链接',
} as const;

const CATEGORY_PROPERTIES = {
  [ItemCategory.Movie]: {
    title: '片名',
    releaseDate: '上映日期',
    directors: '导演',
    screenwriters: '编剧',
    actors: '主演',
    genres: '类型',
    productionCountry: '制片国家',
    imdbLink: 'IMDb 链接',
  },
  [ItemCategory.Music]: {
    title: '单曲/专辑',
    releaseDate: '发行日期',
    musician: '音乐家',
  },
  [ItemCategory.Book]: {
    title: 'Name',
    publicationDate: '出版日期',
    writer: '作者',
    publisher: '出版社',
    isbn: 'ISBN',
  },
} as const;

export async function syncNotion(
  feeds: FeedItem[],
  options: SyncOptions,
): Promise<SyncResult> {
  const enrich = options.enrich ?? fetchDoubanMetadata;
  const delayMs = options.delayMs ?? 1_000;
  const schemaCache = new Map<ItemCategory, NotionPropertySchema>();
  const result: SyncResult = { created: 0, updated: 0 };
  const failures: Error[] = [];

  for (const feed of feeds) {
    try {
      const schema = await getSchema(feed.category, options, schemaCache);
      validateRequiredProperties(schema, feed.category);
      const existingPageId = await findExistingPageId(feed, options);
      const commonProperties = buildProperties(schema, commonValues(feed));

      if (existingPageId) {
        await options.client.pages.update({
          page_id: existingPageId,
          properties: commonProperties as never,
        });
        result.updated += 1;
        consola.success(`Updated ${feed.title}: ${feed.link}`);
      } else {
        let metadata: DoubanMetadata;
        try {
          metadata = await enrich(feed.link, feed.category);
        } catch (error) {
          consola.warn(`Metadata fetch failed, using RSS data for ${feed.link}`, error);
          metadata = { title: feed.title };
        }

        const values = {
          ...metadataValues(feed.category, metadata, feed.title),
          ...commonValues(feed),
        };
        const properties = buildProperties(schema, values);
        const createParameters: CreatePageParameters = {
          parent: {
            type: 'data_source_id',
            data_source_id: options.databaseIds[feed.category],
          },
          icon: {
            type: 'emoji',
            emoji: CATEGORY_EMOJI[feed.category],
          },
          properties: properties as never,
        };

        await options.client.pages.create(createParameters);
        result.created += 1;
        consola.success(`Created ${feed.title}: ${feed.link}`);
      }

      if (delayMs > 0) {
        await sleep(delayMs);
      }
    } catch (error) {
      const cause = error instanceof Error ? error : new Error(String(error));
      failures.push(new Error(`${feed.title} (${feed.link}): ${cause.message}`, { cause }));
      consola.error(`Failed to sync ${feed.title}: ${feed.link}`, cause);
    }
  }

  if (failures.length > 0) {
    throw new AggregateError(failures, `Failed to sync ${failures.length} item(s)`);
  }

  return result;
}

async function getSchema(
  category: ItemCategory,
  options: SyncOptions,
  cache: Map<ItemCategory, NotionPropertySchema>,
): Promise<NotionPropertySchema> {
  const cached = cache.get(category);
  if (cached) {
    return cached;
  }

  const dataSource = await options.client.dataSources.retrieve({
    data_source_id: options.databaseIds[category],
  });
  if (!('properties' in dataSource)) {
    throw new Error(`Notion data source has no properties: ${category}`);
  }

  const schema = dataSource.properties as NotionPropertySchema;
  cache.set(category, schema);
  return schema;
}

async function findExistingPageId(
  feed: FeedItem,
  options: SyncOptions,
): Promise<string | undefined> {
  const response = await options.client.dataSources.query({
    data_source_id: options.databaseIds[feed.category],
    filter: {
      property: COMMON_PROPERTIES.itemLink,
      url: { contains: feed.id },
    },
    page_size: 10,
  });

  const matchingPages = response.results.filter((page) => {
    if (!('properties' in page)) {
      return false;
    }
    const property = page.properties[COMMON_PROPERTIES.itemLink];
    return property?.type === 'url' && subjectId(property.url) === feed.id;
  });

  if (matchingPages.length > 1) {
    throw new Error(`Multiple Notion pages use Douban subject ID ${feed.id}`);
  }
  return matchingPages[0]?.id;
}

function subjectId(url: unknown): string | undefined {
  return typeof url === 'string'
    ? url.match(/douban\.com\/subject\/(\d+)/)?.[1]
    : undefined;
}

function validateRequiredProperties(
  schema: NotionPropertySchema,
  category: ItemCategory,
): void {
  const required = [
    titleProperty(category),
    COMMON_PROPERTIES.rating,
    COMMON_PROPERTIES.activityDate,
    COMMON_PROPERTIES.comment,
    COMMON_PROPERTIES.itemLink,
  ];
  const missing = required.filter((name) => !schema[name]);
  if (missing.length > 0) {
    throw new Error(`Notion ${category} database is missing properties: ${missing.join(', ')}`);
  }
}

function titleProperty(category: ItemCategory): string {
  switch (category) {
    case ItemCategory.Movie:
      return CATEGORY_PROPERTIES[ItemCategory.Movie].title;
    case ItemCategory.Music:
      return CATEGORY_PROPERTIES[ItemCategory.Music].title;
    case ItemCategory.Book:
      return CATEGORY_PROPERTIES[ItemCategory.Book].title;
  }
}

function commonValues(feed: FeedItem): Record<string, InputValue> {
  const date = dayjs(feed.time);
  if (!date.isValid()) {
    throw new Error(`Invalid RSS date: ${feed.time}`);
  }

  return {
    [COMMON_PROPERTIES.rating]: feed.rating,
    [COMMON_PROPERTIES.activityDate]: date.format('YYYY-MM-DD'),
    [COMMON_PROPERTIES.comment]: feed.comment,
    [COMMON_PROPERTIES.itemLink]: feed.link,
  };
}

function metadataValues(
  category: ItemCategory,
  metadata: DoubanMetadata,
  fallbackTitle: string,
): Record<string, InputValue> {
  const title = metadata.title || fallbackTitle;

  switch (category) {
    case ItemCategory.Movie: {
      const fields = CATEGORY_PROPERTIES[ItemCategory.Movie];
      return {
        [fields.title]: title,
        [fields.releaseDate]: metadata.releaseDate,
        [fields.directors]: metadata.directors,
        [fields.screenwriters]: metadata.screenwriters,
        [fields.actors]: metadata.actors,
        [fields.genres]: metadata.genres,
        [fields.productionCountry]: metadata.productionCountry,
        [fields.imdbLink]: metadata.imdbLink,
      };
    }
    case ItemCategory.Music: {
      const fields = CATEGORY_PROPERTIES[ItemCategory.Music];
      return {
        [fields.title]: title,
        [fields.releaseDate]: metadata.releaseDate,
        [fields.musician]: metadata.musician,
      };
    }
    case ItemCategory.Book: {
      const fields = CATEGORY_PROPERTIES[ItemCategory.Book];
      return {
        [fields.title]: title,
        [fields.publicationDate]: metadata.publicationDate,
        [fields.writer]: metadata.writer,
        [fields.publisher]: metadata.publisher,
        [fields.isbn]: metadata.isbn,
      };
    }
  }
}

export function buildProperties(
  schema: NotionPropertySchema,
  values: Record<string, InputValue>,
): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(values)) {
    const property = schema[name];
    if (!property || value === undefined) {
      continue;
    }
    properties[name] = buildPropertyValue(property.type, value);
  }
  return properties;
}

export function buildPropertyValue(type: string, value: InputValue): unknown {
  switch (type) {
    case 'title':
      return { title: value ? [{ text: { content: String(value) } }] : [] };
    case 'rich_text':
      return { rich_text: value ? [{ type: 'text', text: { content: String(value) } }] : [] };
    case 'select':
      return { select: value == null ? null : { name: String(value) } };
    case 'multi_select': {
      const values = Array.isArray(value) ? value : value == null ? [] : [String(value)];
      return { multi_select: values.map((name) => ({ name: String(name) })) };
    }
    case 'date':
      return { date: value == null ? null : { start: String(value) } };
    case 'number': {
      const number = value == null ? null : Number(value);
      return { number: number != null && Number.isFinite(number) ? number : null };
    }
    case 'url':
      return { url: value == null ? null : String(value) };
    default:
      throw new Error(`Unsupported Notion property type: ${type}`);
  }
}
