/**
 * Rate Limiter with Jitter and Exponential Backoff
 *
 * Implements intelligent request pacing to avoid detection and rate limiting:
 * - Configurable base delays between actions
 * - Random jitter to simulate human behavior
 * - Exponential backoff on errors
 * - Tracking of retry attempts and delay adjustments
 */

export interface RateLimiterConfig {
  /**
   * Base delay in milliseconds between actions
   * @default 2000
   */
  baseDelayMs?: number;

  /**
   * Maximum delay in milliseconds (cap for exponential backoff)
   * @default 30000
   */
  maxDelayMs?: number;

  /**
   * Jitter percentage (0-1) to add randomness to delays
   * @default 0.3 (30%)
   */
  jitterFactor?: number;

  /**
   * Exponential backoff multiplier
   * @default 2
   */
  backoffMultiplier?: number;

  /**
   * Maximum number of retry attempts before giving up
   * @default 3
   */
  maxRetries?: number;
}

export class RateLimiter {
  private config: Required<RateLimiterConfig>;
  private currentDelay: number;
  private retryCount: number = 0;
  private lastRequestTime: number = 0;

  constructor(config: RateLimiterConfig = {}) {
    this.config = {
      baseDelayMs: config.baseDelayMs ?? 2000,
      maxDelayMs: config.maxDelayMs ?? 30000,
      jitterFactor: config.jitterFactor ?? 0.3,
      backoffMultiplier: config.backoffMultiplier ?? 2,
      maxRetries: config.maxRetries ?? 3,
    };
    this.currentDelay = this.config.baseDelayMs;
  }

  /**
   * Wait for the appropriate delay before the next action
   * Applies jitter to make timing more human-like
   */
  async waitForNextAction(): Promise<void> {
    const now = Date.now();
    const timeSinceLastRequest = now - this.lastRequestTime;

    // Calculate delay with jitter
    const jitteredDelay = this.applyJitter(this.currentDelay);

    // If not enough time has passed, wait for the remaining duration
    const remainingDelay = Math.max(0, jitteredDelay - timeSinceLastRequest);

    if (remainingDelay > 0) {
      await this.sleep(remainingDelay);
    }

    this.lastRequestTime = Date.now();
  }

  /**
   * Apply exponential backoff after an error
   * Increases delay exponentially up to maxDelayMs
   */
  applyBackoff(): void {
    this.retryCount++;

    if (this.retryCount > this.config.maxRetries) {
      throw new Error(
        `Maximum retry attempts (${this.config.maxRetries}) exceeded`
      );
    }

    // Calculate new delay with exponential backoff
    this.currentDelay = Math.min(
      this.currentDelay * this.config.backoffMultiplier,
      this.config.maxDelayMs
    );

    console.log(
      `[RateLimiter] Applied backoff. Retry ${this.retryCount}/${this.config.maxRetries}, ` +
      `new delay: ${this.currentDelay}ms`
    );
  }

  /**
   * Reset the rate limiter to initial state after successful operation
   */
  reset(): void {
    this.currentDelay = this.config.baseDelayMs;
    this.retryCount = 0;
  }

  /**
   * Get current retry count
   */
  getRetryCount(): number {
    return this.retryCount;
  }

  /**
   * Get current delay value
   */
  getCurrentDelay(): number {
    return this.currentDelay;
  }

  /**
   * Check if max retries have been reached
   */
  hasReachedMaxRetries(): boolean {
    return this.retryCount >= this.config.maxRetries;
  }

  /**
   * Apply jitter to a delay value
   * Adds random variation within ±jitterFactor percentage
   *
   * @param delay - Base delay in milliseconds
   * @returns Jittered delay value
   */
  private applyJitter(delay: number): number {
    const jitterRange = delay * this.config.jitterFactor;
    const jitter = (Math.random() * 2 - 1) * jitterRange; // Random value between -jitterRange and +jitterRange
    return Math.max(0, Math.round(delay + jitter));
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Execute a function with automatic rate limiting and retry logic
   *
   * @param fn - Async function to execute
   * @param actionName - Name of the action for logging
   * @returns Result of the function execution
   */
  async executeWithRateLimit<T>(
    fn: () => Promise<T>,
    actionName: string = 'action'
  ): Promise<T> {
    while (true) {
      try {
        await this.waitForNextAction();

        console.log(`[RateLimiter] Executing: ${actionName}`);
        const result = await fn();

        // Success - reset backoff
        this.reset();
        return result;

      } catch (error) {
        console.error(`[RateLimiter] Error during ${actionName}:`, error);

        if (this.hasReachedMaxRetries()) {
          throw new Error(
            `Failed to execute ${actionName} after ${this.config.maxRetries} retries: ${error}`
          );
        }

        this.applyBackoff();
        console.log(
          `[RateLimiter] Retrying ${actionName} after backoff delay...`
        );
      }
    }
  }
}

/**
 * Create a rate limiter with default LinkedIn-safe settings
 */
export function createLinkedInRateLimiter(): RateLimiter {
  return new RateLimiter({
    baseDelayMs: 2000,      // 2 seconds base delay
    maxDelayMs: 30000,      // 30 seconds max delay
    jitterFactor: 0.3,      // 30% jitter
    backoffMultiplier: 2,   // Double delay on each retry
    maxRetries: 3,          // 3 retry attempts
  });
}
