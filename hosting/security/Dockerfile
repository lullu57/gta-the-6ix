FROM oven/bun:1.4.5-debian@sha256:3dddea58e1f8f2240eca906b023fedb944f9a8352515a35309fd0c879fe00aaa AS bun
FROM node:24-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS regression
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
COPY --from=bun /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
WORKDIR /app
# resolve locked dependencies before including application code. never run install hooks.
COPY hosting/package.json hosting/bun.lock ./hosting/
COPY scene/package.json scene/bun.lock ./scene/
RUN cd hosting && bun install --ignore-scripts --frozen-lockfile && \
    cd ../scene && bun install --ignore-scripts --frozen-lockfile
COPY --chown=1000:1000 . .
USER 1000:1000
ENTRYPOINT ["/usr/bin/env", "-i", "PATH=/usr/local/bin:/usr/bin:/bin", "HOME=/tmp/home", "TMPDIR=/tmp", "XDG_CACHE_HOME=/tmp/cache", "CI=1", "WRANGLER_SEND_METRICS=false", "WRANGLER_LOG=error", "BUN_INSTALL_CACHE_DIR=/tmp/bun-cache"]
CMD ["timeout", "-k", "5", "180", "bun", "test", "--timeout", "30000", "hosting/", "scene/live-air.test.mjs", "scene/phone-relay.test.mjs"]

FROM mcr.microsoft.com/playwright:v1.65.1-noble@sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579 AS browser
# match the exact checkout's playwright version without sharing the checkout.
WORKDIR /app/.exact/checkout/node_modules/playwright-core
RUN curl --fail --silent --show-error https://registry.npmjs.org/playwright-core/-/playwright-core-1.65.1.tgz -o /tmp/playwright.tgz && \
    test "$(openssl dgst -sha512 -binary /tmp/playwright.tgz | openssl base64 -A)" = "hqPpz7blSMPxWVdoeE1yiBSzXsKiVOd2k+kjCvmUywD2GPO2Dd9HfcWnq9NN0GHbNZDFgZ9JfBFr+X5/BLo0qw==" && \
    tar -xzf /tmp/playwright.tgz --strip-components=1 && rm /tmp/playwright.tgz
WORKDIR /app
COPY --from=regression /usr/local/bin/bun /usr/local/bin/bun
COPY --from=regression /usr/local/bin/node /usr/local/bin/node
COPY --from=regression /app /app
USER 1000:1000
ENTRYPOINT ["/usr/bin/env", "-i", "PATH=/usr/local/bin:/usr/bin:/bin", "HOME=/tmp/home", "TMPDIR=/tmp", "XDG_CACHE_HOME=/tmp/cache", "CI=1", "WRANGLER_SEND_METRICS=false", "WRANGLER_LOG=error", "PLAYWRIGHT_BROWSERS_PATH=/ms-playwright", "timeout", "-k", "5", "300", "bash", "/app/hosting/security/browser.sh"]
