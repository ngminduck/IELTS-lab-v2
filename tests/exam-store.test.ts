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

function makeTest(id: string): ParsedTest {
  return {
    id,
    fileName: `${id}.pdf`,
    fileType: "pdf",
    passages: [],
    totalQuestions: 1,
    answerKeyFound: true,
    completeAnswerKey: true,
    warnings: [],
    parsedAt: 0,
  };
}

function stubBrowser(storage: unknown) {
  vi.stubGlobal("window", {
    sessionStorage: storage,
    addEventListener: vi.fn(),
    setTimeout: (callback: () => void, delay: number) => setTimeout(callback, delay),
    clearTimeout: (id: number) => clearTimeout(id),
  });
  vi.stubGlobal("document", { addEventListener: vi.fn(), visibilityState: "visible" });
}

describe("exam store persistence", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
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

  it("does not restore saved progress when the test could not be stored", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { data, storage } = makeStorage();
    stubBrowser({
      ...storage,
      setItem: (key: string, value: string) => {
        if (key === SESSION_TEST_KEY) throw new Error("quota");
        storage.setItem(key, value);
      },
    });

    const { useExamStore } = await import("@/features/reading/store/exam-store");
    useExamStore.getState().beginTest(makeTest("test-1"), ["p1"]);
    useExamStore.getState().setAnswer(1, "A");
    vi.advanceTimersByTime(300);

    expect(data.has(SESSION_TEST_KEY)).toBe(false);
    expect(data.has(SESSION_KEY)).toBe(true);

    vi.resetModules();
    const { useExamStore: reloaded } = await import("@/features/reading/store/exam-store");
    await reloaded.persist.rehydrate();
    expect(reloaded.getState().test).toBeNull();
    expect(reloaded.getState().answers).toEqual({});
  });

  it("does not pair a stale stored test with a new test's progress", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { data, storage } = makeStorage();
    let failTestWrite = false;
    stubBrowser({
      ...storage,
      setItem: (key: string, value: string) => {
        if (key === SESSION_TEST_KEY && failTestWrite) throw new Error("quota");
        storage.setItem(key, value);
      },
    });

    const { useExamStore } = await import("@/features/reading/store/exam-store");
    useExamStore.getState().beginTest(makeTest("test-a"), ["p1"]);
    useExamStore.getState().setAnswer(1, "A");
    failTestWrite = true;
    useExamStore.getState().beginTest(makeTest("test-b"), ["p2"]);
    useExamStore.getState().setAnswer(2, "B");
    vi.advanceTimersByTime(300);

    expect(data.has(SESSION_TEST_KEY)).toBe(false);

    vi.resetModules();
    const { useExamStore: reloaded } = await import("@/features/reading/store/exam-store");
    await reloaded.persist.rehydrate();
    expect(reloaded.getState().test).toBeNull();
    expect(reloaded.getState().answers).toEqual({});
  });

  it("does not restore a test without selected passages and an attempt", async () => {
    const { data, storage } = makeStorage();
    data.set(SESSION_TEST_KEY, JSON.stringify(makeTest("test-1")));
    data.set(
      SESSION_KEY,
      JSON.stringify({
        state: { answers: { 1: "A" }, selectedPassageIds: [], attemptId: null },
        version: 1,
      }),
    );
    stubBrowser(storage);

    const { useExamStore } = await import("@/features/reading/store/exam-store");
    await useExamStore.persist.rehydrate();
    expect(useExamStore.getState().test).toBeNull();
    expect(useExamStore.getState().answers).toEqual({});
  });
});
