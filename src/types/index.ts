// Type definitions for LinkedIn post scraping

/**
 * Represents a LinkedIn post with all extracted data
 */
export interface LinkedInPost {
  /**
   * Unique identifier for the post (generated from URL or content hash)
   */
  id: string;

  /**
   * LinkedIn post URL (if available)
   */
  url: string | null;

  /**
   * Full text content of the post
   */
  text: string;

  /**
   * Post author information
   */
  author: {
    /**
     * Author name
     */
    name: string;

    /**
     * Author profile URL
     */
    profileUrl: string | null;

    /**
     * Author headline/title
     */
    headline: string | null;
  };

  /**
   * Post publication date (ISO 8601 format)
   */
  publishedAt: string;

  /**
   * Engagement metrics
   */
  engagement: {
    /**
     * Number of likes/reactions
     */
    likes: number;

    /**
     * Number of comments
     */
    comments: number;

    /**
     * Number of reposts/shares
     */
    reposts: number;
  };

  /**
   * Media attachments
   */
  media: {
    /**
     * Image URLs
     */
    images: string[];

    /**
     * Video URLs
     */
    videos: string[];

    /**
     * Document URLs (PDFs, slides, etc.)
     */
    documents: string[];
  };

  /**
   * Post metadata
   */
  metadata: {
    /**
     * Timestamp when post was scraped
     */
    scrapedAt: string;

    /**
     * Post type (e.g., "article", "image", "video", "text")
     */
    type: string;

    /**
     * Whether post has "see more" expansion
     */
    isTruncated: boolean;
  };
}

/**
 * Error category types for categorizing scraper errors
 */
export type ErrorCategory =
  | 'authentication'
  | 'rate_limit'
  | 'network'
  | 'scraping'
  | 'system'
  | 'unknown';

/**
 * Progress tracking statistics during scraping
 */
export interface ProgressStats {
  /**
   * Number of posts scraped so far
   */
  postsScraped: number;

  /**
   * Total posts expected (if known)
   */
  totalPosts?: number;

  /**
   * Current scroll position
   */
  scrollPosition?: number;

  /**
   * Total scroll height
   */
  scrollHeight?: number;

  /**
   * Current action being performed
   */
  currentAction: string;

  /**
   * Elapsed time in milliseconds
   */
  elapsedMs: number;

  /**
   * Number of errors encountered
   */
  errors: number;

  /**
   * Number of warnings encountered
   */
  warnings: number;
}

/**
 * Configuration options for the scraper
 */
export interface ScraperConfig {
  /**
   * Maximum number of posts to scrape (0 = unlimited)
   */
  maxPosts: number;

  /**
   * Maximum number of scroll attempts
   */
  maxScrolls: number;

  /**
   * Delay between scrolls in milliseconds
   */
  scrollDelay: number;

  /**
   * Random jitter percentage (0-1)
   */
  jitterPercent: number;

  /**
   * Browser timeout in milliseconds
   */
  timeout: number;

  /**
   * Whether to run browser in headless mode
   */
  headless: boolean;
}

/**
 * Result of a scraping operation
 */
export interface ScraperOutput {
  /**
   * Company slug that was scraped
   */
  companySlug: string;

  /**
   * All extracted posts
   */
  posts: LinkedInPost[];

  /**
   * Scraping metadata
   */
  metadata: {
    /**
     * When scraping started
     */
    scrapedAt: string;

    /**
     * Total posts extracted
     */
    totalPosts: number;

    /**
     * Duration in milliseconds
     */
    durationMs: number;

    /**
     * Number of scrolls performed
     */
    scrollCount: number;
  };
}
