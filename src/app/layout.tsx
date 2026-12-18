import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { headers } from "next/headers";
import { Toaster } from "sonner";
import { getSession } from "@/lib/auth";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin", "latin-ext"], variable: "--font-jakarta", display: "swap" });

export const metadata: Metadata = {
  title: { default: "ARCA Hub", template: "%s · ARCA Hub" },
  description: "IT-Service-Management der Arca-IT AG",
  robots: { index: false, follow: false },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#ab2626" };

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const session = await getSession().catch(() => null);
  const theme = session?.theme ?? "system";
  return (
    <html lang="de-CH" className={`${jakarta.variable} ${theme === "dark" ? "dark" : ""}`} suppressHydrationWarning>
      <head>
        {theme === "system" && (
          <script
            nonce={nonce}
            dangerouslySetInnerHTML={{
              __html: "try{if(matchMedia('(prefers-color-scheme: dark)').matches)document.documentElement.classList.add('dark')}catch(e){}",
            }}
          />
        )}
      </head>
      <body>
        {children}
        <Toaster position="bottom-right" toastOptions={{ className: "!rounded-lg !border-border !bg-surface !text-fg !text-sm !shadow-pop" }} />
      </body>
    </html>
  );
}
