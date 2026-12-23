# FashionIQ

FashionIQ is a digital product for fashion designers.

## Cloudflare Worker

The starter Worker is in `src/index.js` and is configured by `wrangler.jsonc`.
To deploy it, add a repository Actions secret named `CLOUDFLARE_API_TOKEN` with
a Cloudflare API token that can deploy Workers. The workflow deploys on pushes
to `main` and can also be started manually from the Actions tab.
