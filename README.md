# Redact

[Redact](https://redact.baniamin.com/) is a browser-based screenshot editor. Draw solid boxes over sensitive details and export a PNG at the original resolution. Image processing happens on your device.

## Development

- Run `npm test` to check the redaction geometry.
- Run `npx wrangler dev` to preview the editor locally.

## Deployment

Cloudflare Workers Builds runs `npm test` and then `npx wrangler deploy` for pushes to `master`.
