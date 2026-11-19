/**
 * Pulls Python code out of an LLM reply.
 *
 * Models often wrap code in ```python fences and add explanations around it.
 * - If there are fenced blocks, return the first ```python block (or the first
 *   block of any language if none is tagged python).
 * - Otherwise return the whole reply, trimmed.
 */
export function extractPythonCode(reply: string): string {
  const fence = /```([\w+-]*)[^\n]*\n([\s\S]*?)```/g;
  const blocks: { lang: string; code: string }[] = [];
  for (const match of reply.matchAll(fence)) {
    blocks.push({ lang: (match[1] ?? "").toLowerCase(), code: match[2] ?? "" });
  }
  if (blocks.length === 0) {
    return reply.trim();
  }
  const python = blocks.find((b) => b.lang === "python" || b.lang === "py");
  return (python ?? blocks[0]!).code.replace(/\s+$/, "") + "\n";
}
