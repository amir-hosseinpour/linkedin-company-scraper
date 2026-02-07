/**
 * Error Handler with Retry Logic
 *
 * Features:
 * - Automatic retry with exponential backoff
 * - Screenshot capture on errors
 * - Detailed error logging
 * - Partial results saving
 * - Error categorization and recovery strategies
 */

import type { Page } from 'playwright';
import * as fs from 'fs';
import * as path from 'path';
import {
  ScraperError,
  isRetryableError,
  getRetryDelay,
  wrapError,
} from '../errors/ScraperError';
import type { LinkedInPost } from '../types/index';

export interface RetryConfig {
  /**
   * Maximum number of retry attempts
   * @default 3
   */
  maxRetries?: number;

  /**
   * Initial delay in milliseconds
   * @default 1000
   */
  initialDelayMs?: number;

  /**
   * Maximum delay in milliseconds
   * @default 30000
   */
  maxDelayMs?: number;

  /**
   * Backoff multiplier
   * @default 2
   */
  backoffMultiplier?: number;

  /**
   * Enable screenshot capture on errors
   * @default true
   */
  captureScreenshots?: boolean;

  /**
   * Screenshot output directory
   * @default './errors'
   */
  screenshotDir?: string;
}

export interface RetryResult<T> {
  success: boolean;
  result?: T;
  error?: Error;
  attempts: number;
}

export class ErrorHandler {
  private config: Required<RetryConfig>;

  constructor(config: RetryConfig = {}) {
    this.config = {
      maxRetries: config.maxRetries ?? 3,
      initialDelayMs: config.initialDelayMs ?? 1000,
      maxDelayMs: config.maxDelayMs ?? 30000,
      backoffMultiplier: config.backoffMultiplier ?? 2,
      captureScreenshots: config.captureScreenshots ?? true,
      screenshotDir: config.screenshotDir ?? './errors',
    };
  }

  /**
   * Execute a function with automatic retry logic
   *
   * @param fn - Async function to execute
   * @param actionName - Name of the action for logging
   * @param page - Optional Playwright page for screenshot capture
   * @returns Result of the function execution
   */
  async executeWithRetry<T>(
    fn: () => Promise<T>,
    actionName: string,
    page?: Page
  ): Promise<T> {
    let lastError: Error | undefined;
    let attempt = 0;

    while (attempt <= this.config.maxRetries) {
      try {
        if (attempt > 0) {
          console.log(`[ErrorHandler] Retry attempt ${attempt}/${this.config.maxRetries} for: ${actionName}`);
        }

        const result = await fn();

        if (attempt > 0) {
          console.log(`[ErrorHandler] Success after ${attempt} retry attempts: ${actionName}`);
        }

        return result;

      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));

        console.error(
          `[ErrorHandler] Error during ${actionName} (attempt ${attempt + 1}/${this.config.maxRetries + 1}):`,
          lastError.message
        );

        // Capture screenshot if page is provided
        if (page && this.config.captureScreenshots) {
          await this.captureErrorScreenshot(page, actionName, attempt).catch(err =>
            console.warn('[ErrorHandler] Failed to capture screenshot:', err)
          );
        }

        // Check if error is retryable
        if (!isRetryableError(lastError)) {
          console.error(`[ErrorHandler] Non-retryable error, aborting: ${lastError.message}`);
          throw wrapError(lastError);
        }

        // Check if we've exhausted retries
        if (attempt >= this.config.maxRetries) {
          console.error(
            `[ErrorHandler] Max retries (${this.config.maxRetries}) exceeded for: ${actionName}`
          );
          throw wrapError(lastError, `Failed after ${this.config.maxRetries} retries: ${actionName}`);
        }

        // Calculate delay and wait before retry
        const delay = this.calculateDelay(lastError, attempt);
        console.log(`[ErrorHandler] Waiting ${delay}ms before retry...`);
        await this.sleep(delay);

        attempt++;
      }
    }

    // This should never be reached, but TypeScript needs it
    throw wrapError(lastError ?? new Error('Unknown error'), 'Maximum retries exceeded');
  }

  /**
   * Execute with retry and return result object instead of throwing
   *
   * @param fn - Async function to execute
   * @param actionName - Name of the action
   * @param page - Optional page for screenshots
   * @returns Result object with success/failure info
   */
  async tryExecute<T>(
    fn: () => Promise<T>,
    actionName: string,
    page?: Page
  ): Promise<RetryResult<T>> {
    try {
      const result = await this.executeWithRetry(fn, actionName, page);
      return {
        success: true,
        result,
        attempts: 1, // Would need to track this in executeWithRetry
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error : new Error(String(error)),
        attempts: this.config.maxRetries + 1,
      };
    }
  }

  /**
   * Capture screenshot on error
   *
   * @param page - Playwright page
   * @param actionName - Name of the action that failed
   * @param attempt - Current attempt number
   */
  async captureErrorScreenshot(
    page: Page,
    actionName: string,
    attempt: number
  ): Promise<string | null> {
    try {
      // Ensure screenshot directory exists
      await this.ensureDirectory(this.config.screenshotDir);

      // Generate filename
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const sanitizedAction = actionName.replace(/[^a-z0-9]/gi, '_');
      const filename = `error_${sanitizedAction}_attempt${attempt}_${timestamp}.png`;
      const filepath = path.join(this.config.screenshotDir, filename);

      // Capture screenshot
      await page.screenshot({
        path: filepath,
        fullPage: true,
      });

      console.log(`[ErrorHandler] Screenshot saved: ${filepath}`);
      return filepath;

    } catch (error) {
      console.warn('[ErrorHandler] Failed to capture screenshot:', error);
      return null;
    }
  }

  /**
   * Save partial results before throwing error
   *
   * @param posts - Posts scraped so far
   * @param companySlug - Company identifier
   * @param error - Error that caused partial save
   * @param saveDir - Directory to save partial results
   */
  async savePartialResults(
    posts: LinkedInPost[],
    companySlug: string,
    error: Error,
    saveDir: string = './output'
  ): Promise<string | null> {
    try {
      if (posts.length === 0) {
        console.log('[ErrorHandler] No posts to save in partial results');
        return null;
      }

      await this.ensureDirectory(saveDir);

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const filename = `${companySlug}_partial_${timestamp}.json`;
      const filepath = path.join(saveDir, filename);

      const partialData = {
        status: 'partial',
        error: {
          message: error.message,
          name: error.name,
          category: (error as any).category ?? 'unknown',
        },
        company: {
          slug: companySlug,
        },
        metadata: {
          savedAt: new Date().toISOString(),
          totalPosts: posts.length,
          partial: true,
        },
        posts,
      };

      await fs.promises.writeFile(
        filepath,
        JSON.stringify(partialData, null, 2),
        'utf-8'
      );

      console.log(
        `[ErrorHandler] Saved ${posts.length} partial results to: ${filepath}`
      );

      return filepath;

    } catch (saveError) {
      console.error('[ErrorHandler] Failed to save partial results:', saveError);
      return null;
    }
  }

  /**
   * Calculate retry delay with exponential backoff
   */
  private calculateDelay(error: Error, attempt: number): number {
    // Check if error specifies a retry delay
    const errorDelay = getRetryDelay(error, attempt);
    if (errorDelay > 0) {
      return Math.min(errorDelay, this.config.maxDelayMs);
    }

    // Exponential backoff
    const delay = this.config.initialDelayMs * Math.pow(this.config.backoffMultiplier, attempt);
    return Math.min(delay, this.config.maxDelayMs);
  }

  /**
   * Ensure directory exists
   */
  private async ensureDirectory(dirPath: string): Promise<void> {
    try {
      await fs.promises.mkdir(dirPath, { recursive: true });
    } catch (error) {
      // Ignore error if directory already exists
      if ((error as any).code !== 'EEXIST') {
        throw error;
      }
    }
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get configuration
   */
  getConfig(): Required<RetryConfig> {
    return { ...this.config };
  }
}

/**
 * Create error handler with LinkedIn-optimized settings
 */
export function createLinkedInErrorHandler(): ErrorHandler {
  return new ErrorHandler({
    maxRetries: 3,
    initialDelayMs: 2000,
    maxDelayMs: 30000,
    backoffMultiplier: 2,
    captureScreenshots: true,
    screenshotDir: './errors',
  });
}

/**
 * Wrapper function for easy retry execution
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  actionName: string,
  config?: RetryConfig
): Promise<T> {
  const handler = new ErrorHandler(config);
  return handler.executeWithRetry(fn, actionName);
}
