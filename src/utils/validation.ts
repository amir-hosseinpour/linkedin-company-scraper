/**
 * Data Validation Module
 *
 * Validates post data structure and content quality:
 * - Required fields presence
 * - Data type validation
 * - Content quality checks
 * - Warning detection for incomplete data
 */

import type { LinkedInPost } from '../types/index';

export interface ValidationResult {
  /**
   * Whether the post passes validation
   */
  valid: boolean;

  /**
   * Critical errors that make the post invalid
   */
  errors: string[];

  /**
   * Warnings for incomplete or suspicious data
   */
  warnings: string[];
}

export interface ValidationConfig {
  /**
   * Require post ID
   * @default true
   */
  requireId?: boolean;

  /**
   * Require post text content
   * @default true
   */
  requireText?: boolean;

  /**
   * Minimum text length (characters)
   * @default 0
   */
  minTextLength?: number;

  /**
   * Require publication date
   * @default true
   */
  requireDate?: boolean;

  /**
   * Require author information
   * @default true
   */
  requireAuthor?: boolean;

  /**
   * Warn if engagement metrics are missing
   * @default true
   */
  warnOnMissingEngagement?: boolean;

  /**
   * Strict mode - treat warnings as errors
   * @default false
   */
  strictMode?: boolean;
}

export class PostValidator {
  private config: Required<ValidationConfig>;

  constructor(config: ValidationConfig = {}) {
    this.config = {
      requireId: config.requireId ?? true,
      requireText: config.requireText ?? true,
      minTextLength: config.minTextLength ?? 0,
      requireDate: config.requireDate ?? true,
      requireAuthor: config.requireAuthor ?? true,
      warnOnMissingEngagement: config.warnOnMissingEngagement ?? true,
      strictMode: config.strictMode ?? false,
    };
  }

  /**
   * Validate a single post
   *
   * @param post - Post to validate
   * @returns Validation result
   */
  validate(post: LinkedInPost): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Validate ID
    if (this.config.requireId && !post.id) {
      errors.push('Missing required field: id');
    } else if (post.id && typeof post.id !== 'string') {
      errors.push('Invalid id: must be a string');
    }

    // Validate text content
    if (this.config.requireText && !post.text) {
      errors.push('Missing required field: text');
    } else if (post.text) {
      if (typeof post.text !== 'string') {
        errors.push('Invalid text: must be a string');
      } else if (post.text.trim().length < this.config.minTextLength) {
        errors.push(
          `Text too short: minimum ${this.config.minTextLength} characters required`
        );
      } else if (post.text.trim().length === 0) {
        warnings.push('Text is empty or whitespace-only');
      }
    }

    // Validate publication date
    if (this.config.requireDate && !post.publishedAt) {
      errors.push('Missing required field: publishedAt');
    } else if (post.publishedAt) {
      if (typeof post.publishedAt !== 'string') {
        errors.push('Invalid publishedAt: must be a string');
      } else if (!this.isValidDate(post.publishedAt)) {
        warnings.push('Invalid date format or unparseable date');
      }
    }

    // Validate author
    if (this.config.requireAuthor) {
      if (!post.author) {
        errors.push('Missing required field: author');
      } else {
        if (!post.author.name) {
          errors.push('Missing required field: author.name');
        }
        if (!post.author.profileUrl) {
          warnings.push('Missing author.profileUrl');
        }
        if (!post.author.headline) {
          warnings.push('Missing author.headline');
        }
      }
    }

    // Validate engagement metrics
    if (post.engagement) {
      if (typeof post.engagement.likes !== 'number') {
        warnings.push('Invalid engagement.likes: must be a number');
      }
      if (typeof post.engagement.comments !== 'number') {
        warnings.push('Invalid engagement.comments: must be a number');
      }
      if (typeof post.engagement.reposts !== 'number') {
        warnings.push('Invalid engagement.reposts: must be a number');
      }
    } else if (this.config.warnOnMissingEngagement) {
      warnings.push('Missing engagement metrics');
    }

    // Validate media
    if (post.media) {
      if (!Array.isArray(post.media.images)) {
        warnings.push('Invalid media.images: must be an array');
      }
      if (!Array.isArray(post.media.videos)) {
        warnings.push('Invalid media.videos: must be an array');
      }
      if (!Array.isArray(post.media.documents)) {
        warnings.push('Invalid media.documents: must be an array');
      }
    }

    // Validate metadata
    if (post.metadata) {
      if (!post.metadata.scrapedAt) {
        warnings.push('Missing metadata.scrapedAt');
      } else if (!this.isValidDate(post.metadata.scrapedAt)) {
        warnings.push('Invalid metadata.scrapedAt date format');
      }

      if (!post.metadata.type) {
        warnings.push('Missing metadata.type');
      }
    }

    // Validate URL if present
    if (post.url && !this.isValidUrl(post.url)) {
      warnings.push('Invalid or malformed URL');
    }

    // In strict mode, warnings become errors
    if (this.config.strictMode && warnings.length > 0) {
      errors.push(...warnings);
      warnings.length = 0;
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Validate an array of posts
   *
   * @param posts - Posts to validate
   * @returns Validation results for each post
   */
  validateBatch(posts: LinkedInPost[]): {
    results: ValidationResult[];
    summary: {
      total: number;
      valid: number;
      invalid: number;
      totalErrors: number;
      totalWarnings: number;
    };
  } {
    const results = posts.map(post => this.validate(post));

    const summary = {
      total: posts.length,
      valid: results.filter(r => r.valid).length,
      invalid: results.filter(r => !r.valid).length,
      totalErrors: results.reduce((sum, r) => sum + r.errors.length, 0),
      totalWarnings: results.reduce((sum, r) => sum + r.warnings.length, 0),
    };

    if (summary.invalid > 0) {
      console.warn(
        `[Validator] ${summary.invalid}/${summary.total} posts failed validation ` +
        `(${summary.totalErrors} errors, ${summary.totalWarnings} warnings)`
      );
    } else if (summary.totalWarnings > 0) {
      console.log(
        `[Validator] All ${summary.total} posts valid with ${summary.totalWarnings} warnings`
      );
    } else {
      console.log(`[Validator] All ${summary.total} posts passed validation`);
    }

    return { results, summary };
  }

  /**
   * Filter out invalid posts from an array
   *
   * @param posts - Posts to filter
   * @returns Only valid posts
   */
  filterValid(posts: LinkedInPost[]): LinkedInPost[] {
    return posts.filter(post => this.validate(post).valid);
  }

  /**
   * Check if a string is a valid date
   */
  private isValidDate(dateString: string): boolean {
    const date = new Date(dateString);
    return !isNaN(date.getTime());
  }

  /**
   * Check if a string is a valid URL
   */
  private isValidUrl(urlString: string): boolean {
    try {
      const url = new URL(urlString);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }
}

/**
 * Quick validation function for a single post
 *
 * @param post - Post to validate
 * @returns True if valid, false otherwise
 */
export function isValidPost(post: LinkedInPost): boolean {
  const validator = new PostValidator();
  return validator.validate(post).valid;
}

/**
 * Validate and clean an array of posts
 * Removes invalid posts and logs results
 *
 * @param posts - Posts to validate
 * @param config - Validation configuration
 * @returns Valid posts only
 */
export function validateAndClean(
  posts: LinkedInPost[],
  config?: ValidationConfig
): LinkedInPost[] {
  const validator = new PostValidator(config);
  const { results, summary } = validator.validateBatch(posts);

  // Log detailed errors for invalid posts
  results.forEach((result, index) => {
    if (!result.valid) {
      console.error(
        `[Validator] Post #${index + 1} invalid:`,
        result.errors.join(', ')
      );
    }

    if (result.warnings.length > 0) {
      console.warn(
        `[Validator] Post #${index + 1} warnings:`,
        result.warnings.join(', ')
      );
    }
  });

  // Return only valid posts
  const validPosts = posts.filter((_, index) => results[index].valid);

  if (validPosts.length < posts.length) {
    console.log(
      `[Validator] Filtered ${posts.length - validPosts.length} invalid posts. ` +
      `${validPosts.length} posts remaining.`
    );
  }

  return validPosts;
}

/**
 * Create a strict validator (warnings become errors)
 */
export function createStrictValidator(): PostValidator {
  return new PostValidator({ strictMode: true });
}

/**
 * Create a lenient validator (only critical errors)
 */
export function createLenientValidator(): PostValidator {
  return new PostValidator({
    requireId: false,
    requireDate: false,
    requireAuthor: false,
    warnOnMissingEngagement: false,
    strictMode: false,
  });
}
