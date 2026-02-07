/**
 * Post Deduplication Module
 *
 * Detects and removes duplicate posts based on:
 * - Post ID (if available)
 * - Content hash (for posts without ID)
 * - URL matching
 *
 * Ensures data quality by preventing duplicate entries in output
 */

import * as crypto from 'crypto';
import type { LinkedInPost } from '../types/index';

export interface DeduplicationStats {
  total: number;
  unique: number;
  duplicates: number;
  duplicateIds: string[];
}

export class Deduplicator {
  private seenIds: Set<string>;
  private seenHashes: Set<string>;
  private seenUrls: Set<string>;

  constructor() {
    this.seenIds = new Set();
    this.seenHashes = new Set();
    this.seenUrls = new Set();
  }

  /**
   * Deduplicate an array of posts
   *
   * @param posts - Array of posts to deduplicate
   * @returns Deduplicated array and statistics
   */
  deduplicate(posts: LinkedInPost[]): {
    uniquePosts: LinkedInPost[];
    stats: DeduplicationStats;
  } {
    const duplicateIds: string[] = [];
    const uniquePosts: LinkedInPost[] = [];

    for (const post of posts) {
      if (this.isDuplicate(post)) {
        duplicateIds.push(post.id || this.generateContentHash(post));
        continue;
      }

      this.markAsSeen(post);
      uniquePosts.push(post);
    }

    const stats: DeduplicationStats = {
      total: posts.length,
      unique: uniquePosts.length,
      duplicates: duplicateIds.length,
      duplicateIds,
    };

    if (stats.duplicates > 0) {
      console.log(
        `[Deduplicator] Removed ${stats.duplicates} duplicate posts ` +
        `(${stats.unique} unique out of ${stats.total} total)`
      );
    }

    return { uniquePosts, stats };
  }

  /**
   * Check if a post is a duplicate
   *
   * @param post - Post to check
   * @returns True if duplicate, false otherwise
   */
  isDuplicate(post: LinkedInPost): boolean {
    // Check by ID first (most reliable)
    if (post.id && this.seenIds.has(post.id)) {
      return true;
    }

    // Check by URL
    if (post.url && this.seenUrls.has(post.url)) {
      return true;
    }

    // Check by content hash (for posts without ID)
    const contentHash = this.generateContentHash(post);
    if (this.seenHashes.has(contentHash)) {
      return true;
    }

    return false;
  }

  /**
   * Mark a post as seen
   *
   * @param post - Post to mark
   */
  private markAsSeen(post: LinkedInPost): void {
    if (post.id) {
      this.seenIds.add(post.id);
    }

    if (post.url) {
      this.seenUrls.add(post.url);
    }

    const contentHash = this.generateContentHash(post);
    this.seenHashes.add(contentHash);
  }

  /**
   * Generate a hash from post content
   * Used for deduplication when no ID is available
   *
   * @param post - Post to hash
   * @returns Content hash string
   */
  generateContentHash(post: LinkedInPost): string {
    // Create a stable representation of post content
    const contentString = [
      post.text,
      post.publishedAt,
      post.author.name,
      post.author.profileUrl,
    ].join('|');

    return crypto
      .createHash('sha256')
      .update(contentString)
      .digest('hex')
      .substring(0, 16); // Use first 16 chars for efficiency
  }

  /**
   * Reset the deduplicator state
   */
  reset(): void {
    this.seenIds.clear();
    this.seenHashes.clear();
    this.seenUrls.clear();
  }

  /**
   * Get count of tracked posts
   */
  getTrackedCount(): number {
    return Math.max(this.seenIds.size, this.seenHashes.size, this.seenUrls.size);
  }

  /**
   * Check if a specific ID has been seen
   */
  hasSeenId(id: string): boolean {
    return this.seenIds.has(id);
  }

  /**
   * Check if a specific URL has been seen
   */
  hasSeenUrl(url: string): boolean {
    return this.seenUrls.has(url);
  }
}

/**
 * Deduplicate posts by ID, generating IDs if missing
 *
 * @param posts - Array of posts
 * @returns Deduplicated array
 */
export function deduplicatePosts(posts: LinkedInPost[]): LinkedInPost[] {
  const deduplicator = new Deduplicator();
  const { uniquePosts } = deduplicator.deduplicate(posts);
  return uniquePosts;
}

/**
 * Generate a unique ID for a post if it doesn't have one
 *
 * @param post - Post to generate ID for
 * @param index - Optional index to use in ID
 * @returns Post with ID
 */
export function ensurePostId(post: LinkedInPost, index?: number): LinkedInPost {
  if (post.id) {
    return post;
  }

  // Try to extract ID from URL
  if (post.url) {
    const urlId = extractIdFromUrl(post.url);
    if (urlId) {
      return { ...post, id: urlId };
    }
  }

  // Generate ID from content hash
  const deduplicator = new Deduplicator();
  const contentHash = deduplicator.generateContentHash(post);
  const id = index !== undefined
    ? `post-${index}-${contentHash}`
    : `post-${contentHash}`;

  return { ...post, id };
}

/**
 * Extract post ID from LinkedIn URL
 *
 * @param url - LinkedIn post URL
 * @returns Extracted ID or null
 */
function extractIdFromUrl(url: string): string | null {
  // LinkedIn post URLs typically contain activity IDs
  // Example: https://www.linkedin.com/feed/update/urn:li:activity:1234567890
  const activityMatch = url.match(/activity[:/](\d+)/i);
  if (activityMatch) {
    return activityMatch[1];
  }

  // Try to extract any long numeric ID
  const numericMatch = url.match(/(\d{15,})/);
  if (numericMatch) {
    return numericMatch[1];
  }

  return null;
}

/**
 * Merge two arrays of posts, deduplicating in the process
 *
 * @param existingPosts - Previously scraped posts
 * @param newPosts - Newly scraped posts
 * @returns Merged and deduplicated array
 */
export function mergePosts(
  existingPosts: LinkedInPost[],
  newPosts: LinkedInPost[]
): LinkedInPost[] {
  const deduplicator = new Deduplicator();

  // Mark existing posts as seen
  for (const post of existingPosts) {
    deduplicator.isDuplicate(post); // This also marks as seen
  }

  // Filter new posts that aren't duplicates
  const uniqueNewPosts = newPosts.filter(post => {
    if (deduplicator.isDuplicate(post)) {
      return false;
    }
    return true;
  });

  console.log(
    `[Deduplication] Merged posts: ${existingPosts.length} existing + ` +
    `${uniqueNewPosts.length} new = ${existingPosts.length + uniqueNewPosts.length} total`
  );

  return [...existingPosts, ...uniqueNewPosts];
}
