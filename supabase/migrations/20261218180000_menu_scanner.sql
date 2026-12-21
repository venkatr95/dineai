insert into public.feature_flags (key, enabled, description) values
  ('menu_scanner', true, 'Read a menu photo on the phone or in the browser. Typed lines stay available. Plus when the free-search cap is on.')
on conflict (key) do nothing;
