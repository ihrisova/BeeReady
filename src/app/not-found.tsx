import type { Metadata } from "next";
import { NotFoundView } from "@/components/shell/NotFoundView";

// Metadata is rendered on the server, before the saved language is known, so it stays Bulgarian.
export const metadata: Metadata = {
  title: "Страницата не е намерена — BeeReady",
};

/** 404 for unmatched URLs and notFound() calls. The view is a client component so it follows the app language. */
export default function NotFound() {
  return <NotFoundView />;
}
