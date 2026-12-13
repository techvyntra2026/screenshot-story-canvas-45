DROP POLICY IF EXISTS banner_read ON storage.objects;

CREATE POLICY banner_read
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'checkout-media'
  AND (SELECT public.has_role((SELECT auth.uid()), 'admin'))
);