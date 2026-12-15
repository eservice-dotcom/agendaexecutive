import { beforeEach, describe, expect, it, vi } from "vitest";
import { cadastrarTipoContratacao, listarTiposContratacao, validarNomeContratacao } from "./tiposContratacao";
const mocks = vi.hoisted(() => ({ insert: vi.fn(), range: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: { id: "team-user" } }, error: null }) },
  from: () => ({ insert: mocks.insert, select: () => {
    const chain = { order: () => chain, range: mocks.range }; return chain;
  } }),
} }));
beforeEach(() => vi.clearAllMocks());
describe("Cadastro permanente de contratações", () => {
  it("cadastra o nome sem espaços externos e identifica o usuário", async () => {
    mocks.insert.mockResolvedValue({ error: null });
    await expect(cadastrarTipoContratacao("  Por hora  ")).resolves.toBe("Por hora");
    expect(mocks.insert).toHaveBeenCalledWith({ nome: "Por hora", user_id: "team-user" });
  });
  it("recusa nomes vazios, longos ou já disponíveis como padrão", () => {
    expect(() => validarNomeContratacao("  ")).toThrow("Informe o nome");
    expect(() => validarNomeContratacao("x".repeat(121))).toThrow("120 caracteres");
    expect(() => validarNomeContratacao("TRANSFER")).toThrow("já está disponível");
    expect(() => validarNomeContratacao("Diária")).toThrow("já está disponível");
  });
  it("informa duplicidade sem dizer que cadastrou", async () => {
    mocks.insert.mockResolvedValue({ error: { code: "23505" } });
    await expect(cadastrarTipoContratacao("Por hora")).rejects.toThrow("já está cadastrado");
  });
  it("consulta todas as páginas, mesmo quando cada resposta é curta", async () => {
    mocks.range.mockResolvedValueOnce({ data: [{ nome: "Por hora", id: "a" }], error: null })
      .mockResolvedValueOnce({ data: [{ nome: "Por km", id: "b" }], error: null })
      .mockResolvedValueOnce({ data: [], error: null });
    await expect(listarTiposContratacao()).resolves.toEqual(["Por hora", "Por km"]);
    expect(mocks.range).toHaveBeenNthCalledWith(2, 1, 1000);
  });
});