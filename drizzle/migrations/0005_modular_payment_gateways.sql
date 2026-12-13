CREATE TABLE public.payment_gateway_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  adapter_key TEXT NOT NULL,
  environment TEXT NOT NULL DEFAULT 'sandbox' CHECK (environment IN ('sandbox','production')),
  is_active BOOLEAN NOT NULL DEFAULT false,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  credentials_ciphertext TEXT,
  credentials_iv TEXT,
  key_version TEXT,
  configured_fields TEXT[] NOT NULL DEFAULT '{}',
  webhook_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (NOT is_primary OR is_active)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_gateway_configs TO authenticated;
GRANT ALL ON public.payment_gateway_configs TO service_role;
ALTER TABLE public.payment_gateway_configs ENABLE ROW LEVEL SECURITY;
CREATE UNIQUE INDEX payment_gateway_configs_name_idx ON public.payment_gateway_configs(lower(name));
CREATE UNIQUE INDEX payment_gateway_configs_primary_idx ON public.payment_gateway_configs(is_primary) WHERE is_primary;
CREATE POLICY "Admins can view payment gateways" ON public.payment_gateway_configs FOR SELECT TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can create payment gateways" ON public.payment_gateway_configs FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can update payment gateways" ON public.payment_gateway_configs FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins can delete payment gateways" ON public.payment_gateway_configs FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));

CREATE TABLE public.payment_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gateway_config_id UUID NOT NULL REFERENCES public.payment_gateway_configs(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(gateway_config_id, event_id)
);
GRANT ALL ON public.payment_webhook_events TO service_role;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
CREATE INDEX payment_webhook_events_gateway_config_id_idx ON public.payment_webhook_events(gateway_config_id);