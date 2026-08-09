# Douban Backup

这个项目每两小时读取一次豆瓣用户 RSS，将“看过”“听过”和“读过”的记录同步到三个 Notion 数据库。

同步范围包括电影、音乐和书籍。Game、舞台剧、Bangumi、NeoDB 和封面不在运行流程中。

## 同步流程

1. GitHub Actions 获取 `https://www.douban.com/feed/people/{userId}/interests`。
2. 程序解析条目类别、标题、评分、短评和操作时间。
3. 程序使用条目链接查询对应的 Notion 数据库。
4. 已存在的页面会更新评分、短评和打分日期。
5. 新页面会从豆瓣条目页补充元数据，然后写入 Notion。
6. 豆瓣条目页请求失败时，程序使用 RSS 数据创建最小记录。

豆瓣 RSS 只保留最近 10 条动态。workflow 每两小时运行一次，集中操作超过 10 条时仍可能遗漏，遇到这种情况需要立即手动运行 workflow。

## Notion 字段

程序沿用当前三个数据库的字段名。

Movie 数据库需要以下字段：

| 字段 | 建议类型 |
|---|---|
| 片名 | Title |
| 上映日期 | Date |
| 个人评分 | Select、Multi-select 或 Number |
| 打分日期 | Date |
| 我的短评 | Rich text |
| 导演 | Rich text |
| 编剧 | Rich text |
| 主演 | Rich text |
| 类型 | Multi-select |
| 制片国家 | Rich text |
| 条目链接 | URL |
| IMDb 链接 | URL |

Music 数据库需要以下字段：

| 字段 | 建议类型 |
|---|---|
| 单曲/专辑 | Title |
| 个人评分 | Select、Multi-select 或 Number |
| 打分日期 | Date |
| 我的短评 | Rich text |
| 发行日期 | Date |
| 音乐家 | Rich text |
| 条目链接 | URL |

Book 数据库需要以下字段：

| 字段 | 建议类型 |
|---|---|
| Name | Title |
| 个人评分 | Select、Multi-select 或 Number |
| 打分日期 | Date |
| 我的短评 | Rich text |
| 出版日期 | Date |
| 作者 | Rich text |
| 出版社 | Rich text |
| ISBN | Rich text 或 Number |
| 条目链接 | URL |

数据库中可以保留其他字段，程序会忽略没有映射的字段。可以从三个数据库中删除 `封面` 和 `封面链接`。

## GitHub 配置

在仓库的 `Settings > Secrets and variables > Actions` 中配置以下 Secrets：

```text
DOUBAN_USER_ID
NOTION_TOKEN
NOTION_MOVIE_DATABASE_ID
NOTION_MUSIC_DATABASE_ID
NOTION_BOOK_DATABASE_ID
```

Notion Integration 需要连接到三个数据库，并拥有读取、插入和更新页面的权限。

workflow 位于 `.github/workflows/sync-rss.js.yml`。定时表达式 `0 */2 * * *` 表示每两小时运行一次，也可以在 Actions 页面手动触发。

## 本地运行

项目需要 Node.js 22 或更高版本。

```bash
npm ci
cp .env.example .env
npm test
npm run typecheck
npm run sync
```

`.env` 包含与 GitHub Secrets 相同的变量，不应提交到仓库。

## 项目来源

本项目最初参考了 [bambooom/douban-backup](https://github.com/bambooom/douban-backup)。当前版本重写了 RSS 解析、豆瓣元数据获取、Notion 增量同步、测试和 GitHub Actions，并将同步范围限定为电影、音乐和书籍。
