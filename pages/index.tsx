import { useState, useRef } from "react";
import { createConnectTransport } from "@connectrpc/connect-web";
import { createClient } from "@connectrpc/connect";
import { PriceService } from "@/src/gen/price_connect";

type Ticker = { symbol: string; price: string | null };

export default function IndexPage() {
  const [input, setInput] = useState("");
  const [tickers, setTickers] = useState<Ticker[]>([]);
  const streams = useRef<Record<string, AbortController>>({});

  // 🔑 enable real streaming
  const transport = createConnectTransport({
  baseUrl: "/api",
  useBinaryFormat: false, // keep JSON for browser
});

const client = createClient(PriceService, transport);

  const addTicker = (raw: string) => {
    let symbol = raw.toUpperCase();
    if (!symbol.endsWith("USD")) symbol += "USD";
    if (tickers.some((t) => t.symbol === symbol)) return;

    setTickers((prev) => [...prev, { symbol, price: null }]);

    const controller = new AbortController();
    streams.current[symbol] = controller;

    (async () => {
      console.log("▶️ Starting stream for", symbol);
      try {
        const stream = client.streamPrice({ ticker: symbol }, { signal: controller.signal });
        let sawAny = false;
        for await (const update of stream) {
          sawAny = true;
          setTickers((prev) =>
            prev.map((t) => (t.symbol === symbol ? { ...t, price: update.price } : t))
          );
          console.log("💲 Live update:", symbol, update.price);
        }
        if (!sawAny) console.error("⚠️ No updates before disconnect:", symbol);
      } catch (err) {
        console.error("❌ Stream ended for", symbol, err);
      } finally {
        delete streams.current[symbol];
      }
    })();
  };

  const removeTicker = (symbol: string) => {
    const c = streams.current[symbol];
    if (c) {
      c.abort(); // tells server to close only this tab
      delete streams.current[symbol];
    }
    setTickers((prev) => prev.filter((t) => t.symbol !== symbol));
  };

  return (
    <div style={{ padding: 20, textAlign: "center" }}>
      <h1 style={{ fontSize: "2rem", marginBottom: "1rem" }}>
        Crypto Prices (Live)
      </h1>

      <div style={{ marginBottom: "2rem" }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Enter ticker (BTC, ETCUSD, etc.)"
          style={{
            padding: "0.5rem 1rem",
            fontSize: "1rem",
            borderRadius: "8px",
            border: "1px solid #ccc",
            marginRight: "0.5rem",
          }}
        />
        <button
          onClick={() => addTicker(input)}
          style={{
            padding: "0.5rem 1rem",
            fontSize: "1rem",
            borderRadius: "8px",
            background: "black",
            color: "white",
          }}
        >
          Add Ticker
        </button>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "1rem",
        }}
      >
        {tickers.map((t) => (
          <div
            key={t.symbol}
            style={{
              background: "#f0f0f0",
              padding: "1rem 2rem",
              borderRadius: "12px",
              fontSize: "1.5rem",
              fontWeight: "bold",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              width: "300px",
            }}
          >
            <span>{t.symbol}:&nbsp;</span>
            <span>{t.price || "Loading..."}</span>
            <button
              onClick={() => removeTicker(t.symbol)}
              style={{
                marginLeft: "1rem",
                background: "transparent",
                border: "none",
                fontSize: "1.2rem",
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
