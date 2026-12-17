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

  it("keeps earlier page results when a later OCR request fails", async () => {
    const fakeDoc = {
      numPages: 5,
      getPage: async (pageNumber: number) => ({ pageNumber }) as unknown as PDFPageProxy,
    } as unknown as PDFDocumentProxy;

    const result = await ocrSpecificPages(fakeDoc, [2, 3, 4], {
      renderPage: async () => new Blob(["jpeg"], { type: "image/jpeg" }),
      callOcr: async (formData) => {
        const pageStart = Number(formData.get("pageStart"));
        if (pageStart === 3) throw Object.assign(new Error("Too many requests"), { status: 429 });
        return `text for page ${pageStart}`;
      },
    });

    expect(result.texts.get(2)).toBe("text for page 2");
    expect(result.texts.has(3)).toBe(false);
    expect(Array.from(result.coveredPages)).toEqual([2]);
  });

  it("batches sparse pages into per-page OCR requests", async () => {
    const pages = Array.from({ length: 40 }, (_, index) => index + 1);
    const fakeDoc = {
      numPages: 60,
      getPage: async (pageNumber: number) => ({ pageNumber }) as unknown as PDFPageProxy,
    } as unknown as PDFDocumentProxy;
    let requests = 0;

    const result = await ocrSpecificPages(fakeDoc, pages, {
      renderPage: async () => new Blob(["jpeg"], { type: "image/jpeg" }),
      callOcrPages: async (formData) => {
        requests += 1;
        expect(formData.get("perPage")).toBe("true");
        const batchPages = String(formData.get("pageNumbers")).split(",").map(Number);
        expect(formData.getAll("images")).toHaveLength(batchPages.length);
        return new Map(batchPages.map((page) => [page, `text for page ${page}`]));
      },
    });

    expect(requests).toBe(7);
    expect(result.coveredPages.size).toBe(40);
    expect(result.texts.get(1)).toBe("text for page 1");
    expect(result.texts.get(40)).toBe("text for page 40");
  });

  it("continues to later pages after a non-rate-limit OCR failure", async () => {
    const fakeDoc = {
      numPages: 5,
      getPage: async (pageNumber: number) => ({ pageNumber }) as unknown as PDFPageProxy,
    } as unknown as PDFDocumentProxy;

    const result = await ocrSpecificPages(fakeDoc, [2, 3, 4], {
      renderPage: async () => new Blob(["jpeg"], { type: "image/jpeg" }),
      callOcr: async (formData) => {
        const pageStart = Number(formData.get("pageStart"));
        if (pageStart === 3) throw Object.assign(new Error("Server error"), { status: 500 });
        return `text for page ${pageStart}`;
      },
    });

    expect(result.texts.get(2)).toBe("text for page 2");
    expect(result.texts.has(3)).toBe(false);
    expect(result.texts.get(4)).toBe("text for page 4");
    expect(Array.from(result.coveredPages).sort((a, b) => a - b)).toEqual([2, 4]);
  });

  it("recovers the first 30 sparse pages before the OCR rate limit stops it", async () => {
    const pages = Array.from({ length: 31 }, (_, index) => index + 1);
    const fakeDoc = {
      numPages: 60,
      getPage: async (pageNumber: number) => ({ pageNumber }) as unknown as PDFPageProxy,
    } as unknown as PDFDocumentProxy;
    let requests = 0;

    const result = await ocrSpecificPages(fakeDoc, pages, {
      renderPage: async () => new Blob(["jpeg"], { type: "image/jpeg" }),
      callOcr: async (formData) => {
        requests += 1;
        expect(formData.get("totalPages")).toBe("60");
        if (requests > 30) throw Object.assign(new Error("Too many requests"), { status: 429 });
        return `text for page ${formData.get("pageStart")}`;
      },
    });

    expect(requests).toBe(31);
    expect(result.coveredPages.size).toBe(30);
    expect(result.texts.get(30)).toBe("text for page 30");
  });
});
