import { afterEach, describe, expect, it, vi } from "vitest";
import type { ParsedTest } from "@/lib/types";

const SESSION_KEY = "ielts-reading-session";
const SESSION_TEST_KEY = "ielts-reading-session-test";

function makeStorage() {
  const data = new Map<string, string>();
  return {
    data,
    storage: {
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => {
        data.set(key, value);
      },
      removeItem: (key: string) => {
        data.delete(key);
      },
    },
  };
}

describe("exam store persistence", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("stores the parsed test once instead of on every answer update", async () => {
    vi.useFakeTimers();
    const { data, storage } = makeStorage();
    vi.stubGlobal("window", {
      sessionStorage: storage,
      addEventListener: vi.fn(),
      setTimeout: (callback: () => void, delay: number) => setTimeout(callback, delay),
      clearTimeout: (id: number) => clearTimeout(id),
    });
    vi.stubGlobal("document", { addEventListener: vi.fn(), visibilityState: "visible" });

    const { useExamStore } = await import("@/features/reading/store/exam-store");
    const test: ParsedTest = {
      id: "test-1",
      fileName: "sample.pdf",
      fileType: "pdf",
      passages: [],
      totalQuestions: 1,
      answerKeyFound: true,
      completeAnswerKey: true,
      warnings: [],
      parsedAt: 0,
    };

    useExamStore.getState().beginTest(test, ["p1"]);
    useExamStore.getState().setAnswer(1, "A");
    vi.advanceTimersByTime(300);

    const persisted = JSON.parse(data.get(SESSION_KEY)!);
    expect(persisted.state.test).toBeUndefined();
    expect(JSON.parse(data.get(SESSION_TEST_KEY)!).id).toBe("test-1");
  });
});
