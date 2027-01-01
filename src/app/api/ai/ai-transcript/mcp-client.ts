export async function callMCPTool(
  baseUrl: string,
  toolName: string,
  toolArguments: Record<string, unknown>
) {
  const response = await fetch(`${baseUrl}/api/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: { name: toolName, arguments: toolArguments },
    }),
  });

  if (!response.ok) {
    throw new Error(`MCP server returned ${response.status}: ${await response.text()}`);
  }

  const payload = await response.json();
  if (payload.error) {
    throw new Error(payload.error.message);
  }
  return payload.result;
}
