import { test,expect } from "@playwright/test";

test("iPhone WebKit handles mobile navigation, passage tabs and autosave",async({page})=>{
 await page.goto("/");
 await expect(page.getByRole("heading",{level:1})).toContainText("YOUR NEXT BAND");
 const dimensions=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth}));
 expect(dimensions.scroll).toBe(dimensions.width);
 await page.getByRole("button",{name:"Open menu"}).click();
 await page.getByRole("navigation",{name:"Main navigation"}).getByText("Practice").click();
 await page.locator('a[href="/practice/reading"]').click();
 await page.getByRole("button",{name:"START PRACTICE"}).click();
 await page.getByRole("button",{name:"Passage",exact:true}).click();
 await expect(page.getByRole("heading",{name:"The quiet infrastructure of urban trees"})).toBeVisible();
 await page.getByRole("button",{name:"Questions",exact:true}).click();
 await page.locator("#question-1").getByLabel("True",{exact:true}).check();
 await expect(page.getByText("Saved.",{exact:true})).toBeVisible();
 await page.reload();
 await expect(page.locator("#question-1").getByLabel("True",{exact:true})).toBeChecked();
});
