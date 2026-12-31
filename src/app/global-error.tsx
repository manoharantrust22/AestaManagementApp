"use client";

import { useEffect } from "react";

/** Last resort: the app frame itself failed, so no theme or providers here. */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("App error:", error);
  }, [error]);

  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, padding: 24, textAlign: "center" }}>
        <h1 style={{ fontSize: 22 }}>The app could not open</h1>
        <p>Your saved entries are safe. Check the internet connection and try again.</p>
        <button
          onClick={reset}
          style={{ font: "inherit", padding: "12px 20px", borderRadius: 8, border: 0, background: "#1565c0", color: "#fff" }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}
