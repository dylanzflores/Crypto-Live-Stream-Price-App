import { useState, useRef } from "react";

type Ticker = {
  symbol: string;
  price: string | null;
};

export default function Home() {
  const [input, setInput] = useState("");
  const [tickers, setTickers] = useState<Ticker[]>([]);
  const streams = useRef<Record<string, EventSource>>({});

  const addTicker = (ticker: string) => {
    const symbol = ticker.toUpperCase().endsWith("USD")
      ? ticker.toUpperCase()
      : ticker.toUpperCase() + "USD";

    // Prevent duplicates
    if (tickers.find((t) => t.symbol === symbol)) return;

    // Add placeholder first
    setTickers((prev) =>
      [...prev, { symbol, price: null }].sort((a, b) =>
        a.symbol.localeCompare(b.symbol)
      )
    );

    // Start live stream
    const evtSource = new EventSource(`/api/price?ticker=${symbol}`);
    streams.current[symbol] = evtSource;

    evtSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      const cleanedUpData = String(data.price)
        .replace(/[\r\n]+/g, "") // Remove carriage returns and newlines
        .replace(/[A-Z]+$/g, "") // Remove trailing uppercase chars
        .trim();

      setTickers((prev) =>
        prev
          .map((t) =>
            t.symbol === symbol ? { ...t, price: cleanedUpData } : t
          )
          .sort((a, b) => a.symbol.localeCompare(b.symbol))
      );

      console.log("Frontend received:", symbol, cleanedUpData);
    };

    evtSource.onerror = () => {
      console.error("Stream error for", symbol);
      evtSource.close();
    };
  };
  // Remove Ticker
  const removeTicker = (symbol: string) => {
    // Refer back to Ref, close browsers
    if (streams.current[symbol]) {
      streams.current[symbol].close();
      delete streams.current[symbol];
    }

    setTickers((prev) =>
      prev
        .filter((t) => t.symbol !== symbol)
        .sort((a, b) => a.symbol.localeCompare(b.symbol))
    );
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
