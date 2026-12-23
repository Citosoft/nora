import { afterEach, describe, expect, it, vi } from "vitest";
import { isIosWeb } from "@/platform/iosWeb.web";

const mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15";

function detect(userAgent: string, maxTouchPoints: number): boolean {
  vi.stubGlobal("navigator", { userAgent, maxTouchPoints });
  return isIosWeb();
}

describe("iOS web detection", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("recognises iPhones in any browser", () => {
    expect(detect("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/130.0", 5)).toBe(true);
  });

  it("tells an iPad reporting itself as a Mac from a real Mac", () => {
    expect(detect(mac, 5)).toBe(true);
    expect(detect(mac, 0)).toBe(false);
  });

  it("leaves out Android", () => {
    expect(detect("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/130.0 Mobile", 5)).toBe(false);
  });
});
