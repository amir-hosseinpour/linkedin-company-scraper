/**
 * Human Behavior Simulation
 *
 * Simulates human-like interactions to avoid bot detection:
 * - Random delays between actions
 * - Natural mouse movement patterns
 * - Realistic scrolling behavior
 * - Random pauses and "thinking" time
 */

import type { Page } from 'playwright';

export interface HumanBehaviorConfig {
  /**
   * Minimum delay in milliseconds for random waits
   * @default 500
   */
  minDelayMs?: number;

  /**
   * Maximum delay in milliseconds for random waits
   * @default 3000
   */
  maxDelayMs?: number;

  /**
   * Enable mouse movement simulation
   * @default true
   */
  enableMouseMovement?: boolean;

  /**
   * Enable random reading pauses
   * @default true
   */
  enableReadingPauses?: boolean;
}

export class HumanBehavior {
  private config: Required<HumanBehaviorConfig>;

  constructor(config: HumanBehaviorConfig = {}) {
    this.config = {
      minDelayMs: config.minDelayMs ?? 500,
      maxDelayMs: config.maxDelayMs ?? 3000,
      enableMouseMovement: config.enableMouseMovement ?? true,
      enableReadingPauses: config.enableReadingPauses ?? true,
    };
  }

  /**
   * Generate a random delay within configured range
   * @returns Delay in milliseconds
   */
  getRandomDelay(): number {
    return Math.floor(
      Math.random() * (this.config.maxDelayMs - this.config.minDelayMs) +
      this.config.minDelayMs
    );
  }

  /**
   * Wait for a random duration to simulate human reading/thinking
   */
  async randomWait(): Promise<void> {
    const delay = this.getRandomDelay();
    console.log(`[HumanBehavior] Waiting ${delay}ms (random delay)`);
    await this.sleep(delay);
  }

  /**
   * Simulate human-like scrolling behavior
   * Scrolls in smaller increments with pauses, rather than instant jumps
   *
   * @param page - Playwright page instance
   * @param targetY - Target Y position to scroll to (optional, defaults to bottom)
   */
  async humanScroll(page: Page, targetY?: number): Promise<void> {
    const scrollHeight = await page.evaluate(() => {
      return document.documentElement.scrollHeight;
    });

    const currentY = await page.evaluate(() => window.scrollY);
    const target = targetY ?? scrollHeight;

    // Calculate number of scroll steps (5-10 steps)
    const steps = Math.floor(Math.random() * 6) + 5;
    const stepSize = (target - currentY) / steps;

    console.log(
      `[HumanBehavior] Scrolling from ${currentY}px to ${target}px in ${steps} steps`
    );

    for (let i = 0; i < steps; i++) {
      const nextY = currentY + stepSize * (i + 1);

      await page.evaluate((y) => {
        window.scrollTo({
          top: y,
          behavior: 'smooth',
        });
      }, nextY);

      // Random pause between scroll steps (100-500ms)
      const pauseMs = Math.floor(Math.random() * 400) + 100;
      await this.sleep(pauseMs);
    }

    // Final pause after scrolling completes
    await this.sleep(this.getRandomDelay() / 2);
  }

  /**
   * Simulate natural mouse movement across the page
   * Moves mouse in a curved path to a random position
   *
   * @param page - Playwright page instance
   */
  async simulateMouseMovement(page: Page): Promise<void> {
    if (!this.config.enableMouseMovement) {
      return;
    }

    // Get viewport size
    const viewport = page.viewportSize();
    if (!viewport) {
      return;
    }

    // Generate random target position (avoid edges)
    const targetX = Math.floor(Math.random() * (viewport.width * 0.8)) + (viewport.width * 0.1);
    const targetY = Math.floor(Math.random() * (viewport.height * 0.8)) + (viewport.height * 0.1);

    console.log(
      `[HumanBehavior] Moving mouse to (${targetX}, ${targetY})`
    );

    // Move mouse in steps to create curved path
    const steps = Math.floor(Math.random() * 5) + 5; // 5-10 steps

    for (let i = 0; i <= steps; i++) {
      const progress = i / steps;

      // Add some curve to the movement using easing function
      const easedProgress = this.easeInOutCubic(progress);

      // Calculate intermediate position with slight randomness
      const currentX = targetX * easedProgress + (Math.random() - 0.5) * 10;
      const currentY = targetY * easedProgress + (Math.random() - 0.5) * 10;

      await page.mouse.move(currentX, currentY);

      // Small delay between movements
      await this.sleep(Math.floor(Math.random() * 50) + 10);
    }
  }

  /**
   * Simulate reading pause - longer delay as if user is reading content
   * Duration varies based on content length simulation
   *
   * @param contentLength - Approximate content length (affects pause duration)
   */
  async simulateReadingPause(contentLength: number = 1000): Promise<void> {
    if (!this.config.enableReadingPauses) {
      return;
    }

    // Base reading time: ~200 words per minute
    // Assume average 5 characters per word
    const wordsApprox = contentLength / 5;
    const readingTimeMs = (wordsApprox / 200) * 60 * 1000;

    // Add randomness (50%-150% of calculated time)
    const randomFactor = Math.random() + 0.5;
    const adjustedTime = Math.min(
      readingTimeMs * randomFactor,
      this.config.maxDelayMs
    );

    const finalDelay = Math.max(adjustedTime, this.config.minDelayMs);

    console.log(
      `[HumanBehavior] Simulating reading pause: ${Math.round(finalDelay)}ms`
    );

    await this.sleep(finalDelay);
  }

  /**
   * Simulate hovering over an element before interacting with it
   *
   * @param page - Playwright page instance
   * @param selector - CSS selector of element to hover
   */
  async hoverElement(page: Page, selector: string): Promise<void> {
    try {
      const element = await page.locator(selector).first();

      if (await element.isVisible()) {
        const box = await element.boundingBox();

        if (box) {
          // Move to center of element with slight random offset
          const offsetX = (Math.random() - 0.5) * 20;
          const offsetY = (Math.random() - 0.5) * 20;

          await page.mouse.move(
            box.x + box.width / 2 + offsetX,
            box.y + box.height / 2 + offsetY
          );

          // Pause briefly after hovering
          await this.sleep(Math.floor(Math.random() * 300) + 100);
        }
      }
    } catch (error) {
      // Silently fail if element not found or not visible
      console.warn(`[HumanBehavior] Could not hover element ${selector}:`, error);
    }
  }

  /**
   * Perform a random action to simulate human browsing
   * Can include: mouse movement, small scroll, pause, etc.
   *
   * @param page - Playwright page instance
   */
  async performRandomAction(page: Page): Promise<void> {
    const actions = [
      () => this.simulateMouseMovement(page),
      () => this.randomWait(),
      () => this.smallRandomScroll(page),
    ];

    // Pick a random action
    const action = actions[Math.floor(Math.random() * actions.length)];
    await action();
  }

  /**
   * Perform a small random scroll (up or down)
   *
   * @param page - Playwright page instance
   */
  private async smallRandomScroll(page: Page): Promise<void> {
    const currentY = await page.evaluate(() => window.scrollY);
    const scrollDelta = (Math.random() - 0.5) * 200; // -100 to +100 pixels

    await page.evaluate((delta) => {
      window.scrollBy({
        top: delta,
        behavior: 'smooth',
      });
    }, scrollDelta);

    await this.sleep(300);
  }

  /**
   * Easing function for smooth animations (cubic ease-in-out)
   */
  private easeInOutCubic(t: number): number {
    return t < 0.5
      ? 4 * t * t * t
      : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  /**
   * Sleep for specified milliseconds
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Create a human behavior simulator with LinkedIn-optimized settings
 */
export function createLinkedInHumanBehavior(): HumanBehavior {
  return new HumanBehavior({
    minDelayMs: 800,        // Minimum 800ms delay
    maxDelayMs: 3000,       // Maximum 3s delay
    enableMouseMovement: true,
    enableReadingPauses: true,
  });
}
