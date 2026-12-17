import type { Metadata } from "next";
import "@xyflow/react/dist/style.css";
import "./globals.css";
import "./marketing.css";

export const metadata: Metadata = {
  title: "ERD Craft — Visual Database Design & AI-Assisted Modeling",
  description: "Design database schemas visually, review PostgreSQL migration changes, and collaborate on shared ERD workspaces.",
  applicationName: "ERD Craft",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  openGraph: {
    title: "ERD Craft — Design database schemas visually",
    description: "Visual database modeling, AI-assisted schema proposals, and real-time collaboration.",
    type: "website"
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
