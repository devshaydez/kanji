import type { ReactNode } from "react";

/** Minimal root layout. Product screens and design are supplied separately. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
