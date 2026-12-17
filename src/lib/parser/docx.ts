import type { DocumentFileType } from "@/lib/types";
import { extractDocxNumberedText } from "./docx-numbering";
import { normalizeDocumentText } from "./normalize";

export interface ExtractedDocument {
  text: string;
  fileType: DocumentFileType;
  warning?: string;
}

export async function parseDocx(buffer: ArrayBuffer): Promise<ExtractedDocument> {
  const mammoth = await import("mammoth");

  let raw: { value: string };
  let numberedText = "";

  try {
    raw = await mammoth.extractRawText({ arrayBuffer: buffer });
    numberedText = await extractDocxNumberedText(buffer).catch(() => "");
  } catch {
    throw new Error("Unable to read this .docx file. It may be corrupted or password-protected.");
  }

  const normalized = normalizeDocumentText(numberedText || raw.value);
  if (normalized.length < 20) {
    throw new Error("This .docx file does not contain enough text content to build a test.");
  }

  return {
    text: normalized,
    fileType: "docx",
  };
}
