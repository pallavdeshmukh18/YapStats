import http from 'node:http';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import { createApp } from './app.js';
import { ConfigurationError, loadConfig } from './config/env.js';
import { createLogger } from './utils/logger.js';

export async function startServer({ config = loadConfig(), logger = createLogger(), installSignalHandlers = true } = {}) {
  const app = createApp({ config, logger });
  const server = http.createServer(app);
  server.requestTimeout = Math.max(config.ai.timeoutMs + 2000, 10000);
  server.headersTimeout = 10000;
  server.keepAliveTimeout = 5000;
  let shutdownPromise;
  const signalHandler = () => { void shutdown(); };
  function shutdown() {
    if (shutdownPromise) return shutdownPromise;
    app.locals.lifecycle.state.draining = true;
    logger.log('shutdown_started', { activeRequests: app.locals.lifecycle.service.activeRequests });
    shutdownPromise = new Promise(resolve => {
      const timer = setTimeout(() => {
        app.locals.lifecycle.service.shutdown();
        server.closeAllConnections();
      }, config.shutdownGraceMs);
      timer.unref();
      server.close(() => {
        clearTimeout(timer);
        app.locals.lifecycle.service.shutdown();
        process.removeListener('SIGTERM', signalHandler);
        process.removeListener('SIGINT', signalHandler);
        logger.log('shutdown_complete');
        resolve();
      });
      server.closeIdleConnections();
    });
    return shutdownPromise;
  }
  await new Promise((resolve, reject) => {
    const onError = error => reject(error);
    server.once('error', onError);
    server.listen(config.port, config.host, () => {
      server.removeListener('error', onError);
      server.on('error', () => logger.log('startup_failed', { code: 'LISTEN_FAILED' }));
      logger.log('listening', { port: server.address().port });
      resolve();
    });
  });
  if (installSignalHandlers) {
    process.once('SIGTERM', signalHandler);
    process.once('SIGINT', signalHandler);
  }
  return { app, server, shutdown };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  dotenv.config({ quiet: true });
  const logger = createLogger();
  try { await startServer({ config: loadConfig(), logger }); }
  catch (error) {
    logger.log('startup_failed', { code: error instanceof ConfigurationError ? 'INVALID_CONFIG' : 'LISTEN_FAILED' });
    process.exitCode = 1;
  }
}
