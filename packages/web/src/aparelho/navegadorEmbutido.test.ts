import { expect, test } from "vitest";
import { navegadorEmbutido } from "./navegadorEmbutido.ts";

const INSTAGRAM =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 334.0.4.32.98 (iPhone14,5; iOS 17_5; pt_BR; pt; scale=3.00; 1170x2532; 610648103)";
const FACEBOOK =
  "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.179 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/464.0.0.42.110;]";
const TIKTOK =
  "Mozilla/5.0 (Linux; Android 13; moto g54 5G Build/T1TDS33.21-48-13; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/123.0.6312.118 Mobile Safari/537.36 trill_340103 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/34.1.3 ByteLocale/pt-BR Region/BR BytedanceWebview/d8a21c6";
const CHROME =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36";
const SAFARI =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

test("Instagram, Facebook e TikTok são embutidos; Chrome e Safari não", () => {
  expect(navegadorEmbutido(INSTAGRAM)).toBe(true);
  expect(navegadorEmbutido(FACEBOOK)).toBe(true);
  expect(navegadorEmbutido(TIKTOK)).toBe(true);
  expect(navegadorEmbutido(CHROME)).toBe(false);
  expect(navegadorEmbutido(SAFARI)).toBe(false);
});
