import { CustomFieldType } from '../../custom-field/domain/enums/custom-field-type.enum';

/** What a rule needs to know of a custom field to fill it. */
export interface RuleCustomField {
  type: CustomFieldType | string;
  options: string[] | null;
}

/**
 * The value a set-custom-field action stores, read from its text as the field's type wants it:
 * a number, a list for multi-select, a boolean for a checkbox, a YYYY-MM-DD date, an option of a
 * select. Null when the text does not fit the field (an option that no longer exists, say).
 */
export function ruleCustomFieldValue(field: RuleCustomField, raw: string | undefined): unknown {
  const text = (raw ?? '').trim();
  if (!text) return null;
  switch (field.type) {
    case CustomFieldType.NUMBER: {
      const n = Number(text);
      return Number.isFinite(n) ? n : null;
    }
    case CustomFieldType.CHECKBOX:
      return text === 'true' ? true : text === 'false' ? false : null;
    case CustomFieldType.DATE:
      return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(`${text}T00:00:00Z`)) ? text : null;
    case CustomFieldType.SELECT:
      return (field.options ?? []).includes(text) ? text : null;
    case CustomFieldType.MULTI_SELECT: {
      const picked = [...new Set(text.split(',').map((v) => v.trim()).filter(Boolean))];
      return picked.length > 0 && picked.every((v) => (field.options ?? []).includes(v)) ? picked : null;
    }
    default:
      return text.slice(0, 1000);
  }
}
