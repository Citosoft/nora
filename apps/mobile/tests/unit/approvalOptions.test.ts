import { describe, expect, it } from "vitest";
import type { ApprovalOption } from "@/types/approval.types";
import { approvalHint, approvalLayout } from "@/state/approvalOptions";

const option = (id: string, intent: ApprovalOption["intent"], scope?: ApprovalOption["scope"]): ApprovalOption => ({ id, label: id, intent, ...(scope ? { scope } : {}) });

describe("approval options", () => {
  it("pairs the narrowest allow with decline and keeps broader ones behind", () => {
    const always = option("always", "allow", "persistent");
    const once = option("once", "allow", "once");
    const deny = option("deny", "deny");
    expect(approvalLayout([always, once, deny])).toEqual({ pair: { allow: once, decline: deny }, others: [always] });
    expect(approvalHint(always, false)).toBe("From now on");
    expect(approvalHint(once, false)).toBeNull();
  });

  it("lists every option when there is no obvious pair", () => {
    const options = [option("a", "allow"), option("b", "allow")];
    expect(approvalLayout(options)).toEqual({ pair: null, others: options });
  });
});
