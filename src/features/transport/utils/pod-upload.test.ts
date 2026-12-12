import { describe, expect, it } from "vitest";
import { formatPodFileSize, validatePodFile } from "./pod-upload";

describe("pod-upload utilities", () => {
  it("accepts JPEG, PNG, and WEBP files within size limit", () => {
    expect(validatePodFile({ type: "image/jpeg", size: 250_000 })).toBeNull();
    expect(validatePodFile({ type: "image/png", size: 1_000_000 })).toBeNull();
    expect(validatePodFile({ type: "image/webp", size: 512_000 })).toBeNull();
  });

  it("rejects unsupported file types and oversized files", () => {
    expect(validatePodFile({ type: "application/pdf", size: 50_000 })).toBe(
      "UNSUPPORTED_TYPE"
    );
    expect(validatePodFile({ type: "image/svg+xml", size: 10_000 })).toBe(
      "UNSUPPORTED_TYPE"
    );
    expect(
      validatePodFile({ type: "image/jpeg", size: 6 * 1024 * 1024 })
    ).toBe("FILE_TOO_LARGE");
    expect(validatePodFile({ type: "image/jpeg", size: 0 })).toBe(
      "FILE_TOO_LARGE"
    );
  });

  it("formats human-readable file sizes", () => {
    expect(formatPodFileSize(500)).toBe("500 B");
    expect(formatPodFileSize(2048)).toBe("2.0 KB");
    expect(formatPodFileSize(2.5 * 1024 * 1024)).toBe("2.50 MB");
  });
});
