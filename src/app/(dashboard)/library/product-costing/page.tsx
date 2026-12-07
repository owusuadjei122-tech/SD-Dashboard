import { getLibraryBooks } from "@/lib/actions/library";
import { LibraryCostingClient } from "./LibraryCostingClient";

export default async function LibraryProductCostingPage() {
  const books = await getLibraryBooks();
  return <LibraryCostingClient initialBooks={books} />;
}
