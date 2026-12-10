"use client";

import { FormEvent, useMemo, useState } from "react";
import { CalendarDays, DollarSign, Plus, Search, TrendingUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { MetricCard } from "@/components/ui/metric-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { createLibrarySale } from "@/lib/actions/library";
import type { LibrarySale } from "@/types/business";

interface BookOption { id: string; title: string; author: string; available_copies: number; cost_price: number; selling_price: number }

function dateString(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function LibrarySalesClient({ initialBooks, initialSales }: { initialBooks: BookOption[]; initialSales: LibrarySale[] }) {
  const [books, setBooks] = useState(initialBooks);
  const [sales, setSales] = useState(initialSales);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ book_id: "", date: dateString(new Date()), quantity: "1", selling_price: "", buyer_name: "" });

  const chosenBook = books.find((book) => book.id === form.book_id);
  const filteredSales = useMemo(() => sales.filter((sale) => sale.book_title.toLowerCase().includes(query.toLowerCase())), [query, sales]);
  const now = new Date();
  const todayKey = dateString(now);
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - 6);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const sumSales = (records: LibrarySale[]) => records.reduce((sum, sale) => sum + Number(sale.quantity) * Number(sale.selling_price), 0);
  const daily = sumSales(sales.filter((sale) => sale.date === todayKey));
  const weekly = sumSales(sales.filter((sale) => new Date(`${sale.date}T00:00:00`) >= weekStart));
  const monthly = sumSales(sales.filter((sale) => new Date(`${sale.date}T00:00:00`) >= monthStart));

  const selectBook = (bookId: string) => {
    const book = books.find((item) => item.id === bookId);
    setForm((current) => ({ ...current, book_id: bookId, selling_price: book ? String(book.selling_price) : "" }));
  };

  const submitSale = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!chosenBook) return;
    setSaving(true);
    setError("");
    try {
      const sale = await createLibrarySale({
        book_id: chosenBook.id,
        date: form.date,
        quantity: Number(form.quantity),
        selling_price: Number(form.selling_price),
        buyer_name: form.buyer_name,
      });
      setSales((current) => [sale, ...current]);
      setBooks((current) => current.map((book) => book.id === chosenBook.id ? { ...book, available_copies: book.available_copies - Number(form.quantity) } : book));
      setForm({ book_id: "", date: dateString(new Date()), quantity: "1", selling_price: "", buyer_name: "" });
      setOpen(false);
    } catch (saleError) {
      setError(saleError instanceof Error ? saleError.message : "Could not record the sale.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-label mb-2">SelfDiscovery Library</p>
          <h1 className="text-[30px] font-semibold text-foreground">Sales Record</h1>
          <p className="mt-1 text-[14px] text-muted-foreground">Record book purchases with the sale date, quantity, and selling price.</p>
        </div>
        <Button onClick={() => setOpen(true)} className="gap-2"><Plus className="h-4 w-4" />Add Sale</Button>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        <MetricCard title="Daily Sales" value={`$${daily.toFixed(2)}`} icon={DollarSign} />
        <MetricCard title="Weekly Sales" value={`$${weekly.toFixed(2)}`} icon={TrendingUp} />
        <MetricCard title="Monthly Sales" value={`$${monthly.toFixed(2)}`} icon={CalendarDays} />
      </section>

      <Card className="p-5 sm:p-6">
        <div className="relative mb-5 max-w-sm"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search sales..." className="pl-9" /></div>
        <Table><TableHeader><TableRow><TableHead>Date</TableHead><TableHead>Book</TableHead><TableHead>Buyer</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead className="text-right">Unit price</TableHead><TableHead className="text-right">Total</TableHead><TableHead className="text-right">Gross profit</TableHead></TableRow></TableHeader>
          <TableBody>{filteredSales.length === 0 ? <TableRow><TableCell colSpan={7} className="py-10 text-center text-muted-foreground">No book sales recorded yet.</TableCell></TableRow> : filteredSales.map((sale) => <TableRow key={sale.id}>
            <TableCell>{new Date(`${sale.date}T00:00:00`).toLocaleDateString()}</TableCell><TableCell className="font-medium">{sale.book_title}</TableCell><TableCell>{sale.buyer_name || "—"}</TableCell><TableCell className="text-right">{sale.quantity}</TableCell><TableCell className="text-right">${Number(sale.selling_price).toFixed(2)}</TableCell><TableCell className="text-right font-semibold">${(Number(sale.quantity) * Number(sale.selling_price)).toFixed(2)}</TableCell><TableCell className="text-right text-green-600">${(Number(sale.quantity) * (Number(sale.selling_price) - Number(sale.cost_price))).toFixed(2)}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </Card>

      {open && <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40 p-4 backdrop-blur-sm sm:items-center">
        <form onSubmit={submitSale} className="w-full max-w-lg space-y-4 rounded-2xl border border-border bg-card p-5 shadow-2xl sm:p-6">
          <div><h2 className="text-[18px] font-semibold">Record book sale</h2><p className="mt-1 text-[13px] text-muted-foreground">Available stock will be reduced when the sale is saved.</p></div>
          <label className="block space-y-1.5"><span className="text-[13px] font-medium">Date</span><Input type="date" value={form.date} onChange={(event) => setForm((current) => ({ ...current, date: event.target.value }))} required /></label>
          <label className="block space-y-1.5"><span className="text-[13px] font-medium">Buyer (optional)</span><Input value={form.buyer_name} onChange={(event) => setForm((current) => ({ ...current, buyer_name: event.target.value }))} placeholder="Customer name" /></label>
          <label className="block space-y-1.5"><span className="text-[13px] font-medium">Book</span><select value={form.book_id} onChange={(event) => selectBook(event.target.value)} required className="h-10 w-full rounded-[10px] border border-black/[0.08] bg-[#f5f5f7] px-3 text-[14px]"><option value="">Select book</option>{books.map((book) => <option key={book.id} value={book.id} disabled={book.available_copies < 1}>{book.title} · {book.available_copies} available</option>)}</select></label>
          <div className="grid grid-cols-2 gap-3"><label className="space-y-1.5"><span className="text-[13px] font-medium">Quantity</span><Input type="number" min="1" max={chosenBook?.available_copies ?? undefined} value={form.quantity} onChange={(event) => setForm((current) => ({ ...current, quantity: event.target.value }))} required /></label><label className="space-y-1.5"><span className="text-[13px] font-medium">Selling price / copy</span><Input type="number" min="0" step="0.01" value={form.selling_price} onChange={(event) => setForm((current) => ({ ...current, selling_price: event.target.value }))} required /></label></div>
          {chosenBook && <div className="flex justify-between rounded-[10px] bg-muted px-3 py-2 text-[13px]"><span>Total sale</span><span className="font-semibold">${(Number(form.quantity || 0) * Number(form.selling_price || 0)).toFixed(2)}</span></div>}
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" disabled={saving || !chosenBook || !chosenBook.available_copies}>{saving ? "Saving..." : "Save sale"}</Button></div>
        </form>
      </div>}
    </div>
  );
}
