# LinkedIn Company Posts Scraper

![Architecture](assets/architecture-diagram.png)

Scrapes posts from LinkedIn company pages and saves them as JSON. Uses Playwright to drive a real browser, authenticates with your session cookies, scrolls the feed, and pulls out text, authors, engagement numbers, and media links.

LinkedIn doesn't have a public API for company posts. This gets around that.

## How it works

1. You log into LinkedIn in a browser window. The tool grabs your cookies.
2. It opens a headless Chromium instance, injects those cookies, and navigates to the company's posts page.
3. It scrolls down, clicks "see more" buttons, and extracts post data from the DOM.
4. Posts get deduplicated and written to a JSON file.

LinkedIn changes their DOM frequently, so the extractor tries multiple CSS selectors and falls back to grabbing `innerText` from parent containers if the specific selectors fail.

## Requirements

- [Bun](https://bun.sh)
- A LinkedIn account

## Setup

```bash
git clone https://github.com/YOUR_USERNAME/linkedin-company-scraper.git
cd linkedin-company-scraper
bun install
bunx playwright install chromium
```

## Usage

### Get your cookies first

```bash
bun run extract-cookies.ts
```

A browser opens. Log into LinkedIn. The tool detects your login automatically (polls for the `li_at` cookie), grabs all 25+ cookies with their original attributes, and writes them to `.env` as JSON.

### Scrape

```bash
bun run src/index.ts acme-corp
bun run src/index.ts acme-corp --max-posts 30
bun run src/index.ts acme-corp --max-posts 10 --no-headless
bun run src/index.ts acme-corp --output ./my-data
```

The company slug is the part after `/company/` in the LinkedIn URL. So `https://www.linkedin.com/company/acme-corp/` becomes `acme-corp`.

### CLI reference

```
bun run src/index.ts [OPTIONS] <company-slug>

  -c, --company <url>    Company URL or slug
  -o, --output <path>    Output directory (default: ./output)
  -f, --filename <name>  Output filename without extension
  -m, --max-posts <n>    Stop after n posts
  -d, --delay <ms>       Delay between scrolls (default: 2000)
  --no-headless          Show the browser window
  --verbose              More logging
  --cookies <file>       Cookies file path (default: .env)
  -h, --help             Help
```

## Output

Each run produces a JSON file in `./output/`:

```json
{
  "company": {
    "name": "acme-corp",
    "slug": "acme-corp",
    "url": "https://www.linkedin.com/company/acme-corp/posts/"
  },
  "metadata": {
    "scrapedAt": "2026-02-06T20:00:00.000Z",
    "totalPosts": 30,
    "version": "1.0.0",
    "executionTimeMs": 45000
  },
  "posts": [
    {
      "id": "urn:li:activity:1234567890",
      "url": "https://www.linkedin.com/feed/update/urn:li:activity:1234567890/",
      "text": "The actual post text goes here...",
      "author": {
        "name": "Company Name",
        "profileUrl": "/company/acme-corp/",
        "headline": "Industry description"
      },
      "publishedAt": "2026-02-01T12:00:00.000Z",
      "engagement": { "likes": 42, "comments": 5, "reposts": 3 },
      "media": { "images": [], "videos": [], "documents": [] },
      "metadata": { "scrapedAt": "2026-02-06T20:00:00.000Z", "type": "text", "isTruncated": false }
    }
  ]
}
```

## Configuration

```bash
cp .env.example .env
```

Most of this you won't need to touch. The cookie extractor handles the important part.

| Variable | Required | Default | What it does |
|----------|----------|---------|-------------|
| `LINKEDIN_COOKIES` | Yes | - | Set automatically by `extract-cookies.ts` |
| `HEADLESS` | No | `true` | Hide the browser window |
| `MAX_POSTS` | No | `0` | Post limit. 0 means no limit. |
| `SCROLL_DELAY_MS` | No | `2000` | Milliseconds between scrolls |

## When cookies expire

LinkedIn cookies die after a while. You'll know because the scraper either returns 0 posts or throws `ERR_TOO_MANY_REDIRECTS`. Fix it by running the cookie extractor again:

```bash
bun run extract-cookies.ts
```

## Project layout

```
src/
  index.ts                # Entry point
  types/index.ts          # Type definitions
  auth/                   # Cookie parsing, session validation
  browser/                # Playwright browser management
  scraper/
    scraperEngine.ts      # Orchestrates the whole run
    pageNavigator.ts      # Navigates to company page, checks auth
    scrollHandler.ts      # Infinite scroll loop
    postExtractor.ts      # Pulls data out of DOM elements
    expansionHandler.ts   # Clicks "see more" buttons
  storage/                # JSON output, deduplication
  cli/                    # Argument parsing, progress display
  utils/                  # Selectors, rate limiting, validation
extract-cookies.ts        # Cookie extraction tool
```

## Heads up

Scraping LinkedIn probably violates their terms of service. This is a research tool. What you do with it is on you.

## License

[GPL-3.0](LICENSE)
