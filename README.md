# Event Tracker Full

## Local
1. Install Node.js LTS
2. Run:
   npm install
3. Create `.env.local`
4. Add:
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_ANON_KEY=...
   VITE_DEFAULT_EVENT_ID=...
5. Run:
   npm run dev

## Vercel
1. Push this folder to GitHub
2. Import repo into Vercel
3. Framework: Vite
4. Build command: npm run build
5. Output directory: dist
6. Add the same 3 env vars in Vercel
7. Deploy
