"use server";

import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import type { LibraryBook, LibraryBorrow, LibraryExpense, LibrarySale } from "@/types/business";

function isMissingSchemaError(error: { message?: string; code?: string } | null) {
  if (!error) return false;
  const message = (error.message || "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "42703" ||
    error.code === "PGRST205" ||
    error.code === "PGRST204" ||
    message.includes("does not exist") ||
    message.includes("schema cache") ||
    message.includes("could not find the table") ||
    message.includes("could not find the")
  );
}

function revalidateLibrary() {
  revalidatePath("/library");
  revalidatePath("/library/dashboard");
  revalidatePath("/library/books");
  revalidatePath("/library/product-costing");
  revalidatePath("/library/sales");
  revalidatePath("/library/inventory");
}

// BOOKS
export async function getLibraryBooks() {
  const supabase = await createClient();
  let { data, error } = await supabase
    .from("library_books")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    const fallback = await supabase.from("library_books").select("*").order("title");
    data = fallback.data;
    error = fallback.error;
  }

  if (error) throw error;

  const { data: borrowData } = await supabase
    .from("library_borrows")
    .select("book_id")
    .eq("status", "borrowed");

  const borrowedCounts = borrowData?.reduce((acc: Record<string, number>, borrow) => {
    acc[borrow.book_id] = (acc[borrow.book_id] || 0) + 1;
    return acc;
  }, {}) || {};

  return data?.map((book) => ({
    ...book,
    borrowed_copies: borrowedCounts[book.id] || 0,
    status: book.available_copies > 0 ? 'Available' : 'Unavailable',
  })) || [];
}

export async function createLibraryBook(formData: {
  title: string;
  author: string;
  category: string;
  isbn?: string;
  quantity: number;
  cost_price: number;
  selling_price: number;
}) {
  const supabase = await createClient();
  const payload = {
    title: formData.title.trim(),
    author: formData.author.trim(),
    category: formData.category?.trim() || "General",
    isbn: formData.isbn?.trim() || null,
    quantity: formData.quantity,
    available_copies: formData.quantity,
    cost_price: formData.cost_price,
    selling_price: formData.selling_price,
  };

  let result = await supabase.from("library_books").insert([payload]).select().single();

  if (result.error && isMissingSchemaError(result.error)) {
    const { cost_price: _cost, selling_price: _price, ...legacyPayload } = payload;
    result = await supabase.from("library_books").insert([legacyPayload]).select().single();
  }

  if (result.error) throw new Error(result.error.message);
  revalidateLibrary();
  return result.data;
}

export async function updateLibraryBook(id: string, formData: Partial<LibraryBook>) {
  const supabase = await createClient();
  const update = { ...formData };
  if (typeof update.isbn === "string") update.isbn = update.isbn.trim() || null;
  if (typeof update.category === "string") update.category = update.category.trim() || "General";
  if (typeof update.quantity === "number") {
    const { data: current, error: currentError } = await supabase
      .from("library_books")
      .select("quantity, available_copies")
      .eq("id", id)
      .single();
    if (currentError) throw currentError;
    const borrowed = current.quantity - current.available_copies;
    update.available_copies = Math.max(0, update.quantity - borrowed);
  }
  const { data, error } = await supabase
    .from("library_books")
    .update(update)
    .eq("id", id)
    .select()
    .single();

  if (error) throw new Error(error.message);
  revalidateLibrary();
  return data;
}

export async function deleteLibraryBook(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("library_books").delete().eq("id", id);

  if (error) throw new Error(error.message);
  revalidateLibrary();
}

// BOOK SALES
export async function getLibrarySales(): Promise<LibrarySale[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("library_sales")
    .select("*")
    .order("date", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) {
    if (isMissingSchemaError(error)) return [];
    throw new Error(error.message);
  }
  return (data ?? []) as LibrarySale[];
}

export async function createLibrarySale(input: {
  book_id: string;
  date: string;
  quantity: number;
  selling_price: number;
  buyer_name?: string;
}): Promise<LibrarySale> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .rpc("record_library_sale", {
      p_book_id: input.book_id,
      p_date: input.date,
      p_quantity: input.quantity,
      p_selling_price: input.selling_price,
      p_buyer_name: input.buyer_name?.trim() || null,
    })
    .single();

  if (error) {
    if (isMissingSchemaError(error)) {
      throw new Error("Book sales are not set up yet. Run the library sales migration, then try again.");
    }
    throw new Error(error.message);
  }
  revalidateLibrary();
  return data as LibrarySale;
}

// BORROWS
export async function getLibraryBorrows() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("library_borrows")
    .select(`
      *,
      library_books (title, author)
    `)
    .order("borrow_date", { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createLibraryBorrow(formData: {
  book_id: string;
  borrower_name: string;
  borrower_email?: string;
  borrow_date: string;
  due_date: string;
}) {
  const supabase = await createClient();
  
  const { data: book } = await supabase
    .from("library_books")
    .select("available_copies")
    .eq("id", formData.book_id)
    .single();

  if (!book || book.available_copies <= 0) {
    throw new Error("Book not available");
  }

  const { data, error } = await supabase
    .from("library_borrows")
    .insert([formData])
    .select()
    .single();

  if (error) throw error;

  await supabase
    .from("library_books")
    .update({ available_copies: book.available_copies - 1 })
    .eq("id", formData.book_id);

  revalidatePath("/library");
  return data;
}

export async function returnLibraryBook(id: string, fineAmount: number = 0) {
  const supabase = await createClient();
  
  const { data: borrow } = await supabase
    .from("library_borrows")
    .select("book_id")
    .eq("id", id)
    .single();

  if (!borrow) throw new Error("Borrow record not found");

  const { data, error } = await supabase
    .from("library_borrows")
    .update({
      status: "returned",
      return_date: new Date().toISOString().split('T')[0],
      fine_amount: fineAmount,
    })
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;

  const { data: book } = await supabase
    .from("library_books")
    .select("available_copies")
    .eq("id", borrow.book_id)
    .single();

  if (book) {
    await supabase
      .from("library_books")
      .update({ available_copies: book.available_copies + 1 })
      .eq("id", borrow.book_id);
  }

  revalidatePath("/library");
  return data;
}

// LIBRARY EXPENSES
export async function getLibraryExpenses() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("library_expenses")
    .select("*")
    .order("date", { ascending: false });

  if (error) throw error;
  return data as LibraryExpense[];
}

export async function createLibraryExpense(formData: {
  date: string;
  category: string;
  description: string;
  amount: number;
}) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("library_expenses")
    .insert([formData])
    .select()
    .single();

  if (error) throw error;
  revalidatePath("/library");
  return data;
}
