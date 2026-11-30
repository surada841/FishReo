CREATE TYPE public.account_role AS ENUM ('boat', 'buyer');
CREATE TYPE public.auction_status AS ENUM ('draft', 'active', 'completed', 'cancelled');
CREATE TYPE public.payment_mode AS ENUM ('cash', 'upi', 'bank_transfer', 'other');

CREATE TABLE public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  boat_name text,
  boat_license_number text,
  owner_name text,
  buyer_company_name text,
  buyer_name text,
  mobile text,
  email text NOT NULL,
  address text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT profiles_role_fields_check CHECK (
    (boat_name IS NULL AND boat_license_number IS NULL AND owner_name IS NULL)
    OR (boat_name IS NOT NULL AND boat_license_number IS NOT NULL AND owner_name IS NOT NULL)
  )
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read their own profile" ON public.profiles FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE POLICY "Users can update their own profile" ON public.profiles FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
CREATE UNIQUE INDEX profiles_boat_license_unique_idx ON public.profiles (lower(boat_license_number)) WHERE boat_license_number IS NOT NULL;
CREATE UNIQUE INDEX profiles_mobile_unique_idx ON public.profiles (mobile) WHERE mobile IS NOT NULL;

CREATE TABLE public.user_roles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.account_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read their own role" ON public.user_roles FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);

CREATE TABLE public.auctions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  boat_user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  auction_name text,
  fish_name text NOT NULL,
  estimated_quantity_kg numeric(12, 2) NOT NULL CHECK (estimated_quantity_kg > 0),
  starting_price numeric(12, 2) NOT NULL CHECK (starting_price > 0),
  minimum_bid_increment numeric(12, 2) NOT NULL CHECK (minimum_bid_increment > 0),
  description text,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  status public.auction_status NOT NULL DEFAULT 'draft',
  winner_user_id uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
  winning_price numeric(12, 2),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auctions TO authenticated;
GRANT ALL ON public.auctions TO service_role;
ALTER TABLE public.auctions ENABLE ROW LEVEL SECURITY;
CREATE INDEX auctions_boat_user_created_idx ON public.auctions (boat_user_id, created_at DESC);
CREATE INDEX auctions_status_ends_idx ON public.auctions (status, ends_at);

CREATE TABLE public.auction_bids (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  auction_id uuid NOT NULL REFERENCES public.auctions(id) ON DELETE CASCADE,
  bidder_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  bidder_name text NOT NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auction_bids TO authenticated;
GRANT ALL ON public.auction_bids TO service_role;
ALTER TABLE public.auction_bids ENABLE ROW LEVEL SECURITY;
CREATE INDEX auction_bids_auction_amount_idx ON public.auction_bids (auction_id, amount DESC, created_at DESC);
CREATE INDEX auction_bids_bidder_created_idx ON public.auction_bids (bidder_id, created_at DESC);

CREATE TABLE public.fishermen (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  auction_id uuid REFERENCES public.auctions(id) ON DELETE CASCADE,
  transaction_id uuid,
  name text NOT NULL,
  mobile text NOT NULL,
  address text,
  catch_details text,
  kg_contributed numeric(12, 2) CHECK (kg_contributed IS NULL OR kg_contributed > 0),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fishermen TO authenticated;
GRANT ALL ON public.fishermen TO service_role;
ALTER TABLE public.fishermen ENABLE ROW LEVEL SECURITY;
CREATE INDEX fishermen_owner_created_idx ON public.fishermen (owner_user_id, created_at DESC);
CREATE INDEX fishermen_auction_idx ON public.fishermen (auction_id) WHERE auction_id IS NOT NULL;
CREATE INDEX fishermen_transaction_idx ON public.fishermen (transaction_id) WHERE transaction_id IS NOT NULL;

CREATE TABLE public.direct_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES public.profiles(user_id) ON DELETE CASCADE,
  transaction_name text NOT NULL,
  fish_name text NOT NULL,
  total_kg numeric(12, 2) NOT NULL CHECK (total_kg > 0),
  base_price_per_kg numeric(12, 2) NOT NULL CHECK (base_price_per_kg > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.direct_transactions TO authenticated;
GRANT ALL ON public.direct_transactions TO service_role;
ALTER TABLE public.direct_transactions ENABLE ROW LEVEL SECURITY;
CREATE INDEX direct_transactions_owner_created_idx ON public.direct_transactions (owner_user_id, created_at DESC);

CREATE TABLE public.transaction_buyers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL REFERENCES public.direct_transactions(id) ON DELETE CASCADE,
  buyer_user_id uuid REFERENCES public.profiles(user_id) ON DELETE SET NULL,
  buyer_company_name text NOT NULL,
  buyer_name text NOT NULL,
  mobile text NOT NULL,
  purchased_kg numeric(12, 2) NOT NULL CHECK (purchased_kg > 0),
  price_per_kg numeric(12, 2) NOT NULL CHECK (price_per_kg > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.transaction_buyers TO authenticated;
GRANT ALL ON public.transaction_buyers TO service_role;
ALTER TABLE public.transaction_buyers ENABLE ROW LEVEL SECURITY;
CREATE INDEX transaction_buyers_transaction_idx ON public.transaction_buyers (transaction_id);
CREATE INDEX transaction_buyers_buyer_idx ON public.transaction_buyers (buyer_user_id, created_at DESC) WHERE buyer_user_id IS NOT NULL;

CREATE TABLE public.payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_buyer_id uuid NOT NULL REFERENCES public.transaction_buyers(id) ON DELETE CASCADE,
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  payment_mode public.payment_mode NOT NULL,
  reference_number text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payments TO authenticated;
GRANT ALL ON public.payments TO service_role;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE INDEX payments_buyer_created_idx ON public.payments (transaction_buyer_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.handle_new_fishreo_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_role public.account_role;
  selected_name text;
  selected_mobile text;
  selected_boat_name text;
  selected_license text;
  selected_owner text;
  selected_company text;
  selected_buyer text;
BEGIN
  IF new.raw_user_meta_data ->> 'account_role' NOT IN ('boat', 'buyer') THEN
    RAISE EXCEPTION 'Choose a boat or buyer account';
  END IF;
  selected_role := (new.raw_user_meta_data ->> 'account_role')::public.account_role;
  selected_mobile := nullif(trim(new.raw_user_meta_data ->> 'mobile'), '');
  selected_boat_name := nullif(trim(new.raw_user_meta_data ->> 'boat_name'), '');
  selected_license := nullif(trim(new.raw_user_meta_data ->> 'boat_license_number'), '');
  selected_owner := nullif(trim(new.raw_user_meta_data ->> 'owner_name'), '');
  selected_company := nullif(trim(new.raw_user_meta_data ->> 'buyer_company_name'), '');
  selected_buyer := nullif(trim(new.raw_user_meta_data ->> 'buyer_name'), '');

  IF selected_mobile IS NULL OR new.email IS NULL THEN
    RAISE EXCEPTION 'A valid mobile number and email are required';
  END IF;
  IF selected_role = 'boat' AND (selected_boat_name IS NULL OR selected_license IS NULL OR selected_owner IS NULL) THEN
    RAISE EXCEPTION 'Boat name, licence number and owner name are required';
  END IF;
  IF selected_role = 'buyer' AND (selected_company IS NULL OR selected_buyer IS NULL) THEN
    RAISE EXCEPTION 'Company name and buyer name are required';
  END IF;

  selected_name := CASE WHEN selected_role = 'boat' THEN selected_owner ELSE selected_buyer END;
  INSERT INTO public.profiles (user_id, display_name, boat_name, boat_license_number, owner_name, buyer_company_name, buyer_name, mobile, email)
  VALUES (new.id, selected_name, selected_boat_name, selected_license, selected_owner, selected_company, selected_buyer, selected_mobile, new.email);
  INSERT INTO public.user_roles (user_id, role) VALUES (new.id, selected_role);
  RETURN new;
END;
$$;
REVOKE ALL ON FUNCTION public.handle_new_fishreo_user() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER on_auth_user_created_fishreo
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_fishreo_user();

CREATE OR REPLACE FUNCTION public.has_bid_on_auction(p_auction_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.auction_bids b
    WHERE b.auction_id = p_auction_id AND b.bidder_id = p_user_id
  );
$$;
REVOKE ALL ON FUNCTION public.has_bid_on_auction(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_bid_on_auction(uuid, uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.has_transaction_access(p_transaction_id uuid, p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.direct_transactions t
    WHERE t.id = p_transaction_id AND t.owner_user_id = p_user_id
  ) OR EXISTS (
    SELECT 1 FROM public.transaction_buyers tb
    WHERE tb.transaction_id = p_transaction_id AND tb.buyer_user_id = p_user_id
  );
$$;
REVOKE ALL ON FUNCTION public.has_transaction_access(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_transaction_access(uuid, uuid) TO authenticated, service_role;

CREATE POLICY "Users see active auctions and their own auction history" ON public.auctions FOR SELECT TO authenticated
USING (status = 'active' OR boat_user_id = (select auth.uid()) OR winner_user_id = (select auth.uid()) OR (select public.has_bid_on_auction(id, (select auth.uid()))));
CREATE POLICY "Boaters see bids on their auctions and buyers see their own bids" ON public.auction_bids FOR SELECT TO authenticated
USING (bidder_id = (select auth.uid()) OR EXISTS (
  SELECT 1 FROM public.auctions a WHERE a.id = auction_id AND a.boat_user_id = (select auth.uid())
));
CREATE POLICY "Boaters manage their own fishermen records" ON public.fishermen FOR SELECT TO authenticated USING ((select auth.uid()) = owner_user_id);
CREATE POLICY "Boaters add fishermen records" ON public.fishermen FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = owner_user_id AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (select auth.uid()) AND r.role = 'boat'));
CREATE POLICY "Boaters update their own fishermen records" ON public.fishermen FOR UPDATE TO authenticated USING ((select auth.uid()) = owner_user_id) WITH CHECK ((select auth.uid()) = owner_user_id);
CREATE POLICY "Boaters delete their own fishermen records" ON public.fishermen FOR DELETE TO authenticated USING ((select auth.uid()) = owner_user_id);
CREATE POLICY "Users see transactions they own or bought from" ON public.direct_transactions FOR SELECT TO authenticated USING ((select public.has_transaction_access(id, (select auth.uid()))));
CREATE POLICY "Users see buyer allocations for their transactions" ON public.transaction_buyers FOR SELECT TO authenticated USING ((select public.has_transaction_access(transaction_id, (select auth.uid()))));
CREATE POLICY "Users see payment history for their transactions" ON public.payments FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.transaction_buyers tb WHERE tb.id = transaction_buyer_id AND (select public.has_transaction_access(tb.transaction_id, (select auth.uid()))))
);

CREATE OR REPLACE FUNCTION public.create_fishreo_auction(
  p_auction_name text,
  p_fish_name text,
  p_estimated_quantity_kg numeric,
  p_starting_price numeric,
  p_minimum_bid_increment numeric,
  p_description text,
  p_ends_at timestamptz,
  p_publish boolean
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE new_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'boat') THEN
    RAISE EXCEPTION 'Only boat accounts can create auctions';
  END IF;
  IF nullif(trim(p_fish_name), '') IS NULL OR p_estimated_quantity_kg <= 0 OR p_starting_price <= 0 OR p_minimum_bid_increment <= 0 OR p_ends_at <= now() THEN
    RAISE EXCEPTION 'Check the fish, quantity, pricing and end time';
  END IF;
  INSERT INTO public.auctions (boat_user_id, auction_name, fish_name, estimated_quantity_kg, starting_price, minimum_bid_increment, description, ends_at, status)
  VALUES (auth.uid(), nullif(trim(p_auction_name), ''), trim(p_fish_name), p_estimated_quantity_kg, p_starting_price, p_minimum_bid_increment, nullif(trim(p_description), ''), p_ends_at, CASE WHEN p_publish THEN 'active'::public.auction_status ELSE 'draft'::public.auction_status END)
  RETURNING id INTO new_id;
  RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_fishreo_auction(text, text, numeric, numeric, numeric, text, timestamptz, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_fishreo_auction(text, text, numeric, numeric, numeric, text, timestamptz, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.place_fishreo_bid(p_auction_id uuid, p_amount numeric)
RETURNS TABLE (bid_id uuid, highest_amount numeric, highest_bidder_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  auction_row public.auctions%ROWTYPE;
  current_highest numeric;
  current_name text;
  new_bid_id uuid;
  min_allowed numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'buyer') THEN
    RAISE EXCEPTION 'Only buyer accounts can bid';
  END IF;
  SELECT * INTO auction_row FROM public.auctions a WHERE a.id = p_auction_id FOR UPDATE;
  IF NOT FOUND OR auction_row.status <> 'active' OR auction_row.ends_at <= now() THEN
    RAISE EXCEPTION 'This auction is no longer accepting bids';
  END IF;
  IF auction_row.boat_user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot bid on your own auction';
  END IF;
  SELECT b.amount, b.bidder_name INTO current_highest, current_name
  FROM public.auction_bids b WHERE b.auction_id = p_auction_id
  ORDER BY b.amount DESC, b.created_at ASC LIMIT 1;
  min_allowed := CASE WHEN current_highest IS NULL THEN auction_row.starting_price ELSE current_highest + auction_row.minimum_bid_increment END;
  IF p_amount < min_allowed THEN
    RAISE EXCEPTION 'Your bid must be at least %', min_allowed;
  END IF;
  INSERT INTO public.auction_bids (auction_id, bidder_id, bidder_name, amount)
  SELECT p_auction_id, auth.uid(), p.display_name, p_amount FROM public.profiles p WHERE p.user_id = auth.uid()
  RETURNING id INTO new_bid_id;
  RETURN QUERY SELECT new_bid_id, p_amount, (SELECT p.display_name FROM public.profiles p WHERE p.user_id = auth.uid());
END;
$$;
REVOKE ALL ON FUNCTION public.place_fishreo_bid(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.place_fishreo_bid(uuid, numeric) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.confirm_fishreo_auction(p_auction_id uuid)
RETURNS TABLE (winner_user_id uuid, winning_price numeric, winner_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE auction_row public.auctions%ROWTYPE;
BEGIN
  SELECT * INTO auction_row FROM public.auctions a WHERE a.id = p_auction_id FOR UPDATE;
  IF NOT FOUND OR auction_row.boat_user_id <> auth.uid() THEN RAISE EXCEPTION 'Auction not found'; END IF;
  IF auction_row.status <> 'active' OR auction_row.ends_at > now() THEN RAISE EXCEPTION 'The auction is still running'; END IF;
  UPDATE public.auctions a SET status = 'completed', winner_user_id = b.bidder_id, winning_price = b.amount
  FROM (SELECT bidder_id, amount FROM public.auction_bids WHERE auction_id = p_auction_id ORDER BY amount DESC, created_at ASC LIMIT 1) b
  WHERE a.id = p_auction_id;
  IF NOT FOUND THEN
    UPDATE public.auctions SET status = 'completed', winner_user_id = NULL, winning_price = NULL WHERE id = p_auction_id;
  END IF;
  RETURN QUERY SELECT a.winner_user_id, a.winning_price, p.display_name
  FROM public.auctions a LEFT JOIN public.profiles p ON p.user_id = a.winner_user_id WHERE a.id = p_auction_id;
END;
$$;
REVOKE ALL ON FUNCTION public.confirm_fishreo_auction(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_fishreo_auction(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.cancel_fishreo_auction(p_auction_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE auction_row public.auctions%ROWTYPE;
BEGIN
  SELECT * INTO auction_row FROM public.auctions a WHERE a.id = p_auction_id FOR UPDATE;
  IF NOT FOUND OR auction_row.boat_user_id <> auth.uid() THEN RAISE EXCEPTION 'Auction not found'; END IF;
  IF auction_row.status NOT IN ('draft', 'active') THEN RAISE EXCEPTION 'This auction cannot be cancelled'; END IF;
  IF EXISTS (SELECT 1 FROM public.auction_bids b WHERE b.auction_id = p_auction_id) THEN RAISE EXCEPTION 'An auction with bids cannot be cancelled'; END IF;
  UPDATE public.auctions SET status = 'cancelled' WHERE id = p_auction_id;
END;
$$;
REVOKE ALL ON FUNCTION public.cancel_fishreo_auction(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_fishreo_auction(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_fishreo_transaction(
  p_transaction_name text,
  p_fish_name text,
  p_total_kg numeric,
  p_base_price_per_kg numeric,
  p_buyer_allocations jsonb,
  p_fishermen jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  transaction_id uuid;
  allocation jsonb;
  fisherman jsonb;
  buyer_id uuid;
  buyer_company text;
  buyer_name_value text;
  buyer_mobile text;
  buyer_quantity numeric;
  buyer_price numeric;
  sold_quantity numeric := 0;
  fisherman_quantity numeric;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'boat') THEN RAISE EXCEPTION 'Only boat accounts can create sales'; END IF;
  IF nullif(trim(p_transaction_name), '') IS NULL OR nullif(trim(p_fish_name), '') IS NULL OR p_total_kg <= 0 OR p_base_price_per_kg <= 0 THEN RAISE EXCEPTION 'Check the transaction details'; END IF;
  IF jsonb_typeof(p_buyer_allocations) <> 'array' OR jsonb_array_length(p_buyer_allocations) = 0 THEN RAISE EXCEPTION 'Add at least one buyer allocation'; END IF;
  IF p_fishermen IS NOT NULL AND jsonb_typeof(p_fishermen) <> 'array' THEN RAISE EXCEPTION 'Fishermen details must be a list'; END IF;
  SELECT coalesce(sum((item ->> 'purchased_kg')::numeric), 0) INTO sold_quantity FROM jsonb_array_elements(p_buyer_allocations) AS items(item);
  IF sold_quantity <= 0 OR sold_quantity > p_total_kg THEN RAISE EXCEPTION 'Buyer quantities cannot exceed the available catch'; END IF;

  INSERT INTO public.direct_transactions (owner_user_id, transaction_name, fish_name, total_kg, base_price_per_kg)
  VALUES (auth.uid(), trim(p_transaction_name), trim(p_fish_name), p_total_kg, p_base_price_per_kg)
  RETURNING id INTO transaction_id;

  FOR allocation IN SELECT value FROM jsonb_array_elements(p_buyer_allocations)
  LOOP
    buyer_id := nullif(allocation ->> 'buyer_user_id', '')::uuid;
    buyer_quantity := (allocation ->> 'purchased_kg')::numeric;
    buyer_price := coalesce(nullif(allocation ->> 'price_per_kg', '')::numeric, p_base_price_per_kg);
    IF buyer_quantity <= 0 OR buyer_price <= 0 THEN RAISE EXCEPTION 'Buyer quantity and price must be greater than zero'; END IF;
    IF buyer_id IS NOT NULL THEN
      SELECT p.buyer_company_name, p.buyer_name, p.mobile INTO buyer_company, buyer_name_value, buyer_mobile
      FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.user_id
      WHERE p.user_id = buyer_id AND r.role = 'buyer';
      IF NOT FOUND THEN RAISE EXCEPTION 'Choose a registered buyer account'; END IF;
    ELSE
      buyer_company := nullif(trim(allocation ->> 'buyer_company_name'), '');
      buyer_name_value := nullif(trim(allocation ->> 'buyer_name'), '');
      buyer_mobile := nullif(trim(allocation ->> 'mobile'), '');
      IF buyer_company IS NULL OR buyer_name_value IS NULL OR buyer_mobile IS NULL THEN RAISE EXCEPTION 'Enter the external buyer details'; END IF;
    END IF;
    INSERT INTO public.transaction_buyers (transaction_id, buyer_user_id, buyer_company_name, buyer_name, mobile, purchased_kg, price_per_kg)
    VALUES (transaction_id, buyer_id, buyer_company, buyer_name_value, buyer_mobile, buyer_quantity, buyer_price);
  END LOOP;

  FOR fisherman IN SELECT value FROM jsonb_array_elements(coalesce(p_fishermen, '[]'::jsonb))
  LOOP
    fisherman_quantity := nullif(fisherman ->> 'kg_contributed', '')::numeric;
    INSERT INTO public.fishermen (owner_user_id, transaction_id, name, mobile, address, catch_details, kg_contributed, notes)
    VALUES (auth.uid(), transaction_id, trim(fisherman ->> 'name'), trim(fisherman ->> 'mobile'), nullif(trim(fisherman ->> 'address'), ''), nullif(trim(fisherman ->> 'catch_details'), ''), fisherman_quantity, nullif(trim(fisherman ->> 'notes'), ''));
  END LOOP;
  RETURN transaction_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_fishreo_transaction(text, text, numeric, numeric, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_fishreo_transaction(text, text, numeric, numeric, jsonb, jsonb) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.record_fishreo_payment(
  p_transaction_buyer_id uuid,
  p_amount numeric,
  p_payment_mode public.payment_mode,
  p_reference_number text,
  p_notes text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  buyer_row public.transaction_buyers%ROWTYPE;
  transaction_owner uuid;
  already_paid numeric;
  due_amount numeric;
  payment_id uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = auth.uid() AND r.role = 'boat') THEN RAISE EXCEPTION 'Only boat accounts can record payments'; END IF;
  SELECT tb.* INTO buyer_row FROM public.transaction_buyers tb WHERE tb.id = p_transaction_buyer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Buyer transaction not found'; END IF;
  SELECT t.owner_user_id INTO transaction_owner FROM public.direct_transactions t WHERE t.id = buyer_row.transaction_id;
  IF transaction_owner <> auth.uid() THEN RAISE EXCEPTION 'You cannot record payment for this transaction'; END IF;
  IF p_amount <= 0 THEN RAISE EXCEPTION 'Payment must be greater than zero'; END IF;
  due_amount := buyer_row.purchased_kg * buyer_row.price_per_kg;
  SELECT coalesce(sum(p.amount), 0) INTO already_paid FROM public.payments p WHERE p.transaction_buyer_id = p_transaction_buyer_id;
  IF p_amount > due_amount - already_paid THEN RAISE EXCEPTION 'Payment exceeds the outstanding balance'; END IF;
  INSERT INTO public.payments (transaction_buyer_id, amount, payment_mode, reference_number, notes)
  VALUES (p_transaction_buyer_id, p_amount, p_payment_mode, nullif(trim(p_reference_number), ''), nullif(trim(p_notes), ''))
  RETURNING id INTO payment_id;
  RETURN payment_id;
END;
$$;
REVOKE ALL ON FUNCTION public.record_fishreo_payment(uuid, numeric, public.payment_mode, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_fishreo_payment(uuid, numeric, public.payment_mode, text, text) TO authenticated, service_role;

CREATE POLICY "Users view bids on active or associated auctions" ON public.auctions FOR SELECT TO authenticated
USING (status = 'active' OR boat_user_id = (select auth.uid()) OR winner_user_id = (select auth.uid()) OR (select public.has_bid_on_auction(id, (select auth.uid()))));

CREATE VIEW public.transaction_buyer_summary WITH (security_invoker = true) AS
SELECT tb.id AS transaction_buyer_id, tb.transaction_id, tb.buyer_user_id, tb.buyer_company_name, tb.buyer_name, tb.mobile, tb.purchased_kg, tb.price_per_kg,
       tb.purchased_kg * tb.price_per_kg AS total_amount,
       coalesce(sum(p.amount), 0)::numeric(12, 2) AS total_paid,
       greatest(tb.purchased_kg * tb.price_per_kg - coalesce(sum(p.amount), 0), 0)::numeric(12, 2) AS outstanding_amount,
       CASE WHEN coalesce(sum(p.amount), 0) = 0 THEN 'not_paid' WHEN coalesce(sum(p.amount), 0) < tb.purchased_kg * tb.price_per_kg THEN 'partially_paid' ELSE 'fully_paid' END AS payment_status
FROM public.transaction_buyers tb LEFT JOIN public.payments p ON p.transaction_buyer_id = tb.id
GROUP BY tb.id;
GRANT SELECT ON public.transaction_buyer_summary TO authenticated, service_role;

CREATE VIEW public.transaction_summary WITH (security_invoker = true) AS
WITH buyer_totals AS (
  SELECT transaction_id, sum(purchased_kg)::numeric(12, 2) AS sold_kg, sum(purchased_kg * price_per_kg)::numeric(12, 2) AS total_amount
  FROM public.transaction_buyers GROUP BY transaction_id
), payment_totals AS (
  SELECT tb.transaction_id, sum(p.amount)::numeric(12, 2) AS total_paid
  FROM public.payments p JOIN public.transaction_buyers tb ON tb.id = p.transaction_buyer_id GROUP BY tb.transaction_id
)
SELECT t.id AS transaction_id, t.owner_user_id, t.transaction_name, t.fish_name, t.total_kg, t.base_price_per_kg, t.created_at,
       coalesce(bt.sold_kg, 0)::numeric(12, 2) AS sold_kg,
       greatest(t.total_kg - coalesce(bt.sold_kg, 0), 0)::numeric(12, 2) AS remaining_kg,
       coalesce(bt.total_amount, 0)::numeric(12, 2) AS total_amount,
       coalesce(pt.total_paid, 0)::numeric(12, 2) AS total_paid,
       greatest(coalesce(bt.total_amount, 0) - coalesce(pt.total_paid, 0), 0)::numeric(12, 2) AS outstanding_amount,
       CASE WHEN coalesce(pt.total_paid, 0) = 0 THEN 'not_paid' WHEN coalesce(pt.total_paid, 0) < coalesce(bt.total_amount, 0) THEN 'partially_paid' ELSE 'fully_paid' END AS payment_status
FROM public.direct_transactions t LEFT JOIN buyer_totals bt ON bt.transaction_id = t.id LEFT JOIN payment_totals pt ON pt.transaction_id = t.id;
GRANT SELECT ON public.transaction_summary TO authenticated, service_role;

ALTER PUBLICATION supabase_realtime ADD TABLE public.auctions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.auction_bids;