import type { DatabaseIds } from './types';
import { ItemCategory } from './types';

export type AppConfig = {
  doubanUserId: string;
  notionToken: string;
  databaseIds: DatabaseIds;
};

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    doubanUserId: required(env, 'DOUBAN_USER_ID'),
    notionToken: required(env, 'NOTION_TOKEN'),
    databaseIds: {
      [ItemCategory.Movie]: required(env, 'NOTION_MOVIE_DATABASE_ID'),
      [ItemCategory.Music]: required(env, 'NOTION_MUSIC_DATABASE_ID'),
      [ItemCategory.Book]: required(env, 'NOTION_BOOK_DATABASE_ID'),
    },
  };
}
