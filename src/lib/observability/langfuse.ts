import { LangfuseClient } from "@langfuse/client";
import { startObservation } from "@langfuse/tracing";

declare global {
  var __langfuseOtelSdk: { forceFlush: () => Promise<void> } | undefined;
}

type ObservationAttributes = {
  input?: unknown;
  output?: unknown;
  metadata?: Record<string, unknown>;
  model?: string;
  modelParameters?: Record<string, string | number>;
  usageDetails?: Record<string, number>;
  usage?: Record<string, number | undefined>;
};

const activeTraces = new Set<() => void>();

function createTrace(name: string, attributes: ObservationAttributes = {}) {
  const observation = startObservation(name, attributes, { asType: "span" });
  let ended = false;
  const endTrace = () => {
    if (ended) return;
    ended = true;
    observation.end();
    activeTraces.delete(endTrace);
  };
  activeTraces.add(endTrace);

  return {
    update(data: ObservationAttributes) {
      if (data.input !== undefined || data.output !== undefined) {
        observation.setTraceIO({ input: data.input, output: data.output });
      }
      const { input: _input, output: _output, ...spanAttributes } = data;
      if (Object.keys(spanAttributes).length > 0) observation.update(spanAttributes);
    },
    end: endTrace,
    generation(data: ObservationAttributes & { name: string }) {
      const { name: generationName, ...generationAttributes } = data;
      const generation = observation.startObservation(
        generationName,
        generationAttributes,
        { asType: "generation" }
      );
      return {
        end(result: ObservationAttributes) {
          const { usage, ...attributes } = result;
          generation.update({
            ...attributes,
            usageDetails: usage
              ? Object.fromEntries(
                  Object.entries(usage).filter((entry): entry is [string, number] =>
                    typeof entry[1] === "number"
                  )
                )
              : result.usageDetails,
          });
          generation.end();
        },
      };
    },
  };
}

const tracingEnabled = Boolean(
  process.env.LANGFUSE_PUBLIC_KEY && process.env.LANGFUSE_SECRET_KEY
);

// Compatibility facade for existing service call sites, backed by the OTel SDK.
export const langfuse = tracingEnabled
  ? {
      trace: (attributes: ObservationAttributes & { name: string }) => {
        const { name, ...traceAttributes } = attributes;
        return createTrace(name, traceAttributes);
      },
      flushAsync: async () => {
        for (const endTrace of activeTraces) endTrace();
        await globalThis.__langfuseOtelSdk?.forceFlush();
      },
    }
  : null;

export const langfusePromptClient = tracingEnabled
  ? new LangfuseClient({
      publicKey: process.env.LANGFUSE_PUBLIC_KEY,
      secretKey: process.env.LANGFUSE_SECRET_KEY,
      baseUrl: process.env.LANGFUSE_BASE_URL ?? "https://jp.cloud.langfuse.com",
    })
  : null;
