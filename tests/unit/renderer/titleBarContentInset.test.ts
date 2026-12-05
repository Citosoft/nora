import assert from "node:assert/strict";
import test from "node:test";
import {
  canShowTitleBarLeadingSlot,
  MIN_TITLE_BAR_LEADING_SLOT_INSET,
  resolveTitleBarContentInset
} from "@/components/app/logic/titleBarContentInset";

test("measures from the title bar's middle region to the content column", () => {
  assert.equal(resolveTitleBarContentInset(320, 180), 140);
});

test("stays at zero when the content column starts under the title bar controls", () => {
  assert.equal(resolveTitleBarContentInset(48, 180), 0);
});

test("rounds fractional layout positions", () => {
  assert.equal(resolveTitleBarContentInset(300.6, 180.2), 120);
});

test("docks the leading control left of the divider only when the inset meets the minimum width", () => {
  assert.equal(canShowTitleBarLeadingSlot(0), false);
  assert.equal(canShowTitleBarLeadingSlot(MIN_TITLE_BAR_LEADING_SLOT_INSET - 1), false);
  assert.equal(canShowTitleBarLeadingSlot(MIN_TITLE_BAR_LEADING_SLOT_INSET), true);
  assert.equal(canShowTitleBarLeadingSlot(MIN_TITLE_BAR_LEADING_SLOT_INSET + 80), true);
});
