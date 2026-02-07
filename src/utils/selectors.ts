// LinkedIn DOM selectors for post extraction

/**
 * CSS selectors for LinkedIn company posts page
 * These selectors are based on LinkedIn's DOM structure as of February 2026
 */
export const SELECTORS = {
  /**
   * Main feed container with infinite scroll
   */
  FEED_CONTAINER: '.scaffold-finite-scroll',

  /**
   * Individual post container
   * data-urn attribute contains unique post identifier
   */
  POST_CONTAINER: '.feed-shared-update-v2',

  /**
   * Post URN attribute for unique identification
   */
  POST_URN_ATTRIBUTE: 'data-urn',

  /**
   * Author information container
   */
  AUTHOR: {
    /**
     * Container for author information
     */
    CONTAINER: '.feed-shared-actor',

    /**
     * Author name link
     */
    NAME_LINK: '.feed-shared-actor__container-link',

    /**
     * Author name text
     */
    NAME: '.feed-shared-actor__name',

    /**
     * Author headline/title
     */
    HEADLINE: '.feed-shared-actor__description',

    /**
     * Post timestamp container
     */
    TIMESTAMP_CONTAINER: '.feed-shared-actor__sub-description',

    /**
     * Timestamp element with datetime attribute
     */
    TIMESTAMP: 'time',
  },

  /**
   * Post content selectors
   */
  CONTENT: {
    /**
     * Main text content container
     */
    CONTAINER: '.feed-shared-text',

    /**
     * Text view wrapper
     */
    TEXT_VIEW: '.feed-shared-text__text-view',

    /**
     * Actual text content
     */
    TEXT: '.feed-shared-text__text-view span[dir="ltr"]',

    /**
     * "See more" button for truncated content
     */
    SEE_MORE_BUTTON: 'button[aria-label*="see more"], button.feed-shared-inline-show-more-text__see-more-less-toggle',
  },

  /**
   * Media content selectors
   */
  MEDIA: {
    /**
     * Image container
     */
    IMAGE_CONTAINER: '.feed-shared-image',

    /**
     * Image element
     */
    IMAGE: '.feed-shared-image__image, .feed-shared-image img',

    /**
     * Video container
     */
    VIDEO_CONTAINER: '.feed-shared-video',

    /**
     * Video element
     */
    VIDEO: '.feed-shared-video video, .feed-shared-video source',

    /**
     * Document container (PDFs, slides, etc.)
     */
    DOCUMENT_CONTAINER: '.feed-shared-document',

    /**
     * Document link
     */
    DOCUMENT_LINK: '.feed-shared-document a',

    /**
     * Article/external link container
     */
    ARTICLE_CONTAINER: '.feed-shared-article',

    /**
     * Article link
     */
    ARTICLE_LINK: '.feed-shared-article a',
  },

  /**
   * Engagement metrics selectors
   */
  ENGAGEMENT: {
    /**
     * Main engagement container
     */
    CONTAINER: '.social-details-social-counts',

    /**
     * Reactions/likes count
     */
    REACTIONS: '.social-details-social-counts__reactions-count',

    /**
     * Comments count button/link
     */
    COMMENTS: 'button[data-test-id="social-actions__comments"], .social-details-social-counts__comments',

    /**
     * Reposts/shares count
     */
    REPOSTS: 'button[data-test-id="social-actions__reposts"], .social-details-social-counts__reposts',
  },

  /**
   * Loading and pagination selectors
   */
  LOADING: {
    /**
     * Loading spinner indicator
     */
    SPINNER: '.artdeco-spinner, .feed-shared-update-v2__content-loading',

    /**
     * End of feed indicator
     */
    END_OF_FEED: '.scaffold-finite-scroll__content .artdeco-empty-state',
  },
} as const;

/**
 * Helper function to check if a selector exists on the page
 */
export function selectorExists(selector: string, container?: Element): boolean {
  const element = container
    ? container.querySelector(selector)
    : document.querySelector(selector);
  return element !== null;
}

/**
 * Helper function to safely get text content from an element
 */
export function getTextContent(selector: string, container?: Element): string | null {
  const element = container
    ? container.querySelector(selector)
    : document.querySelector(selector);
  return element?.textContent?.trim() || null;
}

/**
 * Helper function to safely get attribute value from an element
 */
export function getAttribute(selector: string, attribute: string, container?: Element): string | null {
  const element = container
    ? container.querySelector(selector)
    : document.querySelector(selector);
  return element?.getAttribute(attribute) || null;
}
