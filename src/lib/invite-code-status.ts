export type InviteCodeStatus = "Active" | "Used" | "Expired" | "Inactive";

type InviteCodeStatusInput = {
  is_active: boolean | null;
  current_uses: number | null;
  max_uses: number | null;
  expires_at: string | null;
};

export function getInviteCodeStatus(
  code: InviteCodeStatusInput,
  now = Date.now(),
): InviteCodeStatus {
  if (code.max_uses !== null && code.max_uses > 0 && (code.current_uses ?? 0) >= code.max_uses) {
    return "Used";
  }

  if (code.expires_at) {
    const expiresAt = Date.parse(code.expires_at);
    if (Number.isFinite(expiresAt) && expiresAt <= now) return "Expired";
  }

  return code.is_active ? "Active" : "Inactive";
}

export function getInviteCodeBadgeVariant(
  status: InviteCodeStatus,
): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "Active":
      return "default";
    case "Expired":
      return "destructive";
    case "Inactive":
      return "outline";
    case "Used":
      return "secondary";
  }
}