// @vitest-environment node
import { createECDH, randomBytes } from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as realWebPush from "web-push";

afterEach(() => vi.unstubAllEnvs());

describe("getWebPush", () => {
  it("returns a library that can sign and encrypt a notification", async () => {
    const keys = realWebPush.generateVAPIDKeys();
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", keys.publicKey);
    vi.stubEnv("VAPID_PRIVATE_KEY", keys.privateKey);
    const { getWebPush } = await import("./webPush");

    const device = createECDH("prime256v1");
    const details = getWebPush().generateRequestDetails(
      {
        endpoint: "https://push.example.test/device",
        keys: {
          p256dh: device.generateKeys().toString("base64url"),
          auth: randomBytes(16).toString("base64url"),
        },
      },
      "hello"
    );

    expect(details.headers.Authorization).toContain("vapid t=");
    expect(typeof getWebPush().sendNotification).toBe("function");
  });
});
