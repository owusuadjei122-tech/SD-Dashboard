ALTER TABLE public.library_books
  ADD COLUMN IF NOT EXISTS cost_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS selling_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00;

CREATE TABLE IF NOT EXISTS public.library_sales (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  book_id UUID REFERENCES public.library_books(id) ON DELETE SET NULL,
  book_title TEXT NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  buyer_name TEXT,
  cost_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  selling_price DECIMAL(10, 2) NOT NULL CHECK (selling_price >= 0),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.library_sales
  ADD COLUMN IF NOT EXISTS buyer_name TEXT;

CREATE INDEX IF NOT EXISTS idx_library_sales_date ON public.library_sales(date DESC);
CREATE INDEX IF NOT EXISTS idx_library_sales_book_id ON public.library_sales(book_id);

ALTER TABLE public.library_sales ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'library_sales'
      AND policyname = 'Allow authenticated users'
  ) THEN
    CREATE POLICY "Allow authenticated users" ON public.library_sales
      FOR ALL USING (auth.role() = 'authenticated')
      WITH CHECK (auth.role() = 'authenticated');
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.record_library_sale(UUID, DATE, INTEGER, DECIMAL);
DROP FUNCTION IF EXISTS public.record_library_sale(UUID, DATE, INTEGER, DECIMAL, TEXT);

CREATE OR REPLACE FUNCTION public.record_library_sale(
  p_book_id UUID,
  p_date DATE,
  p_quantity INTEGER,
  p_selling_price DECIMAL,
  p_buyer_name TEXT DEFAULT NULL
)
RETURNS public.library_sales
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  selected_book public.library_books%ROWTYPE;
  inserted_sale public.library_sales%ROWTYPE;
BEGIN
  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than zero';
  END IF;

  UPDATE public.library_books
  SET quantity = quantity - p_quantity,
      available_copies = available_copies - p_quantity
  WHERE id = p_book_id
    AND available_copies >= p_quantity
    AND quantity >= p_quantity
  RETURNING * INTO selected_book;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Book not found or not enough available copies';
  END IF;

  INSERT INTO public.library_sales (
    book_id, book_title, date, quantity, buyer_name, cost_price, selling_price
  ) VALUES (
    selected_book.id,
    selected_book.title,
    p_date,
    p_quantity,
    NULLIF(TRIM(p_buyer_name), ''),
    COALESCE(selected_book.cost_price, 0),
    p_selling_price
  )
  RETURNING * INTO inserted_sale;

  RETURN inserted_sale;
END;
$$;

GRANT ALL ON TABLE public.library_sales TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.record_library_sale(UUID, DATE, INTEGER, DECIMAL, TEXT) TO authenticated, service_role;
