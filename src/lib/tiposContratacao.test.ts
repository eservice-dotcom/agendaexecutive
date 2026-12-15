import { beforeEach, describe, expect, it, vi } from "vitest";
import { cadastrarTipoContratacao, editarTipoContratacao, excluirTipoContratacao, listarTiposContratacao, validarNomeContratacao } from "./tiposContratacao";
const mocks = vi.hoisted(() => ({ insert: vi.fn(), range: vi.fn(), update: vi.fn(), delete: vi.fn(), eq: vi.fn(), result: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  auth: { getUser: async () => ({ data: { user: { id: "team-user" } }, error: null }) },
  from: () => ({ update: mocks.update, delete: mocks.delete, insert: mocks.insert, select: () => {
    const chain = { order: () => chain, range: mocks.range }; return chain;
  } }),
} }));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.update.mockReturnValue({ eq: mocks.eq });
  mocks.delete.mockReturnValue({ eq: mocks.eq });
  mocks.eq.mockReturnValue({ select: mocks.result });
});
describe("Cadastro permanente de contratações", () => {
  it("edita apenas o nome alvo, com normalização", async () => {
    mocks.result.mockResolvedValue({ data: [{ id: "a" }], error: null });
    await editarTipoContratacao("Por hora", " Por km ");
    expect(mocks.update).toHaveBeenCalledWith({ nome: "Por km" });
    expect(mocks.eq).toHaveBeenCalledWith("nome", "Por hora");
  });
  it("exclui apenas o nome alvo", async () => {
    mocks.result.mockResolvedValue({ data: [{ id: "a" }], error: null });
    await excluirTipoContratacao("Por hora");
    expect(mocks.eq).toHaveBeenCalledWith("nome", "Por hora");
  });
  it("recusa sucesso quando nenhuma linha foi alterada ou excluída", async () => {
    mocks.result.mockResolvedValue({ data: [], error: null });
    await expect(editarTipoContratacao("Por hora", "Por km")).rejects.toThrow("não encontrado");
    await expect(excluirTipoContratacao("Por hora")).rejects.toThrow("não encontrado");
  });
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