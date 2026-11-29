import { validateCvDomain } from "@site/data-access-core/validators";
import slice from "./research-slice.json" with { type: "json" };

/**
 * The committed research slice, validated against the CV schema as this
 * module loads and exported as the only shape a feature reads it in.
 *
 * The slice is the vendored research domain without each category's
 * `logo_svg_text` (`just generate-research-slice` writes it, and
 * scripts/workspace/research-slice.spec.ts fails when it drifts from the
 * vendored data), so a feature that reads it carries neither the rest of the
 * CV nor SVG text it draws from its own derivatives instead. The validation
 * runs here rather than in each consumer because there is one committed file
 * and one answer about it: a slice the schema rejects fails the import, so no
 * consumer can render from data nothing checked.
 */
export const research = validateCvDomain("research", slice);
