import { describe, expect, it } from "vitest";
import { canApproveRendered, renderTemplate } from "./template";

describe("renderTemplate", () => {
  it("replaces HR and company placeholders", () => {
    const { rendered, warnings } = renderTemplate(
      "Hello {{HR_NAME}}, interest in {{COMPANY_NAME}}",
      { hrName: "Jane", companyName: "Acme" }
    );
    expect(rendered).toBe("Hello Jane, interest in Acme");
    expect(warnings).toHaveLength(0);
  });

  it("uses generic greeting when HR name missing", () => {
    const { rendered } = renderTemplate("Hello {{HR_NAME}},\n{{COMPANY_NAME}}", {
      companyName: "Acme",
    });
    expect(rendered).toContain("Hello,");
    expect(rendered).not.toContain("{{HR_NAME}}");
  });

  it("blocks approval with unresolved placeholders", () => {
    expect(canApproveRendered("Hi", "Still {{UNKNOWN}}")).toBe(false);
    expect(canApproveRendered("Hi", "Done")).toBe(true);
  });
});
