import OpenAI from "openai";
import { z } from "zod";
import type { AiAdviceErrorCode, AiAdviceState, AiUsageRecord, Finding, ScoreSummary } from "@/types/scan";

const DASHSCOPE_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1";
const REQUEST_TIMEOUT_MS = 15_000;

const adviceSchema = z.object({
  items: z
    .array(
      z.object({
        priority: z.enum(["P0", "P1", "P2", "P3"]),
        title: z.string().min(1).max(100),
        action: z.string().min(1).max(500),
        reason: z.string().min(1).max(500)
      })
    )
    .max(5)
});

type DashScopeConfig = {
  apiKey: string | null;
  model: string | null;
};

type Environment = Record<string, string | undefined>;

type ErrorWithStatus = Error & { status?: number; code?: string };

function cleanEnvironmentValue(value: string | undefined) {
  const cleaned = value?.trim();
  return cleaned ? cleaned : null;
}

export function resolveDashScopeConfig(environment: Environment = process.env): DashScopeConfig {
  return {
    apiKey: cleanEnvironmentValue(environment.DASHSCOPE_API_KEY)
      ?? cleanEnvironmentValue(environment.codex),
    model: cleanEnvironmentValue(environment.DASHSCOPE_ADVICE_MODEL)
      ?? cleanEnvironmentValue(environment.DASHSCOPE_MODEL)
  };
}

function nonNegativeNumber(value: string | undefined) {
  if (!value?.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function buildUsageRecord(
  usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | undefined,
  environment: Environment
): AiUsageRecord | null {
  if (!usage) return null;
  const promptTokens = usage.prompt_tokens ?? 0;
  const completionTokens = usage.completion_tokens ?? 0;
  const totalTokens = usage.total_tokens ?? promptTokens + completionTokens;
  const inputPrice = nonNegativeNumber(environment.DASHSCOPE_INPUT_PRICE_PER_MILLION_CNY);
  const outputPrice = nonNegativeNumber(environment.DASHSCOPE_OUTPUT_PRICE_PER_MILLION_CNY);
  const estimatedCostCny = inputPrice === null || outputPrice === null
    ? null
    : Number(((promptTokens * inputPrice + completionTokens * outputPrice) / 1_000_000).toFixed(6));

  return { promptTokens, completionTokens, totalTokens, estimatedCostCny };
}

export function classifyDashScopeError(error: unknown): AiAdviceErrorCode {
  if (error instanceof SyntaxError || error instanceof z.ZodError) return "invalid_response";
  if (!(error instanceof Error)) return "provider_error";
  const status = (error as ErrorWithStatus).status;
  if (status === 401 || status === 403) return "authentication";
  if (status === 429) return "rate_limit";
  if (status !== undefined && status >= 500) return "provider_unavailable";
  if (/timeout|abort/i.test(error.name) || /timed?\s*out/i.test(error.message)) return "timeout";
  return "provider_error";
}

function publicErrorReason(code: AiAdviceErrorCode) {
  const reasons: Record<AiAdviceErrorCode, string> = {
    not_configured: "服务端未完整配置百炼密钥或任务模型。",
    authentication: "百炼拒绝了服务端凭据，请检查密钥配置。",
    rate_limit: "百炼当前触发限流，请稍后重试。",
    timeout: "百炼请求超时，确定性体检结果不受影响。",
    invalid_response: "百炼返回内容未通过结构校验。",
    provider_unavailable: "百炼服务暂时不可用。",
    provider_error: "百炼建议暂时不可用，确定性体检结果不受影响。"
  };
  return reasons[code];
}

export async function buildAiAdvice(
  requested: boolean,
  score: ScoreSummary,
  findings: Finding[],
  signal: AbortSignal,
  environment: Environment = process.env
): Promise<AiAdviceState> {
  if (!requested || environment.AI_ADVICE_ENABLED !== "true") return { status: "disabled" };
  const config = resolveDashScopeConfig(environment);
  if (!config.apiKey || !config.model) {
    return {
      status: "unavailable",
      errorCode: "not_configured",
      reason: publicErrorReason("not_configured")
    };
  }

  const sanitized = findings.slice(0, 30).map((finding) => ({
    severity: finding.severity,
    category: finding.category,
    ruleId: finding.ruleId,
    title: finding.title,
    recommendation: finding.recommendation
  }));

  try {
    const client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: DASHSCOPE_BASE_URL,
      maxRetries: 2,
      timeout: REQUEST_TIMEOUT_MS
    });
    const response = await client.chat.completions.create(
      {
        model: config.model,
        messages: [
          {
            role: "system",
            content:
              "你是软件接入评审助手。仅根据脱敏后的结构化风险摘要输出 JSON 建议；不得猜测未提供的事实，也不得改变确定性评分。返回对象格式为 {\"items\":[{\"priority\":\"P0|P1|P2|P3\",\"title\":\"...\",\"action\":\"...\",\"reason\":\"...\"}]}，最多 5 项。"
          },
          {
            role: "user",
            content: JSON.stringify({ score, findings: sanitized })
          }
        ],
        response_format: { type: "json_object" },
        temperature: 0.2,
        max_tokens: 900
      },
      { signal }
    );
    const content = response.choices[0]?.message.content;
    if (!content) throw new SyntaxError("DashScope returned an empty completion");
    const parsed = adviceSchema.parse(JSON.parse(content));
    return {
      status: "available",
      provider: "aliyun-bailian",
      model: config.model,
      items: parsed.items,
      usage: buildUsageRecord(response.usage, environment)
    };
  } catch (error) {
    if (signal.aborted) throw signal.reason ?? error;
    const errorCode = classifyDashScopeError(error);
    return { status: "unavailable", errorCode, reason: publicErrorReason(errorCode) };
  }
}
