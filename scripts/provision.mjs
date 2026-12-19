import { service, value, createAccount } from "./accounts.mjs";
const db = service(),
  env = process.env,
  demo = process.argv.includes("--demo");
if (!env.ADMIN_PASSWORD || !env.ADMIN_USERNAME || !env.ORG_NAME)
  throw Error(
    "Set ADMIN_USERNAME, ADMIN_PASSWORD and ORG_NAME in the private environment.",
  );
if (
  demo &&
  (env.NODE_ENV !== "development" ||
    !["localhost", "127.0.0.1"].includes(
      new URL(env.VITE_SUPABASE_URL).hostname,
    ) ||
    (env.SUPABASE_INTERNAL_URL &&
      !["localhost", "127.0.0.1"].includes(
        new URL(env.SUPABASE_INTERNAL_URL).hostname,
      )) ||
    !env.DEMO_PASSWORD)
)
  throw Error(
    "Demo setup requires a local development project and DEMO_PASSWORD.",
  );
if (
  (
    await value(
      db.from("profiles").select("id").eq("username", env.ADMIN_USERNAME),
    )
  ).length
)
  throw Error("This administrator already exists.");
const org = crypto.randomUUID();
const admin = await createAccount(db, {
  org,
  organization_name: env.ORG_NAME,
  username: env.ADMIN_USERNAME,
  display_name: "Workspace administrator",
  role: "super",
  password: env.ADMIN_PASSWORD,
});
const create = (username, display_name, role, password, branches = []) =>
  createAccount(db, {
    org,
    username,
    display_name,
    role,
    password,
    branches,
    actor: admin,
  });
if (demo) {
  const names = [
    "GS Branch",
    "AQ Branch",
    "Area Branch",
    "Administration Branch",
    "Technical Branch",
    "Forecast Events",
  ];
  const colors = [
    "#38715b",
    "#366dac",
    "#9c613c",
    "#7654a2",
    "#257981",
    "#a77c18",
  ];
  const branches = await value(
    db
      .from("branches")
      .insert(names.map((name, i) => ({ org, name, color: colors[i] })))
      .select(),
  );
  const people = [];
  for (const [i, role] of ["editor", "editor", "member", "viewer"].entries())
    people.push(
      await create(
        role + "." + (i + 1),
        "Demo " + role + " " + (i + 1),
        role,
        env.DEMO_PASSWORD,
        [branches[i % 2].id],
      ),
    );
  const titles = [
    "Weekly Administrative Review",
    "Department Coordination Meeting",
    "Technical Maintenance Review",
    "Monthly Performance Review",
    "Training Session",
    "Report Submission",
    "Annual Planning Meeting",
    "Resource Allocation Discussion",
  ];
  const now = new Date();
  now.setUTCHours(4, 0, 0, 0);
  const series = crypto.randomUUID();
  await value(
    db.from("events").insert(
      Array.from({ length: 24 }, (_, i) => {
        const start = +now + (i - 3) * 86400000;
        return {
          org,
          creator: admin,
          branch: branches[i % 6].id,
          title: titles[i % 8],
          starts: new Date(start),
          ends: new Date(start + 3600000),
          priority: i % 4 ? "Normal" : "Important",
          status: i % 6 === 5 ? "Forecast" : "Confirmed",
          visibility: "Organization",
          reminders: i % 4 || start - 900000 <= Date.now() ? [] : [15],
          series_id: i % 8 === 0 ? series : null,
        };
      }),
    ),
  );
  await value(
    db.from("tasks").insert(
      ["Prepare meeting notes", "Review agenda", "File monthly summary"].map(
        (title, i) => ({
          org,
          creator: admin,
          branch: branches[0].id,
          title,
          assignee: people[2],
          due: new Date(Date.now() + (i - 1) * 86400000),
          status: i === 2 ? "Completed" : "Pending",
        }),
      ),
    ),
  );
}
console.log("Workspace provisioned.");
