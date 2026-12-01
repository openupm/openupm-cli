import { describe, expect, it } from "vitest";
import {
  formatPackumentInfo,
  sanitizeForTerminal,
} from "../../../src/cli/output-formatting.js";
import { DomainName } from "../../../src/domain/domain-name.js";
import type { UnityPackument } from "../../../src/domain/packument.js";
import { SemanticVersion } from "../../../src/domain/semantic-version.js";

describe("terminal output sanitizing", () => {
  it("should remove escape and control characters", () => {
    const actual = sanitizeForTerminal(
      "a\u001b[31mb\u001b[0m\u0000c\u007fd\te\nf"
    );

    expect(actual).toEqual("a[31mb[0mcd\te\nf");
  });

  it("should keep plain text untouched", () => {
    const text = "Cinemachine — smart camera tools.\nSecond line.";

    expect(sanitizeForTerminal(text)).toEqual(text);
  });

  it("should sanitize untrusted fields when formatting a packument", () => {
    const name = DomainName.parse("com.some.package");
    const version = SemanticVersion.parse("1.0.0");
    const packument: UnityPackument = {
      name,
      "dist-tags": { latest: version },
      versions: {
        [version]: {
          name,
          version,
          license: "MIT\u001b[0m",
          displayName: "Name\u001b[2J",
          description: "Description\u001b[31m",
          keywords: ["good", "bad\u001b[8m"],
          homepage: "https://example.com/\u001b[1m",
          dist: {
            tarball: "https://example.com/pkg.tgz\u001b[0m",
            shasum: "abc\u001b[0m",
          },
        },
      },
    };

    const output = formatPackumentInfo(packument, "\n");

    expect(output).not.toContain("\u001b");
  });
});
