import { expect, test } from "@playwright/test";
import JSZip from "jszip";
import { readFile } from "node:fs/promises";

test("administrator downloads an editable calendar and report briefing", async ({ page }) => {
  await page.goto("/admin/report-centre");
  await page.getByLabel("Username", {exact:true}).fill(process.env.ADMIN_USERNAME!);
  await page.getByLabel("Password", {exact:true}).fill(process.env.ADMIN_PASSWORD!);
  await page.getByRole("button",{name:"Sign in",exact:true}).click();
  await page.getByText("Generate staff briefing PowerPoint").click();
  await page.getByLabel("Commitments period").selectOption("year");
  await page.getByLabel("Date in reporting period").fill("2098-12-31");
  await page.getByRole("button",{name:"Add report slide"}).click();
  await page.getByLabel("Slide heading").fill("Community update");
  await page.getByLabel("Slide text").fill("Library registration opens in January.");
  const pending = page.waitForEvent("download");
  await page.getByRole("button",{name:"Download PowerPoint"}).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe("Staff brief 2098-01-01 to 2098-12-31.pptx");
  const zip = await JSZip.loadAsync(await readFile((await download.path())!));
  expect(await zip.file("ppt/slides/slide2.xml")!.async("string")).toContain("No commitments in this period.");
  expect(await zip.file("ppt/slides/slide3.xml")!.async("string")).toContain("Library registration opens in January.");
  expect(Object.keys(zip.files).filter(k=>/^ppt\/media\/.+\.(png|jpeg|jpg)$/i.test(k)).length).toBeGreaterThanOrEqual(3);
});
