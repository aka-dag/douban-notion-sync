import assert from 'node:assert/strict';
import test from 'node:test';
import { parseDoubanMetadata } from './handle-douban';
import { ItemCategory } from './types';

test('parses movie metadata without reading a cover', () => {
  const metadata = parseDoubanMetadata(`
    <div id="content"><h1><span property="v:itemreviewed">测试电影</span></h1></div>
    <div id="info">
      <span><a rel="v:directedBy">导演甲</a></span>
      <span class="pl">编剧</span><span><a>编剧甲</a><a>编剧乙</a></span><br>
      <span><a rel="v:starring">演员甲</a><a rel="v:starring">演员乙</a></span>
      <span property="v:genre">剧情</span>
      <span class="pl">制片国家/地区:</span> 中国大陆<br>
      <span class="pl">IMDb:</span> tt1234567<br>
      <span property="v:initialReleaseDate">2026-08-01</span>
    </div>
    <div id="mainpic"><img src="https://example.com/cover.jpg"></div>
  `, ItemCategory.Movie);

  assert.deepEqual(metadata, {
    title: '测试电影',
    releaseDate: '2026-08-01',
    directors: '导演甲',
    screenwriters: '编剧甲 / 编剧乙',
    actors: '演员甲 / 演员乙',
    genres: ['剧情'],
    productionCountry: '中国大陆',
    imdbLink: 'https://www.imdb.com/title/tt1234567',
  });
  assert.equal('cover' in metadata, false);
});

test('parses music and book fields into their own date fields', () => {
  const music = parseDoubanMetadata(`
    <div id="wrapper"><h1><span>测试专辑</span></h1></div>
    <div id="info">
      <span class="pl">表演者:</span> 音乐人甲<br>
      <span class="pl">发行时间:</span> 2025年6月1日<br>
    </div>
  `, ItemCategory.Music);
  const book = parseDoubanMetadata(`
    <div id="wrapper"><h1><span property="v:itemreviewed">测试图书</span></h1></div>
    <div id="info">
      <span class="pl">作者:</span> 作者甲<br>
      <span class="pl">出版社:</span> 测试出版社<br>
      <span class="pl">出版年:</span> 2024-03<br>
      <span class="pl">ISBN:</span> 9780000000001<br>
    </div>
  `, ItemCategory.Book);

  assert.deepEqual(music, {
    title: '测试专辑',
    releaseDate: '2025-06-01',
    musician: '音乐人甲',
  });
  assert.deepEqual(book, {
    title: '测试图书',
    publicationDate: '2024-03-01',
    writer: '作者甲',
    publisher: '测试出版社',
    isbn: '9780000000001',
  });
});
