# FinalYear AI

Free AI guide for CSE/ECE final-year students: project ideas, then a full plan (parts list, timeline, report outline, viva questions, starter code).

## Deploy (all free)

1. **Get a free Gemini key:** https://aistudio.google.com/apikey
2. **Upload to GitHub:** create a new repository, then upload every file in this folder (keep the `api` and `public` folders).
3. **Host on Vercel:** sign in at vercel.com with GitHub → *Add New Project* → pick the repo.
   - Framework Preset: **Other**. Leave build settings empty.
   - Add environment variable `GEMINI_API_KEY` = your key.
   - Click **Deploy**. You get an HTTPS link.
4. If the AI errors, set `GEMINI_MODEL` in Vercel to a model currently available on your free key (see aistudio.google.com).

## Security built in
- API key only in the server function (never sent to the browser).
- Input is validated and length-limited; AI output is rendered as plain text (no HTML injection).
- Per-IP and total daily limits protect your free quota (best effort; resets when the server restarts).
- Security headers and a strict Content-Security-Policy in `vercel.json`.

## Next steps
- Add Supabase login and a per-user daily limit.
- Add a payment link (Razorpay/UPI) for a one-time paid pack.
- Add a curated list of verified project ideas to ground the AI.
