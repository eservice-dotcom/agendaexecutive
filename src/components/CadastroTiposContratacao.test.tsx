import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CadastroTiposContratacao from "./CadastroTiposContratacao";
import ContratacaoSelect from "./ContratacaoSelect";

const mocks = vi.hoisted(() => ({ listar: vi.fn(), cadastrar: vi.fn(), editar: vi.fn(), excluir: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "team-user" } }) }));
vi.mock("@/lib/tiposContratacao", () => ({ tiposContratacaoQueryKey: (id: string) => ["tipos-contratacao", id], listarTiposContratacao: mocks.listar, cadastrarTipoContratacao: mocks.cadastrar, editarTipoContratacao: mocks.editar, excluirTipoContratacao: mocks.excluir }));
vi.mock("sonner", () => ({ toast: { success: mocks.success, error: mocks.error } }));
beforeEach(() => { mocks.listar.mockResolvedValue([]); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

function mount() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <CadastroTiposContratacao />
    <ContratacaoSelect label="Contratação pelo cliente" value="Por hora" onChange={() => {}} />
    <ContratacaoSelect label="Contratação para o fornecedor" value="Por hora" onChange={() => {}} />
  </QueryClientProvider>);
}

describe("Cadastro central de contratações", () => {
  it.each(["Transfer", "Diária"])("permite editar e excluir %s como os demais tipos", async (nome) => {
    mocks.listar.mockResolvedValue([nome]);
    mount();
    fireEvent.click(await screen.findByRole("button", { name: `Editar tipo ${nome}` }));
    expect(screen.getByLabelText(`Novo nome de ${nome}`)).toHaveValue(nome);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar edição" }));
    fireEvent.click(screen.getByRole("button", { name: `Excluir tipo ${nome}` }));
    expect(screen.getByRole("button", { name: "Confirmar exclusão" })).toBeVisible();
  });
  it("edita o catálogo sem alterar os valores dos serviços salvos", async () => {
    mocks.listar.mockResolvedValue(["Por hora"]);
    mocks.editar.mockImplementation(async () => { mocks.listar.mockResolvedValue(["Por km"]); });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Editar tipo Por hora" }));
    fireEvent.change(screen.getByLabelText("Novo nome de Por hora"), { target: { value: "Por km" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alteração" }));
    await waitFor(() => expect(mocks.editar).toHaveBeenCalledWith("Por hora", "Por km"));
    await screen.findByRole("button", { name: "Editar tipo Por km" });
    expect(screen.getByLabelText("Outro tipo de contratação — Contratação pelo cliente")).toHaveValue("Por hora");
  });
  it("exige confirmação para excluir e preserva serviços salvos", async () => {
    mocks.listar.mockResolvedValue(["Por hora"]);
    mocks.excluir.mockImplementation(async () => { mocks.listar.mockResolvedValue([]); });
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Excluir tipo Por hora" }));
    expect(mocks.excluir).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar exclusão" }));
    await waitFor(() => expect(mocks.excluir).toHaveBeenCalledWith("Por hora"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Excluir tipo Por hora" })).not.toBeInTheDocument());
    expect(screen.getByLabelText("Outro tipo de contratação — Contratação para o fornecedor")).toHaveValue("Por hora");
  });
  it("não anuncia sucesso quando a edição falha", async () => {
    mocks.listar.mockResolvedValue(["Por hora"]);
    mocks.editar.mockRejectedValue(new Error("Esse tipo já está cadastrado."));
    mount();
    fireEvent.click(await screen.findByRole("button", { name: "Editar tipo Por hora" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar alteração" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Esse tipo já está cadastrado."));
    expect(mocks.success).not.toHaveBeenCalled();
  });
  it("disponibiliza o cadastro para cliente e fornecedor", async () => {
    mocks.cadastrar.mockImplementation(async () => { mocks.listar.mockResolvedValue(["Por hora"]); return "Por hora"; });
    mount();
    fireEvent.change(screen.getByLabelText("Novo tipo de contratação"), { target: { value: "Por hora" } });
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar tipo de contratação" }));
    await waitFor(() => expect(mocks.cadastrar).toHaveBeenCalledWith("Por hora"));
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Contratação pelo cliente" })).toHaveTextContent("Por hora"));
    expect(screen.getByRole("combobox", { name: "Contratação para o fornecedor" })).toHaveTextContent("Por hora");
    expect(screen.getByLabelText("Novo tipo de contratação")).toHaveValue("");
  });

  it("mantém o nome e não anuncia sucesso quando o cadastro falha", async () => {
    mocks.cadastrar.mockRejectedValue(new Error("Esse tipo já está cadastrado."));
    mount();
    fireEvent.change(screen.getByLabelText("Novo tipo de contratação"), { target: { value: "Por hora" } });
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar tipo de contratação" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Esse tipo já está cadastrado."));
    expect(mocks.success).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Novo tipo de contratação")).toHaveValue("Por hora");
  });
});