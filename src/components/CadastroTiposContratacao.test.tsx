import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CadastroTiposContratacao from "./CadastroTiposContratacao";
import ContratacaoSelect from "./ContratacaoSelect";

const mocks = vi.hoisted(() => ({ listar: vi.fn(), cadastrar: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "team-user" } }) }));
vi.mock("@/lib/tiposContratacao", () => ({ tiposContratacaoQueryKey: (id: string) => ["tipos-contratacao", id], listarTiposContratacao: mocks.listar, cadastrarTipoContratacao: mocks.cadastrar }));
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