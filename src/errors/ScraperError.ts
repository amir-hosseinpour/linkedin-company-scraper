/**
 * Custom Error Classes for LinkedIn Scraper
 *
 * Provides categorized error types for better error handling and debugging:
 * - Authentication errors
 * - Rate limiting errors
 * - Network errors
 * - Scraping/parsing errors
 * - System errors
 */

import type { ErrorCategory } from '../types/index';

/**
 * Base scraper error class with category support
 */
export class ScraperError extends Error {
  public readonly category: ErrorCategory;
  public readonly timestamp: Date;
  public readonly context?: Record<string, any>;

  constructor(
    message: string,
    category: ErrorCategory = 'unknown',
    context?: Record<string, any>
  ) {
    super(message);
    this.name = 'ScraperError';
    this.category = category;
    this.timestamp = new Date();
    this.context = context;

    // Maintains proper stack trace
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, ScraperError);
    }
  }

  /**
   * Convert error to JSON for logging
   */
  toJSON(): Record<string, any> {
    return {
      name: this.name,
      message: this.message,
      category: this.category,
      timestamp: this.timestamp.toISOString(),
      context: this.context,
      stack: this.stack,
    };
  }

  /**
   * Get a user-friendly error message
   */
  getUserMessage(): string {
    switch (this.category) {
      case 'authentication':
        return `Authentication failed: ${this.message}. Please check your LinkedIn cookies.`;
      case 'rate_limit':
        return `Rate limit reached: ${this.message}. Please wait before retrying.`;
      case 'network':
        return `Network error: ${this.message}. Please check your internet connection.`;
      case 'scraping':
        return `Scraping error: ${this.message}. The page structure may have changed.`;
      case 'system':
        return `System error: ${this.message}.`;
      default:
        return `Error: ${this.message}`;
    }
  }
}

/**
 * Authentication-related errors
 */
export class AuthenticationError extends ScraperError {
  constructor(message: string, context?: Record<string, any>) {
    super(message, 'authentication', context);
    this.name = 'AuthenticationError';
  }
}

/**
 * Rate limiting errors
 */
export class RateLimitError extends ScraperError {
  public readonly retryAfterMs?: number;

  constructor(message: string, retryAfterMs?: number, context?: Record<string, any>) {
    super(message, 'rate_limit', { ...context, retryAfterMs });
    this.name = 'RateLimitError';
    this.retryAfterMs = retryAfterMs;
  }

  getRetryAfterSeconds(): number {
    return this.retryAfterMs ? Math.ceil(this.retryAfterMs / 1000) : 60;
  }
}

/**
 * Network-related errors
 */
export class NetworkError extends ScraperError {
  constructor(message: string, context?: Record<string, any>) {
    super(message, 'network', context);
    this.name = 'NetworkError';
  }
}

/**
 * Scraping/parsing errors
 */
export class ScrapingError extends ScraperError {
  public readonly selector?: string;
  public readonly pageUrl?: string;

  constructor(
    message: string,
    selector?: string,
    pageUrl?: string,
    context?: Record<string, any>
  ) {
    super(message, 'scraping', { ...context, selector, pageUrl });
    this.name = 'ScrapingError';
    this.selector = selector;
    this.pageUrl = pageUrl;
  }
}

/**
 * System-related errors (filesystem, permissions, etc.)
 */
export class SystemError extends ScraperError {
  constructor(message: string, context?: Record<string, any>) {
    super(message, 'system', context);
    this.name = 'SystemError';
  }
}

/**
 * Configuration errors
 */
export class ConfigurationError extends ScraperError {
  public readonly field?: string;

  constructor(message: string, field?: string, context?: Record<string, any>) {
    super(message, 'system', { ...context, field });
    this.name = 'ConfigurationError';
    this.field = field;
  }
}

/**
 * Validation errors
 */
export class ValidationError extends ScraperError {
  public readonly validationErrors: string[];

  constructor(message: string, validationErrors: string[], context?: Record<string, any>) {
    super(message, 'scraping', { ...context, validationErrors });
    this.name = 'ValidationError';
    this.validationErrors = validationErrors;
  }
}

/**
 * Check if an error is retryable
 */
export function isRetryableError(error: Error): boolean {
  if (error instanceof ScraperError) {
    // Retry network and rate limit errors
    return error.category === 'network' || error.category === 'rate_limit';
  }

  // Retry common network errors
  const retryableMessages = [
    'ECONNRESET',
    'ETIMEDOUT',
    'ENOTFOUND',
    'ECONNREFUSED',
    'timeout',
    'network',
  ];

  return retryableMessages.some(msg =>
    error.message.toLowerCase().includes(msg.toLowerCase())
  );
}

/**
 * Get retry delay for an error (in milliseconds)
 */
export function getRetryDelay(error: Error, attempt: number): number {
  if (error instanceof RateLimitError && error.retryAfterMs) {
    return error.retryAfterMs;
  }

  // Exponential backoff: 2^attempt * 1000ms, max 30 seconds
  return Math.min(Math.pow(2, attempt) * 1000, 30000);
}

/**
 * Categorize an unknown error
 */
export function categorizeError(error: Error): ErrorCategory {
  if (error instanceof ScraperError) {
    return error.category;
  }

  const message = error.message.toLowerCase();

  if (message.includes('auth') || message.includes('login') || message.includes('cookie')) {
    return 'authentication';
  }

  if (message.includes('rate') || message.includes('limit') || message.includes('throttle')) {
    return 'rate_limit';
  }

  if (
    message.includes('network') ||
    message.includes('timeout') ||
    message.includes('econnreset') ||
    message.includes('enotfound')
  ) {
    return 'network';
  }

  if (
    message.includes('selector') ||
    message.includes('element') ||
    message.includes('parse')
  ) {
    return 'scraping';
  }

  if (message.includes('permission') || message.includes('eacces') || message.includes('enoent')) {
    return 'system';
  }

  return 'unknown';
}

/**
 * Wrap an unknown error in a ScraperError
 */
export function wrapError(error: unknown, defaultMessage?: string): ScraperError {
  if (error instanceof ScraperError) {
    return error;
  }

  if (error instanceof Error) {
    const category = categorizeError(error);
    return new ScraperError(error.message, category, { originalError: error.name });
  }

  const message = defaultMessage ?? 'An unknown error occurred';
  return new ScraperError(
    typeof error === 'string' ? error : message,
    'unknown',
    { originalError: String(error) }
  );
}
