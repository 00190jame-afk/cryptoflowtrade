import { describe, expect, it } from "vitest";
import { getInviteCodeStatus } from "@/lib/invite-code-status";

const expiresAt = "2027-01-02T13:00:00.000Z";
const baseCode = {
  is_active: true,
  current_uses: 0,
  max_uses: 1,
  expires_at: expiresAt,
};

describe("getInviteCodeStatus", () => {
  it("shows a one-use code as active before it is claimed and before expiry", () => {
    expect(getInviteCodeStatus(baseCode, Date.parse("2027-01-02T12:59:59.000Z"))).toBe("Active");
  });

  it("shows a code as used once its one allowed registration is counted", () => {
    expect(getInviteCodeStatus({ ...baseCode, current_uses: 1 }, Date.parse("2027-01-02T12:00:00.000Z"))).toBe("Used");
  });

  it("shows an unused code as expired at its 24-hour deadline", () => {
    expect(getInviteCodeStatus(baseCode, Date.parse(expiresAt))).toBe("Expired");
  });

  it("keeps manually inactive codes distinct from used or expired codes", () => {
    expect(getInviteCodeStatus({ ...baseCode, is_active: false }, Date.parse("2027-01-02T12:00:00.000Z"))).toBe("Inactive");
  });
});