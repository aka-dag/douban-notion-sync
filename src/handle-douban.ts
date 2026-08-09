import crypto from 'node:crypto';
import dayjs from 'dayjs';
import { JSDOM } from 'jsdom';
import got from 'got';
import { CookieJar } from 'tough-cookie';
import { consola } from 'consola';
import { ItemCategory, type DoubanMetadata } from './types';
import { sleep } from './utils';

const cookieJar = new CookieJar();
const INFO_LABEL_SELECTOR = '#info span.pl';

export async function fetchDoubanMetadata(
  link: string,
  category: ItemCategory,
): Promise<DoubanMetadata> {
  consola.start(`Fetching ${category} metadata: ${link}`);

  const client = got.extend({
    cookieJar,
    headers: {
      'User-Agent': 'douban-backup/2.0 (+https://github.com/aka-dag/douban-backup)',
      Referer: link,
    },
    followRedirect: true,
    retry: { limit: 2 },
    timeout: { request: 15_000 },
  });

  let response = await client(link);
  if (isSecurityPage(response.body)) {
    const payload = solveDoubanProofOfWork(response.body);
    if (!payload) {
      throw new Error(`Douban security challenge is missing required fields: ${link}`);
    }

    await sleep(600 + Math.floor(Math.random() * 600));
    await client.post('https://sec.douban.com/c', { form: payload });
    response = await client(link);
  }

  if (isSecurityPage(response.body)) {
    throw new Error(`Douban security challenge could not be completed: ${link}`);
  }

  return parseDoubanMetadata(response.body, category);
}

export function parseDoubanMetadata(
  html: string,
  category: ItemCategory,
): DoubanMetadata {
  const document = new JSDOM(html).window.document;
  switch (category) {
    case ItemCategory.Movie:
      return parseMovie(document);
    case ItemCategory.Music:
      return parseMusic(document);
    case ItemCategory.Book:
      return parseBook(document);
  }
}

function isSecurityPage(html: string): boolean {
  return html.includes('id="sec"') && html.includes('sha512');
}

function solveDoubanProofOfWork(html: string) {
  const document = new JSDOM(html).window.document;
  const token = (document.querySelector('#tok') as HTMLInputElement)?.value;
  const challenge = (document.querySelector('#cha') as HTMLInputElement)?.value;
  const redirect = (document.querySelector('#red') as HTMLInputElement)?.value;
  if (!token || !challenge) {
    return;
  }

  let solution = 0;
  while (true) {
    solution += 1;
    const hash = crypto
      .createHash('sha512')
      .update(challenge + solution)
      .digest('hex');
    if (hash.startsWith('0000')) {
      return { tok: token, cha: challenge, sol: solution, red: redirect };
    }
  }
}

function parseMovie(document: Document): DoubanMetadata {
  const labels = [...document.querySelectorAll(INFO_LABEL_SELECTOR)];
  const imdbId = valueAfterLabel(labels, 'IMDb');

  return compact({
    title: text(document, '#content h1 [property="v:itemreviewed"]'),
    releaseDate: normalizeDate(
      text(document, '[property="v:initialReleaseDate"]'),
    ),
    directors: joinedText(document, '#info [rel="v:directedBy"]'),
    screenwriters: linkedValueAfterLabel(labels, '编剧'),
    actors: joinedText(document, '#info [rel="v:starring"]', 5),
    genres: [...document.querySelectorAll('#info [property="v:genre"]')]
      .map((element) => element.textContent?.trim() ?? '')
      .filter(Boolean),
    productionCountry: valueAfterLabel(labels, '制片国家'),
    imdbLink: imdbId ? `https://www.imdb.com/title/${imdbId}` : undefined,
  });
}

function parseMusic(document: Document): DoubanMetadata {
  const labels = [...document.querySelectorAll(INFO_LABEL_SELECTOR)];
  return compact({
    title: text(document, '#wrapper h1 span'),
    releaseDate: normalizeDate(valueAfterLabel(labels, '发行时间')),
    musician: valueAfterLabel(labels, '表演者'),
  });
}

function parseBook(document: Document): DoubanMetadata {
  const labels = [...document.querySelectorAll(INFO_LABEL_SELECTOR)];
  return compact({
    title: text(document, '#wrapper h1 [property="v:itemreviewed"]'),
    publicationDate: normalizeDate(valueAfterLabel(labels, '出版年')),
    writer: valueAfterLabel(labels, '作者'),
    publisher: valueAfterLabel(labels, '出版社'),
    isbn: valueAfterLabel(labels, 'ISBN'),
  });
}

function text(document: Document, selector: string): string {
  return document.querySelector(selector)?.textContent?.trim() ?? '';
}

function joinedText(document: Document, selector: string, limit?: number): string {
  const values = [...document.querySelectorAll(selector)]
    .slice(0, limit)
    .map((element) => element.textContent?.trim() ?? '')
    .filter(Boolean);
  return values.join(' / ');
}

function linkedValueAfterLabel(labels: Element[], name: string): string {
  const label = labels.find((element) => element.textContent?.trim().startsWith(name));
  const container = label?.nextElementSibling;
  if (!container) {
    return '';
  }
  return [...container.querySelectorAll('a')]
    .map((element) => element.textContent?.trim() ?? '')
    .filter(Boolean)
    .join(' / ');
}

function valueAfterLabel(labels: Element[], name: string): string {
  const label = labels.find((element) => element.textContent?.trim().startsWith(name));
  if (!label) {
    return '';
  }

  let value = '';
  let node = label.nextSibling;
  while (node && node.nodeName !== 'BR') {
    value += node.textContent ?? '';
    node = node.nextSibling;
  }
  return value.replace(/\s+/g, ' ').trim();
}

function normalizeDate(value: string): string | undefined {
  if (!value) {
    return;
  }

  const normalized = value
    .replace(/年|月/g, '-')
    .replace(/日/g, '')
    .replace(/\./g, '-');
  const parsed = dayjs(normalized);
  return parsed.isValid() ? parsed.format('YYYY-MM-DD') : undefined;
}

function compact(metadata: DoubanMetadata): DoubanMetadata {
  return Object.fromEntries(
    Object.entries(metadata).filter(([, value]) => (
      Array.isArray(value) ? value.length > 0 : value !== '' && value !== undefined
    )),
  ) as DoubanMetadata;
}
