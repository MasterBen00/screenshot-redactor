# Redact

[Redact](https://redact.baniamin.com/) is a browser-based screenshot editor. Draw solid boxes over sensitive details and export a PNG at the original resolution. Image processing happens on your device.

Open **Suggest redactions from text** to find possible email addresses, phone numbers, or your own terms. Select the suggestions you want to apply. Detection uses a locally run English OCR model. Small, blurry, or non-Latin text may be missed, so review the screenshot before sharing.

## Development

- Run `npm ci` to install the dependencies and `npm test` to check redaction geometry and text matching.
- Run `npx wrangler dev` to preview the editor locally.

## Deployment

Cloudflare Workers Builds runs `npm test` and then `npx wrangler deploy` for pushes to `master`. Wrangler prepares and serves the OCR assets from this site.

## Licence

The code is open source under the [MIT licence](LICENSE).
