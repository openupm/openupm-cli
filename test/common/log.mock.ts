import type { Logger } from "../../src/cli/logger.js";
import { type Mocked, vi } from "vitest";

/**
 * Creates mock logger.
 */
export function makeMockLogger(): Mocked<Logger> {
  return {
    level: "notice",
    verbose: vi.fn(),
    notice: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    disableColor: vi.fn(),
  };
}
