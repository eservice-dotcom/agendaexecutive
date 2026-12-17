/** Agrupa os textos de uma página de PDF em linhas; trechos separados por um vão largo (colunas) viram linhas próprias. */
export function agruparLinhas(itens: { str: string; x: number; y: number; w: number }[]): string[] {
  const ordenados = itens.filter((i) => i.str?.trim()).sort((a, b) => (b.y - a.y) || (a.x - b.x));
  const linhas: (typeof ordenados)[] = [];
  let yAtual = NaN;
  for (const it of ordenados) {
    if (linhas.length && Math.abs(yAtual - it.y) < 3) linhas[linhas.length - 1].push(it);
    else { linhas.push([it]); yAtual = it.y; }
  }
  const saida: string[] = [];
  for (const linha of linhas) {
    let texto = "";
    let fim = -1;
    for (const it of linha.sort((a, b) => a.x - b.x)) {
      if (fim >= 0 && it.x - fim > 60) { saida.push(texto); texto = ""; }
      texto += (texto ? " " : "") + it.str;
      fim = it.x + (it.w || 0);
    }
    saida.push(texto);
  }
  return saida.map((t) => t.replace(/\s+/g, " ").trim()).filter(Boolean);
}

export async function lerLinhasPdf(buffer: ArrayBuffer): Promise<string[]> {
  const pdfjsLib: any = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjsLib.GlobalWorkerOptions.workerSrc = worker.default;
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const linhas: string[] = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const content = await (await pdf.getPage(p)).getTextContent();
    linhas.push(...agruparLinhas(content.items.map((i: any) => ({
      str: i.str, x: i.transform[4], y: i.transform[5], w: i.width || 0,
    }))));
  }
  return linhas;
}
