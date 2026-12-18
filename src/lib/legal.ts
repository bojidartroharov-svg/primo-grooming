// ⚠️ Fill in before launch: who runs Primo. Shown in the Privacy Policy and Terms.
export const OPERATOR = {
  name: "[Име на фирмата или ЕТ]",
  eik: "[ЕИК / Булстат]",
  address: "[Адрес на управление]",
  email: "[имейл за контакт]",
  phone: "",
};
export const LEGAL_UPDATED = "18.12.2026";
export const legalIsFilled = () => !Object.values(OPERATOR).some((v) => v.startsWith("["));
