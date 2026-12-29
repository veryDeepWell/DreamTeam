# Cloud compression

Local browser bundle pako 2.1.0 from npm, dist/pako.min.js and LICENSE. The sync codec uses bounded gzip inflation without browser stream iterators.

# Supabase authentication

The local browser bundle exports AuthClient from @supabase/auth-js 2.121.0 (MIT) with tslib 2.8.1. Rebuild in a temporary directory with those packages and esbuild 0.28.2 installed. Create an entry file containing `export { AuthClient } from '@supabase/auth-js'` and bundle it with `esbuild entry.js --bundle --format=iife --global-name=DreamTeamAuth --minify --outfile=supabase-auth-2.121.0.min.js`. Include both licenses and update SHA256.json.

# File preview dependencies

These browser distributions are pinned and served from this repository. They are loaded lazily inside `file-worker.js`, never from an external CDN at runtime.

| File | Version | Upstream | License |
|---|---|---|---|
| `mammoth-1.13.1.min.js` | 1.13.1 | https://github.com/mwilliamson/mammoth.js | BSD-2-Clause; exact bundled dependency notices are in `mammoth-dependencies.LICENSE` |
| `ag-psd-34.2.5.min.js` | 34.2.5 | https://github.com/Agamnentzar/ag-psd | MIT; supplied browser bundle, including upstream dependency notices |
| `xlsx-0.20.3.min.js` | 0.20.3 | https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js | Apache-2.0 |

`ag-psd` is the unmodified upstream `dist/bundle.js`; the filename is stable and does not imply a custom build. Additional license files cover its bundled `pako` and `base64-js` dependencies. Source copyright notices are retained.

To reproduce, install `mammoth@1.13.1 ag-psd@34.2.5` in a temporary directory, then run:

```powershell
node scripts/vendor-files.cjs C:\path\to\temporary\node_modules
```

The script copies distributions and notices, downloads the pinned SheetJS distribution and license from its official CDN, and regenerates `SHA256.json`. The application does not need npm or a build step. Library upgrades require running the real DOCX/XLSX/XLS/ODS/PSD browser fixtures and the existing regression suite.
