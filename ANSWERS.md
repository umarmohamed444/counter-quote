# Answers

- **Name:** Umar Mohamed E
- **Email:** umarmohamed444481@gmail.com
- **Phone:** 9442442233

## 1. What did you need to research, and how did you do it?

I started by looking up how countertops are made, what materials shops use, and how they cut the stone and finish the edges. I looked at countertop listings in Chennai to understand local material pricing, then used a fabricator’s illustrated guide to understand what eased, bevel and bullnose edges actually look like. One thing I wanted to understand was what shops meant by a “linear foot (or) running foot” That helped me separate three quantities in the app: square feet of stone, running feet of finished edge, and the number of cutouts.

[Chennai countertop listings](https://dir.indiamart.com/chennai/kitchen-countertop.html) · [Granite Works edge profile guide](https://graniteworksstonedesign.com/wp-content/uploads/2025/12/Edge-Profile-Sheet-updated-9-3-25.pdf)

## 2. How did you decide what to charge for, and how?
I started with a base price per square foot for each material: ₹500 for granite, ₹1,000 for quartz, and ₹1,500 for marble. I used the full countertop area before cutouts because the base price covers the stone, standard fabrication, installation, and a basic eased edge.

I charged extra based on the work involved. For a bevel or full bullnose edge, the price depends on how much edge the shop needs to finish, so I charged ₹100 or ₹180 per running foot, respectively. For individual jobs, I used flat fees of ₹1,200 per sink cutout, ₹900 per hob cutout, and ₹250 per outside corner that needs extra shaping.

The app rounds each charge to the nearest paise before adding up the total. The estimate excludes procurement, slab waste, transport, and taxes.


## 3. How did you use AI? Where did it help, and how did you lead it?

I used AI as an implementation and verification partner while owning the domain model, UX rules, and acceptance criteria:

- **Where AI helped:** AI helped me build the job page and its drawing canvas for editing countertops, create the 3D SVG edge-profile preview (`EdgeProfileSelector.tsx`), and check that cutouts fit inside the countertop (`cutouts.ts`). It also helped me set up the EF Core migrations (`AddEdgeProfileAndCutouts`,` AddTreatedOutsideCorners`) and write unit and integration tests with Vitest and xUnit.
- **How I led it:** I broke the work into explicit milestones—visual editing (edge profiles + cutouts), live itemized INR pricing, and center-preserving 90° cutout rotation—defined concrete numerical acceptance checks (such as the ₹10,000 → ₹12,350 pricing walkthrough and the 100 × 60 in U-shape rotated-sink fit test), and kept math/pricing/serialization in pure TypeScript modules separated from React state.

## 4. What would you ask an industry expert to check or improve this?

1. **Slab nesting and seam placement:** Real shops lay out pieces onto fixed slab dimensions, account for 10–20% waste/remnants, and place seams deliberately where veins align and structural span allows—should L/U tops support explicit seam lines and slab-sheet count?
2. **Minimum edge clearances & cutout margins:** What minimum stone width should be enforced between a sink/hob opening and an outer edge or mitered seam (especially for fragile stones like Marble)?
3. **Additional fabrication modifiers:** How much does undermount vs. top-mount sink polishing, faucet/RO core drilling, backsplash skirting, or overhang support change quote variance in practice?

## 5. What did you leave out, and what would you work on next?

- **Out of scope for this version:** I kept the drawing tool focused on rectangular, L-shaped, and U-shaped countertops with right-angle corners. I left out bumpouts, angled or curved edges, and freehand drawing. Sink and hob cutouts can rotate between 0° and 90°. I also left out multi-piece slab layouts, waste estimates, PDF export, and the option to delete a job.
- **Next steps:** I’d start with a minimum clearance between a cutout and the countertop edge. A sink can fit on the drawing and still leave too little stone around it. After that, I’d add a buying tip that shows the standard slab size for the selected material and estimates how many slabs the customer would need, choose between undermount and drop-in sinks, and print or download the itemized quote as a PDF to share with a customer.

## How to run it

From the unzipped project root:

**Option A — With Docker (recommended, especially on Windows):**
1. Ensure Docker Desktop is running.
2. Run:
   ```bash
   docker compose up --build
   ```
3. Open **http://localhost:5173** in your browser (API runs on **http://localhost:5080**, Swagger at **http://localhost:5080/swagger**).

**Option B — Without Docker (.NET SDK 8+ and Node.js 20.19+ or 22.12+):**
1. Terminal 1 (API):
   ```bash
   cd backend/CounterQuote.Api
   dotnet run
   ```
2. Terminal 2 (Frontend):
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. Open **http://localhost:5173**.

**Running tests:**
- Frontend tests & typecheck/build: from `frontend/`, run `npm test` (77 Vitest tests) and `npm run build`.
- Backend tests: from `backend/`, run `dotnet test` (or `docker compose run --rm api dotnet test ..` with Docker) — 10 xUnit tests using in-memory SQLite.

## What we should know to evaluate it

### What to try first

1. **Open a saved job.** From the Jobs list, open **Sample: Bathroom** to see a Quartz countertop with a bevel front edge and a sink cutout. **Sample: Kitchen** demonstrates how the app handles an older job with empty design fields. It opens as a default 96 × 24 in rectangle until you save it.
2. **Check the live estimate.** Create a **New job**, choose **Granite**, and keep the default 96 × 24 in rectangle. Select the 96 in top edge, choose **Bevel**, and click **+ Add sink cutout**. The total should be **₹10,000** (₹8,000 for 16 sq ft of granite, ₹800 for 8 running ft of bevel, and ₹1,200 for the sink cutout). Increase the depth to **30 in**. The area increases to 20 sq ft, the bevel stays at 8 running ft, and the total becomes **₹12,000**. Switch to **Eased** and the selected edge should read `Included`.
3. **Fit a sink on the arm of a U-shaped counter.** Use the default 100 × 60 in **U-shape**, with 24 in side arms and a 20 in back. Start with a 30 × 18 in sink cutout and click **Rotate 90°**. Its footprint becomes 18 × 30 in. Set **Left offset** to **3 in** and **Top offset** to **25 in** to place it on the left arm. Rotate it back and you’ll see a placement error because the sink is now wider than the arm. Both offsets are preserved.
4. **Check editing and saving.** Drag a cutout on the plan to see it snap in ¼-inch steps. Resize the counter until the cutout no longer fits. The app should show a placement error, hide the estimate, and disable **Save**. Fix the dimensions, save the job, and reload the page to confirm the drawing and quote are restored.

### Notes

The API applies EF Core migrations on startup and creates the SQLite database at `data/app.db`. Browser screenshots weren’t captured automatically, so the responsive layout can be checked directly in browser DevTools.

## Screenshots
### Saved bathroom job

![Saved Quartz bathroom countertop with a bevel front edge and a sink cutout](./screenshots/01-saved-bathroom-job.png)

### Live itemized estimate

![96 × 24 in granite countertop with an 8 ft bevel edge and one sink cutout, totaling ₹10,000](./screenshots/02-granite-estimate.png)

### Sink rotated to fit the left arm

![U-shaped countertop with the sink rotated 90° to fit on the left arm](./screenshots/03-rotated-sink.png)

### Invalid cutout placement

![Placement error after rotating the sink back, with the estimate hidden and Save disabled](./screenshots/04-invalid-cutout.png)
