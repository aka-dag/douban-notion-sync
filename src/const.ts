import { ItemStatus } from './types';

export const ALL_STATUS = /^(?:最近)?(看过|听过|读过|在看|在听|在读|想看|想听|想读)/;

export const RATING_TEXT: Record<string, number> = {
  很差: 1,
  较差: 2,
  还行: 3,
  推荐: 4,
  力荐: 5,
};

export const SEE_STATE: Record<string, ItemStatus> = {
  看过: ItemStatus.Complete,
  在看: ItemStatus.Progress,
  想看: ItemStatus.Wishlist,
};

export const READ_STATE: Record<string, ItemStatus> = {
  读过: ItemStatus.Complete,
  在读: ItemStatus.Progress,
  想读: ItemStatus.Wishlist,
};

export const LISTEN_STATE: Record<string, ItemStatus> = {
  听过: ItemStatus.Complete,
  在听: ItemStatus.Progress,
  想听: ItemStatus.Wishlist,
};

export const CATEGORY_EMOJI = {
  movie: '🎞',
  music: '🎶',
  book: '📖',
} as const;
