import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/sonner";
import { AppShell } from "@/components/app-shell";
import {
  ThemeProvider,
  LocaleProvider,
  LogProvider,
  PluginUiEffectsProvider,
  PluginActivationProvider,
  TrayProvider,
  DeferredProviders,
  DownloadRuntimeProvider,
  QueryProvider,
} from "@/components/providers";
import en from "@/messages/en.json";
import zh from "@/messages/zh.json";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CogniaLauncher",
  description: "Cross-platform environment and package manager",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          enableColorScheme
        >
          <LocaleProvider initialLocale="en" messages={{ en, zh }}>
            <QueryProvider>
              <AppShell>{children}</AppShell>
              <DeferredProviders>
                <TrayProvider>
                  <PluginUiEffectsProvider>
                    <PluginActivationProvider>
                      <DownloadRuntimeProvider>
                        <LogProvider>{null}</LogProvider>
                      </DownloadRuntimeProvider>
                    </PluginActivationProvider>
                  </PluginUiEffectsProvider>
                </TrayProvider>
              </DeferredProviders>
            </QueryProvider>
          </LocaleProvider>
        </ThemeProvider>
        <Toaster position="bottom-right" richColors />
      </body>
    </html>
  );
}
