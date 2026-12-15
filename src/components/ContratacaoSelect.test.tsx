import { useState } from "react";
import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import ContratacaoSelect from "./ContratacaoSelect";
const mocks = vi.hoisted(() => ({ cadastrar: vi.fn(), listar: vi.fn(), error: vi.fn(), userId: "team-user" }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: mocks.userId } }) }));
vi.mock("@/lib/tiposContratacao", () => ({ tiposContratacaoQueryKey: (id: string) => ["tipos-contratacao", id], listarTiposContratacao: mocks.listar, cadastrarTipoContratacao: mocks.cadastrar }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: mocks.error } }));
beforeEach(() => { mocks.userId = "team-user"; mocks.listar.mockResolvedValue([]); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

function renderField(label: string, initialValue = "Diária 12h") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Form() {
    const [value, setValue] = useState(initialValue);
    return <ContratacaoSelect label={label} value={value} onChange={setValue} />;
  }
  render(<QueryClientProvider client={client}><Form /></QueryClientProvider>);
  return client;
}

describe("Outros tipos de contratação", () => {
  it.each(["transfer", "diaria"])("mantém a seleção quando o catálogo usa %s em minúsculas", async (value) => {
    mocks.listar.mockResolvedValue([value]);
    renderField("Contratação pelo cliente", value);
    await waitFor(() => expect(screen.getByRole("combobox", { name: "Contratação pelo cliente" })).toHaveTextContent(value));
    expect(screen.queryByLabelText("Outro tipo de contratação — Contratação pelo cliente")).not.toBeInTheDocument();
  });
  it.each([["Transfer", "transfer"], ["Diária", "diaria"]])("normaliza o cadastro de %s para o valor de serviço", async (nome, value) => {
    mocks.cadastrar.mockImplementation(async () => { mocks.listar.mockResolvedValue([nome]); return nome; });
    const change = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><ContratacaoSelect label="Contratação pelo cliente" value={nome} onChange={change} /></QueryClientProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar tipo — Contratação pelo cliente" }));
    await waitFor(() => expect(change).toHaveBeenCalledWith(value));
  });
  it.each(["transfer", "diaria"])("preserva o valor antigo %s após excluir a opção do catálogo", (value) => {
    renderField("Contratação pelo cliente", value);
    expect(screen.getByLabelText("Outro tipo de contratação — Contratação pelo cliente")).toHaveValue(value);
  });
  it("permite apagar e substituir um tipo personalizado já salvo", () => {
    renderField("Contratação pelo cliente");
    const input = screen.getByRole("textbox", { name: "Outro tipo de contratação — Contratação pelo cliente" });
    fireEvent.change(input, { target: { value: "" } });
    expect(screen.getByRole("textbox", { name: "Outro tipo de contratação — Contratação pelo cliente" })).toHaveValue("");
    fireEvent.change(input, { target: { value: "Por hora" } });
    expect(input).toHaveValue("Por hora");
  });

  it.each(["Contratação pelo cliente", "Contratação para o fornecedor"])("cadastra e disponibiliza o novo nome em %s", async (label) => {
    mocks.cadastrar.mockImplementation(async () => {
      mocks.listar.mockResolvedValue(["Diária 12h"]);
      return "Diária 12h";
    });
    const client = renderField(label);
    fireEvent.click(screen.getByRole("button", { name: `Cadastrar tipo — ${label}` }));
    await waitFor(() => expect(mocks.cadastrar).toHaveBeenCalledWith("Diária 12h"));
    await waitFor(() => expect(screen.getByRole("combobox", { name: label })).toHaveTextContent("Diária 12h"));
    expect(client.getQueryData(["tipos-contratacao", "team-user"])).toContain("Diária 12h");
  });

  it("não anuncia sucesso quando o cadastro falha e mantém o nome para tentar novamente", async () => {
    mocks.cadastrar.mockRejectedValue(new Error("Não foi possível cadastrar o tipo."));
    renderField("Contratação pelo cliente");
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar tipo — Contratação pelo cliente" }));
    await waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Não foi possível cadastrar o tipo."));
    expect(screen.getByRole("textbox", { name: "Outro tipo de contratação — Contratação pelo cliente" })).toHaveValue("Diária 12h");
  });

  it("não mostra o catálogo em cache de outra conta", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(["tipos-contratacao", "team-user"], ["Tipo privado da equipe"]);
    mocks.userId = "unapproved-user";
    mocks.listar.mockRejectedValue(new Error("Acesso negado"));
    render(<QueryClientProvider client={client}><ContratacaoSelect label="Contratação pelo cliente" value="" onChange={() => {}} /></QueryClientProvider>);
    await waitFor(() => expect(screen.getByText(/Não foi possível carregar/)).toBeVisible());
    expect(client.getQueryData(["tipos-contratacao", "unapproved-user"])).toBeUndefined();
    expect(screen.queryByText("Tipo privado da equipe")).not.toBeInTheDocument();
  });
});