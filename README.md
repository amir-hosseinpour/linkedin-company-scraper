# LinkedIn Company Posts Scraper

A Playwright-based tool that scrapes posts from LinkedIn company pages. Extracts post text, author info, engagement metrics, media URLs, and timestamps into structured JSON.

## Features

- Cookie-based authentication (no API keys needed)
- Automatic cookie extraction tool (opens browser, auto-detects login)
- Infinite scroll handling with configurable limits
- "See more" expansion for truncated posts
- Deduplication and validation
- Resilient text extraction with multi-selector fallbacks
- Rate limiting with human-like jitter
- Headless or visible browser modes
- Structured JSON output with metadata

## Requirements

- [Bun](https://bun.sh) runtime
- Chromium (installed automatically via Playwright)
- A LinkedIn account

## Installation

```bash
git clone https://github.com/YOUR_USERNAME/linkedin-company-scraper.git
cd linkedin-company-scraper
bun install
bunx playwright install chromium
```

## Quick Start

### 1. Extract LinkedIn Cookies

The scraper needs your LinkedIn session cookies. Run the extractor -- it opens a browser, you log in, and it saves your cookies automatically:

```bash
bun run extract-cookies.ts
```

This creates/updates a `.env` file with your cookies in JSON format (preserving httpOnly/secure/sameSite attributes).

### 2. Scrape Posts

```bash
# Scrape posts from a company
bun run src/index.ts acme-corp

# Limit to 30 posts
bun run src/index.ts acme-corp --max-posts 30

# Visible browser (useful for debugging)
bun run src/index.ts acme-corp --max-posts 10 --no-headless

# Custom output directory
bun run src/index.ts acme-corp --output ./my-data
```

## CLI Options

```
USAGE:
  bun run src/index.ts [OPTIONS] <company-slug>

ARGUMENTS:
  <company-slug>         LinkedIn company URL or slug

OPTIONS:
  -c, --company <url>    Company URL or slug (alternative to positional arg)
  -o, --output <path>    Output directory (default: ./output)
  -f, --filename <name>  Custom output filename (without extension)
  -m, --max-posts <n>    Maximum posts to scrape (default: unlimited)
  -d, --delay <ms>       Delay between actions in ms (default: 2000)
  --cookies <file>       Path to cookies file (default: from .env)
  --no-headless          Show the browser window
  --verbose              Enable verbose logging
  -h, --help             Show help
```

## Output Format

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
      "text": "Full post text content...",
      "author": {
        "name": "Company Name",
        "profileUrl": "/company/acme-corp/",
        "headline": "Industry description"
      },
      "publishedAt": "2026-02-01T12:00:00.000Z",
      "engagement": {
        "likes": 42,
        "comments": 5,
        "reposts": 3
      },
      "media": {
        "images": [],
        "videos": [],
        "documents": []
      },
      "metadata": {
        "scrapedAt": "2026-02-06T20:00:00.000Z",
        "type": "text",
        "isTruncated": false
      }
    }
  ]
}
```

## Configuration

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `LINKEDIN_COOKIES` | Yes | - | Session cookies (set by `extract-cookies.ts`) |
| `COMPANY_URL` | No | - | Default company to scrape |
| `HEADLESS` | No | `true` | Run browser in headless mode |
| `MAX_POSTS` | No | `0` (unlimited) | Maximum posts to extract |
| `SCROLL_DELAY_MS` | No | `2000` | Delay between scroll actions |
| `MAX_SCROLL_ATTEMPTS` | No | `100` | Maximum scroll attempts |

## Cookie Expiration

LinkedIn cookies expire periodically. If you see `ERR_TOO_MANY_REDIRECTS` or the scraper returns 0 posts, re-run:

```bash
bun run extract-cookies.ts
```

## Project Structure

```
src/
  index.ts              # Main entry point
  types/index.ts        # TypeScript type definitions
  auth/
    authHandler.ts      # Authentication management
    cookieParser.ts     # Cookie parsing (string + JSON formats)
  browser/
    browserManager.ts   # Playwright browser lifecycle
  scraper/
    scraperEngine.ts    # Main scraping orchestrator
    pageNavigator.ts    # LinkedIn page navigation
    scrollHandler.ts    # Infinite scroll logic
    postExtractor.ts    # DOM element -> post data
    expansionHandler.ts # "See more" button clicking
  storage/
    storageManager.ts   # JSON file output
    deduplication.ts    # Post deduplication
  cli/
    argsParser.ts       # CLI argument parsing
    progressDisplay.ts  # Progress output
    summaryReporter.ts  # Summary report
  utils/
    selectors.ts        # LinkedIn CSS selectors
    validation.ts       # Post data validation
    errorHandler.ts     # Error handling utilities
    rateLimiter.ts      # Rate limiting
    humanBehavior.ts    # Anti-detection delays
    logger.ts           # Logging
  errors/
    ScraperError.ts     # Custom error classes
extract-cookies.ts      # Cookie extraction tool
```

## Disclaimer

This tool is for educational and research purposes. Scraping LinkedIn may violate their Terms of Service. Use responsibly and at your own risk.

## License

[GNU General Public License v3.0](LICENSE)
