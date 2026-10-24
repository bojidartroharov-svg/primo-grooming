CREATE TABLE public.push_subscriptions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL,
 booking_id uuid NOT NULL,
 phone_number text NOT NULL,
 endpoint text NOT NULL CHECK (length(endpoint) <= 2048),
 p256dh text NOT NULL,
 auth text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 last_sent_at timestamptz,
 UNIQUE (tenant_id, endpoint)
);
GRANT ALL ON public.push_subscriptions TO service_role;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE INDEX push_subscriptions_phone_tenant ON public.push_subscriptions (tenant_id, phone_number);
CREATE FUNCTION public.claim_push_delivery(p_tenant uuid, p_phone text)
RETURNS SETOF public.push_subscriptions LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$
 UPDATE public.push_subscriptions SET last_sent_at = now()
 WHERE tenant_id = p_tenant AND phone_number = p_phone
 AND (last_sent_at IS NULL OR last_sent_at < now() - interval '30 seconds')
 RETURNING *;
$$;
REVOKE ALL ON FUNCTION public.claim_push_delivery(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_push_delivery(uuid, text) TO service_role;