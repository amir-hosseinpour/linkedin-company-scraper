// Handle infinite scroll pagination on LinkedIn

import { Page } from 'playwright';
import { LinkedInPost, ScraperConfig } from '../types/index.js';
import { extractPostsFromViewport } from './postExtractor.js';
import { expandTruncatedPosts } from './expansionHandler.js';
import { SELECTORS } from '../utils/selectors.js';

/**
 * Scroll to the bottom of the page
 */
async function scrollToBottom(page: Page): Promise<void> {
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
}

/**
 * Get current scroll height
 */
async function getScrollHeight(page: Page): Promise<number> {
  return await page.evaluate(() => document.body.scrollHeight);
}

/**
 * Add random jitter to delay
 */
function addJitter(baseDelay: number, jitterPercent: number): number {
  const jitter = baseDelay * jitterPercent;
  const randomJitter = Math.random() * jitter * 2 - jitter;
  return Math.round(baseDelay + randomJitter);
}

/**
 * Check if we've reached the end of the feed
 */
async function isEndOfFeed(page: Page): Promise<boolean> {
  try {
    const endIndicator = await page.locator(SELECTORS.LOADING.END_OF_FEED).first();
    return await endIndicator.isVisible().catch(() => false);
  } catch {
    return false;
  }
}

/**
 * Wait for loading spinner to disappear
 */
async function waitForContentLoad(page: Page, timeout: number = 5000): Promise<void> {
  try {
    // Wait for spinner to disappear
    await page.waitForSelector(SELECTORS.LOADING.SPINNER, {
      state: 'hidden',
      timeout: timeout,
    }).catch(() => {
      // Spinner might not appear or might already be gone
    });

    // Additional small delay to ensure content is rendered
    await page.waitForTimeout(500);
  } catch (error) {
    // If waiting fails, just add a standard delay
    await page.waitForTimeout(1000);
  }
}

/**
 * Deduplicate posts by ID
 */
function deduplicatePosts(posts: LinkedInPost[]): LinkedInPost[] {
  const uniquePosts = new Map<string, LinkedInPost>();

  for (const post of posts) {
    if (!uniquePosts.has(post.id)) {
      uniquePosts.set(post.id, post);
    }
  }

  return Array.from(uniquePosts.values());
}

/**
 * Main infinite scroll function
 * Returns all unique posts extracted during scrolling
 */
export async function infiniteScroll(
  page: Page,
  config: ScraperConfig
): Promise<LinkedInPost[]> {
  console.log('Starting infinite scroll...');
  console.log(`Config: maxPosts=${config.maxPosts}, maxScrolls=${config.maxScrolls}, scrollDelay=${config.scrollDelay}ms`);

  // Map to store unique posts (by ID)
  const postsMap = new Map<string, LinkedInPost>();
  let scrollCount = 0;
  let noNewPostsCount = 0;
  const MAX_NO_NEW_POSTS = 3; // Stop if no new posts after 3 consecutive scrolls

  let previousHeight = await getScrollHeight(page);

  while (scrollCount < config.maxScrolls) {
    console.log(`\n--- Scroll ${scrollCount + 1}/${config.maxScrolls} ---`);

    // Expand any truncated posts before extracting
    const expandedCount = await expandTruncatedPosts(page);
    if (expandedCount > 0) {
      console.log(`Expanded ${expandedCount} posts`);
    }

    // Extract posts from current viewport
    const extractedPosts = await extractPostsFromViewport(page);
    console.log(`Extracted ${extractedPosts.length} posts from viewport`);

    // Add new posts to collection
    const beforeCount = postsMap.size;
    for (const post of extractedPosts) {
      if (!postsMap.has(post.id)) {
        postsMap.set(post.id, post);
      }
    }
    const afterCount = postsMap.size;
    const newPostsCount = afterCount - beforeCount;

    console.log(`New posts: ${newPostsCount}, Total unique posts: ${afterCount}`);

    // Check if we found any new posts
    if (newPostsCount === 0) {
      noNewPostsCount++;
      console.log(`No new posts found (${noNewPostsCount}/${MAX_NO_NEW_POSTS})`);

      if (noNewPostsCount >= MAX_NO_NEW_POSTS) {
        console.log('No new posts found after multiple scrolls - stopping');
        break;
      }
    } else {
      noNewPostsCount = 0; // Reset counter when we find new posts
    }

    // Check if we've reached the max posts limit
    if (config.maxPosts > 0 && postsMap.size >= config.maxPosts) {
      console.log(`Reached max posts limit (${config.maxPosts}) - stopping`);
      break;
    }

    // Check if we've reached the end of the feed
    if (await isEndOfFeed(page)) {
      console.log('Reached end of feed - stopping');
      break;
    }

    // Scroll to bottom
    console.log('Scrolling to bottom...');
    await scrollToBottom(page);
    scrollCount++;

    // Wait for new content to load
    console.log('Waiting for new content...');
    await waitForContentLoad(page, config.timeout);

    // Check if page height changed (indicates new content loaded)
    const currentHeight = await getScrollHeight(page);
    if (currentHeight === previousHeight) {
      console.log('Page height unchanged - might be at end of feed');
      noNewPostsCount++;
    } else {
      console.log(`Page height increased: ${previousHeight} -> ${currentHeight}`);
      previousHeight = currentHeight;
    }

    // Apply rate limiting with jitter
    const delay = addJitter(config.scrollDelay, config.jitterPercent);
    console.log(`Waiting ${delay}ms before next scroll...`);
    await page.waitForTimeout(delay);
  }

  // Convert map to array
  const allPosts = Array.from(postsMap.values());

  console.log('\n=== Infinite Scroll Complete ===');
  console.log(`Total scrolls: ${scrollCount}`);
  console.log(`Total unique posts: ${allPosts.length}`);

  return allPosts;
}

/**
 * Scroll with a maximum number of posts to collect
 */
export async function scrollUntilMaxPosts(
  page: Page,
  maxPosts: number,
  config: ScraperConfig
): Promise<LinkedInPost[]> {
  const modifiedConfig = { ...config, maxPosts };
  return await infiniteScroll(page, modifiedConfig);
}

/**
 * Get the current number of posts visible on the page
 */
export async function getVisiblePostCount(page: Page): Promise<number> {
  try {
    const posts = await page.locator(SELECTORS.POST_CONTAINER).all();
    return posts.length;
  } catch (error) {
    console.error('Error getting visible post count:', error);
    return 0;
  }
}
