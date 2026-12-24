/**
 * Category rules ("payee contains X → category Y"), shared by the store and the import pipeline.
 */
import type { Category, Direction, Rule } from './types';

/** A rule needs at least this many non-space characters: "Ab" would match far too much. */
export const MIN_RULE_CHARS = 3;

export function isValidRuleText(text: string): boolean {
  return text.replace(/\s/g, '').length >= MIN_RULE_CHARS;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * True when `text` contains the rule text as whole word(s), case-insensitive.
 * "Cafe" matches "Kaldis Cafe Bole" but not "Cafeteria"; Amharic letters count as word characters.
 */
export function ruleMatches(rule: Pick<Rule, 'contains'> | string, text: string): boolean {
  const needle = (typeof rule === 'string' ? rule : rule.contains).trim();
  if (!isValidRuleText(needle)) return false;
  const re = new RegExp(String.raw`(?<![\p{L}\p{N}])${escape(needle).replace(/\s+/g, String.raw`\s+`)}(?![\p{L}\p{N}])`, 'iu');
  return re.test(text);
}

/**
 * True when a rule sending payments to `categoryId` may apply to a transaction going `direction`:
 * expense categories take debits, income categories take credits. Unknown categories and the
 * "internal" (own transfer) category are direction-neutral.
 */
export function ruleFitsDirection(categories: Category[], categoryId: string, direction: Direction): boolean {
  if (categoryId === 'internal') return true;
  const cat = categories.find((c) => c.id === categoryId);
  if (!cat) return true;
  return cat.kind === (direction === 'credit' ? 'income' : 'expense');
}

/** The first rule that matches `counterparty` and fits the transaction's direction. */
export function findRule(rules: Rule[], categories: Category[], counterparty: string, direction: Direction): Rule | undefined {
  return rules.find((r) => ruleFitsDirection(categories, r.categoryId, direction) && ruleMatches(r, counterparty));
}
