#!/usr/bin/env node
// Optional standalone compiler: lets the web app run on a host without TeX (set LATEX_SERVICE_URL).
// Accepts only a structured ResumeDoc — never raw LaTeX — and renders it with the trusted template.
import http from 'node:http';
import { ResumeDocSchema } from '../lib/resume/schema.js';
import { renderTex } from '../lib/latex/template.js';
import { compileLocal } from '../lib/latex/compile.js';

const PORT = Number(process.env.PORT || 8081);
const TOKEN = process.env.LATEX_SERVICE_TOKEN || '';
if (!TOKEN && process.env.NODE_ENV === 'production') { console.error('LATEX_SERVICE_TOKEN is required in production'); process.exit(1); }

http.createServer(async (req, res) => {
  const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true });
  if (req.method !== 'POST' || req.url !== '/compile') return send(404, { error: 'not found' });
  if (TOKEN && req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { error: 'unauthorized' });
  const chunks = [];
  let size = 0;
  try {
    for await (const chunk of req.iterator({ destroyOnReturn: false })) {
      size += chunk.length;
      if (size > 1_000_000) {
        res.setHeader('connection', 'close');
        return send(413, { error: 'too large' });
      }
      chunks.push(chunk);
    }
    const { doc } = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    const parsed = ResumeDocSchema.parse(doc);
    const tex = renderTex(parsed);
    const pdf = await compileLocal(tex);
    send(200, { tex, pdfBase64: pdf.toString('base64') });
  } catch (e) {
    if (res.destroyed) return;
    const invalid = e.name === 'ZodError' || e instanceof SyntaxError;
    send(invalid ? 400 : 500, { error: invalid ? 'invalid resume document' : 'compilation failed' });
  }
}).listen(PORT, () => console.log(`latex service on :${PORT}`));
