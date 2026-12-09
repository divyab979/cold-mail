import { describe, expect, it } from "vitest";
import { buildGmailAfterQuery, checkpointToInternalMs } from "./message-utils";

describe("buildGmailAfterQuery", () => {
  it("converts millisecond checkpoint to seconds for Gmail", () => {
    expect(buildGmailAfterQuery("1730000000000")).toBe("after:1730000000");
  });

  it("uses seconds checkpoint as-is", () => {
    expect(buildGmailAfterQuery("1730000000")).toBe("after:1730000000");
  });

  it("backfills when no checkpoint", () => {
    expect(buildGmailAfterQuery(null)).toBe("newer_than:30d");
  });
});

describe("checkpointToInternalMs", () => {
  it("normalizes seconds to ms", () => {
    expect(checkpointToInternalMs("1730000000")).toBe(BigInt(1730000000000));
  });
});
