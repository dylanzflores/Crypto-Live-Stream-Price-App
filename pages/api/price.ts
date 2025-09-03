import { NextApiRequest, NextApiResponse } from "next";
import { chromium } from "playwright";

// Disable body parsing for streaming
export const config = {
  api: {
    bodyParser: false,
  },
};

export default async (req: NextApiRequest, res: NextApiResponse) => {
  const { ticker } = req.query;

  if (typeof ticker !== "string") {
    res.status(400).json({ error: "Invalid ticker" });
    return;
  }

  let symbol = ticker.toUpperCase();
  if (!symbol.endsWith("USD")) {
    symbol += "USD";
  }

  const url = `https://www.tradingview.com/symbols/${symbol}/?exchange=BINANCE`;
  console.log("Navigating to:", url);

  // Launch Playwright browser (headed mode is sometimes needed for TradingView)
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  // Set up response headers for Server-Sent Events
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");

  // Expose a binding so the page can send price updates back to the server
  await page.exposeBinding("sendPrice", (_source, price: string) => {
    res.write(`data: ${JSON.stringify({ price })}\n\n`);
  });

  await page.goto(url, { waitUntil: "domcontentloaded" });

  await page.evaluate(() => {
    const target =
      document.querySelector('[data-symbol-last]') ||
      document.querySelector('[class*="last"]');

    if (!target) return;

    const sendUpdate = () => {
      (window as any).sendPrice(target.textContent || "");
    };

    sendUpdate();

    new MutationObserver(sendUpdate).observe(target, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  });

  page.on("console", (msg) => console.log("PAGE LOG:", msg.text()));

  // Cleanup
  req.on("close", async () => {
    console.log("Client disconnected. Closing browser.");
    await browser.close();
    res.end();
  });
};
