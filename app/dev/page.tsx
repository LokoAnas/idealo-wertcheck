import { notFound } from "next/navigation";
import { Gallery } from "./Gallery";

// Every presentational component rendered on its own with SPEC §13 sample data.
export default function DevPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <Gallery />;
}
