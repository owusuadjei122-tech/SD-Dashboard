"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Edit2, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createLibraryBook, updateLibraryBook } from "@/lib/actions/library";
import { AddBookModal } from "../books/AddBookModal";

interface BookRow {
  id: string;
  title: string;
  author: string;
  category: string;
  isbn: string | null;
  quantity: number;
  available_copies: number;
  borrowed_copies: number;
  status: string;
  cost_price: number;
  selling_price: number;
}

type BookForm = { title: string; author: string; category: string; isbn: string; quantity: number; cost_price: number; selling_price: number };

export function LibraryCostingClient({ initialBooks }: { initialBooks: BookRow[] }) {
  const router = useRouter();
  const [books, setBooks] = useState(initialBooks);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<BookRow | null>(null);

  const filtered = useMemo(
    () => books.filter((book) => `${book.title} ${book.author}`.toLowerCase().includes(query.toLowerCase())),
    [books, query]
  );

  const addBook = async (data: BookForm) => {
    const created = await createLibraryBook(data);
    setBooks((current) => [{ ...created, borrowed_copies: 0, status: created.available_copies > 0 ? "Available" : "Unavailable" }, ...current]);
    setAdding(false);
    router.refresh();
  };

  const saveBook = async (data: BookForm) => {
    if (!editing) return;
    const updated = await updateLibraryBook(editing.id, data);
    setBooks((current) => current.map((book) => book.id === updated.id
      ? { ...updated, borrowed_copies: book.borrowed_copies, status: updated.available_copies > 0 ? "Available" : "Unavailable" }
      : book));
    setEditing(null);
    router.refresh();
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-label mb-2">SelfDiscovery Library</p>
          <h1 className="text-[30px] font-semibold text-foreground">Product Costing & Pricing</h1>
          <p className="mt-1 text-[14px] text-muted-foreground">Set book costs and selling prices, then review profit per copy.</p>
        </div>
        <Button onClick={() => setAdding(true)} className="gap-2"><Plus className="h-4 w-4" />Add Book</Button>
      </header>

      <Card className="p-5 sm:p-6">
        <div className="mb-5 relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search books..." className="pl-9" />
        </div>
        <Table>
          <TableHeader><TableRow>
            <TableHead>Book</TableHead><TableHead className="text-right">Cost price</TableHead><TableHead className="text-right">Selling price</TableHead><TableHead className="text-right">Profit / copy</TableHead><TableHead className="text-right">Markup</TableHead><TableHead className="text-right">Actions</TableHead>
          </TableRow></TableHeader>
          <TableBody>
            {filtered.length === 0 ? <TableRow><TableCell colSpan={6} className="py-10 text-center text-muted-foreground">No books yet. Add a book to set its cost and price.</TableCell></TableRow> : filtered.map((book) => {
              const cost = Number(book.cost_price ?? 0);
              const price = Number(book.selling_price ?? 0);
              const profit = price - cost;
              const markup = cost > 0 ? (profit / cost) * 100 : 0;
              return <TableRow key={book.id}>
                <TableCell><p className="font-medium">{book.title}</p><p className="text-xs text-muted-foreground">{book.author}</p></TableCell>
                <TableCell className="text-right tabular-nums">${cost.toFixed(2)}</TableCell>
                <TableCell className="text-right tabular-nums">${price.toFixed(2)}</TableCell>
                <TableCell className={`text-right font-semibold tabular-nums ${profit >= 0 ? "text-green-600" : "text-red-600"}`}>${profit.toFixed(2)}</TableCell>
                <TableCell className="text-right tabular-nums">{markup.toFixed(2)}%</TableCell>
                <TableCell className="text-right"><Button variant="ghost" size="icon" aria-label={`Edit ${book.title} pricing`} onClick={() => setEditing(book)}><Edit2 className="h-4 w-4" /></Button></TableCell>
              </TableRow>;
            })}
          </TableBody>
        </Table>
      </Card>

      <AddBookModal isOpen={adding} onClose={() => setAdding(false)} onSubmit={addBook} />
      {editing && <AddBookModal isOpen onClose={() => setEditing(null)} onSubmit={saveBook} initialData={editing} />}
    </div>
  );
}
