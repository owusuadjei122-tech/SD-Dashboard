import { getLibraryBooks, getLibrarySales } from "@/lib/actions/library";
import { LibrarySalesClient } from "./LibrarySalesClient";

export default async function LibrarySalesPage() {
  const [books, sales] = await Promise.all([getLibraryBooks(), getLibrarySales()]);
  return <LibrarySalesClient initialBooks={books} initialSales={sales} />;
}
