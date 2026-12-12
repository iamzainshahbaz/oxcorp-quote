# Oxcorp Solar – Quotation Generator

Web app that makes the Oxcorp Solar quotation PDF (cover page, quotation, payment schedule, notes).

- Calculations are the same as `for Quotation Making reference.xlsx`.
- Runs as a Cloudflare Worker (static files + small API).
- Presets, settings and quotation history are shared by all users (Cloudflare KV).
- Login is by email code (Cloudflare Access). Only the emails you add can open the app.
- Cost: free (Cloudflare Workers + KV + Access Free plan, up to 50 users).

---

## 1. Files

| Path | Function |
|---|---|
| `wrangler.jsonc` | Cloudflare configuration. **You must add your KV ID here (step 4).** |
| `worker/index.js` | Cloudflare API: presets, settings, serial numbers, history |
| `public/index.html` | App page |
| `public/css/style.css` | App style |
| `public/js/defaults.js` | Default values (xlsx rates, brands, structure texts, notes) |
| `public/js/calc.js` | Calculations, amount in words (lac / crore) |
| `public/js/pdf.js` | PDF layout |
| `public/js/storage.js` | Save / load (cloud or this browser) |
| `public/js/app.js` | Form and buttons |
| `public/js/assets.js` | Fonts and logos, embedded (made by `tools/build_assets.py`) |
| `public/lib/pdfmake.min.js` | PDF library (MIT licence) |
| `public/fonts/` | Carlito font (same size as Calibri, OFL licence) |
| `public/img/` | Logos (taken from the sample PDF) |

---

## 2. Put the files on GitHub (private)

1. Sign in to GitHub. Select **New repository**.
2. Name: `oxcorp-quote`. Select **Private**. Select **Create repository**.
3. Unzip. Open the `oxcorp-quote` folder. Select **uploading an existing file** on GitHub.
   Drag all files and folders that are inside the folder (not the folder itself) into the page.
   The repository root must show `wrangler.jsonc`, `worker/`, `public/`.
4. Select **Commit changes**.

If you uploaded the old version (with a `functions` folder), delete the old files first
(or delete the repository and make a new one).

---

## 3. Make the KV store (shared storage)

1. Make a free account at dash.cloudflare.com.
2. Go to **Storage & databases** → **Workers KV** → **Create** (namespace). Name: `oxcorp-quote`.
3. Copy the **ID** of the new namespace (32 letters and digits).

---

## 4. Put the KV ID in `wrangler.jsonc`

1. On GitHub, open `wrangler.jsonc` → select the pencil (Edit).
2. Replace `PASTE_KV_NAMESPACE_ID_HERE` with the ID from step 3. Keep the quotes.
3. Select **Commit changes**.

---

## 5. Deploy the Worker

1. Go to **Workers & Pages** → **Create application** → **From Git repository**.
2. Connect your GitHub account. Select the `oxcorp-quote` repository.
3. Settings:
   - Project name: `oxcorp-quote`
   - Build command: *(empty)*
   - Deploy command: `npx wrangler deploy` (default)
   - Root directory: *(empty)*
4. Select **Deploy**. The log must end with a `https://oxcorp-quote.<your-subdomain>.workers.dev` address.

**Test:** Open the address. The badge at the top right must show **● Shared (cloud)**.
If it shows **● This device only**, check the KV ID in `wrangler.jsonc`.

**Error "functions directory":** the repository still has the old `functions` folder. Delete it.
**Error about KV namespace ID:** the ID in `wrangler.jsonc` is wrong or still the placeholder.

---

## 6. Lock the site (Cloudflare Access, email login)

1. Go to **Workers & Pages**. In the **Cloudflare Access** box, select **Set up Zero Trust**.
   Enter a team name. Select the **Free** plan (up to 50 users, $0).
   (Cloudflare can ask for a payment card for verification.)
2. Go to **Workers & Pages** → `oxcorp-quote` → **Access** tab → **Protect this Worker behind Access**.
3. Select **All traffic** (production and previews).
4. Authentication policy: create a policy (for example **Cloudflare account**). Select **Apply Access**.
5. Allow only your two emails:
   **Zero Trust** → **Access** → **Applications** → open the `oxcorp-quote` application → **Policies** → edit the policy:
   - Action: **Allow**
   - Include → **Emails**: your email and your partner's email
   - Remove other include rules. Save.

**Test:** Open the site in a private browser window. You must see the Cloudflare login page.
Enter your email. Enter the code from your email. The app opens.

---

## 7. Use the app

1. **Preset:** Select a preset → **Load**. Or start from the default values (xlsx).
2. **Customer & quotation:** Enter the name and site address. The quotation number is automatic
   (DDMMYY + serial, for example `1212261`). To type your own number, edit the field. To go back, select **Auto**.
3. **System:** Select Hybrid or On-Grid, the mounting, the panel watts and the number of panels.
   The **Total capacity** box shows the kW, watts and expected generation.
   - Mounting: Elevated and Ground Mounted give their fixed description. Rail Mounted (and Other) has no fixed text:
     type the description in the Structure row for each quote. You can change the mounting in the System card or in the Structure row.
   - Hybrid: the battery is always included.
   - On-Grid: the battery is off. Tick the battery row to include it.
4. **Components:** Change the brand, rates, quantity, warranty and description.
   - **Per W:** amount = rate × total panel watts. **Fixed:** amount = rate × qty.
   - **Show in PDF:** Price, "Included in …" or Free.
   - The description is automatic. If you type in it, it becomes custom text. **Back to auto** resets it.
   - **+ Add row** adds an extra component.
5. **Discount & payment:** Select **Fixed (Rs)** or **Percent (%)** and enter the discount.
   The PDF shows "DISCOUNT (5%)" for a percent discount. Edit the payment rows. The total must be 100%.
6. **Notes:** One note per line. `{validity}` is replaced by the validity days (bold).
7. **Generate PDF:** Downloads the PDF and saves the quotation in **Price list** (saved inverters and batteries, shared)
- In the Inverter or Battery row, use **Saved inverters / Saved batteries** to fill brand, size, cost, sell price and warranty.
- **Save to list** saves the current row to the list (Basis must be **Fixed**).
- The **Price list** button (top) opens the list. Edit, add or delete entries, then select **Save list**.

**History**.
   **Preview PDF** opens the PDF only. It does not take a quotation number.

**Presets**
- **Save** overwrites the loaded preset. **Save as new…** makes a new preset (name suggestion: `10.32kW Elevated Hybrid`).
- A preset keeps: system, components, rates, descriptions, warranty, discount, payment schedule, notes.
  It does not keep customer data.
- **Export** downloads all presets and settings as a file (backup). **Import** loads that file.

**Price list** (saved inverters and batteries, shared)
- In the Inverter or Battery row, use **Saved inverters / Saved batteries** to fill brand, size, cost, sell price and warranty.
- **Save to list** saves the current row to the list (Basis must be **Fixed**).
- The **Price list** button (top) opens the list. Edit, add or delete entries, then select **Save list**.

**History**
- **Open:** opens a quotation with the same number. Edit and generate again (same number).
- **Copy:** makes a new quotation from an old one with a new number.

**Settings** (shared): company name, WhatsApp number, cover texts, "Prepared by" names,
brand lists, mounting types and structure descriptions.

**Phone:** The layout changes to one column. Each component is a card. The bar at the bottom shows the total and the **Preview** and **PDF** buttons.

**Summary panel** (right side): net total, cost, profit, margin, Rs/W. This panel is not in the PDF.
The PDF shows selling prices only.

---

## 8. Use on your PC without hosting

Double-click `public/index.html`. The app opens in the browser and makes PDFs.
In this mode the badge shows **● This device only**:
presets, settings and history are saved in this browser only. Use **Export / Import** to move them.

## 9. Change the app

Edit a file on GitHub and select **Commit**. Cloudflare deploys the change in about 1 minute.

- Default rates, brands, notes: `public/js/defaults.js`
- PDF layout: `public/js/pdf.js`
- If you change a font or logo file, run `python3 tools/build_assets.py` to update `public/js/assets.js`.

**Local test (optional, needs Node.js):**

```
npx wrangler dev
```

Then open http://localhost:8788.
