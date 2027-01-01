import { LangfuseClient } from "@langfuse/client";
import { Langfuse } from "langfuse";

function createLangfuseClient() {
  try {
    return new Langfuse({
      publicKey: process.env.LANGFUSE_PUBLIC_KEY!,
      secretKey: process.env.LANGFUSE_SECRET_KEY!,
      baseUrl:
        process.env.LANGFUSE_BASE_URL ??
        "https://jp.cloud.langfuse.com",
    });
  } catch (error) {
    console.warn("Langfuse client initialization failed:", error);
    return null;
  }
}

function createLangfusePromptClient() {
  try {
    return new LangfuseClient({
      publicKey: process.env.LANGFUSE_PUBLIC_KEY,
      secretKey: process.env.LANGFUSE_SECRET_KEY,
      baseUrl:
        process.env.LANGFUSE_BASE_URL ??
        "https://jp.cloud.langfuse.com",
    });
  } catch (error) {
    console.warn("Langfuse prompt client initialization failed:", error);
    return null;
  }
}

export const langfuse = createLangfuseClient();
export const langfusePromptClient = createLangfusePromptClient();
