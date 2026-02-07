// Handle "see more" button clicks to expand truncated content

import { Page } from 'playwright';
import { SELECTORS } from '../utils/selectors.js';

/**
 * Click a single "see more" button and wait for content expansion
 */
async function clickSeeMoreButton(
  button: any,
  page: Page,
  index: number
): Promise<boolean> {
  try {
    // Check if button is visible with timeout
    const isVisible = await Promise.race([
      button.isVisible().catch(() => false),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 2000))
    ]);

    if (!isVisible) {
      return false;
    }

    // Scroll button into view with timeout
    await Promise.race([
      button.scrollIntoViewIfNeeded().catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 2000))
    ]);

    // Small delay to ensure element is ready
    await page.waitForTimeout(100);

    // Click the button with timeout
    await Promise.race([
      button.click({ timeout: 2000 }).catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 2000))
    ]);

    // Wait for content to expand (short delay)
    await page.waitForTimeout(300);

    console.log(`✅ Expanded post #${index + 1}`);
    return true;
  } catch (error) {
    console.warn(`⚠️  Failed to expand post #${index + 1}:`, error instanceof Error ? error.message : error);
    return false;
  }
}

/**
 * Find and click all "see more" buttons in the viewport
 * Returns the number of buttons successfully clicked
 */
export async function expandTruncatedPosts(page: Page): Promise<number> {
  try {
    console.log('🔍 Searching for truncated posts to expand...');

    // Find all "see more" buttons with timeout
    const seeMoreButtons = await Promise.race([
      page.locator(SELECTORS.CONTENT.SEE_MORE_BUTTON).all().catch(() => []),
      new Promise<any[]>((resolve) => setTimeout(() => {
        console.log('⚠️  Timeout finding see more buttons');
        resolve([]);
      }, 5000))
    ]) as any[];

    if (seeMoreButtons.length === 0) {
      console.log('✅ No truncated posts found');
      return 0;
    }

    console.log(`📋 Found ${seeMoreButtons.length} truncated posts`);

    let expandedCount = 0;

    // Click each button with individual timeout
    for (let i = 0; i < seeMoreButtons.length; i++) {
      // Add timeout per button click
      const success = await Promise.race([
        clickSeeMoreButton(seeMoreButtons[i], page, i),
        new Promise<boolean>((resolve) => setTimeout(() => {
          console.log(`⏱️  Timeout expanding post #${i + 1}, skipping`);
          resolve(false);
        }, 5000))
      ]);

      if (success) {
        expandedCount++;
      }

      // Small delay between clicks to appear more human-like
      if (i < seeMoreButtons.length - 1) {
        await page.waitForTimeout(150);
      }
    }

    console.log(`✅ Successfully expanded ${expandedCount} of ${seeMoreButtons.length} posts`);
    return expandedCount;
  } catch (error) {
    console.error('❌ Error expanding truncated posts:', error);
    return 0;
  }
}

/**
 * Expand posts within a specific container
 * Useful for expanding only newly loaded posts
 */
export async function expandTruncatedPostsInContainer(
  page: Page,
  containerSelector: string
): Promise<number> {
  try {
    const container = page.locator(containerSelector).first();

    const seeMoreButtons = await Promise.race([
      container.locator(SELECTORS.CONTENT.SEE_MORE_BUTTON).all().catch(() => []),
      new Promise<any[]>((resolve) => setTimeout(() => resolve([]), 5000))
    ]) as any[];

    if (seeMoreButtons.length === 0) {
      return 0;
    }

    let expandedCount = 0;

    for (let i = 0; i < seeMoreButtons.length; i++) {
      const success = await Promise.race([
        clickSeeMoreButton(seeMoreButtons[i], page, i),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 5000))
      ]);

      if (success) {
        expandedCount++;
      }

      if (i < seeMoreButtons.length - 1) {
        await page.waitForTimeout(150);
      }
    }

    return expandedCount;
  } catch (error) {
    console.error('❌ Error expanding posts in container:', error);
    return 0;
  }
}

/**
 * Check if there are any truncated posts remaining
 */
export async function hasTruncatedPosts(page: Page): Promise<boolean> {
  try {
    const seeMoreButtons = await Promise.race([
      page.locator(SELECTORS.CONTENT.SEE_MORE_BUTTON).all().catch(() => []),
      new Promise<any[]>((resolve) => setTimeout(() => resolve([]), 5000))
    ]) as any[];

    return seeMoreButtons.length > 0;
  } catch (error) {
    console.error('❌ Error checking for truncated posts:', error);
    return false;
  }
}
