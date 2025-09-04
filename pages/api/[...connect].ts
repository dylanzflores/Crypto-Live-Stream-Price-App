import { nextJsApiRouter } from "@connectrpc/connect-next";
import type { ConnectRouter } from "@connectrpc/connect";
import { PriceService } from "@/src/gen/price_connect";
import { chromium, type Browser } from "playwright";

// ---------- Browser singleton ----------
let browserPromise: Promise<Browser> | null = null;
async function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium.launch({ headless: false });
    console.log("🚀 Browser launched");
  }
  return browserPromise;
}

// ---------- Playwright tab per ticker ----------
async function startPriceStream(
  ticker: string,
  onPrice: (price: string) => void
) {
  const browser = await getBrowser();
  const page = await browser.newPage();

  let symbol = ticker.toUpperCase();
  if (!symbol.endsWith("USD")) symbol += "USD";
  const url = `https://www.tradingview.com/symbols/${symbol}/?exchange=BINANCE`;

  await page.exposeBinding("sendPrice", (_source, price: string) => onPrice(price));
  await page.goto(url, { waitUntil: "domcontentloaded" });

  await page.evaluate(() => {
    const target =
      document.querySelector('[data-symbol-last-price]') ||
      document.querySelector('[data-symbol-last]') ||
      document.querySelector('div[class*="last"]') ||
      document.querySelector('span[class*="last"]');

    if (!target) {
      console.error("❌ Could not find price element on TradingView page");
      return;
    }

    const sendUpdate = () => {
      const price = (target as HTMLElement).innerText || "";
      (window as any).sendPrice(price);
    };

    // initial + on change
    sendUpdate();
    new MutationObserver(sendUpdate).observe(target, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    // keepalive heartbeat (every 5s)
    setInterval(sendUpdate, 5000);
  });

  console.log("📡 Streaming started for", symbol);

  return async () => {
    console.log("🛑 Closing tab for", symbol);
    await page.close();
  };
}

// ---------- tiny async queue to bridge callbacks -> async generator ----------
function makeQueue<T>() {
  const q: T[] = [];
  let resolver: ((v: T) => void) | null = null;
  return {
    push(v: T) {
      if (resolver) {
        const r = resolver;
        resolver = null;
        r(v);
      } else {
        q.push(v);
      }
    },
    async *iterate() {
      try {
        while (true) {
          const value =
            q.length > 0
              ? q.shift()!
              : await new Promise<T>((res) => {
                  resolver = res;
                });
          yield value;
        }
      } finally {
        // consumer ended
      }
    },
  };
}

// ---------- Connect router: async generator (server streaming) ----------
function routes(router: ConnectRouter) {
  router.service(PriceService, {
    async *streamPrice(req) {
      console.log("✅ Client connected for", req.ticker);

      const queue = makeQueue<string>();
      const stop = await startPriceStream(req.ticker, (price) => queue.push(price));

      try {
        for await (const price of queue.iterate()) {
          yield { ticker: req.ticker, price };
        }
      } finally {
        console.log("❌ Client disconnected for", req.ticker);
        await stop(); // should close just the tab
      }
    },
  });
}


const { handler, config } = nextJsApiRouter({ routes });
export { handler as default, config };
