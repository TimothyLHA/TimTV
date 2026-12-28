import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TimTV Vault",
  description: "Custom Stremio add-on and magnet vault"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
