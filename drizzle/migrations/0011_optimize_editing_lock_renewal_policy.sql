ALTER POLICY "Users can renew own locks" ON public.editing_locks
  USING ((select auth.uid()) = user_id AND (select public.is_team_member()))
  WITH CHECK ((select auth.uid()) = user_id AND (select public.is_team_member()));