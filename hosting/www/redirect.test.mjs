import { expect, test } from "bun:test";
import redirect from "./redirect.js";

test("www goes straight to https on the game domain and keeps the full path and query", () => {
  for (const origin of ["http://www.playthe6ix.com", "https://www.playthe6ix.com"]) {
    for (const path of ["/", "/play/?start=flight", "/a%20b?tag=1&tag=2%2B3", "//example.org/"]) {
      const response = redirect.fetch(new Request(origin + path));
      expect(response.status).toBe(308);
      expect(response.headers.get("Location")).toBe("https://playthe6ix.com" + path);
    }
  }
});
