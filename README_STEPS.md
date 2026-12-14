# PuVVNL Workshop Material & Oil Distributor — Setup Steps

Colour/layout: Workshop Bulletin format (cream + orange + navy).
Stack: plain HTML/JS (GitHub Pages par free host) + Supabase (database + login).

```
index.html              ← app
css/style.css           ← colours (Workshop Bulletin format)
js/config.js            ← SIRF YEH FILE EDIT KARNI HAI (Supabase URL + key)
js/seed.js              ← aapki Excel files se bane masters (69 materials, standards, damage %, 28 workshops)
js/engine.js            ← distribution formula + IR/Excel reader
js/db.js, app.js, pages.js
sql/01_schema.sql       ← tables
sql/02_seed_masters.sql ← master data
sql/03_security.sql     ← login roles
```

## 0. Pehle Demo dekh lo (2 minute)
Zip extract karke `index.html` double-click karo (internet chalu hona chahiye) — `config.js` khaali hai to app **DEMO MODE** mein chalega: aapka 04.12 / 11.12 stock aur 10.12 / 12.12 oil data pehle se bhara hai. Data sirf usi browser mein rahega.

## 1. Supabase project
1. https://supabase.com → Sign in → **New project** (Region: *South Asia (Mumbai)*). Database password save kar lo.
2. Left menu **SQL Editor → New query**. Teen files ek-ek karke paste karo aur **Run**:
   1. `sql/01_schema.sql`
   2. `sql/02_seed_masters.sql`
   3. `sql/03_security.sql`

## 2. Logins
1. **Authentication → Users → Add user → Create new user** (email + password, *Auto Confirm User* tick).
2. SQL Editor mein apne aap ko admin banao:
   ```sql
   update profiles set role = 'admin'
   where user_id = (select id from auth.users where email = 'aapka@email.com');
   ```
3. Division EE ke liye bhi user banao, phir app mein **Masters & settings → Users** se role = `division` aur division select karo (ya SQL):
   ```sql
   update profiles set role = 'division', division_id = 'BASTI'
   where user_id = (select id from auth.users where email = 'ee.basti@...');
   ```
   Division IDs: VARANASI, PRAYAGRAJ, MIRZAPUR, AZAMGARH, GORAKHPUR, BASTI

| Role | Kya kar sakta hai |
|---|---|
| admin (SE Workshop) | IR upload, distribution, DI PDF/Excel, masters, import |
| division (EE) | apni division ka weekly stock, daily oil, consumption, DI "Received" tick |
| viewer | sirf dekhna |

## 3. App ko Supabase se jodo
**Project Settings → API** se copy karo:
- *Project URL* → `SUPABASE_URL`
- *anon public* key → `SUPABASE_ANON_KEY`

`js/config.js` mein paste karo. (anon key public hoti hai; data ki suraksha `03_security.sql` ke rules se hai.)

## 3A. Google Sheet LIVE link (Material stock + Oil seedha sheet se)
App aapki dono Google Sheets ke **latest tabs** khud padh kar data bhar deta hai (admin login par har 15 min, ya "⟳ Sync" button se).
Iske liye ek free **Google API key** chahiye (ek baar, ~5 min):
1. https://console.cloud.google.com → upar project dropdown → **New Project** (naam: puvvnl-sheets) → Create.
2. Search bar mein **Google Sheets API** → **Enable**.
3. **APIs & Services → Credentials → + Create credentials → API key** → key copy karo.
4. (Suraksha) Key par click → *Application restrictions* = **Websites** → `https://<username>.github.io/*` add karo · *API restrictions* = **Google Sheets API** → Save.
5. Dono Google Sheets → **Share → General access: Anyone with the link → Viewer**.
6. App → **Masters & settings → Google Sheet live link** → API key paste → **Save & sync now**.
   - Link badalna ho (nayi sheet) to yahin naya link paste karke Save.
   - "Latest tabs to read": material 6, oil 10 (zyada chahiye to badha do). "Full sync" saare tabs padhta hai.
   - Sheet se aaya data app ke usi date ke data ko overwrite karta hai — isliye entry Google Sheet mein hi karte raho.

## 4. Purana data daalo (ek baar)
App kholo → login → **Import data**:
1. Weekly Google Sheet → *File → Download → Microsoft Excel (.xlsx)* → box 1 mein daalo → **Import selected** (54 tabs).
2. Oil Availability Google Sheet → .xlsx → box 2 (270 tabs; jin tabs mein date nahi thi jaise "15.04", "Sheet30", "Weekly." — woh skip honge, list dikhegi).
3. `PuVVNL_Auto_Material_Distribution_Workshop_.xlsx` → box 3 → 2026-27 MATERIAL ALLOTMENT ke 141 DI, Received/Not Received ke saath.
4. Aage se kabhi bhi ek tab: box 4 mein Google Sheet link + tab name (sheet "Anyone with link can view" honi chahiye).

## 5. GitHub Pages par host (free)
1. github.com → **New repository** (e.g. `puvvnl-distributor`, Public).
2. **Add file → Upload files** → poore folder ki sari files/folders drag karo → Commit.
3. **Settings → Pages → Branch: main / (root) → Save**. 1–2 min mein link: `https://<username>.github.io/puvvnl-distributor/`
4. Supabase → **Authentication → URL Configuration → Site URL** = yahi link (password reset ke liye).

## 6. Roz ka kaam
1. **Inspection Report** → PDF/photo daalo → app padhega (scanned PDF par OCR, pehli baar 20–60 sec). Firm, PO, item, Accepted qty check karo → **Save & distribute**.
2. **Material distribution** → table aur CHECK = 0 dekho → zarurat ho to *Final* column badlo → **PDF / Excel / Print** → **Save & mark DI issued**.
3. Oil ka IR ho to Type = *Transformer Oil* → **Oil distribution** (Indian Oil format PDF/Excel).
4. **DI register** → division EE material milne par *Recd* tick karega (tab tak woh "pipeline stock" gina jata hai).
5. **Weekly material stock** → har hafte divisions bharenge (Google Sheet jaisa grid, "Copy last week" button).
6. **Daily oil register** → opening apne aap pichhle din ke balance se; sirf received/used bharna.
7. **Consumption & balance** → TF repaired ki sankhya se material auto, ya manual; *Balance on any date* tab.

## Naye options (v2)
- **IR mein ek item kai pages par** (IR letter, PDIL letter, joint report) — ab ek hi item banta hai ("3 mentions merged"). Purane saved IR bhi open karte hi merge ho jaate hain.
- **Round to:** Manual, 1, 10, 25, 50, 100, 200, 500 — har item ka alag. Manual = Final column mein khud figures.
- **Total qty** bhi distribution screen par badal sakte ho; naya item bhi add/remove kar sakte ho.
- **DI kahan karni hai:** har division ke liye भंडार केंद्र select karo; Hindi note apne aap ban jaata hai (chaho to note khud edit karo). Default places: Masters → *Divisions & DI places*.
- **Print se pehle manual edit:** DI preview par *✎ Edit preview* → kuch bhi badlo → PDF / Print. (Yeh sirf print ke liye hai, figures save nahi hote — figures badalne ho to Final column mein badlo.)
- **Revise:** DI register → **Revise** → qty / places / total badlo → *Save revision R1*. PDF par "REVISED DI (R1)" aata hai, purani figures history mein rehti hain.

**Pehle se 01/02/03 SQL chala chuke ho?** to sirf `sql/04_update_v2.sql` aur chala do. Naye install mein zarurat nahi.

## Distribution ka formula (Material)
- Stock = latest week jismein **sabhi 6 division** bhare hon (adhoori latest sheet ignore) + DI issued but not received.
- Weight = us material ke transformer ka division-wise damage % (FY 2025-26). Kai rating mein lagne wala material (Press Board etc.) = Σ(damage % × standard qty). Jiska standard nahi (gasket, oil seal, tape) = overall division %.
- Pool = stock + naya qty → Fair share = pool × weight → Gap = fair − stock (pehle se zyada ho to 0) → naya qty gap ke anupaat mein, 50 kg mein round, total hamesha = accepted.
- Example (aapka ATC IR, SE 21 SWG 8,500 kg, stock 04.12.2026): VNS 2350 · PRY 0 · MZP 1400 · AZM 2650 · GKP 750 · BST 1350.

## Oil ka formula
- Stock = sirf **Fresh** oil, latest din jismein sabhi 28 workshops bhare hon.
- Step 1: division ka overall damage % → division KL. Step 2: division ke andar store center weight (Masters) vs center ka fresh oil.
- Example 400 KL (register 10.12.2026): VNS 106 · PRY 103 · MZP 52 · AZM 69 · GKP 65 · BST 5.

## Ye cheezein aap check/badal lena (Masters & settings)
1. **Standards:** Standard file ki values li hain (160 KVA strip 33, 250 KVA strip 22.5, 10 KVA wire 8, 12.5 SWG DPC 75). 13 SWG DPC Alu = 32 kg (250 KVA) Formula sheet se. *Material → transformer* tab mein badal sakte ho.
2. **Workshop → Oil store center mapping** maine andaze se kiya hai: Kaushambi→Bamrauli, Jhunsi/Berua→Naini, Lalganj PBH→Pratapgarh, Bhadohi→Mirzapur, Maharajganj/Padrauna/Kasia→Gorakhpur, Sant Kabir Nagar→Basti.
3. **Center weight:** Varanasi, Azamgarh, Gorakhpur, Basti ke centers ka weight Comparison file ke EDC damage se; Prayagraj aur Mirzapur ke centers ka weight = 1 (barabar) — EDC data mapping na hone se. Sahi number daal dena.
4. **DI ka Hindi note aur signature** → Settings tab.
5. Naya saal: *Damage %* tab → New year (2026-27) → values → *Make this the active year*.
