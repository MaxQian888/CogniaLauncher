"use client";

import { AlertCircle, RotateCcw, Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";

interface RouteErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
  routeLabel?: string;
}

export function RouteError({ error, reset, routeLabel }: RouteErrorProps) {
  return (
    <div className="flex items-center justify-center min-h-[50vh] p-6">
      <div className="w-full max-w-md text-center">
        <div className="flex justify-center mb-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive/10 border border-destructive/20">
            <AlertCircle className="h-7 w-7 text-destructive" />
          </div>
        </div>
        <h2 className="text-lg font-semibold tracking-tight mb-1">
          {routeLabel ? `${routeLabel} failed to load` : "Something went wrong"}
        </h2>
        <p className="text-sm text-muted-foreground mb-6 max-w-xs mx-auto">
          {error.message || "An unexpected error occurred in this section."}
        </p>
        <div className="flex justify-center gap-3">
          <Button variant="outline" onClick={reset} className="gap-2">
            <RotateCcw className="h-4 w-4" />
            Try Again
          </Button>
          <Button asChild variant="outline" className="gap-2">
            <Link href="/">
              <Home className="h-4 w-4" />
              Dashboard
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
