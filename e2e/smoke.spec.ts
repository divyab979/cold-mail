import { test, expect } from "@playwright/test";

test("overview page loads", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Overview" })).toBeVisible();
});

test("settings documents Gmail setup", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByText("Google Cloud setup")).toBeVisible();
});
