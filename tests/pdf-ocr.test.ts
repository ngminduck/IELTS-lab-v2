import { describe, expect, it } from "vitest";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { ocrSpecificPages } from "@/lib/parser/pdf";

describe("PDF partial-page OCR", () => {
  it("stores each OCR result under its own page number", async () => {
    const requestedPages: number[] = [];
    const fakeDoc = {
      numPages: 5,
      getPage: async (pageNumber: number) => ({ pageNumber }) as unknown as PDFPageProxy,
    } as unknown as PDFDocumentProxy;

    const result = await ocrSpecificPages(fakeDoc, [2, 3, 4], {
      renderPage: async () => new Blob(["jpeg"], { type: "image/jpeg" }),
      callOcr: async (formData) => {
        const pageStart = Number(formData.get("pageStart"));
        expect(formData.getAll("images")).toHaveLength(1);
        requestedPages.push(pageStart);
        return `text for page ${pageStart}`;
      },
    });

    expect(requestedPages).toEqual([2, 3, 4]);
    expect(result.texts.get(2)).toBe("text for page 2");
    expect(result.texts.get(3)).toBe("text for page 3");
    expect(result.texts.get(4)).toBe("text for page 4");
    expect(Array.from(result.coveredPages).sort((a, b) => a - b)).toEqual([2, 3, 4]);
  });
});
