ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS start_time timestamptz;
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS shop_name text;
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS reminder_24h_sent_at timestamptz;
ALTER TABLE public.push_subscriptions ADD COLUMN IF NOT EXISTS reminder_1h_sent_at timestamptz;
CREATE INDEX IF NOT EXISTS push_subscriptions_start_time ON public.push_subscriptions (start_time);