import { lazy } from "react";
import type { Workspace, EventRow } from "../data";
const Operations = lazy(() => import("../Operations"));
const Records = lazy(() => import("./Records"));
const Roles = lazy(() => import("./Roles"));
const Planner = lazy(() => import("./Planner"));
const ReportCentre = lazy(() => import("./ReportCentre"));
export default function AdminPortal({
  page,
  w,
  refresh,
  open,
}: {
  page: string;
  w: Workspace;
  refresh: () => void;
  open: (e: EventRow) => void;
}) {
  return (
    <section aria-label="Administration workspace">
      {page === "Report Centre" ? (
        <ReportCentre w={w} refresh={refresh} />
      ) : page === "Annual Planner" ? (
        <Planner w={w} refresh={refresh} />
      ) : page === "Roles" ? (
        <Roles w={w} refresh={refresh} />
      ) : page === "Records" ? (
        <Records w={w} refresh={refresh} />
      ) : (
        <Operations page={page} w={w} refresh={refresh} open={open} />
      )}
    </section>
  );
}
