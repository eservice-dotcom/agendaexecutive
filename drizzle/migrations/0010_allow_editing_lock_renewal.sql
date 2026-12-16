GRANT UPDATE ON public.editing_locks TO authenticated;

CREATE POLICY "Users can renew own locks"
  ON public.editing_locks
  FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id AND (select public.is_team_member()))
  WITH CHECK (auth.uid() = user_id AND (select public.is_team_member()));