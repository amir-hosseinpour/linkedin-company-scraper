// Extract post data from LinkedIn DOM elements

import { Page, Locator } from 'playwright';
import { LinkedInPost } from '../types/index.js';
import { SELECTORS } from '../utils/selectors.js';

/**
 * Parse engagement numbers from LinkedIn format
 * Handles formats like: "1,234", "1K", "2.5M", "1.2B"
 */
function parseEngagementNumber(text: string | null | undefined): number {
  if (!text) return 0;

  // Remove whitespace and convert to lowercase
  const cleaned = text.trim().toLowerCase();

  // Extract number and multiplier
  const match = cleaned.match(/^([\d,\.]+)\s*([kmb])?/);
  if (!match) return 0;

  // Remove commas and parse base number
  const baseNumber = parseFloat(match[1].replace(/,/g, ''));
  if (isNaN(baseNumber)) return 0;

  // Apply multiplier
  const multiplier = match[2];
  switch (multiplier) {
    case 'k':
      return Math.round(baseNumber * 1000);
    case 'm':
      return Math.round(baseNumber * 1000000);
    case 'b':
      return Math.round(baseNumber * 1000000000);
    default:
      return Math.round(baseNumber);
  }
}

/**
 * Parse LinkedIn relative date to ISO 8601 format
 * Handles formats like: "1d", "2h", "5m", "3w", "2mo", "1y"
 */
function parseRelativeDate(relativeDate: string, absoluteDate?: string): string {
  // If absolute date is available (from datetime attribute), use it
  if (absoluteDate) {
    try {
      const date = new Date(absoluteDate);
      if (!isNaN(date.getTime())) {
        return date.toISOString();
      }
    } catch (e) {
      // Fall through to relative date parsing
    }
  }

  // Parse relative date
  const match = relativeDate.trim().toLowerCase().match(/^(\d+)\s*([a-z]+)/);
  if (!match) {
    // If no match, return current time
    return new Date().toISOString();
  }

  const value = parseInt(match[1]);
  const unit = match[2];

  const now = new Date();
  let milliseconds = 0;

  switch (unit) {
    case 'm':
    case 'min':
    case 'minute':
    case 'minutes':
      milliseconds = value * 60 * 1000;
      break;
    case 'h':
    case 'hr':
    case 'hour':
    case 'hours':
      milliseconds = value * 60 * 60 * 1000;
      break;
    case 'd':
    case 'day':
    case 'days':
      milliseconds = value * 24 * 60 * 60 * 1000;
      break;
    case 'w':
    case 'wk':
    case 'week':
    case 'weeks':
      milliseconds = value * 7 * 24 * 60 * 60 * 1000;
      break;
    case 'mo':
    case 'month':
    case 'months':
      milliseconds = value * 30 * 24 * 60 * 60 * 1000;
      break;
    case 'y':
    case 'yr':
    case 'year':
    case 'years':
      milliseconds = value * 365 * 24 * 60 * 60 * 1000;
      break;
    default:
      return new Date().toISOString();
  }

  const postDate = new Date(now.getTime() - milliseconds);
  return postDate.toISOString();
}

/**
 * Generate a hash ID from post content
 * Used when post URN is not available
 */
function generatePostId(text: string, authorName: string, timestamp: string): string {
  const content = `${text}${authorName}${timestamp}`;
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash).toString(36);
}

/**
 * Determine post type based on content
 */
function determinePostType(
  hasImages: boolean,
  hasVideos: boolean,
  hasDocuments: boolean,
  hasArticle: boolean
): string {
  if (hasVideos) return 'video';
  if (hasImages) return 'image';
  if (hasDocuments) return 'document';
  if (hasArticle) return 'article';
  return 'text';
}

/**
 * Extract a single post's data from a DOM element
 * @param postElement - Playwright Locator for the post container
 * @param page - Playwright Page instance
 */
async function extractSinglePost(
  postElement: Locator,
  page: Page
): Promise<LinkedInPost | null> {
  try {
    // Set a timeout for all operations in this function
    const EXTRACTION_TIMEOUT = 2000; // 2 seconds per operation

    console.log('  📝 Starting post extraction...');

    // Extract post URN (unique identifier)
    const urn = await postElement.getAttribute(SELECTORS.POST_URN_ATTRIBUTE).catch(() => null);
    console.log(`  🔑 URN: ${urn || 'none'}`);

    // Extract author information - try multiple selectors
    console.log('  👤 Extracting author info...');

    let authorName = 'Unknown';
    const authorNameSelectors = [SELECTORS.AUTHOR.NAME, '.update-components-actor__name', '.feed-shared-actor__title'];
    for (const sel of authorNameSelectors) {
      if (authorName !== 'Unknown') break;
      try {
        const el = postElement.locator(sel).first();
        const content = await Promise.race([
          el.innerText().catch(() => null),
          new Promise((resolve) => setTimeout(() => resolve(null), EXTRACTION_TIMEOUT))
        ]) as string | null;
        if (content && content.trim().length > 0) {
          authorName = content.trim().split('\n')[0].trim(); // Take first line only
        }
      } catch (e) { /* try next */ }
    }

    let authorProfileUrl: string | null = null;
    const authorLinkSelectors = [SELECTORS.AUTHOR.NAME_LINK, '.update-components-actor__container-link', '.app-aware-link'];
    for (const sel of authorLinkSelectors) {
      if (authorProfileUrl) break;
      try {
        const el = postElement.locator(sel).first();
        authorProfileUrl = await Promise.race([
          el.getAttribute('href').catch(() => null),
          new Promise((resolve) => setTimeout(() => resolve(null), EXTRACTION_TIMEOUT))
        ]) as string | null;
      } catch (e) { /* try next */ }
    }

    let authorHeadline: string | null = null;
    const headlineSelectors = [SELECTORS.AUTHOR.HEADLINE, '.update-components-actor__description', '.feed-shared-actor__description'];
    for (const sel of headlineSelectors) {
      if (authorHeadline) break;
      try {
        const el = postElement.locator(sel).first();
        const content = await Promise.race([
          el.innerText().catch(() => null),
          new Promise((resolve) => setTimeout(() => resolve(null), EXTRACTION_TIMEOUT))
        ]) as string | null;
        if (content && content.trim().length > 0) {
          authorHeadline = content.trim().split('\n')[0].trim();
        }
      } catch (e) { /* try next */ }
    }

    // Extract timestamp
    console.log('  ⏰ Extracting timestamp...');
    const timestampElement = postElement.locator(SELECTORS.AUTHOR.TIMESTAMP).first();
    const relativeTime = (await Promise.race([
      timestampElement.textContent().catch(() => null),
      new Promise((resolve) => setTimeout(() => resolve(null), EXTRACTION_TIMEOUT))
    ]))?.toString().trim() || '';

    const absoluteTime = await Promise.race([
      timestampElement.getAttribute('datetime').catch(() => null),
      new Promise((resolve) => setTimeout(() => resolve(null), EXTRACTION_TIMEOUT))
    ]) as string | null;

    const publishedAt = parseRelativeDate(relativeTime, absoluteTime || undefined);

    // Extract post text content - try multiple selectors (LinkedIn changes DOM frequently)
    console.log('  📄 Extracting text content...');
    let text = '';

    // Strategy: try progressively broader selectors until we get text
    const textSelectors = [
      SELECTORS.CONTENT.TEXT,                          // Original: span[dir="ltr"] inside text-view
      SELECTORS.CONTENT.TEXT_VIEW,                     // .feed-shared-text__text-view
      SELECTORS.CONTENT.CONTAINER,                     // .feed-shared-text
      '.feed-shared-update-v2__description',           // Alternative container
      '.update-components-text',                       // Newer LinkedIn DOM
      '.break-words',                                  // Generic text wrapper
    ];

    for (const selector of textSelectors) {
      if (text) break;

      try {
        const el = postElement.locator(selector).first();
        const content = await Promise.race([
          el.innerText().catch(() => null),
          new Promise((resolve) => setTimeout(() => resolve(null), EXTRACTION_TIMEOUT))
        ]) as string | null;

        if (content && content.trim().length > 0) {
          text = content.trim();
        }
      } catch (e) {
        // Try next selector
      }
    }

    // Last resort: grab all visible text from the post and extract the main body
    if (!text) {
      try {
        const allText = await Promise.race([
          postElement.innerText().catch(() => null),
          new Promise((resolve) => setTimeout(() => resolve(null), EXTRACTION_TIMEOUT))
        ]) as string | null;

        if (allText) {
          // The post text is usually the longest continuous block
          // Split by double newlines and take the longest chunk
          const chunks = allText.split(/\n{2,}/).filter(c => c.trim().length > 20);
          if (chunks.length > 0) {
            text = chunks.sort((a, b) => b.length - a.length)[0].trim();
          }
        }
      } catch (e) {
        console.log('  ⚠️  Failed to extract text via fallback');
      }
    }

    // Check if post is truncated (has "see more" button) with timeout
    console.log('  🔍 Checking truncation...');
    let isTruncated = false;
    try {
      const seeMoreButton = postElement.locator(SELECTORS.CONTENT.SEE_MORE_BUTTON).first();
      const count = await Promise.race([
        seeMoreButton.count().catch(() => 0),
        new Promise<number>((resolve) => setTimeout(() => resolve(0), EXTRACTION_TIMEOUT))
      ]) as number;
      isTruncated = count > 0;
    } catch (e) {
      console.log('  ⚠️  Failed to check truncation, assuming false');
      isTruncated = false;
    }

    // Extract engagement metrics
    console.log('  💬 Extracting engagement metrics...');
    const reactionsElement = postElement.locator(SELECTORS.ENGAGEMENT.REACTIONS).first();
    const reactionsText = (await Promise.race([
      reactionsElement.textContent().catch(() => null),
      new Promise((resolve) => setTimeout(() => resolve(null), EXTRACTION_TIMEOUT))
    ]))?.toString().trim() || null;
    const likes = parseEngagementNumber(reactionsText);

    const commentsElement = postElement.locator(SELECTORS.ENGAGEMENT.COMMENTS).first();
    const commentsText = (await Promise.race([
      commentsElement.textContent().catch(() => null),
      new Promise((resolve) => setTimeout(() => resolve(null), EXTRACTION_TIMEOUT))
    ]))?.toString().trim() || null;
    const comments = parseEngagementNumber(commentsText);

    const repostsElement = postElement.locator(SELECTORS.ENGAGEMENT.REPOSTS).first();
    const repostsText = (await Promise.race([
      repostsElement.textContent().catch(() => null),
      new Promise((resolve) => setTimeout(() => resolve(null), EXTRACTION_TIMEOUT))
    ]))?.toString().trim() || null;
    const reposts = parseEngagementNumber(repostsText);

    // Extract media URLs
    console.log('  🖼️  Extracting media...');
    const images: string[] = [];
    try {
      const imageElements = await Promise.race([
        postElement.locator(SELECTORS.MEDIA.IMAGE).all().catch(() => []),
        new Promise<any[]>((resolve) => setTimeout(() => resolve([]), EXTRACTION_TIMEOUT))
      ]) as any[];

      for (const img of imageElements) {
        try {
          const src = await Promise.race([
            img.getAttribute('src').catch(() => null),
            new Promise((resolve) => setTimeout(() => resolve(null), 1000))
          ]) as string | null;
          if (src && !src.includes('data:image')) {
            images.push(src);
          }
        } catch (e) {
          console.log('  ⚠️  Failed to extract image src, skipping');
        }
      }
    } catch (e) {
      console.log('  ⚠️  Failed to extract images');
    }

    const videos: string[] = [];
    try {
      const videoElements = await Promise.race([
        postElement.locator(SELECTORS.MEDIA.VIDEO).all().catch(() => []),
        new Promise<any[]>((resolve) => setTimeout(() => resolve([]), EXTRACTION_TIMEOUT))
      ]) as any[];

      for (const video of videoElements) {
        try {
          const src = await Promise.race([
            video.getAttribute('src').catch(() => null),
            new Promise((resolve) => setTimeout(() => resolve(null), 1000))
          ]) as string | null;
          if (src) {
            videos.push(src);
          }
        } catch (e) {
          console.log('  ⚠️  Failed to extract video src, skipping');
        }
      }
    } catch (e) {
      console.log('  ⚠️  Failed to extract videos');
    }

    const documents: string[] = [];
    try {
      const documentElements = await Promise.race([
        postElement.locator(SELECTORS.MEDIA.DOCUMENT_LINK).all().catch(() => []),
        new Promise<any[]>((resolve) => setTimeout(() => resolve([]), EXTRACTION_TIMEOUT))
      ]) as any[];

      for (const doc of documentElements) {
        try {
          const href = await Promise.race([
            doc.getAttribute('href').catch(() => null),
            new Promise((resolve) => setTimeout(() => resolve(null), 1000))
          ]) as string | null;
          if (href) {
            documents.push(href);
          }
        } catch (e) {
          console.log('  ⚠️  Failed to extract document href, skipping');
        }
      }
    } catch (e) {
      console.log('  ⚠️  Failed to extract documents');
    }

    // Check for article links with timeout
    console.log('  📰 Checking for articles...');
    let hasArticle = false;
    try {
      const count = await Promise.race([
        postElement.locator(SELECTORS.MEDIA.ARTICLE_CONTAINER).count().catch(() => 0),
        new Promise<number>((resolve) => setTimeout(() => resolve(0), EXTRACTION_TIMEOUT))
      ]) as number;
      hasArticle = count > 0;
    } catch (e) {
      console.log('  ⚠️  Failed to check for articles, assuming false');
      hasArticle = false;
    }

    // Determine post type
    const postType = determinePostType(
      images.length > 0,
      videos.length > 0,
      documents.length > 0,
      hasArticle
    );

    // Generate post ID (prefer URN, fallback to hash)
    const postId = urn || generatePostId(text, authorName, publishedAt);

    // Construct post URL if URN is available
    const postUrl = urn
      ? `https://www.linkedin.com/feed/update/${urn}/`
      : null;

    // Build LinkedInPost object
    const post: LinkedInPost = {
      id: postId,
      url: postUrl,
      text,
      author: {
        name: authorName,
        profileUrl: authorProfileUrl,
        headline: authorHeadline,
      },
      publishedAt,
      engagement: {
        likes,
        comments,
        reposts,
      },
      media: {
        images,
        videos,
        documents,
      },
      metadata: {
        scrapedAt: new Date().toISOString(),
        type: postType,
        isTruncated,
      },
    };

    console.log(`  ✅ Post extraction complete: ${postId}`);
    console.log(`  🔄 Returning post object:`, { id: post.id, text: post.text?.substring(0, 50) });
    return post;
  } catch (error) {
    console.error('  ❌ Error extracting post:', error);
    return null;
  }
}

/**
 * Extract all posts currently visible in the viewport
 */
export async function extractPostsFromViewport(page: Page): Promise<LinkedInPost[]> {
  try {
    console.log('🔍 Finding post elements in viewport...');

    // Find all post elements with timeout
    const postElements = await Promise.race([
      page.locator(SELECTORS.POST_CONTAINER).all().catch(() => []),
      new Promise<any[]>((resolve) => setTimeout(() => {
        console.log('⚠️  Timeout finding post elements, returning empty array');
        resolve([]);
      }, 10000))
    ]) as any[];

    if (postElements.length === 0) {
      console.warn('⚠️  No posts found in viewport');
      return [];
    }

    console.log(`✅ Found ${postElements.length} post elements in viewport`);

    // Extract data from each post with individual error handling
    const posts: LinkedInPost[] = [];
    let successCount = 0;
    let failureCount = 0;

    for (let i = 0; i < postElements.length; i++) {
      console.log(`\n📦 Extracting post ${i + 1}/${postElements.length}...`);

      try {
        // No outer timeout - individual operations inside extractSinglePost
        // already have 2s timeouts each, which is sufficient protection
        const post = await extractSinglePost(postElements[i], page);

        if (post) {
          posts.push(post);
          successCount++;
          console.log(`  ✅ Post ${i + 1} extracted successfully (ID: ${post.id})`);
        } else {
          failureCount++;
          console.log(`  ⚠️  Post ${i + 1} returned null`);
        }
      } catch (error) {
        failureCount++;
        console.error(`  ❌ Post ${i + 1} extraction failed:`, error);
      }
    }

    console.log(`\n📊 Extraction summary: ${successCount} succeeded, ${failureCount} failed, ${posts.length} total posts`);
    return posts;
  } catch (error) {
    console.error('❌ Critical error extracting posts from viewport:', error);
    return [];
  }
}

/**
 * Extract a single post by index
 */
export async function extractPostByIndex(page: Page, index: number): Promise<LinkedInPost | null> {
  try {
    console.log(`📍 Extracting post at index ${index}...`);

    // Find all post elements with timeout
    const postElements = await Promise.race([
      page.locator(SELECTORS.POST_CONTAINER).all().catch(() => []),
      new Promise<any[]>((resolve) => setTimeout(() => {
        console.log('⚠️  Timeout finding post elements');
        resolve([]);
      }, 10000))
    ]) as any[];

    if (index >= postElements.length) {
      console.warn(`⚠️  Post index ${index} out of range (${postElements.length} posts available)`);
      return null;
    }

    const post = await extractSinglePost(postElements[index], page);

    if (!post) {
      console.log(`⚠️  Post extraction returned null`);
    }

    return post;
  } catch (error) {
    console.error(`❌ Error extracting post at index ${index}:`, error);
    return null;
  }
}
