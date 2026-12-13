import { getCountries, parsePhoneNumberFromString } from "libphonenumber-js";

/**
 * Every country by its ISO 3166-1 alpha-2 code, named in the app's language
 * and sorted by that name. The codes are libphonenumber-js's, already in the
 * bundle for phone numbers; the names are the browser's.
 */
export function countryOptions(language: string) {
  const names = new Intl.DisplayNames([language], { type: "region" });
  return getCountries()
    .map((code) => ({ value: code, label: names.of(code) ?? code }))
    .sort((a, b) => a.label.localeCompare(b.label, language));
}

/** A country's name in the app's language, from its code. */
export function countryName(code: string, language: string) {
  return new Intl.DisplayNames([language], { type: "region" }).of(code) ?? code;
}

/** The country a phone number belongs to by its international prefix. */
export function phoneCountry(digits: string) {
  return parsePhoneNumberFromString(`+${digits}`)?.country;
}
