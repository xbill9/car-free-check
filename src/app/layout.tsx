import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Car-Free Check: can you get there without a car?",
  description:
    "For people in Mercer County, NJ without a car: check a trip by bus or train at the hour you need it, see how it compares with driving, and see when service near you stops.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b6e4f" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
