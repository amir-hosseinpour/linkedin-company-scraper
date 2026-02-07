/**
 * Logging Utility Module
 *
 * Provides structured logging using Winston with console and optional file output.
 * Supports different log levels and formatted output for development and production.
 */

import * as winston from 'winston';
import { mkdirSync, existsSync } from 'fs';
import { join } from 'path';

/**
 * Logger configuration interface
 */
interface LoggerConfig {
  level?: string;
  logToFile?: boolean;
  logDirectory?: string;
}

/**
 * Custom log format for console output
 */
const consoleFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.colorize(),
  winston.format.printf(({ timestamp, level, message, ...meta }) => {
    let logMessage = `${timestamp} [${level}]: ${message}`;

    // Add metadata if present
    if (Object.keys(meta).length > 0) {
      logMessage += ` ${JSON.stringify(meta)}`;
    }

    return logMessage;
  })
);

/**
 * JSON format for file output
 */
const fileFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.json()
);

/**
 * Create and configure Winston logger instance
 */
export function createLogger(config?: Partial<LoggerConfig>): winston.Logger {
  const logConfig = {
    level: config?.level || 'info',
    logToFile: config?.logToFile || false,
    logDirectory: config?.logDirectory || './logs',
  };

  // Create transports array
  const transports: winston.transport[] = [
    // Console transport - always enabled
    new winston.transports.Console({
      format: consoleFormat,
    }),
  ];

  // Add file transport if enabled
  if (logConfig.logToFile) {
    // Ensure log directory exists
    if (!existsSync(logConfig.logDirectory)) {
      mkdirSync(logConfig.logDirectory, { recursive: true });
    }

    // Add combined log file
    transports.push(
      new winston.transports.File({
        filename: join(logConfig.logDirectory, 'scraper.log'),
        format: fileFormat,
        maxsize: 10485760, // 10MB
        maxFiles: 5,
      })
    );

    // Add error log file
    transports.push(
      new winston.transports.File({
        filename: join(logConfig.logDirectory, 'error.log'),
        level: 'error',
        format: fileFormat,
        maxsize: 10485760, // 10MB
        maxFiles: 5,
      })
    );
  }

  // Create logger instance
  const logger = winston.createLogger({
    level: logConfig.level,
    transports,
    // Handle uncaught exceptions and rejections
    exceptionHandlers: logConfig.logToFile
      ? [
          new winston.transports.File({
            filename: join(logConfig.logDirectory, 'exceptions.log'),
            format: fileFormat,
          }),
        ]
      : undefined,
    rejectionHandlers: logConfig.logToFile
      ? [
          new winston.transports.File({
            filename: join(logConfig.logDirectory, 'rejections.log'),
            format: fileFormat,
          }),
        ]
      : undefined,
  });

  return logger;
}

/**
 * Default logger instance (singleton)
 * Can be reconfigured by calling createLogger() with config
 */
let defaultLogger: winston.Logger | null = null;

/**
 * Get or create default logger instance
 */
export function getLogger(): winston.Logger {
  if (!defaultLogger) {
    defaultLogger = createLogger();
  }
  return defaultLogger;
}

/**
 * Initialize logger with configuration
 * Should be called once at application startup
 */
export function initLogger(config: LoggerConfig): winston.Logger {
  defaultLogger = createLogger(config);
  return defaultLogger;
}

/**
 * Export logger instance for convenience
 */
export const logger = getLogger();

/**
 * Helper function to log scraping progress
 */
export function logProgress(
  message: string,
  current: number,
  total: number,
  metadata?: Record<string, any>
): void {
  const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
  logger.info(message, {
    current,
    total,
    percentage: `${percentage}%`,
    ...metadata,
  });
}

/**
 * Helper function to log errors with context
 */
export function logError(
  error: Error,
  context: string,
  metadata?: Record<string, any>
): void {
  logger.error(`Error in ${context}: ${error.message}`, {
    error: {
      name: error.name,
      message: error.message,
      stack: error.stack,
    },
    context,
    ...metadata,
  });
}

/**
 * Helper function to log performance metrics
 */
export function logPerformance(
  operation: string,
  durationMs: number,
  metadata?: Record<string, any>
): void {
  logger.debug(`Performance: ${operation}`, {
    operation,
    durationMs,
    durationSeconds: (durationMs / 1000).toFixed(2),
    ...metadata,
  });
}
