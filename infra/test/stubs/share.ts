// Tiny stand-in for api/src/lambda/share.ts, used only for infra tests and synth checks.
export const handler = async () => ({ statusCode: 200, headers: { 'content-type': 'text/html' }, body: '<!doctype html>' });
