import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAgendaItems, saveAgendaItem, updateAgendaItem } from "./cadastroStorage";
import type { AgendaItem } from "./agendaData";

const mocks = vi.hoisted(() => ({
  insert: vi.fn(), update: vi.fn(), eq: vi.fn(), range: vi.fn(),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: async () => ({ data: { user: { id: "test-user" } } }) },
    from: () => ({
      insert: mocks.insert,
      update: (value: unknown) => { mocks.update(value); return { eq: mocks.eq }; },
      select: () => {
        const chain = { is: () => chain, order: () => chain, range: mocks.range };
        return chain;
      },
    }),
  },
}));

describe("Contratações independentes da agenda", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.insert.mockResolvedValue({ error: null });
    mocks.eq.mockResolvedValue({ error: null });
  });

  const item = { id: "service", formaContratacao: "transfer", formaContratacaoFornecedor: "diaria" } as AgendaItem;

  it("salva Transfer para o cliente e Diária para o fornecedor sem sobrescrever", async () => {
    await saveAgendaItem(item);
    expect(mocks.insert).toHaveBeenCalledWith(expect.objectContaining({
      forma_contratacao: "transfer", forma_contratacao_fornecedor: "diaria",
    }));
  });

  it("recupera cada contratação separadamente", async () => {
    mocks.range.mockResolvedValue({ data: [{ id: "service", forma_contratacao: "transfer", forma_contratacao_fornecedor: "diaria" }], error: null });
    const items = await getAgendaItems();
    expect(items[0]).toMatchObject({ formaContratacao: "transfer", formaContratacaoFornecedor: "diaria" });
  });

  it("mantém a contratação do fornecedor ao editar o serviço", async () => {
    await updateAgendaItem(item);
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      forma_contratacao: "transfer", forma_contratacao_fornecedor: "diaria",
    }));
  });

  it("não presume a contratação do fornecedor nos serviços antigos", async () => {
    mocks.range.mockResolvedValue({ data: [{ forma_contratacao: "diaria" }], error: null });
    const items = await getAgendaItems();
    expect(items[0]).toMatchObject({ formaContratacao: "diaria", formaContratacaoFornecedor: "" });
  });
});