import type Parser from 'rss-parser';

export enum ItemCategory {
  Movie = 'movie',
  Music = 'music',
  Book = 'book',
}

export enum ItemStatus {
  Wishlist = 'wishlist',
  Progress = 'progress',
  Complete = 'complete',
}

export type RSSFeedItem = Parser.Item;

export type FeedItem = {
  id: string;
  title: string;
  link: string;
  rating: number | null;
  comment: string | null;
  time: string;
  status: ItemStatus;
  category: ItemCategory;
};

export type DoubanMetadata = {
  title: string;
  releaseDate?: string;
  publicationDate?: string;
  directors?: string;
  screenwriters?: string;
  actors?: string;
  genres?: string[];
  productionCountry?: string;
  imdbLink?: string;
  musician?: string;
  writer?: string;
  publisher?: string;
  isbn?: string;
};

export type DatabaseIds = Record<ItemCategory, string>;

export type SyncResult = {
  created: number;
  updated: number;
};
