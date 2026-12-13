-- Trigger functions are invoked by their attached triggers only.
-- Do not expose SECURITY DEFINER trigger functions as callable API functions.
revoke all on function public.revoke_agent_action_authorizations_for_agent_switch() from public, anon, authenticated;
revoke all on function public.revoke_agent_action_authorizations_for_master_switch() from public, anon, authenticated;