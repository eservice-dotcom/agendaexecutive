import { act, cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import { AuthProvider } from "./AuthContext";

const mocks = vi.hoisted(() => ({ listener: null as null | ((event: string, session: unknown) => void) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: {
    onAuthStateChange: (listener: typeof mocks.listener) => { mocks.listener = listener; return { data: { subscription: { unsubscribe: vi.fn() } } }; },
    getSession: async () => ({ data: { session: null } }),
  },
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null }) }) }) }),
} }));
afterEach(cleanup);

it("remove os tipos em cache quando a conta muda ou sai", async () => {
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><AuthProvider><span>Teste de sessão</span></AuthProvider></QueryClientProvider>);
  await waitFor(() => expect(mocks.listener).not.toBeNull());
  await act(async () => { mocks.listener!("SIGNED_IN", { user: { id: "approved" } }); });
  client.setQueryData(["tipos-contratacao", "approved"], ["Diária 12h"]);
  await act(async () => { mocks.listener!("SIGNED_IN", { user: { id: "unapproved" } }); });
  expect(client.getQueryData(["tipos-contratacao", "approved"])).toBeUndefined();
  client.setQueryData(["tipos-contratacao", "unapproved"], []);
  await act(async () => { mocks.listener!("SIGNED_OUT", null); });
  expect(client.getQueryData(["tipos-contratacao", "unapproved"])).toBeUndefined();
});