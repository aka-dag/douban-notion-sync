import assert from 'node:assert/strict';
import test from 'node:test';
import { extractItemInfo, handleRSSFeeds, normalizeRSSFeedItem } from './handle-rss';
import { ItemCategory, ItemStatus } from './types';

test('normalizes a completed movie item from RSS', () => {
  const item = normalizeRSSFeedItem({
    title: '看过测试电影',
    link: 'http://movie.douban.com/subject/1234567/',
    isoDate: '2026-08-10T10:20:30.000Z',
    content: `
      <table><tr>
        <td><a title="测试电影"><img alt="测试电影"></a></td>
        <td><p>推荐: 推荐</p><p>备注: 第一行\n第二行</p></td>
      </tr></table>
    `,
  });

  assert.deepEqual(item, {
    category: ItemCategory.Movie,
    id: '1234567',
    status: ItemStatus.Complete,
    link: 'https://movie.douban.com/subject/1234567/',
    title: '测试电影',
    rating: 4,
    comment: '第一行\n第二行',
    time: '2026-08-10T10:20:30.000Z',
  });
});

test('supports movie, music, and book links only', () => {
  assert.equal(extractItemInfo('听过测试专辑', 'https://music.douban.com/subject/2/')?.category, ItemCategory.Music);
  assert.equal(extractItemInfo('读过测试图书', 'https://book.douban.com/subject/3/')?.category, ItemCategory.Book);
  assert.equal(extractItemInfo('玩过测试游戏', 'https://www.douban.com/game/4/'), undefined);
  assert.equal(extractItemInfo('看过测试舞台剧', 'https://www.douban.com/location/drama/5/'), undefined);
});

test('drops malformed and unsupported RSS entries', () => {
  const result = handleRSSFeeds([
    { title: '没有链接' },
    {
      title: '玩过测试游戏',
      link: 'https://www.douban.com/game/4/',
      isoDate: '2026-08-10T10:20:30.000Z',
    },
  ]);

  assert.deepEqual(result, []);
});
