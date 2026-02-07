/**
 * Anti-Detection Utilities
 *
 * Provides helpers to avoid bot detection through randomized timing,
 * realistic human-like behavior patterns, and browser fingerprint randomization.
 */

import type { Page } from 'playwright';

/**
 * Generate random delay within a range
 *
 * @param min - Minimum delay in milliseconds
 * @param max - Maximum delay in milliseconds
 * @returns Random delay value
 */
export function randomDelay(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Sleep for a random duration within a range
 * Simulates human-like pauses between actions
 *
 * @param min - Minimum delay in milliseconds
 * @param max - Maximum delay in milliseconds
 * @returns Promise that resolves after the delay
 */
export async function sleep(min: number, max: number): Promise<void> {
  const delay = randomDelay(min, max);
  return new Promise(resolve => setTimeout(resolve, delay));
}

/**
 * Generate realistic scroll delay
 * Human scrolling is not constant - varies between fast and slow
 *
 * @param baseDelay - Base delay in milliseconds (default: 2000)
 * @param variance - Variance percentage (default: 0.3 = 30%)
 * @returns Randomized delay in milliseconds
 */
export function getScrollDelay(baseDelay: number = 2000, variance: number = 0.3): number {
  const minDelay = baseDelay * (1 - variance);
  const maxDelay = baseDelay * (1 + variance);
  return randomDelay(Math.floor(minDelay), Math.floor(maxDelay));
}

/**
 * Perform human-like scroll on page
 * Scrolls in increments with random pauses to mimic human behavior
 *
 * @param page - Playwright page instance
 * @param targetY - Target scroll position (default: scroll to bottom)
 * @param steps - Number of scroll steps (default: 3-5 random)
 */
export async function humanLikeScroll(
  page: Page,
  targetY?: number,
  steps?: number
): Promise<void> {
  const scrollSteps = steps || randomDelay(3, 5);

  // Get current scroll position and page height
  const scrollInfo = await page.evaluate(() => ({
    currentY: window.scrollY,
    pageHeight: document.documentElement.scrollHeight,
    viewportHeight: window.innerHeight,
  }));

  // Calculate target position
  const target = targetY ?? scrollInfo.pageHeight - scrollInfo.viewportHeight;
  const distance = target - scrollInfo.currentY;

  if (distance <= 0) {
    return; // Already at or past target
  }

  // Calculate step size
  const stepSize = distance / scrollSteps;

  for (let i = 0; i < scrollSteps; i++) {
    // Calculate scroll position for this step with some randomness
    const variance = stepSize * 0.1; // ±10% variance
    const scrollAmount = stepSize + randomDelay(-variance, variance);

    await page.evaluate((amount) => {
      window.scrollBy({
        top: amount,
        behavior: 'smooth',
      });
    }, scrollAmount);

    // Random pause between scrolls (shorter for intermediate steps)
    if (i < scrollSteps - 1) {
      await sleep(300, 800);
    }
  }

  // Final pause after completing scroll
  await sleep(500, 1500);
}

/**
 * Simulate random mouse movement
 * Moves mouse to random positions to appear more human-like
 *
 * @param page - Playwright page instance
 * @param movements - Number of movements to make (default: 2-4 random)
 */
export async function randomMouseMovement(page: Page, movements?: number): Promise<void> {
  const moveCount = movements || randomDelay(2, 4);

  const viewport = page.viewportSize() || { width: 1920, height: 1080 };

  for (let i = 0; i < moveCount; i++) {
    const x = randomDelay(100, viewport.width - 100);
    const y = randomDelay(100, viewport.height - 100);

    await page.mouse.move(x, y, {
      steps: randomDelay(5, 15), // Gradual movement with random step count
    });

    await sleep(100, 500);
  }
}

/**
 * Get random realistic user agent for macOS Chrome
 *
 * @returns User agent string
 */
export function getRandomUserAgent(): string {
  const chromeVersions = [
    '120.0.0.0',
    '121.0.0.0',
    '122.0.0.0',
    '123.0.0.0',
    '124.0.0.0',
  ];

  const macOSVersions = [
    '10_15_7',  // Catalina
    '11_7_0',   // Big Sur
    '12_6_0',   // Monterey
    '13_5_0',   // Ventura
    '14_2_0',   // Sonoma
  ];

  const chromeVersion = chromeVersions[randomDelay(0, chromeVersions.length - 1)];
  const macOSVersion = macOSVersions[randomDelay(0, macOSVersions.length - 1)];

  return `Mozilla/5.0 (Macintosh; Intel Mac OS X ${macOSVersion}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVersion} Safari/537.36`;
}

/**
 * Get random viewport size
 * Returns common desktop resolutions with slight variations
 *
 * @returns Viewport dimensions { width, height }
 */
export function getRandomViewport(): { width: number; height: number } {
  const commonViewports = [
    { width: 1920, height: 1080 },
    { width: 1366, height: 768 },
    { width: 1536, height: 864 },
    { width: 1440, height: 900 },
    { width: 2560, height: 1440 },
  ];

  const viewport = commonViewports[randomDelay(0, commonViewports.length - 1)];

  // Add small random variation (±20 pixels)
  return {
    width: viewport.width + randomDelay(-20, 20),
    height: viewport.height + randomDelay(-20, 20),
  };
}

/**
 * Apply exponential backoff delay
 * Used for retrying operations with increasing delays
 *
 * @param attempt - Current attempt number (0-indexed)
 * @param baseDelay - Base delay in milliseconds (default: 1000)
 * @param maxDelay - Maximum delay in milliseconds (default: 30000)
 * @returns Delay in milliseconds
 */
export function exponentialBackoff(
  attempt: number,
  baseDelay: number = 1000,
  maxDelay: number = 30000
): number {
  const delay = Math.min(baseDelay * Math.pow(2, attempt), maxDelay);
  // Add jitter (±20%)
  const jitter = delay * 0.2;
  return randomDelay(
    Math.floor(delay - jitter),
    Math.floor(delay + jitter)
  );
}

/**
 * Wait with exponential backoff
 *
 * @param attempt - Current attempt number
 * @param baseDelay - Base delay in milliseconds
 * @param maxDelay - Maximum delay in milliseconds
 */
export async function waitWithBackoff(
  attempt: number,
  baseDelay?: number,
  maxDelay?: number
): Promise<void> {
  const delay = exponentialBackoff(attempt, baseDelay, maxDelay);
  console.log(`Waiting ${delay}ms (attempt ${attempt + 1} with exponential backoff)...`);
  return new Promise(resolve => setTimeout(resolve, delay));
}

/**
 * Simulate reading time based on content length
 * Estimates human reading time for text content
 *
 * @param textLength - Length of text in characters
 * @param wordsPerMinute - Reading speed (default: 200-250 wpm)
 * @returns Reading time in milliseconds
 */
export function getReadingTime(textLength: number, wordsPerMinute?: number): number {
  const wpm = wordsPerMinute || randomDelay(200, 250);
  const averageWordLength = 5; // characters per word
  const words = textLength / averageWordLength;
  const minutes = words / wpm;
  return Math.floor(minutes * 60 * 1000);
}

/**
 * Random pause simulating human thinking/reading
 * Varies based on action type
 *
 * @param actionType - Type of action being performed
 */
export async function thinkingPause(
  actionType: 'read' | 'click' | 'scroll' | 'type' = 'read'
): Promise<void> {
  const delays = {
    read: [1000, 3000],
    click: [300, 800],
    scroll: [500, 1500],
    type: [100, 300],
  };

  const [min, max] = delays[actionType];
  await sleep(min, max);
}

/**
 * Add random jitter to a timing value
 *
 * @param baseValue - Base value in milliseconds
 * @param jitterPercent - Jitter as percentage (default: 0.2 = 20%)
 * @returns Value with jitter applied
 */
export function addJitter(baseValue: number, jitterPercent: number = 0.2): number {
  const jitter = baseValue * jitterPercent;
  return randomDelay(
    Math.floor(baseValue - jitter),
    Math.floor(baseValue + jitter)
  );
}

/**
 * Check if should perform random action
 * Returns true with specified probability
 *
 * @param probability - Probability between 0 and 1 (default: 0.3 = 30%)
 * @returns True if action should be performed
 */
export function shouldPerformRandomAction(probability: number = 0.3): boolean {
  return Math.random() < probability;
}

/**
 * Perform occasional random human-like actions
 * Randomly moves mouse or scrolls slightly to appear more human
 *
 * @param page - Playwright page instance
 * @param probability - Probability of performing action (default: 0.2)
 */
export async function occasionalRandomAction(page: Page, probability: number = 0.2): Promise<void> {
  if (!shouldPerformRandomAction(probability)) {
    return;
  }

  const action = randomDelay(0, 1);

  if (action === 0) {
    // Random mouse movement
    await randomMouseMovement(page, 1);
  } else {
    // Small scroll up/down
    const scrollAmount = randomDelay(-100, 100);
    await page.evaluate((amount) => {
      window.scrollBy({
        top: amount,
        behavior: 'smooth',
      });
    }, scrollAmount);
    await sleep(200, 500);
  }
}

/**
 * Get timezone offset string
 * Returns realistic timezone offset based on common timezones
 *
 * @returns Timezone offset (e.g., '-05:00', '+00:00')
 */
export function getRandomTimezone(): string {
  const timezones = [
    '-08:00', // PST
    '-07:00', // MST
    '-06:00', // CST
    '-05:00', // EST
    '-04:00', // AST
    '+00:00', // GMT
    '+01:00', // CET
  ];

  return timezones[randomDelay(0, timezones.length - 1)];
}

/**
 * Configuration for stealth mode
 */
export interface StealthConfig {
  userAgent?: string;
  viewport?: { width: number; height: number };
  locale?: string;
  timezone?: string;
  permissions?: string[];
}

/**
 * Get recommended stealth configuration
 *
 * @returns Stealth configuration object
 */
export function getStealthConfig(): StealthConfig {
  return {
    userAgent: getRandomUserAgent(),
    viewport: getRandomViewport(),
    locale: 'en-US',
    timezone: getRandomTimezone(),
    permissions: [], // No special permissions
  };
}
