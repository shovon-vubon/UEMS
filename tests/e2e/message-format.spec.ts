import { test, expect } from "@playwright/test";

test("admin can preview and save a daily format for new drafts", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop", "One local organization fixture.");
  test.setTimeout(140000);
  page.setDefaultTimeout(25000);
  async function settings() {
    await page.goto("/admin/organization");
    await page.getByRole("button", { name: "Organization settings" }).click();
    await page.getByText("Daily message format", { exact: true }).click();
  }
  const message = page.getByRole("textbox", {
    name: "Message format",
    exact: true,
  });
  const line = page.getByRole("textbox", { name: "Event line format" });
  async function save() {
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(message).toHaveCount(0, { timeout: 20000 });
  }
  await page.goto("/admin/organization");
  await page
    .getByLabel("Username", { exact: true })
    .fill(process.env.ADMIN_USERNAME!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByRole("button", { name: "Sign out" })
    .first()
    .waitFor({ state: "attached" });
  await settings();
  const original = await message.inputValue();
  const originalLine = await line.inputValue();
  await message.fill("Fictional brief {date}\n{events}");
  await line.fill("{number}. {title}");
  await expect(
    page.getByText(/Fictional brief 10 Feb 2099[\s\S]*1\. Team meeting/),
  ).toBeVisible();
  try {
    await save();
    await page.goto("/calendar");
    await page.getByRole("button", { name: "Daily message" }).click();
    await expect(page.getByLabel("Message text")).toHaveValue(
      /^Fictional brief /,
      { timeout: 15000 },
    );
  } finally {
    await settings();
    await message.fill(original);
    await line.fill(originalLine);
    await save();
  }
});
