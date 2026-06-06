import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Home / Feed",
  description: "Social feed — X-style timeline",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="bg-white text-[#0f1419] antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
