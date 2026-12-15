import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ContratacaoSelect from "./ContratacaoSelect";

describe("Outros tipos de contratação", () => {
  it("permite apagar e substituir um tipo personalizado já salvo", () => {
    function Form() {
      const [value, setValue] = useState("Diária 12h");
      return <ContratacaoSelect label="Contratação pelo cliente" value={value} onChange={setValue} />;
    }
    render(<Form />);
    const input = screen.getByRole("textbox", { name: "Outro tipo de contratação — Contratação pelo cliente" });
    fireEvent.change(input, { target: { value: "" } });
    expect(screen.getByRole("textbox", { name: "Outro tipo de contratação — Contratação pelo cliente" })).toHaveValue("");
    fireEvent.change(input, { target: { value: "Por hora" } });
    expect(input).toHaveValue("Por hora");
  });
});