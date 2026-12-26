import { describe, expect, it } from "vitest";
import { resolveApiBaseUrl, resolveWsBaseUrl } from "./index";

describe("frontend config URL resolution", () => {
  it("falls back to local gateway defaults when env vars are unset", () => {
    const api = resolveApiBaseUrl(undefined);
    const ws = resolveWsBaseUrl(undefined, api);
    expect(api).toBe("http://localhost:3000/api/v1");
    expect(ws).toBe("http://localhost:3000");
  });

  it("uses same-origin empty WS base when NEXT_PUBLIC_API_URL is relative", () => {
    const api = resolveApiBaseUrl("/api/v1");
    const ws = resolveWsBaseUrl(undefined, api);
    expect(api).toBe("/api/v1");
    expect(ws).toBe("");
  });

  it("strips trailing slashes on relative NEXT_PUBLIC_API_URL", () => {
    const api = resolveApiBaseUrl("/api/v1/");
    const ws = resolveWsBaseUrl("", api);
    expect(api).toBe("/api/v1");
    expect(ws).toBe("");
  });

  it("derives WS origin from absolute NEXT_PUBLIC_API_URL", () => {
    const api = resolveApiBaseUrl("https://logix.example.com/api/v1/");
    const ws = resolveWsBaseUrl(undefined, api);
    expect(api).toBe("https://logix.example.com/api/v1");
    expect(ws).toBe("https://logix.example.com");
  });

  it("respects explicit absolute NEXT_PUBLIC_WS_URL and strips trailing slash", () => {
    const ws = resolveWsBaseUrl(
      "https://ws.logix.example.com/",
      "https://logix.example.com/api/v1",
    );
    expect(ws).toBe("https://ws.logix.example.com");
  });

  it("normalizes explicit same-origin NEXT_PUBLIC_WS_URL='/' to empty string", () => {
    const ws = resolveWsBaseUrl("/", "https://logix.example.com/api/v1");
    expect(ws).toBe("");
  });
});
