CREATE TABLE public.checkout_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL UNIQUE,
  store_domain TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','consumed')),
  currency TEXT NOT NULL DEFAULT 'ARS' CHECK (currency = 'ARS'),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT ALL ON public.checkout_sessions TO service_role;
ALTER TABLE public.checkout_sessions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.checkout_session_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES public.checkout_sessions(id) ON DELETE CASCADE,
  external_product_id TEXT NOT NULL,
  external_variant_id TEXT,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  variation_name TEXT,
  unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor >= 0),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 99)
);
GRANT ALL ON public.checkout_session_items TO service_role;
ALTER TABLE public.checkout_session_items ENABLE ROW LEVEL SECURITY;
CREATE INDEX checkout_session_items_session_id_idx ON public.checkout_session_items(session_id);

CREATE OR REPLACE FUNCTION public.create_store_checkout_session(
  _request_id UUID,
  _store_domain TEXT,
  _expires_at TIMESTAMPTZ,
  _items JSONB
) RETURNS UUID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _session_id UUID;
BEGIN
  INSERT INTO public.checkout_sessions (request_id, store_domain, expires_at)
  VALUES (_request_id, _store_domain, _expires_at)
  ON CONFLICT (request_id) DO UPDATE SET request_id = EXCLUDED.request_id
  RETURNING id INTO _session_id;

  IF NOT EXISTS (SELECT 1 FROM public.checkout_session_items WHERE session_id = _session_id) THEN
    INSERT INTO public.checkout_session_items (
      session_id, external_product_id, external_variant_id, name, description,
      image_url, variation_name, unit_price_minor, quantity
    )
    SELECT
      _session_id,
      item->>'productId',
      item->>'variationId',
      item->>'name',
      COALESCE(item->>'description', ''),
      item->>'imageUrl',
      item->>'variationName',
      (item->>'unitPriceMinor')::INTEGER,
      (item->>'quantity')::INTEGER
    FROM jsonb_array_elements(_items) AS item;
  END IF;

  RETURN _session_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.create_store_checkout_session(UUID, TEXT, TIMESTAMPTZ, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_store_checkout_session(UUID, TEXT, TIMESTAMPTZ, JSONB) TO service_role;