import "highlight.js/styles/github-dark.css";
import "./globals.css";

export const metadata = {
  title: "Relay | AI Chat",
  description: "An AI chat workspace with four personas.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
