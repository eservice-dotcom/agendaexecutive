import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import NovoServicoDialog from "./NovoServicoDialog";
import EditServicoDialog from "./EditServicoDialog";
import type { AgendaItem } from "@/data/agendaData";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "team-user" } }) }));
vi.mock("@/lib/tiposContratacao", () => ({ tiposContratacaoQueryKey: (id: string) => ["tipos-contratacao", id], listarTiposContratacao: async () => [], cadastrarTipoContratacao: vi.fn() }));
const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>;

const mocks = vi.hoisted(() => ({ save: vi.fn(), update: vi.fn() }));
vi.mock("@/data/cadastroStorage", () => ({
  getClientes: async () => [{ id: "client", nome: "Teste" }],
  getVeiculos: async () => [], getMotoristas: async () => [], getFornecedores: async () => [],
  saveAgendaItem: mocks.save, updateAgendaItem: mocks.update,
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));

const item = {
  id: "service", data: "2026-12-28", hora: "08:00", cliente: "Teste", pax: 0,
  passageiros: [], tipo: "", origem: "A", destino: "B", placa: "", veiculo: "",
  motorista: "", telefone: "", fornecedor: "", valor: 0, custo: 0, cot: "",
  formaContratacao: "Por hora", formaContratacaoFornecedor: "Por km",
} as AgendaItem;

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Serviços sem seletor Tipo", () => {
  it("permite salvar novo serviço com Tipo em branco e as duas contratações", async () => {
    render(<NovoServicoDialog open onOpenChange={() => {}} onSaved={() => {}} initialData={item} />, { wrapper });
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Outro tipo de contratação — Contratação pelo cliente" })).toHaveValue("Por hora"));
    fireEvent.click(screen.getByRole("button", { name: "Salvar Serviço" }));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledWith(expect.objectContaining({
      tipo: "", formaContratacao: "Por hora", formaContratacaoFornecedor: "Por km",
    })));
  });

  it.each(["", "DIÁRIA 12H"])("permite editar preservando o Tipo anterior (%s)", async (tipo) => {
    render(<EditServicoDialog open onOpenChange={() => {}} onSaved={() => {}} item={{ ...item, tipo }} />, { wrapper });
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Outro tipo de contratação — Contratação para o fornecedor" })).toHaveValue("Por km"));
    fireEvent.click(screen.getByRole("button", { name: "Salvar Alterações" }));
    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      tipo, formaContratacao: "Por hora", formaContratacaoFornecedor: "Por km",
    })));
  });
});