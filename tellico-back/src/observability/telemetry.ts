import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { resourceFromAttributes } from '@opentelemetry/resources';
import {
  ATTR_SERVICE_NAME,
  ATTR_SERVICE_VERSION,
} from '@opentelemetry/semantic-conventions';

let sdk: NodeSDK | null = null;

/**
 * Starts OpenTelemetry distributed tracing before NestJS initializes.
 * Opt-in via OTEL_ENABLED=true so local unit tests never open background exporters.
 */
export function startTelemetry(): void {
  if (process.env.OTEL_ENABLED !== 'true' || sdk) {
    return;
  }

  const serviceName = process.env.OTEL_SERVICE_NAME || 'tellico-core';
  const traceUrl =
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT ||
    'http://localhost:4318/v1/traces';

  const traceExporter = new OTLPTraceExporter({ url: traceUrl });

  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: serviceName,
      [ATTR_SERVICE_VERSION]: '1.0.0',
    }),
    traceExporter,
    instrumentations: [
      getNodeAutoInstrumentations({
        '@opentelemetry/instrumentation-fs': { enabled: false },
      }),
    ],
  });

  sdk.start();

  const shutdown = () => {
    // Gracefully flush pending spans on process termination
    sdk
      ?.shutdown()
      .catch((err) => {
        process.stderr.write(`OpenTelemetry shutdown error: ${String(err)}\n`);
      });
  };

  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}
