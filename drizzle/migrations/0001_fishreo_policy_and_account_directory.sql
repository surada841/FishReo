DROP POLICY "Users view bids on active or associated auctions" ON public.auctions;
CREATE INDEX auctions_winner_user_idx ON public.auctions (winner_user_id) WHERE winner_user_id IS NOT NULL;
ALTER TABLE public.fishermen ADD CONSTRAINT fishermen_transaction_id_fkey FOREIGN KEY (transaction_id) REFERENCES public.direct_transactions(id) ON DELETE CASCADE;
CREATE VIEW public.buyer_directory WITH (security_invoker = false) AS
SELECT p.user_id, p.buyer_company_name, p.buyer_name, p.mobile
FROM public.profiles p
JOIN public.user_roles r ON r.user_id = p.user_id
WHERE r.role = 'buyer';
GRANT SELECT ON public.buyer_directory TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.confirm_fishreo_auction(p_auction_id uuid)
RETURNS TABLE (winner_user_id uuid, winning_price numeric, winner_name text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE auction_row public.auctions%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in is required'; END IF;
  SELECT * INTO auction_row FROM public.auctions a WHERE a.id = p_auction_id FOR UPDATE;
  IF NOT FOUND OR auction_row.boat_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Auction not found'; END IF;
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
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in is required'; END IF;
  SELECT * INTO auction_row FROM public.auctions a WHERE a.id = p_auction_id FOR UPDATE;
  IF NOT FOUND OR auction_row.boat_user_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Auction not found'; END IF;
  IF auction_row.status NOT IN ('draft', 'active') THEN RAISE EXCEPTION 'This auction cannot be cancelled'; END IF;
  IF EXISTS (SELECT 1 FROM public.auction_bids b WHERE b.auction_id = p_auction_id) THEN RAISE EXCEPTION 'An auction with bids cannot be cancelled'; END IF;
  UPDATE public.auctions SET status = 'cancelled' WHERE id = p_auction_id;
END;
$$;
REVOKE ALL ON FUNCTION public.cancel_fishreo_auction(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_fishreo_auction(uuid) TO authenticated, service_role;