// Turns dist-artifact/index.html (single file, React external) into a page body
// for a claude.ai Artifact: React from cdnjs, everything else inline.
import { readFileSync, writeFileSync } from 'node:fs';

const html = readFileSync('dist-artifact/index.html', 'utf8');
const title = html.match(/<title>[\s\S]*?<\/title>/)[0];
const styles = [...html.matchAll(/<style[^>]*>[\s\S]*?<\/style>/g)].map((m) => m[0]).join('\n');
const fonts = [...html.matchAll(/<link[^>]+fonts\.(googleapis|gstatic)[^>]*>/g)].map((m) => m[0]).join('\n');
const script = html.match(/<script type="module"[^>]*>[\s\S]*?<\/script>/)[0].replace(/ crossorigin/, '');

const out = `${title}
<meta name="claude:viewport-fit-sides" content="cover">
${fonts}
${styles}
<div id="root"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"></script>
${script}
`;
writeFileSync('dist-artifact/meld-radar.html', out);
console.log(`dist-artifact/meld-radar.html  ${(out.length / 1024).toFixed(1)} KB`);
