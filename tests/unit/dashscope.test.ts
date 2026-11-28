import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildAiAdvice,
  classifyDashScopeError,
  resolveDashScopeConfig
} from "@/lib/advice/dashscope";
import type { Finding, ScoreSummary } from "@/types/scan";

const score: ScoreSummary = {
  total: 72,
  grade: "B",
  label: "基本就绪",
  dimensions: [],
  caps: []
};

const findings: Finding[] = [
  {
    id: "finding-1",
    category: "startup",
    severity: "medium",
    confidence: "high",
    ruleId: "startup.missing",
    title: "缺少明确启动入口",
    description: "不应发送的内部描述",
    recommendation: "补充跨平台启动命令。",
    path: "private/source/path.ts",
    snippet: "do-not-send-this-snippet"
  }
];

function environment(overrides: Record<string, string | undefined> = {}): Record<string, string | undefined> {
  return {
    AI_ADVICE_ENABLED: "true",
    DASHSCOPE_API_KEY: ["unit", "test", "primary"].join("-"),
    codex: ["unit", "test", "fallback"].join("-"),
    DASHSCOPE_ADVICE_MODEL: "task-configured-model",
    ...overrides
  };
}

function completionResponse(content: string) {
  return new Response(
    JSON.stringify({
      id: "chatcmpl-test",
      object: "chat.completion",
      created: 1,
      model: "task-configured-model",
      choices: [
        {
          index: 0,
          message: { role: "assistant", content },
          finish_reason: "stop"
        }
      ],
      usage: { prompt_tokens: 1_000, completion_tokens: 500, total_tokens: 1_500 }
    }),
    { status: 200, headers: { "content-type": "application/json" } }
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("DashScope AI advice adapter", () => {
  it("uses the standard key before the codex fallback and requires a task model", () => {
    const configured = resolveDashScopeConfig(environment());
    expect(configured.apiKey).toBe(["unit", "test", "primary"].join("-"));
    expect(configured.model).toBe("task-configured-model");

    const fallback = resolveDashScopeConfig(environment({ DASHSCOPE_API_KEY: "" }));
    expect(fallback.apiKey).toBe(["unit", "test", "fallback"].join("-"));
    expect(resolveDashScopeConfig(environment({ DASHSCOPE_ADVICE_MODEL: "", DASHSCOPE_MODEL: "" })).model).toBeNull();
  });

  it("calls the OpenAI-compatible chat completions endpoint with sanitized input", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      void input;
      void init;
      return completionResponse(
        JSON.stringify({
          items: [
            {
              priority: "P1",
              title: "补充启动说明",
              action: "在 README 中增加启动命令。",
              reason: "当前入口不明确。"
            }
          ]
        })
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await buildAiAdvice(
      true,
      score,
      findings,
      new AbortController().signal,
      environment({
        DASHSCOPE_INPUT_PRICE_PER_MILLION_CNY: "2",
        DASHSCOPE_OUTPUT_PRICE_PER_MILLION_CNY: "6"
      })
    );

    expect(result).toMatchObject({
      status: "available",
      provider: "aliyun-bailian",
      model: "task-configured-model",
      usage: { promptTokens: 1_000, completionTokens: 500, totalTokens: 1_500, estimatedCostCny: 0.005 }
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [input, init] = fetchMock.mock.calls[0];
    const requestUrl = input instanceof Request ? input.url : String(input);
    const headers = new Headers(input instanceof Request ? input.headers : init?.headers);
    const requestBody = input instanceof Request ? await input.clone().text() : String(init?.body);
    expect(requestUrl).toBe("https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions");
    expect(headers.get("authorization")).toBe(`Bearer ${["unit", "test", "primary"].join("-")}`);
    expect(requestBody).toContain('"model":"task-configured-model"');
    expect(requestBody).not.toContain("private/source/path.ts");
    expect(requestBody).not.toContain("do-not-send-this-snippet");
    expect(JSON.stringify(result)).not.toContain(["unit", "test", "primary"].join("-"));
  });

  it("does not call the provider when AI is disabled or configuration is incomplete", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      buildAiAdvice(false, score, findings, new AbortController().signal, environment())
    ).resolves.toEqual({ status: "disabled" });
    await expect(
      buildAiAdvice(
        true,
        score,
        findings,
        new AbortController().signal,
        environment({ DASHSCOPE_ADVICE_MODEL: "", DASHSCOPE_MODEL: "" })
      )
    ).resolves.toMatchObject({ status: "unavailable", errorCode: "not_configured" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("classifies an invalid completion without exposing provider output", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => completionResponse("not-json")));
    await expect(
      buildAiAdvice(true, score, findings, new AbortController().signal, environment())
    ).resolves.toEqual({
      status: "unavailable",
      errorCode: "invalid_response",
      reason: "百炼返回内容未通过结构校验。"
    });
  });

  it("classifies provider failures into stable public codes", () => {
    expect(classifyDashScopeError(Object.assign(new Error("denied"), { status: 401 }))).toBe("authentication");
    expect(classifyDashScopeError(Object.assign(new Error("slow down"), { status: 429 }))).toBe("rate_limit");
    expect(classifyDashScopeError(Object.assign(new Error("unavailable"), { status: 503 }))).toBe("provider_unavailable");
    expect(classifyDashScopeError(new Error("request timed out"))).toBe("timeout");
    expect(classifyDashScopeError("unknown")).toBe("provider_error");
  });
});
