/**
 * LinkedIn Company Posts Scraper - Main Entry Point
 *
 * This is the main entry point that orchestrates the entire scraping process:
 * 1. Parse command-line arguments
 * 2. Initialize components (browser, storage, rate limiter)
 * 3. Execute scraping with progress display
 * 4. Handle errors and save results
 * 5. Display summary report
 */

import { parseArgs, extractCompanySlug, buildCompanyUrl } from './cli/argsParser';
import { createProgressDisplay } from './cli/progressDisplay';
import { buildSummary, displaySummary } from './cli/summaryReporter';
import { createStorageManager } from './storage/storageManager';
import { Deduplicator } from './storage/deduplication';
import { validateAndClean } from './utils/validation';
import { createLinkedInRateLimiter } from './utils/rateLimiter';
import { createLinkedInHumanBehavior } from './utils/humanBehavior';
import { createLinkedInErrorHandler } from './utils/errorHandler';
import { ScraperError, AuthenticationError } from './errors/ScraperError';
import { ScraperEngine } from './scraper/scraperEngine';
import { BrowserManager } from './browser/browserManager';
import { AuthHandler } from './auth/authHandler';
import type { LinkedInPost, ProgressStats } from './types/index';

/**
 * Main application entry point
 */
async function main(): Promise<void> {
  const startTime = new Date();
  let outputFilepath = '';
  let scrapedPosts: LinkedInPost[] = [];
  let companySlug = '';
  let companyName = '';

  try {
    // Parse command-line arguments
    const args = parseArgs(process.argv.slice(2));

    // Extract company slug from URL or direct input
    companySlug = extractCompanySlug(args.companyUrl);
    companyName = companySlug; // Will be updated from actual page data
    const companyUrl = buildCompanyUrl(companySlug);

    // Initialize components
    const progressDisplay = createProgressDisplay(args.verbose);
    const storageManager = createStorageManager({
      outputDir: args.outputPath,
      filename: args.filename,
      prettyPrint: true,
    });
    const deduplicator = new Deduplicator();
    const rateLimiter = createLinkedInRateLimiter();
    const humanBehavior = createLinkedInHumanBehavior();
    const errorHandler = createLinkedInErrorHandler();

    // Display startup message
    progressDisplay.start(companyName);
    progressDisplay.status(`Target URL: ${companyUrl}`, 'info');
    progressDisplay.status(`Output directory: ${args.outputPath}`, 'info');

    if (args.maxPosts) {
      progressDisplay.status(`Max posts limit: ${args.maxPosts}`, 'info');
    }

    progressDisplay.status('Headless mode: ' + (args.headless ? 'enabled' : 'disabled'), 'info');

    // Check output directory write access
    const hasWriteAccess = await storageManager.checkWriteAccess();
    if (!hasWriteAccess) {
      throw new ScraperError(
        `Cannot write to output directory: ${args.outputPath}`,
        'system'
      );
    }

    progressDisplay.status('Output directory is writable', 'success');
    progressDisplay.status('Initializing scraper components...', 'info');

    // Initialize browser manager
    const browserManager = new BrowserManager({
      config: {
        headless: args.headless,
      },
      enableStealth: true,
    });

    // Load cookies from environment
    const cookiesEnv = process.env.LINKEDIN_COOKIES;
    if (!cookiesEnv) {
      throw new AuthenticationError(
        'LINKEDIN_COOKIES environment variable is not set. Please add your LinkedIn session cookies to the .env file.',
        { code: 'MISSING_COOKIES' }
      );
    }

    // Initialize scraper engine with cookies and config
    const scraperEngine = new ScraperEngine(cookiesEnv, {
      maxPosts: args.maxPosts || 0,
      maxScrolls: 50,
      scrollDelay: 2000,
      jitterPercent: 0.3,
      timeout: 30000,
      headless: args.headless,
    });

    progressDisplay.status('Browser and scraper initialized', 'success');
    progressDisplay.status('Initializing browser and navigating to LinkedIn...', 'info');

    // Initialize browser and scrape posts
    try {
      await scraperEngine.initialize();
      progressDisplay.status('Starting scraping process...', 'info');

      const result = await scraperEngine.scrape(companySlug);

      // Store scraped posts directly
      scrapedPosts = result.posts;

      // Update company name from scraped data if available
      companyName = result.companySlug;

    } finally {
      // Always close browser
      await scraperEngine.cleanup();
      progressDisplay.status('Browser closed', 'info');
    }

    progressDisplay.status(`Scraped ${scrapedPosts.length} posts`, 'success');

    // Deduplicate posts
    progressDisplay.status('Deduplicating posts...', 'info');
    const { uniquePosts, stats: dedupeStats } = deduplicator.deduplicate(scrapedPosts);
    scrapedPosts = uniquePosts;

    if (dedupeStats.duplicates > 0) {
      progressDisplay.status(
        `Removed ${dedupeStats.duplicates} duplicate posts`,
        'success'
      );
    }

    // Validate posts
    progressDisplay.status('Validating post data...', 'info');
    const validPosts = validateAndClean(scrapedPosts);
    const invalidCount = scrapedPosts.length - validPosts.length;

    if (invalidCount > 0) {
      progressDisplay.status(
        `Filtered out ${invalidCount} invalid posts`,
        'warning'
      );
    }

    scrapedPosts = validPosts;

    // Save results
    progressDisplay.status('Saving results to file...', 'info');

    outputFilepath = await storageManager.savePosts(
      scrapedPosts,
      companySlug,
      companyName,
      {
        startTime,
        endTime: new Date(),
        totalPosts: scrapedPosts.length,
        version: '1.0.0',
      }
    );

    progressDisplay.status(`Results saved to: ${outputFilepath}`, 'success');

    // Display completion summary
    const endTime = new Date();

    const stats: ProgressStats = {
      postsScraped: scrapedPosts.length,
      currentAction: 'Complete',
      elapsedMs: endTime.getTime() - startTime.getTime(),
      errors: 0,
      warnings: invalidCount,
    };

    progressDisplay.complete(stats);

    // Display detailed summary report
    const summary = buildSummary(
      companyName,
      companySlug,
      scrapedPosts,
      startTime,
      endTime,
      outputFilepath,
      {
        duplicatesRemoved: dedupeStats.duplicates,
        invalidPosts: invalidCount,
        errors: 0,
        warnings: invalidCount,
      }
    );

    displaySummary(summary);

    // Exit successfully
    process.exit(0);

  } catch (error) {
    // Handle errors
    const progressDisplay = createProgressDisplay();

    if (error instanceof ScraperError) {
      progressDisplay.error(error.getUserMessage(), error);
    } else if (error instanceof Error) {
      progressDisplay.error(error.message, error);
    } else {
      progressDisplay.error('An unknown error occurred', undefined);
    }

    // Save partial results if any posts were scraped
    if (scrapedPosts.length > 0) {
      try {
        const errorHandler = createLinkedInErrorHandler();
        const partialPath = await errorHandler.savePartialResults(
          scrapedPosts,
          companySlug,
          error instanceof Error ? error : new Error(String(error)),
          './output'
        );

        if (partialPath) {
          console.log(`\n💾 Partial results saved to: ${partialPath}`);
        }
      } catch (saveError) {
        console.error('Failed to save partial results:', saveError);
      }
    }

    // Exit with error code
    process.exit(1);
  }
}


// Run main function
main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
