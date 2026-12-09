export const PLACEHOLDER_HR_NAME = "{{HR_NAME}}";
export const PLACEHOLDER_COMPANY_NAME = "{{COMPANY_NAME}}";

export type TemplateContext = {
  hrName?: string | null;
  companyName?: string | null;
};

export type RenderWarning = {
  code: "MISSING_HR_NAME" | "MISSING_COMPANY_NAME" | "UNRESOLVED_PLACEHOLDER";
  message: string;
};

function replaceHrNameGreeting(text: string, hrName?: string | null): string {
  const name = hrName?.trim();
  if (name) {
    return text
      .replaceAll(PLACEHOLDER_HR_NAME, name)
      .replace(/\bHello\s*,/gi, `Hello ${name},`)
      .replace(/\bHi\s*,/gi, `Hi ${name},`);
  }
  return text
    .replaceAll(`Hello ${PLACEHOLDER_HR_NAME},`, "Hello,")
    .replaceAll(`Hi ${PLACEHOLDER_HR_NAME},`, "Hi,")
    .replaceAll(PLACEHOLDER_HR_NAME, "")
    .replace(/\bHello\s+,/gi, "Hello,")
    .replace(/\bHi\s+,/gi, "Hi,");
}

export function renderTemplate(
  template: string,
  context: TemplateContext
): { rendered: string; warnings: RenderWarning[] } {
  const warnings: RenderWarning[] = [];
  let rendered = template;

  if (template.includes(PLACEHOLDER_HR_NAME) && !context.hrName?.trim()) {
    warnings.push({
      code: "MISSING_HR_NAME",
      message: "HR name is missing; greeting will use a generic salutation.",
    });
  }
  if (template.includes(PLACEHOLDER_COMPANY_NAME) && !context.companyName?.trim()) {
    warnings.push({
      code: "MISSING_COMPANY_NAME",
      message: "Company name is missing.",
    });
  }

  rendered = replaceHrNameGreeting(rendered, context.hrName);
  const company = context.companyName?.trim() ?? "";
  rendered = rendered.replaceAll(PLACEHOLDER_COMPANY_NAME, company);

  const unresolved = rendered.match(/\{\{[A-Z_]+\}\}/g);
  if (unresolved?.length) {
    warnings.push({
      code: "UNRESOLVED_PLACEHOLDER",
      message: `Unresolved placeholders: ${unresolved.join(", ")}`,
    });
  }

  return { rendered, warnings };
}

export function canApproveRendered(subject: string, body: string): boolean {
  return !/\{\{[A-Z_]+\}\}/.test(subject) && !/\{\{[A-Z_]+\}\}/.test(body);
}
