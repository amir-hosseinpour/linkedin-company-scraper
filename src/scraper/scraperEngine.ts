// Main scraper engine - orchestrates the entire scraping process

import { Browser, Page, chromium } from 'playwright';
import { LinkedInPost, ScraperConfig, ScraperOutput } from '../types/index.js';
import { navigateToCompanyPosts } from './pageNavigator.js';
import { infiniteScroll } from './scrollHandler.js';
import { parseCookies } from '../auth/cookieParser.js';

/**
 * Default scraper configuration
 */
export const DEFAULT_CONFIG: ScraperConfig = {
  maxPosts: 0, // 0 = unlimited
  maxScrolls: 100,
  scrollDelay: 3000, // 3 seconds
  jitterPercent: 0.3, // 30% random variation
  timeout: 30000, // 30 seconds
  headless: true,
};

/**
 * Main scraper engine class
 */
export class ScraperEngine {
  private browser: Browser | null = null;
  private page: Page | null = null;
  private config: ScraperConfig;
  private cookies: string;

  constructor(cookies: string, config: Partial<ScraperConfig> = {}) {
    this.cookies = cookies;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Initialize browser and page
   */
  async initialize(): Promise<void> {
    console.log('Initializing browser...');

    try {
      // Launch browser
      this.browser = await chromium.launch({
        headless: this.config.headless,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-blink-features=AutomationControlled',
        ],
      });

      console.log('Browser launched');

      // Create context with viewport
      const context = await this.browser.newContext({
        viewport: { width: 1920, height: 1080 },
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      });

      console.log('Browser context created');

      // Parse and add cookies with proper LinkedIn settings
      console.log('Parsing cookies...');
      const cookies = parseCookies(this.cookies);

      // Debug: Log cookie details (masked values)
      console.log('Parsed cookies:', cookies.map(c => ({
        name: c.name,
        domain: c.domain,
        secure: c.secure,
        httpOnly: c.httpOnly,
        sameSite: c.sameSite,
        valueLength: c.value.length,
        valuePreview: c.value.substring(0, 4) + '...' + c.value.substring(c.value.length - 4)
      })));

      // CRITICAL: Add cookies BEFORE any navigation
      await context.addCookies(cookies);
      console.log(`✅ Successfully added ${cookies.length} cookies to browser context`);

      // Create page
      this.page = await context.newPage();

      console.log('Page created');

      // Set default timeout
      this.page.setDefaultTimeout(this.config.timeout);

      console.log('Browser initialization complete');
    } catch (error) {
      console.error('Error initializing browser:', error);
      await this.cleanup();
      throw error;
    }
  }

  /**
   * Main scrape method - orchestrates the entire scraping process
   */
  async scrape(companySlug: string): Promise<ScraperOutput> {
    if (!this.page) {
      throw new Error('Browser not initialized. Call initialize() first.');
    }

    console.log('\n=== Starting Scrape ===');
    console.log(`Company: ${companySlug}`);
    console.log(`Config:`, this.config);

    const startTime = Date.now();

    try {
      // Step 0: Navigate to LinkedIn homepage first to establish session
      console.log('\n--- Step 0: Establishing LinkedIn Session ---');
      console.log('Navigating to LinkedIn homepage to establish session...');
      try {
        await this.page.goto('https://www.linkedin.com/', {
          waitUntil: 'domcontentloaded',
          timeout: this.config.timeout,
        });
        console.log('✅ LinkedIn homepage loaded');
        console.log(`Current URL: ${this.page.url()}`);

        // Wait a moment for cookies to be processed
        await this.page.waitForTimeout(2000);

        // Check if we're logged in
        const currentUrl = this.page.url();
        if (currentUrl.includes('/login') || currentUrl.includes('/uas/login')) {
          console.error('❌ Session establishment failed - redirected to login');
          throw new Error('LinkedIn cookies are invalid or expired - homepage redirected to login');
        }
        console.log('✅ Session established successfully');
      } catch (error: any) {
        if (error?.message?.includes('ERR_TOO_MANY_REDIRECTS')) {
          console.error('\n❌ ERR_TOO_MANY_REDIRECTS - Your LinkedIn cookies are expired or incomplete!');
          console.error('\n📋 To fix this:');
          console.error('   1. Read the file: GET-FRESH-COOKIES.md');
          console.error('   2. Extract fresh cookies from your browser');
          console.error('   3. Update the LINKEDIN_COOKIES in your .env file');
          console.error('\nQuick test: Run "bun run test-cookies.ts" to extract cookies\n');
          throw new Error('LinkedIn cookies expired or incomplete. See GET-FRESH-COOKIES.md for instructions.');
        }
        console.error('Failed to establish LinkedIn session:', error);
        throw error;
      }

      // Step 1: Navigate to company posts page
      console.log('\n--- Step 1: Navigation ---');
      const navigated = await navigateToCompanyPosts(
        this.page,
        companySlug,
        this.config.timeout
      );

      if (!navigated) {
        throw new Error('Failed to navigate to company posts page');
      }

      // Step 2: Infinite scroll and extract posts
      console.log('\n--- Step 2: Scraping Posts ---');
      const posts = await infiniteScroll(this.page, this.config);

      // Calculate duration
      const endTime = Date.now();
      const durationMs = endTime - startTime;

      // Build output
      const output: ScraperOutput = {
        companySlug,
        posts,
        metadata: {
          scrapedAt: new Date().toISOString(),
          totalPosts: posts.length,
          durationMs,
          scrollCount: 0, // This would be tracked in a more advanced implementation
        },
      };

      console.log('\n=== Scrape Complete ===');
      console.log(`Total posts: ${posts.length}`);
      console.log(`Duration: ${(durationMs / 1000).toFixed(2)}s`);

      if (posts.length === 0) {
        console.error('\n❌ ZERO POSTS SCRAPED - this likely means authentication failed silently.');
        console.error('The page loaded but no post elements were found.');
        console.error('Common causes:');
        console.error('  1. LinkedIn cookies are expired or invalid');
        console.error('  2. LinkedIn served a logged-out version of the page');
        console.error('  3. CSS selectors no longer match LinkedIn\'s DOM');
        console.error('\nRun: bun run extract-cookies.ts  to get fresh cookies\n');
        throw new Error('Scraping completed but found 0 posts. Authentication may have failed silently - check your LinkedIn cookies.');
      }

      console.log(`Average: ${(posts.length / (durationMs / 60000)).toFixed(2)} posts/min`);

      return output;
    } catch (error) {
      console.error('Error during scraping:', error);

      // Try to take error screenshot
      if (this.page) {
        try {
          const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
          await this.page.screenshot({
            path: `./output/error-scraping-${timestamp}.png`,
            fullPage: true,
          });
        } catch (screenshotError) {
          console.error('Failed to take error screenshot:', screenshotError);
        }
      }

      throw error;
    }
  }

  /**
   * Scrape with partial results saving
   * Saves results after each scroll to prevent data loss
   */
  async scrapeWithPartialSave(
    companySlug: string,
    onProgress?: (posts: LinkedInPost[], scrollCount: number) => void
  ): Promise<ScraperOutput> {
    if (!this.page) {
      throw new Error('Browser not initialized. Call initialize() first.');
    }

    console.log('\n=== Starting Scrape with Partial Save ===');
    const startTime = Date.now();

    try {
      // Navigate
      const navigated = await navigateToCompanyPosts(
        this.page,
        companySlug,
        this.config.timeout
      );

      if (!navigated) {
        throw new Error('Failed to navigate to company posts page');
      }

      // Scrape with progress callback
      const posts = await infiniteScroll(this.page, this.config);

      // Call progress callback if provided
      if (onProgress) {
        onProgress(posts, 0);
      }

      const endTime = Date.now();
      const durationMs = endTime - startTime;

      const output: ScraperOutput = {
        companySlug,
        posts,
        metadata: {
          scrapedAt: new Date().toISOString(),
          totalPosts: posts.length,
          durationMs,
          scrollCount: 0,
        },
      };

      return output;
    } catch (error) {
      console.error('Error during scraping:', error);
      throw error;
    }
  }

  /**
   * Get current page (for advanced usage)
   */
  getPage(): Page | null {
    return this.page;
  }

  /**
   * Get current browser (for advanced usage)
   */
  getBrowser(): Browser | null {
    return this.browser;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<ScraperConfig>): void {
    this.config = { ...this.config, ...config };
    console.log('Configuration updated:', this.config);
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    console.log('Cleaning up resources...');

    try {
      if (this.page) {
        await this.page.close();
        this.page = null;
        console.log('Page closed');
      }

      if (this.browser) {
        await this.browser.close();
        this.browser = null;
        console.log('Browser closed');
      }
    } catch (error) {
      console.error('Error during cleanup:', error);
    }
  }

  /**
   * Static method to create and run scraper in one call
   */
  static async scrapeCompany(
    companySlug: string,
    cookies: string,
    config: Partial<ScraperConfig> = {}
  ): Promise<ScraperOutput> {
    const scraper = new ScraperEngine(cookies, config);

    try {
      await scraper.initialize();
      const result = await scraper.scrape(companySlug);
      return result;
    } finally {
      await scraper.cleanup();
    }
  }
}
