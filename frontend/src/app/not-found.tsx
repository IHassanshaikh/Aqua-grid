import Link from "next/link";
import { Droplets } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center py-24 text-center">
      <Droplets className="size-10 text-primary" aria-hidden />
      <h1 className="mt-4 text-xl font-semibold">Page not available</h1>
      <p className="mt-2 text-sm text-muted">
        This module is not built yet. Return to the overview to see the current platform status.
      </p>
      <Link
        href="/overview"
        className="mt-6 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-canvas hover:bg-primary/90"
      >
        Back to overview
      </Link>
    </div>
  );
}
