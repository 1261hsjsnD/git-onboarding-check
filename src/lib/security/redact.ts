const PREFIXED_SECRET = /\b(?:sk-(?:ant-)?[A-Za-z0-9_-]{8,}|AKIA[0-9A-Z]{12,}|ASIA[0-9A-Z]{12,}|AKID[0-9A-Z_-]{8,}|gh[pousr]_[A-Za-z0-9]{20,}|glpat-[A-Za-z0-9_-]{12,}|npm_[A-Za-z0-9]{20,}|hf_[A-Za-z0-9]{20,}|AIza[A-Za-z0-9_-]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g;
const BEARER_SECRET = /(Bearer\s+)[A-Za-z0-9._~+\/-]{8,}/gi;
const PRIVATE_KEY = /-----BEGIN\s+(?:RSA\s+|EC\s+|OPENSSH\s+)?PRIVATE\s+KEY-----[\s\S]*?-----END\s+(?:RSA\s+|EC\s+|OPENSSH\s+)?PRIVATE\s+KEY-----/gi;

export function redactText(input: string, maxLength = 220) {
  let output = input.replace(PREFIXED_SECRET, "***");
  output = output.replace(BEARER_SECRET, "$1***");
  output = output.replace(PRIVATE_KEY, "***");
  output = output.replace(/[\r\n\t]+/g, " ").trim();
  return output.length > maxLength ? `${output.slice(0, maxLength - 1)}…` : output;
}

export function lineSnippet(content: string, lineNumber: number) {
  const line = content.split(/\r?\n/)[Math.max(0, lineNumber - 1)] ?? "";
  return redactText(line);
}

export function maskedRangeSnippet(
  content: string,
  lineNumber: number,
  range?: readonly [number, number]
) {
  if (!range || range[0] < 0 || range[1] <= range[0] || range[1] > content.length) {
    return lineSnippet(content, lineNumber);
  }

  const lineStart = content.lastIndexOf("\n", Math.max(0, range[0] - 1)) + 1;
  const lineBreak = content.indexOf("\n", range[0]);
  const lineEnd = lineBreak === -1 ? content.length : lineBreak;
  const rawLine = content.slice(lineStart, lineEnd).replace(/\r$/, "");
  const start = Math.max(0, range[0] - lineStart);
  const end = Math.min(rawLine.length, Math.max(start, range[1] - lineStart));
  return redactText(`${rawLine.slice(0, start)}***${rawLine.slice(end)}`);
}
