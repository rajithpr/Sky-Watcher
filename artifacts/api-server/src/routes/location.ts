import { Router } from "express";
import { db } from "@workspace/db";
import { homeLocationTable } from "@workspace/db";
import { SaveHomeLocationBody } from "@workspace/api-zod";

const router = Router();

router.get("/location", async (_req, res) => {
  const [location] = await db.select().from(homeLocationTable).limit(1);
  if (!location) {
    res.status(200).json(null);
    return;
  }
  res.json(location);
});

router.put("/location", async (req, res) => {
  const parsed = SaveHomeLocationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid body" });
    return;
  }
  const { label, latitude, longitude, radius_km } = parsed.data;

  const existing = await db.select().from(homeLocationTable).limit(1);
  if (existing.length > 0) {
    const [updated] = await db
      .update(homeLocationTable)
      .set({ label, latitude, longitude, radius_km, updated_at: new Date() })
      .returning();
    res.json(updated);
  } else {
    const [inserted] = await db
      .insert(homeLocationTable)
      .values({ label, latitude, longitude, radius_km, updated_at: new Date() })
      .returning();
    res.json(inserted);
  }
});

export default router;
