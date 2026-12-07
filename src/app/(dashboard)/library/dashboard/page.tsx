import { getLibraryBooks, getLibraryBorrows, getLibraryExpenses, getLibrarySales } from "@/lib/actions/library";
import { LibraryDashboardClient } from "./LibraryDashboardClient";

export default async function LibraryDashboardPage() {
  const [books, borrows, expenses, sales] = await Promise.all([
    getLibraryBooks(),
    getLibraryBorrows(),
    getLibraryExpenses(),
    getLibrarySales(),
  ]);

  return <LibraryDashboardClient books={books} borrows={borrows} expenses={expenses} sales={sales} />;
}
