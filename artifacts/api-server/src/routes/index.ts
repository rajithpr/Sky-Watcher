import { Router, type IRouter } from "express";
import healthRouter from "./health";
import flightsRouter from "./flights";
import locationRouter from "./location";
import analyticsRouter from "./analytics";

const router: IRouter = Router();

router.use(healthRouter);
router.use(flightsRouter);
router.use(locationRouter);
router.use(analyticsRouter);

export default router;
